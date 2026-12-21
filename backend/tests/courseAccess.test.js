/**
 * Phân quyền giảng dạy theo khóa học + chống trùng từ vựng – chạy với MySQL THẬT nhưng là DB tạm cục bộ.
 *
 *   DB_HOST=127.0.0.1 DB_PORT=3306 DB_USER=root DB_PASSWORD=123456 DB_NAME=course_access_test DB_SSL=false \
 *     npm run test:course-access
 *
 * Test tự tạo lại toàn bộ DB_NAME (DROP + CREATE) nên từ chối chạy nếu DB không ở máy này
 * hoặc tên DB không chứa "test".
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret';
require('dotenv').config({ quiet: true });

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);
if (!LOCAL_HOSTS.has(process.env.DB_HOST) || !/test/i.test(process.env.DB_NAME || '')) {
  console.error(
    `⛔ Từ chối chạy: cần DB cục bộ có tên chứa "test" (đang là ${process.env.DB_HOST}/${process.env.DB_NAME}). Test sẽ xóa và tạo lại DB này.`
  );
  process.exit(1);
}

const INIT_DIR = path.resolve(__dirname, '../../database/init');
const SCHEMA_FILES = ['01-init.sql', '02-courses-lessons.sql', '03-vocab-exercises.sql'];

const resetDatabase = async () => {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    multipleStatements: true
  });
  const db = process.env.DB_NAME.replace(/[^a-zA-Z0-9_]/g, '');
  await conn.query(`DROP DATABASE IF EXISTS \`${db}\`; CREATE DATABASE \`${db}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; USE \`${db}\`;`);
  for (const file of SCHEMA_FILES) {
    await conn.query(fs.readFileSync(path.join(INIT_DIR, file), 'utf-8'));
  }
  // Cột do 07-profile-update.sql / 11-google-login.sql thêm (2 file dùng DELIMITER nên không chạy qua mysql2)
  await conn.query(`ALTER TABLE users
    ADD COLUMN full_name VARCHAR(120) NULL AFTER username,
    ADD COLUMN phone VARCHAR(20) NULL AFTER email,
    ADD COLUMN google_id VARCHAR(64) NULL AFTER email`);
  await conn.end();
};

let pool;
let base;
let server;
const tokens = {};
const ids = {};

const call = async (method, url, who, body) => {
  const headers = {};
  if (who) headers.Authorization = `Bearer ${tokens[who]}`;
  let payload;
  if (body instanceof FormData) payload = body;
  else if (body) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${base}${url}`, { method, headers, body: payload });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, body: json };
};

const csvForm = (rows, fields = {}) => {
  const form = new FormData();
  const csv = ['word,meaning_vi', ...rows.map(([w, m]) => `${w},${m}`)].join('\n');
  form.append('file', new Blob([csv], { type: 'text/csv' }), 'words.csv');
  Object.entries(fields).forEach(([k, v]) => form.append(k, String(v)));
  return form;
};

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

// ---------------------------------------------------------------- khóa học
test('Giáo viên tạo khóa học -> tự động phụ trách, giáo viên khác không sửa/xóa được', async () => {
  const created = await call('POST', '/courses', 'teacherA', { title: 'Khóa của A', level: 'A1' });
  assert.strictEqual(created.status, 201, JSON.stringify(created.body));
  ids.courseA = created.body.data.id;

  const [[row]] = await pool.query('SELECT role FROM course_teachers WHERE course_id = ? AND teacher_id = ?', [ids.courseA, ids.teacherA]);
  assert.strictEqual(row.role, 'owner');

  const byB = await call('PUT', `/courses/${ids.courseA}`, 'teacherB', { title: 'B sửa' });
  assert.strictEqual(byB.status, 403);
  assert.match(byB.body.message, /không phụ trách/);
  assert.strictEqual((await call('DELETE', `/courses/${ids.courseA}`, 'teacherB')).status, 403);

  assert.strictEqual((await call('PUT', `/courses/${ids.courseA}`, 'teacherA', { title: 'A sửa' })).status, 200);
  assert.strictEqual((await call('PUT', `/courses/${ids.courseA}`, 'admin', { title: 'Admin sửa' })).status, 200);
});

test('Khóa học cũ chưa có người phụ trách: chỉ Admin sửa được', async () => {
  const [res] = await pool.query("INSERT INTO courses (title, level) VALUES ('Khóa cũ', 'A2')");
  ids.legacyCourse = res.insertId;
  assert.strictEqual((await call('PUT', `/courses/${ids.legacyCourse}`, 'teacherA', { title: 'x' })).status, 403);
  assert.strictEqual((await call('PUT', `/courses/${ids.legacyCourse}`, 'admin', { title: 'Khóa cũ (Admin)' })).status, 200);
});

test('Danh sách khóa học trả về giáo viên phụ trách + can_manage; lọc "mine"', async () => {
  const list = await call('GET', '/courses?includeUnpublished=true&limit=50', 'teacherB');
  const a = list.body.data.find((c) => c.id === ids.courseA);
  assert.strictEqual(a.can_manage, false);
  assert.deepStrictEqual(a.teachers.map((t) => t.id), [ids.teacherA]);

  const mineA = await call('GET', '/courses?includeUnpublished=true&mine=true', 'teacherA');
  assert.deepStrictEqual(mineA.body.data.map((c) => c.id), [ids.courseA]);
  assert.strictEqual(mineA.body.data[0].can_manage, true);

  // Tìm kiếm theo từ khóa (trước đây lỗi "title is ambiguous")
  const search = await call('GET', '/courses?keyword=Admin', null);
  assert.strictEqual(search.status, 200, JSON.stringify(search.body));
});

test('Admin phân công / bỏ phân công giáo viên', async () => {
  assert.strictEqual((await call('POST', `/courses/${ids.courseA}/teachers`, 'teacherA', { teacherId: ids.teacherB })).status, 403);
  assert.strictEqual((await call('POST', `/courses/${ids.courseA}/teachers`, 'admin', { teacherId: ids.learner })).status, 400);
  assert.strictEqual((await call('POST', `/courses/${ids.courseA}/teachers`, 'admin', { teacherId: 99999 })).status, 404);

  const assigned = await call('POST', `/courses/${ids.courseA}/teachers`, 'admin', { teacherId: ids.teacherB });
  assert.strictEqual(assigned.status, 201, JSON.stringify(assigned.body));
  assert.strictEqual(assigned.body.data.teachers.length, 2);
  assert.strictEqual((await call('POST', `/courses/${ids.courseA}/teachers`, 'admin', { teacherId: ids.teacherB })).status, 409);

  assert.strictEqual((await call('PUT', `/courses/${ids.courseA}`, 'teacherB', { title: 'B được phân công' })).status, 200);

  assert.strictEqual((await call('DELETE', `/courses/${ids.courseA}/teachers/${ids.teacherB}`, 'admin')).status, 200);
  assert.strictEqual((await call('PUT', `/courses/${ids.courseA}`, 'teacherB', { title: 'hết quyền' })).status, 403);
  assert.strictEqual((await call('DELETE', `/courses/${ids.courseA}/teachers/${ids.teacherB}`, 'admin')).status, 404);
});

test('Xóa nhiều khóa học: có 1 khóa không thuộc quyền -> từ chối cả lô', async () => {
  const own = await call('POST', '/courses', 'teacherB', { title: 'Khóa của B' });
  ids.courseB = own.body.data.id;
  const res = await call('POST', '/courses/bulk-delete', 'teacherB', { ids: [ids.courseB, ids.courseA] });
  assert.strictEqual(res.status, 403);
  const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM courses WHERE id IN (?)', [[ids.courseA, ids.courseB]]);
  assert.strictEqual(n, 2);
});

// ---------------------------------------------------------------- bài giảng
test('Bài giảng theo quyền khóa học; chủ đề phải cùng khóa', async () => {
  const [t] = await pool.query("INSERT INTO course_topics (course_id, title) VALUES (?, 'Chủ đề B')", [ids.courseB]);
  ids.topicB = t.insertId;

  assert.strictEqual((await call('POST', '/lessons', 'teacherB', { courseId: ids.courseA, title: 'x' })).status, 403);

  const ok = await call('POST', '/lessons', 'teacherA', { courseId: ids.courseA, title: 'Bài 1' });
  assert.strictEqual(ok.status, 201, JSON.stringify(ok.body));
  ids.lessonA = ok.body.data.id;

  const wrongTopic = await call('POST', '/lessons', 'teacherA', { courseId: ids.courseA, title: 'x', topicId: ids.topicB });
  assert.strictEqual(wrongTopic.status, 400);

  assert.strictEqual((await call('PUT', `/lessons/${ids.lessonA}`, 'teacherB', { title: 'B sửa' })).status, 403);
  assert.strictEqual((await call('DELETE', `/lessons/${ids.lessonA}`, 'teacherB')).status, 403);
  assert.strictEqual((await call('POST', '/lessons/bulk-delete', 'teacherB', { ids: [ids.lessonA] })).status, 403);
  assert.strictEqual((await call('PUT', `/lessons/${ids.lessonA}`, 'teacherA', { title: 'A sửa' })).status, 200);
});

// ---------------------------------------------------------------- từ vựng
test('Import từ vựng: không import vào khóa của người khác', async () => {
  const res = await call('POST', '/vocabularies/import-excel', 'teacherB', csvForm([['apple', 'táo']], { courseId: ids.courseA }));
  assert.strictEqual(res.status, 403);
});

test('Import lặp lại: GV A import rồi GV B import cùng file vào kho chung -> không thêm bản trùng', async () => {
  const rows = [['apple', 'quả táo'], ['Banana', 'chuối'], ['take  off', 'cất cánh'], ['APPLE', 'táo (lặp trong file)']];
  const first = await call('POST', '/vocabularies/import-excel', 'teacherA', csvForm(rows));
  assert.strictEqual(first.status, 200, JSON.stringify(first.body));
  assert.strictEqual(first.body.data.importedCount, 3);
  assert.strictEqual(first.body.data.duplicatesInFileCount, 1);

  const second = await call('POST', '/vocabularies/import-excel', 'teacherB', csvForm([...rows, ['cherry', 'anh đào']]));
  assert.strictEqual(second.status, 200);
  assert.strictEqual(second.body.data.importedCount, 1);
  assert.strictEqual(second.body.data.skippedExistingCount, 3);
  assert.match(second.body.message, /bỏ qua 4 từ trùng/);

  const [[{ n }]] = await pool.query("SELECT COUNT(*) AS n FROM vocabularies WHERE course_id IS NULL AND word = 'apple'");
  assert.strictEqual(n, 1);
  const [[takeOff]] = await pool.query("SELECT word FROM vocabularies WHERE word LIKE 'take%'");
  assert.strictEqual(takeOff.word, 'take off');
});

test('Cùng một từ được phép ở khóa khác (phạm vi khác)', async () => {
  const res = await call('POST', '/vocabularies/import-excel', 'teacherA', csvForm([['apple', 'táo']], { courseId: ids.courseA }));
  assert.strictEqual(res.body.data.importedCount, 1);
});

test('Import đồng thời cùng file -> vẫn chỉ 1 bản (khóa GET_LOCK)', async () => {
  const rows = [['zebra', 'ngựa vằn'], ['yacht', 'du thuyền']];
  const [r1, r2] = await Promise.all([
    call('POST', '/vocabularies/import-excel', 'teacherA', csvForm(rows)),
    call('POST', '/vocabularies/import-excel', 'teacherB', csvForm(rows))
  ]);
  assert.strictEqual(r1.body.data.importedCount + r2.body.data.importedCount, 2);
  const [[{ n }]] = await pool.query("SELECT COUNT(*) AS n FROM vocabularies WHERE word IN ('zebra','yacht')");
  assert.strictEqual(n, 2);
});

test('Thêm / đổi tên trùng -> 409', async () => {
  const dup = await call('POST', '/vocabularies', 'teacherA', { word: '  BANANA ', meaningVi: 'chuối' });
  assert.strictEqual(dup.status, 409);
  assert.match(dup.body.message, /đã có trong kho từ vựng chung/);

  const created = await call('POST', '/vocabularies', 'teacherA', { word: 'grape', meaningVi: 'nho' });
  assert.strictEqual(created.status, 201, JSON.stringify(created.body));
  ids.grape = created.body.data.id;
  assert.strictEqual(created.body.data.created_by, ids.teacherA);

  const rename = await call('PUT', `/vocabularies/${ids.grape}`, 'teacherA', { word: 'Cherry' });
  assert.strictEqual(rename.status, 409);
  assert.strictEqual((await call('PUT', `/vocabularies/${ids.grape}`, 'teacherA', { word: 'Grape', meaningVi: 'quả nho' })).status, 200);
});

test('Sửa / xóa từ vựng theo quyền', async () => {
  // Từ kho chung do A thêm: B không sửa/xóa được
  assert.strictEqual((await call('PUT', `/vocabularies/${ids.grape}`, 'teacherB', { meaningVi: 'B sửa' })).status, 403);
  assert.strictEqual((await call('DELETE', `/vocabularies/${ids.grape}`, 'teacherB')).status, 403);
  assert.strictEqual((await call('POST', '/vocabularies/bulk-delete', 'teacherB', { ids: [ids.grape] })).status, 403);

  // Từ cũ không rõ người thêm: chỉ Admin
  const [legacy] = await pool.query("INSERT INTO vocabularies (word, meaning_vi) VALUES ('legacy', 'cũ')");
  assert.strictEqual((await call('PUT', `/vocabularies/${legacy.insertId}`, 'teacherA', { meaningVi: 'x' })).status, 403);
  assert.strictEqual((await call('PUT', `/vocabularies/${legacy.insertId}`, 'admin', { meaningVi: 'di sản' })).status, 200);

  // Không chuyển từ sang khóa mình không phụ trách
  assert.strictEqual((await call('PUT', `/vocabularies/${ids.grape}`, 'teacherA', { courseId: ids.courseB })).status, 403);

  // can_manage trên danh sách
  const list = await call('GET', '/vocabularies?limit=100', 'teacherB');
  const flags = Object.fromEntries(list.body.data.items.map((v) => [v.word, v.can_manage]));
  assert.strictEqual(flags.Grape, false);
  assert.strictEqual(flags.cherry, true);
  assert.strictEqual(flags.legacy, false);

  const mine = await call('GET', '/vocabularies?limit=100&mine=true', 'teacherB');
  assert.ok(mine.body.data.items.every((v) => v.can_manage));

  assert.strictEqual((await call('DELETE', `/vocabularies/${ids.grape}`, 'teacherA')).status, 200);
});

// ---------------------------------------------------------------- tài khoản
test('Chi tiết tài khoản: khóa đang học / khóa phụ trách', async () => {
  await pool.query('INSERT INTO enrollments (user_id, course_id, progress_percentage) VALUES (?, ?, 40)', [ids.learner, ids.courseA]);

  const learner = await call('GET', `/admin/users/${ids.learner}`, 'admin');
  assert.strictEqual(learner.status, 200, JSON.stringify(learner.body));
  assert.deepStrictEqual(learner.body.data.enrolledCourses.map((c) => [c.id, c.progress_percentage]), [[ids.courseA, 40]]);
  assert.deepStrictEqual(learner.body.data.teachingCourses, []);

  const teacher = await call('GET', `/admin/users/${ids.teacherA}`, 'admin');
  const teaching = teacher.body.data.teachingCourses;
  assert.deepStrictEqual(teaching.map((c) => [c.id, c.assignment, c.total_learners]), [[ids.courseA, 'owner', 1]]);

  const list = await call('GET', '/admin/users?limit=50', 'admin');
  const byId = Object.fromEntries(list.body.data.users.map((u) => [u.id, u]));
  assert.strictEqual(byId[ids.learner].enrolled_count, 1);
  assert.strictEqual(byId[ids.teacherA].teaching_count, 1);
});

// ---------------------------------------------------------------- chạy
(async () => {
  await resetDatabase();
  const { run: migrate } = require('../src/scripts/migrateCourseTeachers');
  ({ pool } = require('../src/config/db'));
  await migrate();
  await migrate(); // chạy lại không lỗi

  const insertUser = async (username, role) => {
    const [r] = await pool.query(
      "INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, 'x', ?)",
      [username, `${username}@test.local`, role]
    );
    ids[username] = r.insertId;
    tokens[username] = jwt.sign({ userId: r.insertId, email: `${username}@test.local`, role }, process.env.JWT_SECRET);
  };
  await insertUser('admin', 'Admin');
  await insertUser('teacherA', 'Teacher');
  await insertUser('teacherB', 'Teacher');
  await insertUser('learner', 'Learner');

  const app = require('../src/app');
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;

  let failed = 0;
  for (const { name, fn } of tests) {
    try {
      await fn();
      console.log(`✅ ${name}`);
    } catch (err) {
      failed++;
      console.error(`❌ ${name}\n   ${err.stack}`);
    }
  }
  console.log(`\n${tests.length - failed}/${tests.length} test đạt`);
  server.close();
  await pool.end();
  process.exit(failed ? 1 : 0);
})().catch(async (err) => {
  console.error(err);
  process.exit(1);
});
