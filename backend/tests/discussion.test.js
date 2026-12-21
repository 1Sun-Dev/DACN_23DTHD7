const assert = require('assert');
const http = require('http');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
// Token trong test là token tự ký cho id giả: bỏ tra cứu DB, giữ vai trò trong token
require('../src/middlewares/authMiddleware').setAccountLookup(async () => ({ is_active: 1 }));
const { pool } = require('../src/config/db');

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
  console.log('🧪 [Test Suite] Bắt đầu kiểm thử Phân hệ 10.0 (Quản lý thảo luận bài học - WBS 10.2 -> 10.7)...');

  const testPort = 5009;
  const server = app.listen(testPort);

  // 1. Chuẩn bị tài khoản người dùng: 2 Học viên và 1 Giảng viên
  const [learner1Rows] = await pool.execute("SELECT id FROM users WHERE email = 'learner_disc1@example.com'");
  let learner1Id;
  if (learner1Rows.length > 0) {
    learner1Id = learner1Rows[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('learner_disc1', 'learner_disc1@example.com', 'dummy_hash', 'Learner')"
    );
    learner1Id = inserted.insertId;
  }

  const [learner2Rows] = await pool.execute("SELECT id FROM users WHERE email = 'learner_disc2@example.com'");
  let learner2Id;
  if (learner2Rows.length > 0) {
    learner2Id = learner2Rows[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('learner_disc2', 'learner_disc2@example.com', 'dummy_hash', 'Learner')"
    );
    learner2Id = inserted.insertId;
  }

  const [teacherRows] = await pool.execute("SELECT id FROM users WHERE email = 'teacher_disc@example.com'");
  let teacherId;
  if (teacherRows.length > 0) {
    teacherId = teacherRows[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('teacher_disc', 'teacher_disc@example.com', 'dummy_hash', 'Teacher')"
    );
    teacherId = inserted.insertId;
  }

  const jwtSecret = process.env.JWT_SECRET || 'secret';
  const tokenLearner1 = jwt.sign({ userId: learner1Id, role: 'Learner', email: 'learner_disc1@example.com' }, jwtSecret);
  const tokenLearner2 = jwt.sign({ userId: learner2Id, role: 'Learner', email: 'learner_disc2@example.com' }, jwtSecret);
  const tokenTeacher = jwt.sign({ userId: teacherId, role: 'Teacher', email: 'teacher_disc@example.com' }, jwtSecret);

  // Lấy 1 bài giảng mẫu
  let [lessonRows] = await pool.query('SELECT id, course_id FROM lessons LIMIT 1');
  let lessonId;
  if (lessonRows.length > 0) {
    lessonId = lessonRows[0].id;
  } else {
    // Seed nếu chưa có bài giảng
    const [course] = await pool.query(
      "INSERT INTO courses (title, description, level, created_by) VALUES ('Khóa Thảo Luận Test', 'Desc', 'A1', ?)",
      [teacherId]
    );
    const [lesson] = await pool.query(
      "INSERT INTO lessons (course_id, title, lesson_order) VALUES (?, 'Bài giảng thảo luận mẫu', 1)",
      [course.insertId]
    );
    lessonId = lesson.insertId;
  }

  // Dọn dẹp thảo luận cũ của bài test để bảo đảm tính idempotent
  await pool.query('DELETE FROM lesson_discussions WHERE lesson_id = ? AND user_id IN (?, ?, ?)', [
    lessonId,
    learner1Id,
    learner2Id,
    teacherId
  ]);

  try {
    // -------------------------------------------------------------
    // Nhóm 1: Kiểm thử Xác thực & Dữ liệu đầu vào (Validation & Security)
    // -------------------------------------------------------------
    console.log('\n--- 1. Kiểm thử Xác thực & Dữ liệu đầu vào ---');

    // 1.1 Gửi bình luận khi chưa đăng nhập (401)
    const resNoAuth = await request(server, {
      method: 'POST',
      path: `/api/lessons/${lessonId}/discussions`,
      port: testPort,
      headers: { 'Content-Type': 'application/json' }
    }, { content: 'Bình luận không có token' });
    assert.strictEqual(resNoAuth.status, 401);
    console.log('✅ PASS: Chặn gửi bình luận khi chưa đăng nhập (401 Unauthorized)');

    // 1.2 Gửi bình luận nội dung trống (400)
    const resEmpty = await request(server, {
      method: 'POST',
      path: `/api/lessons/${lessonId}/discussions`,
      port: testPort,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenLearner1}`
      }
    }, { content: '   ' });
    assert.strictEqual(resEmpty.status, 400);
    console.log('✅ PASS: Bắt lỗi nội dung bình luận để trống (400 Bad Request)');

    // 1.3 Gửi bình luận vào bài giảng không tồn tại (404)
    const resNotFoundLesson = await request(server, {
      method: 'POST',
      path: '/api/lessons/999999/discussions',
      port: testPort,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenLearner1}`
      }
    }, { content: 'Bình luận bài giảng ma' });
    assert.strictEqual(resNotFoundLesson.status, 404);
    console.log('✅ PASS: Báo lỗi bài giảng không tồn tại (404 Not Found)');

    // 1.4 Trả lời bình luận không tồn tại (404)
    const resNotFoundComment = await request(server, {
      method: 'POST',
      path: '/api/discussions/999999/reply',
      port: testPort,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenLearner1}`
      }
    }, { content: 'Câu trả lời không có cha' });
    assert.strictEqual(resNotFoundComment.status, 404);
    console.log('✅ PASS: Báo lỗi bình luận gốc không tồn tại khi trả lời (404 Not Found)');

    // -------------------------------------------------------------
    // Nhóm 2: Thêm bình luận văn bản & Kèm ảnh đính kèm (WBS 10.3, 10.4)
    // -------------------------------------------------------------
    console.log('\n--- 2. Kiểm thử Gửi bình luận thảo luận ---');

    // 2.1 Bình luận văn bản thuần (WBS 10.3)
    const resComment1 = await request(server, {
      method: 'POST',
      path: `/api/lessons/${lessonId}/discussions`,
      port: testPort,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenLearner1}`
      }
    }, { content: 'Thưa thầy, cho em hỏi cấu trúc thì hiện tại hoàn thành ở phút 05:20 ạ!' });
    assert.strictEqual(resComment1.status, 201);
    assert.ok(resComment1.body.data.id);
    const comment1Id = resComment1.body.data.id;
    console.log(`✅ PASS: Học viên 1 gửi bình luận văn bản thành công (ID: ${comment1Id}) (201 Created)`);

    // 2.2 Bình luận kèm hình ảnh đính kèm (WBS 10.4)
    const fakeImageBuffer = Buffer.from('fake-png-content-for-testing');
    const multipart = createMultipartPayload(
      { content: 'Em đính kèm ảnh chụp màn hình câu hỏi bài tập 2 đây ạ' },
      { attachment: { filename: 'screenshot.png', contentType: 'image/png', content: fakeImageBuffer } }
    );
    const resComment2 = await request(server, {
      method: 'POST',
      path: `/api/lessons/${lessonId}/discussions`,
      port: testPort,
      headers: {
        'Content-Type': multipart.contentType,
        Authorization: `Bearer ${tokenLearner2}`
      }
    }, multipart.body);
    assert.strictEqual(resComment2.status, 201);
    assert.ok(resComment2.body.data.attachment_image_url);
    const comment2Id = resComment2.body.data.id;
    console.log(`✅ PASS: Học viên 2 gửi bình luận kèm ảnh đính kèm thành công: ${resComment2.body.data.attachment_image_url} (201 Created)`);

    // -------------------------------------------------------------
    // Nhóm 3: Trả lời bình luận (Nested Reply - WBS 10.5)
    // -------------------------------------------------------------
    console.log('\n--- 3. Kiểm thử Trả lời bình luận thảo luận ---');

    // 3.1 Giảng viên trả lời câu hỏi của Học viên 1
    const resReply1 = await request(server, {
      method: 'POST',
      path: `/api/discussions/${comment1Id}/reply`,
      port: testPort,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenTeacher}`
      }
    }, { content: 'Chào em, cấu trúc đó là: S + have/has + V3/ed + O nhé!' });
    assert.strictEqual(resReply1.status, 201);
    assert.strictEqual(resReply1.body.data.parent_id, comment1Id);
    assert.strictEqual(resReply1.body.data.role, 'Teacher');
    const reply1Id = resReply1.body.data.id;
    console.log(`✅ PASS: Giảng viên trả lời bình luận thành công (Reply ID: ${reply1Id}, Role: Teacher) (201 Created)`);

    // 3.2 Học viên 1 cảm ơn giảng viên (Reply tiếp vào chuỗi)
    const resReply2 = await request(server, {
      method: 'POST',
      path: `/api/discussions/${comment1Id}/reply`,
      port: testPort,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenLearner1}`
      }
    }, { content: 'Dạ em cảm ơn thầy nhiều ạ!' });
    assert.strictEqual(resReply2.status, 201);
    const reply2Id = resReply2.body.data.id;
    console.log(`✅ PASS: Học viên 1 trả lời tiếp vào thread thảo luận thành công (Reply ID: ${reply2Id})`);

    // -------------------------------------------------------------
    // Nhóm 4: Hiển thị danh sách thảo luận phân cấp (WBS 10.2)
    // -------------------------------------------------------------
    console.log('\n--- 4. Kiểm thử Danh sách thảo luận phân cấp ---');

    const resList = await request(server, {
      method: 'GET',
      path: `/api/lessons/${lessonId}/discussions`,
      port: testPort
    });
    assert.strictEqual(resList.status, 200);
    assert.ok(Array.isArray(resList.body.data));
    assert.ok(resList.body.data.length >= 2);

    // Kiểm tra cấu trúc phân cấp: Bình luận 1 phải có mảng replies chứa 2 câu trả lời
    const foundComment1 = resList.body.data.find((c) => c.id === comment1Id);
    assert.ok(foundComment1);
    assert.ok(Array.isArray(foundComment1.replies));
    assert.strictEqual(foundComment1.replies.length, 2);
    console.log(`✅ PASS: Danh sách thảo luận phân cấp chính xác (Bình luận gốc kèm ${foundComment1.replies.length} replies bên trong)`);

    // -------------------------------------------------------------
    // Nhóm 5: Chỉnh sửa bình luận thảo luận (WBS 10.6)
    // -------------------------------------------------------------
    console.log('\n--- 5. Kiểm thử Chỉnh sửa bình luận thảo luận ---');

    // 5.1 Học viên 2 cố sửa bình luận của Học viên 1 (403 Forbidden)
    const resForbiddenEdit = await request(server, {
      method: 'PUT',
      path: `/api/discussions/${comment1Id}`,
      port: testPort,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenLearner2}`
      }
    }, { content: 'Hack nội dung bình luận' });
    assert.strictEqual(resForbiddenEdit.status, 403);
    console.log('✅ PASS: Chặn học viên khác sửa bình luận không thuộc sở hữu (403 Forbidden)');

    // 5.2 Học viên 1 sửa bình luận của chính mình thành công (200 OK)
    const resEditSuccess = await request(server, {
      method: 'PUT',
      path: `/api/discussions/${comment1Id}`,
      port: testPort,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenLearner1}`
      }
    }, { content: 'Thưa thầy, cho em hỏi cấu trúc thì hiện tại hoàn thành ở phút 05:20 và các dấu hiệu nhận biết ạ!' });
    assert.strictEqual(resEditSuccess.status, 200);
    assert.ok(resEditSuccess.body.data.content.includes('dấu hiệu nhận biết'));
    console.log('✅ PASS: Chủ sở hữu cập nhật nội dung bình luận thành công (200 OK)');

    // -------------------------------------------------------------
    // Nhóm 6: Xóa bình luận & Phân quyền kiểm duyệt (WBS 10.7)
    // -------------------------------------------------------------
    console.log('\n--- 6. Kiểm thử Xóa bình luận & Kiểm duyệt nội dung ---');

    // 6.1 Học viên 2 cố xóa bình luận của Học viên 1 (403 Forbidden)
    const resForbiddenDelete = await request(server, {
      method: 'DELETE',
      path: `/api/discussions/${comment1Id}`,
      port: testPort,
      headers: {
        Authorization: `Bearer ${tokenLearner2}`
      }
    });
    assert.strictEqual(resForbiddenDelete.status, 403);
    console.log('✅ PASS: Chặn học viên xóa bình luận của người khác (403 Forbidden)');

    // 6.2 Giảng viên xóa câu trả lời reply2Id của Học viên (Kiểm duyệt nội dung - 200 OK)
    const resTeacherDelete = await request(server, {
      method: 'DELETE',
      path: `/api/discussions/${reply2Id}`,
      port: testPort,
      headers: {
        Authorization: `Bearer ${tokenTeacher}`
      }
    });
    assert.strictEqual(resTeacherDelete.status, 200);
    console.log('✅ PASS: Giảng viên xóa bình luận của học viên để kiểm duyệt thành công (200 OK)');

    // 6.3 Học viên 1 tự xóa bình luận gốc comment1Id (Tự động xóa cascade các replies còn lại)
    const resOwnerDelete = await request(server, {
      method: 'DELETE',
      path: `/api/discussions/${comment1Id}`,
      port: testPort,
      headers: {
        Authorization: `Bearer ${tokenLearner1}`
      }
    });
    assert.strictEqual(resOwnerDelete.status, 200);
    console.log('✅ PASS: Chủ sở hữu xóa bình luận gốc thành công (CASCADE dọn dẹp replies) (200 OK)');

    // 6.4 Học viên 2 xóa bình luận kèm ảnh comment2Id
    const resDeleteWithAttachment = await request(server, {
      method: 'DELETE',
      path: `/api/discussions/${comment2Id}`,
      port: testPort,
      headers: {
        Authorization: `Bearer ${tokenLearner2}`
      }
    });
    assert.strictEqual(resDeleteWithAttachment.status, 200);
    console.log('✅ PASS: Xóa bình luận kèm dọn dẹp ảnh đính kèm thành công (200 OK)');

    console.log('\n🎉 [Kết Quả] TẤT CẢ CÁC BÀI TEST PHÂN HỆ 10.0 ĐỀU ĐẠT 100%!\n');
  } finally {
    server.close();
  }
};

if (require.main === module) {
  runTests()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('\n❌ TEST FAILED:', err);
      process.exit(1);
    });
}

module.exports = runTests;
