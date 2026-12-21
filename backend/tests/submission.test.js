const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
// Token trong test là token tự ký cho id giả: bỏ tra cứu DB, giữ vai trò trong token
require('../src/middlewares/authMiddleware').setAccountLookup(async () => ({ is_active: 1 }));
const { pool } = require('../src/config/db');
const seedExercises = require('../src/utils/seedExercises');

const request = (server, options, body = null, headers = {}) => {
  return new Promise((resolve, reject) => {
    const reqHeaders = { ...headers, ...options.headers };
    const req = http.request({ ...options, headers: reqHeaders }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const json = data ? JSON.parse(data) : {};
          resolve({ status: res.statusCode, body: json, headers: res.headers });
        } catch {
          resolve({ status: res.statusCode, rawBody: data });
        }
      });
    });

    req.on('error', reject);

    if (body) {
      if (Buffer.isBuffer(body) || typeof body === 'string') {
        req.write(body);
      } else {
        req.write(JSON.stringify(body));
      }
    }
    req.end();
  });
};

const createMultipartPayload = (fields = {}, files = {}) => {
  const boundary = '----NodeFormBoundary' + Math.random().toString(36).substring(2);
  const chunks = [];

  for (const [key, value] of Object.entries(fields)) {
    chunks.push(
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`)
    );
  }

  for (const [key, file] of Object.entries(files)) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${key}"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`
      )
    );
    chunks.push(file.content);
    chunks.push(Buffer.from('\r\n'));
  }

  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  const body = Buffer.concat(chunks);
  return {
    body,
    contentType: `multipart/form-data; boundary=${boundary}`
  };
};

