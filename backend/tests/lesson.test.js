const assert = require('assert');
const http = require('http');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
// Token trong test là token tự ký cho id giả: bỏ tra cứu DB, giữ vai trò trong token
require('../src/middlewares/authMiddleware').setAccountLookup(async () => ({ is_active: 1 }));
const { pool } = require('../src/config/db');
const courseModel = require('../src/models/courseModel');
const lessonModel = require('../src/models/lessonModel');

const request = (server, options, body = null) => {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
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
      if (typeof body === 'string') {
        req.write(body);
      } else {
        req.write(JSON.stringify(body));
      }
    }
    req.end();
  });
};

const runTests = async () => {
  console.log('🧪 [Test Suite] Bắt đầu kiểm thử Phân hệ 4.0 (Quản lý bài giảng & Ghi chú - WBS 4.2 -> 4.11)...');

  const testPort = 5004;
  const server = app.listen(testPort);

  // Chuẩn bị User Learner và User khác để test phân quyền ghi chú
  const [learnerRows] = await pool.execute("SELECT id FROM users WHERE email = 'learner_test@example.com'");
  let learnerId;
  if (learnerRows.length > 0) {
    learnerId = learnerRows[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('learner_test', 'learner_test@example.com', 'dummy_hash', 'Learner')"
    );
    learnerId = inserted.insertId;
  }

  const [otherRows] = await pool.execute("SELECT id FROM users WHERE email = 'other_user@example.com'");
  let otherUserId;
  if (otherRows.length > 0) {
    otherUserId = otherRows[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('other_user', 'other_user@example.com', 'dummy_hash', 'Learner')"
    );
    otherUserId = inserted.insertId;
  }

  // Tạo khóa học mẫu
  const testCourse = await courseModel.create({
    title: 'Khóa học Test Bài Giảng 4.0',
    description: 'Khóa học dùng để test multimedia lessons',
    level: 'B1',
    isPublished: true
  });

  // JWT Tokens
  const jwtSecret = process.env.JWT_SECRET || 'super_secret_jwt_key_learning_english_2026';
  const adminToken = jwt.sign({ userId: 1, email: 'admin@test.com', role: 'Admin' }, jwtSecret);
  // Giáo viên thật, phụ trách khóa test (giáo viên chỉ sửa bài giảng của khóa mình phụ trách)
  const [teacherRows] = await pool.execute("SELECT id FROM users WHERE email = 'teacher_lesson@example.com'");
  const teacherId = teacherRows.length
    ? teacherRows[0].id
    : (await pool.execute(
        "INSERT INTO users (username, email, password_hash, role) VALUES ('teacher_lesson', 'teacher_lesson@example.com', 'dummy_hash', 'Teacher')"
      ))[0].insertId;
  await pool.execute('INSERT INTO course_teachers (course_id, teacher_id, role) VALUES (?, ?, ?)', [testCourse.id, teacherId, 'owner']);
  const teacherToken = jwt.sign({ userId: teacherId, email: 'teacher_lesson@example.com', role: 'Teacher' }, jwtSecret);
  const learnerToken = jwt.sign({ userId: learnerId, email: 'learner_test@example.com', role: 'Learner' }, jwtSecret);
  const otherToken = jwt.sign({ userId: otherUserId, email: 'other_user@example.com', role: 'Learner' }, jwtSecret);

  try {
    // ------------------------------------------------------------------------
    // CASE 1: Kiểm thử Phân quyền & Validation khi Thêm bài giảng (POST /api/lessons)
    // ------------------------------------------------------------------------
    console.log('\n--- 1. Kiểm thử Phân quyền & Validation Bài giảng ---');

    // 1.1 Không có token -> 401
    let res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/lessons',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, { courseId: testCourse.id, title: 'No Auth Lesson' });

    assert.strictEqual(res.status, 401);
    console.log('✅ PASS: Chặn truy cập khi chưa đăng nhập (401 Unauthorized)');

    // 1.2 Học viên (Role: 'Learner') cố tạo bài giảng -> 403
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/lessons',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${learnerToken}`
      }
    }, { courseId: testCourse.id, title: 'Learner Cannot Create' });

    assert.strictEqual(res.status, 403);
    console.log('✅ PASS: Chặn quyền Học viên tạo bài giảng (403 Forbidden)');

    // 1.3 Thiếu tiêu đề -> 400
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/lessons',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${teacherToken}`
      }
    }, { courseId: testCourse.id, title: '' });

    assert.strictEqual(res.status, 400);
    console.log('✅ PASS: Bắt lỗi thiếu tiêu đề bài giảng (400 Bad Request)');

    // 1.4 Course ID không tồn tại -> 404
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/lessons',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${teacherToken}`
      }
    }, { courseId: 999999, title: 'Valid Title' });

    assert.strictEqual(res.status, 404);
    console.log('✅ PASS: Bắt lỗi khóa học không tồn tại (404 Not Found)');

    // ------------------------------------------------------------------------
    // CASE 2: Thêm mới, Xem danh sách & Chi tiết bài giảng (WBS 4.2 -> 4.5)
    // ------------------------------------------------------------------------
    console.log('\n--- 2. Kiểm thử CRUD Bài giảng đa phương tiện ---');

    // 2.1 Tạo bài giảng với quyền Teacher -> 201 Created
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/lessons',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${teacherToken}`
      }
    }, {
      courseId: testCourse.id,
      title: 'Bài 1: Thì Hiện Tại Đơn (Present Simple)',
      contentHtml: '<h3>Cấu trúc Thì Hiện Tại Đơn</h3><p>S + V(s/es) + O</p>',
      transcript: '[00:00] Hello everyone, welcome to the lesson! / [00:00] Xin chào mọi người!',
      durationSeconds: 180,
      orderIndex: 1
    });

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.success, true);
    const createdLessonId = res.body.data.id;
    console.log(`✅ PASS: Thêm bài giảng thành công (ID: ${createdLessonId}) trả về 201 Created`);

    // 2.2 Lấy danh sách bài giảng của khóa học (GET /api/courses/:courseId/lessons)
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/courses/${testCourse.id}/lessons`,
      method: 'GET'
    });

    assert.strictEqual(res.status, 200);
    assert(Array.isArray(res.body.data), 'Phải trả về mảng danh sách bài giảng');
    assert(res.body.data.some((l) => l.id === createdLessonId));
    console.log('✅ PASS: Lấy danh sách bài giảng theo khóa học thành công (200 OK)');

    // 2.3 Xem chi tiết bài giảng (GET /api/lessons/:id)
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/lessons/${createdLessonId}`,
      method: 'GET'
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.data.title, 'Bài 1: Thì Hiện Tại Đơn (Present Simple)');
    assert(res.body.data.content_html.includes('Hiện Tại Đơn'));
    assert(res.body.data.transcript.includes('Hello everyone'));
    console.log('✅ PASS: Lấy chi tiết bài giảng kèm nội dung HTML và transcript (200 OK)');

    // 2.4 Cập nhật bài giảng (PUT /api/lessons/:id)
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/lessons/${createdLessonId}`,
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      }
    }, {
      title: 'Bài 1: Thì Hiện Tại Đơn (Đã cập nhật)',
      durationSeconds: 240
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.data.title, 'Bài 1: Thì Hiện Tại Đơn (Đã cập nhật)');
    assert.strictEqual(res.body.data.duration_seconds, 240);
    console.log('✅ PASS: Cập nhật bài giảng thành công (200 OK)');

    // ------------------------------------------------------------------------
    // CASE 3: Ghi chú bài giảng của học viên (WBS 4.9 -> 4.11)
    // ------------------------------------------------------------------------
    console.log('\n--- 3. Kiểm thử Ghi chú bài học (Lesson Notes) ---');

    // 3.1 Tạo ghi chú mới kèm timestamp video -> 201 Created
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/lessons/${createdLessonId}/notes`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${learnerToken}`
      }
    }, {
      videoTimestampSeconds: 45,
      noteContent: 'Cần chú ý trường hợp thêm es cho động từ kết thúc bằng o, ch, s, x, z'
    });

    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.data.video_timestamp_seconds, 45);
    const createdNoteId = res.body.data.id;
    console.log(`✅ PASS: Tạo ghi chú kèm mốc thời gian video thành công (ID: ${createdNoteId})`);

    // 3.2 Lấy danh sách ghi chú của bài giảng
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/lessons/${createdLessonId}/notes`,
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${learnerToken}`
      }
    });

    assert.strictEqual(res.status, 200);
    assert(Array.isArray(res.body.data));
    assert(res.body.data.some((n) => n.id === createdNoteId));
    console.log('✅ PASS: Lấy danh sách ghi chú của học viên trong bài giảng (200 OK)');

    // 3.3 Chỉnh sửa ghi chú (PUT /api/notes/:id)
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/notes/${createdNoteId}`,
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${learnerToken}`
      }
    }, {
      noteContent: 'Nội dung ghi chú đã được chỉnh sửa bổ sung ví dụ'
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.data.note_content, 'Nội dung ghi chú đã được chỉnh sửa bổ sung ví dụ');
    console.log('✅ PASS: Chỉnh sửa ghi chú thành công (200 OK)');

    // 3.4 Học viên khác cố sửa ghi chú của người khác -> 403 Forbidden
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/notes/${createdNoteId}`,
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${otherToken}`
      }
    }, {
      noteContent: 'Cố tình sửa trộm ghi chú'
    });

    assert.strictEqual(res.status, 403);
    console.log('✅ PASS: Chặn học viên khác sửa ghi chú không thuộc sở hữu (403 Forbidden)');

    // 3.5 Xóa ghi chú (DELETE /api/notes/:id)
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/notes/${createdNoteId}`,
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${learnerToken}`
      }
    });

    assert.strictEqual(res.status, 200);
    console.log('✅ PASS: Xóa ghi chú thành công (200 OK)');

    // ------------------------------------------------------------------------
    // CASE 4: Xóa 1 bài giảng & Xóa nhiều bài giảng (WBS 4.6, 4.7)
    // ------------------------------------------------------------------------
    console.log('\n--- 4. Kiểm thử Xóa 1 bài giảng & Xóa nhiều bài giảng ---');

    // 4.1 Xóa 1 bài giảng
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/lessons/${createdLessonId}`,
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${adminToken}`
      }
    });

    assert.strictEqual(res.status, 200);
    console.log('✅ PASS: Xóa 1 bài giảng thành công (200 OK)');

    // 4.2 Tạo 2 bài giảng mới để test Bulk Delete
    const l1 = await lessonModel.create({ courseId: testCourse.id, title: 'Lesson Bulk 1' });
    const l2 = await lessonModel.create({ courseId: testCourse.id, title: 'Lesson Bulk 2' });

    // 4.3 Bulk Delete bài giảng
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/lessons/bulk-delete',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      }
    }, {
      ids: [l1.id, l2.id]
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.data.deletedCount, 2);
    console.log('✅ PASS: Xóa nhiều bài giảng bằng Transaction thành công (200 OK)');

    // Dọn dẹp khóa học test
    await courseModel.deleteById(testCourse.id);

    console.log('\n🎉 [Kết Quả] TẤT CẢ CÁC BÀI TEST PHÂN HỆ 4.0 ĐỀU ĐẠT 100%!');
    process.exit(0);
  } finally {
    server.close();
  }
};

runTests().catch((err) => {
  console.error('\n❌ TEST FAILED:', err);
  process.exit(1);
});
