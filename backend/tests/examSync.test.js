/**
 * Test tích hợp Đồng bộ đề thi (Giai đoạn A – docs/plans/exam-crawler-study4.md).
 * GHI VÀO CSDL -> chỉ chạy trên MySQL local. Chạy:
 *   DB_HOST=127.0.0.1 DB_USER=root DB_PASSWORD=123456 DB_NAME=website_learnenglish npm run test:exam-sync
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', 'mysql_db']);
if (!LOCAL_HOSTS.has(process.env.DB_HOST || 'localhost') && process.env.ALLOW_REMOTE_DB_TESTS !== '1') {
  console.error(`⛔ Từ chối chạy: DB_HOST="${process.env.DB_HOST}" không phải CSDL local. Test này ghi dữ liệu.`);
  process.exit(1);
}

const app = require('../src/app');
// Token trong test là token tự ký cho id giả: bỏ tra cứu DB, giữ vai trò trong token
require('../src/middlewares/authMiddleware').setAccountLookup(async () => ({ is_active: 1 }));
const { pool } = require('../src/config/db');

const PREFIX = 'test-sync-';
const MOCK_IDS = ['remote-toeic-p5-2026-01', 'remote-toeic-p5-2026-02', 'remote-toeic-p67-2026-01', 'study4-6852'];
const FIXTURES = path.join(__dirname, 'fixtures/study4');
const secret = process.env.JWT_SECRET || 'fallback_secret';

const ensureUser = async (username, role) => {
  const [rows] = await pool.query('SELECT id FROM users WHERE username = ?', [username]);
  if (rows.length) return rows[0].id;
  const [res] = await pool.query(
    "INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, 'dummy_hash', ?)",
    [username, `${username}@example.com`, role]
  );
  return res.insertId;
};

const cleanup = async () => {
  const [exams] = await pool.query(
    'SELECT id FROM exams WHERE source_exam_id LIKE ? OR source_exam_id IN (?)',
    [`${PREFIX}%`, MOCK_IDS]
  );
  const examIds = exams.map((e) => e.id);
  if (examIds.length === 0) return;
  const [qs] = await pool.query(
    'SELECT q.id, q.group_id FROM exam_questions eq JOIN questions q ON q.id = eq.question_id WHERE eq.exam_id IN (?)',
    [examIds]
  );
  await pool.query('DELETE FROM exams WHERE id IN (?)', [examIds]);
  if (qs.length) await pool.query('DELETE FROM questions WHERE id IN (?)', [qs.map((q) => q.id)]);
  const groupIds = qs.map((q) => q.group_id).filter(Boolean);
  if (groupIds.length) await pool.query('DELETE FROM question_groups WHERE id IN (?)', [groupIds]);
};

const feed = (suffix, answer131 = 'A') => ({
  source: 'study4',
  source_exam_id: `${PREFIX}${suffix}`,
  source_url: `https://study4.com/tests/${suffix}/x/`,
  title: `Test sync ${suffix}`,
  duration_minutes: 30,
  groups: [
    ...[101, 102].map((n) => ({
      toeic_part: 'Part5',
      questions: [
        {
          question_number: n,
          question_text: `The manager ------- the report (${n}).`,
          options: { A: 'review', B: 'reviewed', C: 'reviewing', D: 'reviews' },
          correct_answer: 'B',
          topic: '[Grammar] Thì'
        }
      ]
    })),
    {
      ref: 'p6',
      toeic_part: 'Part6',
      passage_html: '<p>Notice ---131--- <script>x</script></p>',
      questions: [131, 132].map((n) => ({
        question_number: n,
        options: { A: 'a', B: 'b', C: 'c', D: 'd' },
        correct_answer: n === 131 ? answer131 : 'C'
      }))
    }
  ]
});

const run = async () => {
  await cleanup();
  // Đồng bộ đề do Admin phụ trách; Giáo viên chỉ dùng để kiểm tra bị chặn
  const adminId = await ensureUser('admin_examsync_test', 'Admin');
  const teacherId = await ensureUser('teacher_examsync_test', 'Teacher');
  const learnerId = await ensureUser('learner_examsync_test', 'Learner');
  const adminToken = jwt.sign({ userId: adminId, role: 'Admin' }, secret);
  const teacherToken = jwt.sign({ userId: teacherId, role: 'Teacher' }, secret);
  const learnerToken = jwt.sign({ userId: learnerId, role: 'Learner' }, secret);

  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api/exam-sync`;
  process.env.EXAM_SOURCE_URL = `http://127.0.0.1:${server.address().port}/api/mock-remote/exams`;

  const call = async (method, path, body, token = adminToken) => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: body ? JSON.stringify(body) : undefined
    });
    return { status: res.status, body: await res.json() };
  };

  const upload = async (files, token = adminToken) => {
    const form = new FormData();
    for (const [field, name, content, type] of files) {
      form.append(field, new Blob([content], { type: type || 'text/html' }), name);
    }
    const res = await fetch(`${base}/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form
    });
    return { status: res.status, body: await res.json() };
  };
  const detailsFile = ['details', 'details.html', fs.readFileSync(path.join(FIXTURES, 'study4-6852-details.html'))];
  const resultFile = ['result', 'result.html', fs.readFileSync(path.join(FIXTURES, 'study4-6852-result.html'))];

  const tests = [];
  const test = (name, fn) => tests.push([name, fn]);
  let examId;

  test('Learner và Giáo viên bị chặn (403)', async () => {
    assert.strictEqual((await call('GET', '/logs', null, learnerToken)).status, 403);
    assert.strictEqual((await call('GET', '/logs', null, teacherToken)).status, 403);
  });

  test('import đề mới -> DOWNLOADED, lưu nháp đúng cấu trúc', async () => {
    const r = await call('POST', '/import', feed('a'));
    assert.strictEqual(r.status, 200, JSON.stringify(r.body));
    assert.strictEqual(r.body.data.status, 'DOWNLOADED');
    examId = r.body.data.results[0].examId;

    const [[exam]] = await pool.query('SELECT is_published, total_questions FROM exams WHERE id = ?', [examId]);
    assert.strictEqual(exam.is_published, 0);
    assert.strictEqual(exam.total_questions, 4);

    const [qs] = await pool.query(
      `SELECT q.origin, q.ai_review_status, q.group_id, q.question_number FROM exam_questions eq
       JOIN questions q ON q.id = eq.question_id WHERE eq.exam_id = ? ORDER BY eq.order_index`,
      [examId]
    );
    assert.ok(qs.every((q) => q.origin === 'crawler' && q.ai_review_status === 'pending'));
    assert.deepStrictEqual(qs.map((q) => q.question_number), [101, 102, 131, 132]);
    assert.strictEqual(qs[0].group_id, null);
    assert.ok(qs[2].group_id && qs[2].group_id === qs[3].group_id);

    const [[group]] = await pool.query('SELECT passage_html FROM question_groups WHERE id = ?', [qs[2].group_id]);
    assert.ok(!group.passage_html.includes('script'));
  });

  test('import lại y hệt -> NO_UPDATE', async () => {
    const r = await call('POST', '/import', feed('a'));
    assert.strictEqual(r.body.data.status, 'NO_UPDATE');
  });

  test('nguồn đổi đáp án -> CHANGED, đề cũ được đánh dấu', async () => {
    const r = await call('POST', '/import', feed('a', 'B'));
    assert.strictEqual(r.body.data.status, 'CHANGED');
    const list = await call('GET', '/exams?status=changed');
    assert.ok(list.body.data.some((e) => e.id === examId));
  });

  test('2 request song song cùng đề -> chỉ 1 đề được tạo', async () => {
    const [r1, r2] = await Promise.all([call('POST', '/import', feed('b')), call('POST', '/import', feed('b'))]);
    const statuses = [r1.body.data.status, r2.body.data.status].sort();
    assert.deepStrictEqual(statuses, ['DOWNLOADED', 'NO_UPDATE']);
    const [[{ n }]] = await pool.query('SELECT COUNT(*) n FROM exams WHERE source_exam_id = ?', [`${PREFIX}b`]);
    assert.strictEqual(n, 1);
  });

  test('đề dưới 90% câu hợp lệ -> 422 FAILED, log có chi tiết', async () => {
    const bad = feed('c');
    bad.groups[0].questions[0].correct_answer = 'Z';
    const r = await call('POST', '/import', bad);
    assert.strictEqual(r.status, 422);
    const logs = await call('GET', '/logs?limit=1');
    const exams = logs.body.data[0].details.exams;
    assert.strictEqual(exams[0].outcome, 'FAILED');
    assert.ok(exams[0].dropped.some((d) => d.ref === 'Câu 101'));
    assert.strictEqual(logs.body.data[0].trigger_type, 'upload');
  });

  test('body rỗng -> 400', async () => {
    assert.strictEqual((await call('POST', '/import', {})).status, 400);
  });

  test('xem trước đề có nhóm Part 6 kèm passage', async () => {
    const r = await call('GET', `/exams/${examId}`);
    const p6 = r.body.data.questions.find((q) => q.question_number === 131);
    assert.ok(p6.group.passage_html.includes('Notice'));
    assert.strictEqual(p6.options.length, 4);
  });

  test('xuất bản -> câu hỏi approved; xóa đề đã xuất bản -> 409', async () => {
    assert.strictEqual((await call('POST', `/exams/${examId}/publish`)).status, 200);
    const [qs] = await pool.query(
      'SELECT q.ai_review_status s FROM exam_questions eq JOIN questions q ON q.id = eq.question_id WHERE eq.exam_id = ?',
      [examId]
    );
    assert.ok(qs.every((q) => q.s === 'approved'));
    assert.strictEqual((await call('DELETE', `/exams/${examId}`)).status, 409);
  });

  test('gỡ xuất bản, bỏ CHANGED, xóa nháp -> dọn sạch câu hỏi & nhóm', async () => {
    assert.strictEqual((await call('POST', `/exams/${examId}/unpublish`)).status, 200);
    assert.strictEqual((await call('POST', `/exams/${examId}/dismiss-change`)).status, 200);
    const [qs] = await pool.query(
      'SELECT q.id, q.group_id FROM exam_questions eq JOIN questions q ON q.id = eq.question_id WHERE eq.exam_id = ?',
      [examId]
    );
    assert.strictEqual((await call('DELETE', `/exams/${examId}`)).status, 200);
    const [[{ n }]] = await pool.query('SELECT COUNT(*) n FROM questions WHERE id IN (?)', [qs.map((q) => q.id)]);
    assert.strictEqual(n, 0);
    const groupId = qs.find((q) => q.group_id).group_id;
    const [[{ g }]] = await pool.query('SELECT COUNT(*) g FROM question_groups WHERE id = ?', [groupId]);
    assert.strictEqual(g, 0);
    assert.strictEqual((await call('GET', `/exams/${examId}`)).status, 404);
  });

  test('id không phải số -> 400', async () => {
    assert.strictEqual((await call('GET', '/exams/abc')).status, 400);
  });

  test('trigger feed mock (định dạng cũ + groups) -> DOWNLOADED 3 đề', async () => {
    const r = await call('POST', '/trigger');
    assert.strictEqual(r.body.data.status, 'DOWNLOADED', JSON.stringify(r.body.data.results));
    assert.strictEqual(r.body.data.newExamsCount, 3);
    const again = await call('POST', '/trigger');
    assert.strictEqual(again.body.data.status, 'NO_UPDATE');
  });

  test('trigger không cấu hình EXAM_SOURCE_URL -> đọc feed mẫu trực tiếp, không gọi HTTP', async () => {
    const saved = process.env.EXAM_SOURCE_URL;
    delete process.env.EXAM_SOURCE_URL;
    try {
      const r = await call('POST', '/trigger');
      assert.strictEqual(r.body.data.status, 'NO_UPDATE', JSON.stringify(r.body.data));
      assert.strictEqual(r.body.data.sourceUrl, 'builtin:mock-remote');
    } finally {
      process.env.EXAM_SOURCE_URL = saved;
    }
  });

  let study4ExamId;
  test('upload HTML study4 (details + result) -> đề nháp 200 câu, 42 nhóm', async () => {
    const r = await upload([detailsFile, resultFile]);
    assert.strictEqual(r.status, 200, JSON.stringify(r.body).slice(0, 500));
    assert.strictEqual(r.body.data.status, 'DOWNLOADED');
    assert.deepStrictEqual(r.body.data.parserWarnings, []);
    study4ExamId = r.body.data.results[0].examId;

    const [[exam]] = await pool.query('SELECT total_questions, is_published, duration_minutes FROM exams WHERE id = ?', [study4ExamId]);
    assert.strictEqual(exam.total_questions, 200);
    assert.strictEqual(exam.is_published, 0);
    assert.strictEqual(exam.duration_minutes, 120);

    const [[{ group_count: groupCount }]] = await pool.query(
      `SELECT COUNT(DISTINCT q.group_id) group_count FROM exam_questions eq JOIN questions q ON q.id = eq.question_id
       WHERE eq.exam_id = ?`,
      [study4ExamId]
    );
    assert.strictEqual(groupCount, 42);

    const [[p2opts]] = await pool.query(
      `SELECT COUNT(*) n FROM question_options o JOIN questions q ON q.id = o.question_id
       JOIN exam_questions eq ON eq.question_id = q.id WHERE eq.exam_id = ? AND q.question_number = 7`,
      [study4ExamId]
    );
    assert.strictEqual(p2opts.n, 3);

    const [logs] = await pool.query('SELECT source_name, trigger_type FROM exam_sync_logs ORDER BY id DESC LIMIT 1');
    assert.deepStrictEqual({ ...logs[0] }, { source_name: 'study4.com', trigger_type: 'upload' });
  });

  test('xem trước đề study4: Part 6 có đoạn văn + bản dịch, câu 101 có lời giải', async () => {
    const r = await call('GET', `/exams/${study4ExamId}`);
    const q131 = r.body.data.questions.find((x) => x.question_number === 131);
    assert.ok(q131.group.passage_html.includes('--(131)--'));
    assert.ok(q131.group.translation_vi.length > 100);
    const q101 = r.body.data.questions.find((x) => x.question_number === 101);
    assert.strictEqual(q101.correct_answer, 'A');
    assert.ok(q101.explanation_vi.includes('Giải thích:'));
  });

  test('upload lại cùng đề -> NO_UPDATE', async () => {
    const r = await upload([detailsFile]);
    assert.strictEqual(r.body.data.status, 'NO_UPDATE');
  });

  test('upload thiếu details -> 400; sai loại file -> 400; HTML lạ -> 400', async () => {
    assert.strictEqual((await upload([resultFile])).status, 400);
    assert.strictEqual((await upload([['details', 'a.pdf', 'x', 'application/pdf']])).status, 400);
    const junk = await upload([['details', 'a.html', '<html><body>hi</body></html>']]);
    assert.strictEqual(junk.status, 400);
    assert.ok(junk.body.message.includes('study4'));
    assert.strictEqual((await upload([['other', 'a.html', '<p>x</p>']])).status, 400);
  });

  test('Learner không được upload (403)', async () => {
    assert.strictEqual((await upload([detailsFile], learnerToken)).status, 403);
  });

  let failed = 0;
  console.log('🧪 [Test Suite] Đồng bộ đề thi – tích hợp API + CSDL local');
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`  ✅ ${name}`);
    } catch (err) {
      failed += 1;
      console.error(`  ❌ ${name}\n     ${err.message}`);
    }
  }

  await cleanup();
  server.close();
  await pool.end();
  console.log(`\n${tests.length - failed}/${tests.length} test đạt`);
  process.exit(failed > 0 ? 1 : 0);
};

run().catch(async (err) => {
  console.error('💥', err);
  process.exit(1);
});