const runTests = async () => {
  console.log('🧪 [Test Suite] Bắt đầu kiểm thử Phân hệ 8.0 (Quản lý bài nộp Writing & Speaking - WBS 8.2 -> 8.7)...');

  // Đảm bảo có bài tập mẫu
  await seedExercises();

  const testPort = 5007;
  const server = app.listen(testPort);

  // Chuẩn bị 2 tài khoản học viên và 1 giáo viên
  const [learner1Rows] = await pool.execute("SELECT id FROM users WHERE email = 'learner_sub1@example.com'");
  let learner1Id;
  if (learner1Rows.length > 0) {
    learner1Id = learner1Rows[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('learner_sub1', 'learner_sub1@example.com', 'dummy_hash', 'Learner')"
    );
    learner1Id = inserted.insertId;
  }

  const [learner2Rows] = await pool.execute("SELECT id FROM users WHERE email = 'learner_sub2@example.com'");
  let learner2Id;
  if (learner2Rows.length > 0) {
    learner2Id = learner2Rows[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('learner_sub2', 'learner_sub2@example.com', 'dummy_hash', 'Learner')"
    );
    learner2Id = inserted.insertId;
  }

  const [teacherRows] = await pool.execute("SELECT id FROM users WHERE email = 'teacher_sub@example.com'");
  let teacherId;
  if (teacherRows.length > 0) {
    teacherId = teacherRows[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('teacher_sub', 'teacher_sub@example.com', 'dummy_hash', 'Teacher')"
    );
    teacherId = inserted.insertId;
  }

  const jwtSecret = process.env.JWT_SECRET || 'secret';
  const tokenLearner1 = jwt.sign({ userId: learner1Id, role: 'Learner', email: 'learner_sub1@example.com' }, jwtSecret);
  const tokenLearner2 = jwt.sign({ userId: learner2Id, role: 'Learner', email: 'learner_sub2@example.com' }, jwtSecret);
  const tokenTeacher = jwt.sign({ userId: teacherId, role: 'Teacher', email: 'teacher_sub@example.com' }, jwtSecret);

  // Lấy 1 bài tập Writing và 1 bài tập Speaking mẫu
  const [writingExRows] = await pool.query("SELECT id FROM exercises WHERE skill_type = 'Writing' LIMIT 1");
  const writingExId = writingExRows[0].id;

  const [speakingExRows] = await pool.query("SELECT id FROM exercises WHERE skill_type = 'Speaking' LIMIT 1");
  const speakingExId = speakingExRows[0].id;

  let writingSubId;
  let speakingSubId;

  try {
    // -------------------------------------------------------------
    // Nhóm 1: Kiểm thử Xác thực & Validation (400, 401, 404)
    // -------------------------------------------------------------
    console.log('\n--- 1. Kiểm thử Xác thực & Validation ---');

    // 1.1 Không có Token (401)
    const resNoAuth = await request(server, {
      method: 'GET',
      path: '/api/submissions',
      port: testPort
    });
    assert.strictEqual(resNoAuth.status, 401);
    console.log('✅ PASS: Chặn truy cập danh sách bài nộp khi chưa đăng nhập (401 Unauthorized)');

    // 1.2 Thiếu writingContent (400)
    const resNoContent = await request(
      server,
      {
        method: 'POST',
        path: '/api/submissions/writing',
        port: testPort,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenLearner1}`
        }
      },
      { exerciseId: writingExId, writingContent: '   ' }
    );
    assert.strictEqual(resNoContent.status, 400);
    console.log('✅ PASS: Bắt lỗi khi nội dung bài viết để trống (400 Bad Request)');

    // 1.3 Thiếu file âm thanh khi nộp Speaking (400)
    const resNoAudio = await request(
      server,
      {
        method: 'POST',
        path: '/api/submissions/speaking',
        port: testPort,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenLearner1}`
        }
      },
      { exerciseId: speakingExId }
    );
    assert.strictEqual(resNoAudio.status, 400);
    console.log('✅ PASS: Bắt lỗi khi nộp bài Speaking thiếu file âm thanh (400 Bad Request)');

    // 1.4 Exercise ID không tồn tại (404)
    const resNotFoundEx = await request(
      server,
      {
        method: 'POST',
        path: '/api/submissions/writing',
        port: testPort,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenLearner1}`
        }
      },
      { exerciseId: 999999, writingContent: 'This is an essay with valid content.' }
    );
    assert.strictEqual(resNotFoundEx.status, 404);
    console.log('✅ PASS: Trả về 404 khi nộp bài vào bài tập không tồn tại (404 Not Found)');

    // -------------------------------------------------------------
    // Nhóm 2: Nộp bài Writing & Tự động tính số lượng từ (WBS 8.3)
    // -------------------------------------------------------------
    console.log('\n--- 2. Kiểm thử Nộp bài viết Writing (WBS 8.3) ---');

    const sampleEssay =
      'The rapid development of online learning has transformed modern education dramatically. ' +
      'Firstly, virtual platforms allow students from remote locations to access world-class lectures without geographical barriers. ' +
      'Secondly, personalized learning pace improves knowledge retention significantly compared to conventional classrooms. ' +
      'However, excessive screen time can impair social interaction skills among younger demographics. ' +
      'In conclusion, combining traditional instruction with modern technology delivers the optimum pedagogical outcome.';

    // Đếm chính xác số từ của sampleEssay
    const expectedWordCount = sampleEssay.trim().match(/\S+/g).length;

    const resWriting = await request(
      server,
      {
        method: 'POST',
        path: '/api/submissions/writing',
        port: testPort,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenLearner1}`
        }
      },
      { exerciseId: writingExId, writingContent: sampleEssay }
    );

    assert.strictEqual(resWriting.status, 201);
    assert.strictEqual(resWriting.body.success, true);
    assert.strictEqual(resWriting.body.data.word_count, expectedWordCount);
    assert.strictEqual(resWriting.body.data.submission_type, 'writing');
    assert.strictEqual(resWriting.body.data.status, 'submitted');
    writingSubId = resWriting.body.data.id;
    console.log(`✅ PASS: Nộp bài Writing thành công! Word count tự động: ${expectedWordCount} từ (201 Created)`);

    // -------------------------------------------------------------
    // Nhóm 3: Nộp bài thu âm Speaking kèm ghi nhận thời lượng (WBS 8.4)
    // -------------------------------------------------------------
    console.log('\n--- 3. Kiểm thử Nộp bài thu âm Speaking (WBS 8.4) ---');

    const fakeAudioContent = Buffer.from('RIFF....WAVEfmt ....data....fake audio bytes');
    const multipart = createMultipartPayload(
      {
        exerciseId: String(speakingExId),
        audioDurationSeconds: '75'
      },
      {
        audio: {
          filename: 'speaking_test.webm',
          contentType: 'audio/webm',
          content: fakeAudioContent
        }
      }
    );

    const resSpeaking = await request(
      server,
      {
        method: 'POST',
        path: '/api/submissions/speaking',
        port: testPort,
        headers: {
          'Content-Type': multipart.contentType,
          Authorization: `Bearer ${tokenLearner1}`
        }
      },
      multipart.body
    );

    assert.strictEqual(resSpeaking.status, 201);
    assert.strictEqual(resSpeaking.body.success, true);
    assert.strictEqual(resSpeaking.body.data.submission_type, 'speaking');
    assert.strictEqual(resSpeaking.body.data.audio_duration_seconds, 75);
    assert.ok(resSpeaking.body.data.speaking_audio_url.includes('/uploads/speaking-submissions/'));
    speakingSubId = resSpeaking.body.data.id;
    console.log('✅ PASS: Nộp bài Speaking thành công với file âm thanh & thời lượng 75s (201 Created)');

    // -------------------------------------------------------------
    // Nhóm 4: Xem danh sách & Phân quyền bảo mật bài nộp (WBS 8.2)
    // -------------------------------------------------------------
    console.log('\n--- 4. Kiểm thử Danh sách & Phân quyền bảo mật bài nộp ---');

    // 4.1 Học viên 1 xem danh sách của mình (thấy 2 bài vừa nộp)
    const resLearnerList = await request(server, {
      method: 'GET',
      path: '/api/submissions',
      port: testPort,
      headers: { Authorization: `Bearer ${tokenLearner1}` }
    });
    assert.strictEqual(resLearnerList.status, 200);
    assert.ok(resLearnerList.body.data.length >= 2);
    console.log(`✅ PASS: Học viên xem danh sách bài nộp của mình (${resLearnerList.body.data.length} bài nộp)`);

    // 4.2 Học viên 2 xem danh sách (không thấy bài của Học viên 1)
    const resLearner2List = await request(server, {
      method: 'GET',
      path: '/api/submissions',
      port: testPort,
      headers: { Authorization: `Bearer ${tokenLearner2}` }
    });
    assert.strictEqual(resLearner2List.status, 200);
    assert.strictEqual(resLearner2List.body.data.length, 0);
    console.log('✅ PASS: Học viên 2 không thấy bài nộp của Học viên 1 (Phân quyền bảo mật đúng)');

    // 4.3 Giáo viên xem danh sách (thấy toàn bộ bài nộp của các học viên)
    const resTeacherList = await request(server, {
      method: 'GET',
      path: '/api/submissions?submissionType=writing',
      port: testPort,
      headers: { Authorization: `Bearer ${tokenTeacher}` }
    });
    assert.strictEqual(resTeacherList.status, 200);
    assert.ok(resTeacherList.body.data.some((s) => s.id === writingSubId));
    console.log('✅ PASS: Giáo viên xem được toàn bộ bài nộp kèm lọc kỹ năng Writing');

    // 4.4 Học viên 2 cố xem chi tiết bài của Học viên 1 (403 Forbidden)
    const resLearner2Detail = await request(server, {
      method: 'GET',
      path: `/api/submissions/${writingSubId}`,
      port: testPort,
      headers: { Authorization: `Bearer ${tokenLearner2}` }
    });
    assert.strictEqual(resLearner2Detail.status, 403);
    console.log('✅ PASS: Chặn học viên khác xem bài nộp không thuộc sở hữu (403 Forbidden)');

    // -------------------------------------------------------------
    // Nhóm 5: Chỉnh sửa bài nộp (WBS 8.5)
    // -------------------------------------------------------------
    console.log('\n--- 5. Kiểm thử Chỉnh sửa bài nộp khi chưa chấm ---');

    const updatedEssay = 'An updated and revised essay focusing on modern technological education. Word count recalculation.';
    const newWordCount = updatedEssay.trim().match(/\S+/g).length;

    const resUpdate = await request(
      server,
      {
        method: 'PUT',
        path: `/api/submissions/${writingSubId}`,
        port: testPort,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenLearner1}`
        }
      },
      { writingContent: updatedEssay }
    );

    assert.strictEqual(resUpdate.status, 200);
    assert.strictEqual(resUpdate.body.data.writing_content, updatedEssay);
    assert.strictEqual(resUpdate.body.data.word_count, newWordCount);
    console.log(`✅ PASS: Học viên sửa bài viết thành công! Word count mới: ${newWordCount} từ (200 OK)`);

    // -------------------------------------------------------------
    // Nhóm 6: Giảng viên chấm điểm & Chặn sửa/xóa bài đã chấm (WBS 8.7)
    // -------------------------------------------------------------
    console.log('\n--- 6. Kiểm thử Giảng viên chấm điểm & Khóa sửa/xóa ---');

    // 6.1 Học viên cố tự chấm điểm bài mình (403)
    const resLearnerGrade = await request(
      server,
      {
        method: 'POST',
        path: `/api/submissions/${writingSubId}/grade`,
        port: testPort,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenLearner1}`
        }
      },
      { score: 90, feedback: 'Self graded' }
    );
    assert.strictEqual(resLearnerGrade.status, 403);
    console.log('✅ PASS: Chặn học viên tự ý chấm điểm bài nộp (403 Forbidden)');

    // 6.2 Giáo viên chấm điểm (200 OK)
    const resTeacherGrade = await request(
      server,
      {
        method: 'POST',
        path: `/api/submissions/${writingSubId}/grade`,
        port: testPort,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenTeacher}`
        }
      },
      {
        score: 88.5,
        feedback: 'Bài viết có bố cục mạch lạc, vốn từ vựng phong phú, sử dụng từ nối linh hoạt.'
      }
    );
    assert.strictEqual(resTeacherGrade.status, 200);
    assert.strictEqual(resTeacherGrade.body.data.status, 'graded');
    assert.strictEqual(Number(resTeacherGrade.body.data.score), 88.5);
    console.log('✅ PASS: Giảng viên chấm điểm bài nộp thành công! (88.5 điểm, status: graded)');

    // 6.3 Học viên cố sửa bài sau khi đã được chấm điểm (400 Bad Request)
    const resUpdateGraded = await request(
      server,
      {
        method: 'PUT',
        path: `/api/submissions/${writingSubId}`,
        port: testPort,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenLearner1}`
        }
      },
      { writingContent: 'Attempting to edit already graded paper.' }
    );
    assert.strictEqual(resUpdateGraded.status, 400);
    console.log('✅ PASS: Chặn sửa bài nộp sau khi đã được giảng viên chấm điểm (400 Bad Request)');

    // 6.4 Học viên cố xóa bài sau khi đã được chấm điểm (400 Bad Request)
    const resDeleteGraded = await request(server, {
      method: 'DELETE',
      path: `/api/submissions/${writingSubId}`,
      port: testPort,
      headers: { Authorization: `Bearer ${tokenLearner1}` }
    });
    assert.strictEqual(resDeleteGraded.status, 400);
    console.log('✅ PASS: Chặn học viên xóa bài nộp sau khi đã được chấm điểm (400 Bad Request)');

    // -------------------------------------------------------------
    // Nhóm 7: Xóa bài nộp chưa chấm & File âm thanh (WBS 8.6)
    // -------------------------------------------------------------
    console.log('\n--- 7. Kiểm thử Xóa bài nộp & Dọn dẹp file âm thanh ---');

    const resDeleteSpeaking = await request(server, {
      method: 'DELETE',
      path: `/api/submissions/${speakingSubId}`,
      port: testPort,
      headers: { Authorization: `Bearer ${tokenLearner1}` }
    });
    assert.strictEqual(resDeleteSpeaking.status, 200);
    console.log('✅ PASS: Xóa bài nộp Speaking chưa chấm thành công (200 OK)');

    // Kiểm tra xem bài nộp đã bị xóa khỏi CSDL chưa
    const resGetDeleted = await request(server, {
      method: 'GET',
      path: `/api/submissions/${speakingSubId}`,
      port: testPort,
      headers: { Authorization: `Bearer ${tokenLearner1}` }
    });
    assert.strictEqual(resGetDeleted.status, 404);
    console.log('✅ PASS: Trả về 404 Not Found khi truy vấn bài nộp đã bị xóa');

    console.log('\n🎉 [Kết Quả] TẤT CẢ CÁC BÀI TEST PHÂN HỆ 8.0 ĐỀU ĐẠT 100%!\n');
  } finally {
    server.close();
  }
};

if (require.main === module) {
  runTests()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('❌ Test thất bại:', err);
      process.exit(1);
    });
}

module.exports = runTests;
