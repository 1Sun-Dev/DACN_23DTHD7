const assert = require('assert');
const http = require('http');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
// Token trong test là token tự ký cho id giả: bỏ tra cứu DB, giữ vai trò trong token
require('../src/middlewares/authMiddleware').setAccountLookup(async () => ({ is_active: 1 }));
const { pool } = require('../src/config/db');
const courseModel = require('../src/models/courseModel');

// Helper gửi request HTTP JSON tới test server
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
  console.log('🧪 [Test Suite] Bắt đầu kiểm thử Phân hệ 3.0 (Quản lý khóa học - WBS 3.2 -> 3.11)...');

  const testPort = 5003;
  const server = app.listen(testPort);

  // Chuẩn bị User Learner thực tế trong database để pass Foreign Key constraint
  const [existingUsers] = await pool.execute("SELECT id FROM users WHERE email = 'learner_test@example.com'");
  let testLearnerId;
  if (existingUsers.length > 0) {
    testLearnerId = existingUsers[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('learner_test', 'learner_test@example.com', 'dummy_hash', 'Learner')"
    );
    testLearnerId = inserted.insertId;
  }

  // Dọn dẹp enrollments cũ của test user nếu có
  await pool.execute('DELETE FROM enrollments WHERE user_id = ?', [testLearnerId]);

  // Tạo JWT tokens
  const jwtSecret = process.env.JWT_SECRET || 'super_secret_jwt_key_learning_english_2026';
  const adminToken = jwt.sign({ userId: 1, email: 'admin@test.com', role: 'Admin' }, jwtSecret);
  const teacherToken = jwt.sign({ userId: 2, email: 'teacher@test.com', role: 'Teacher' }, jwtSecret);
  const learnerToken = jwt.sign({ userId: testLearnerId, email: 'learner_test@example.com', role: 'Learner' }, jwtSecret);

  try {
    // ------------------------------------------------------------------------
    // CASE 1: Lấy danh sách khóa học (GET /api/courses) - Happy path & Query
    // ------------------------------------------------------------------------
    console.log('\n--- 1. Kiểm thử Danh sách khóa học (GET /api/courses) ---');
    let res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/courses?page=1&limit=5',
      method: 'GET'
    });

    assert.strictEqual(res.status, 200, 'GET /api/courses phải trả về HTTP 200');
    assert.strictEqual(res.body.success, true);
    assert(Array.isArray(res.body.data), 'data phải là mảng khóa học');
    assert(res.body.pagination, 'Phải có thông tin pagination');
    console.log('✅ PASS: Lấy danh sách khóa học thành công kèm pagination');

    // ------------------------------------------------------------------------
    // CASE 2: Kiểm thử Phân quyền & Validation khi tạo khóa học (POST /api/courses)
    // ------------------------------------------------------------------------
    console.log('\n--- 2. Kiểm thử Phân quyền & Validation khi Thêm khóa học ---');

    // 2.1 Chưa đăng nhập (Không có token) -> 401
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/courses',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, { title: 'Test No Auth', level: 'A1' });

    assert.strictEqual(res.status, 401, 'Không có token phải trả về HTTP 401');
    console.log('✅ PASS: Chặn truy cập khi chưa đăng nhập (401 Unauthorized)');

    // 2.2 Học viên (Role: 'Learner') cố gắng tạo khóa học -> 403
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/courses',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${learnerToken}`
      }
    }, { title: 'Test Learner Role', level: 'A1' });

    assert.strictEqual(res.status, 403, 'Learner tạo khóa học phải trả về HTTP 403');
    console.log('✅ PASS: Chặn quyền Học viên tạo khóa học (403 Forbidden)');

    // 2.3 Admin/Teacher tạo khóa học nhưng thiếu tiêu đề -> 400
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/courses',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      }
    }, { title: '', level: 'A1' });

    assert.strictEqual(res.status, 400, 'Thiếu tiêu đề phải trả về HTTP 400');
    console.log('✅ PASS: Bắt lỗi thiếu tiêu đề khóa học (400 Bad Request)');

    // 2.4 Admin/Teacher tạo khóa học với level không hợp lệ -> 400
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/courses',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      }
    }, { title: 'TOEIC Course', level: 'INVALID_LEVEL' });

    assert.strictEqual(res.status, 400, 'Level sai phải trả về HTTP 400');
    console.log('✅ PASS: Bắt lỗi trình độ khóa học không hợp lệ (400 Bad Request)');

    // ------------------------------------------------------------------------
    // CASE 3: Tạo khóa học thành công & CRUD đầy đủ (Happy Path)
    // ------------------------------------------------------------------------
    console.log('\n--- 3. Kiểm thử Tạo, Xem chi tiết, Cập nhật và Xóa khóa học ---');

    // 3.1 Tạo khóa học với quyền Teacher -> 201 Created
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/courses',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${teacherToken}`
      }
    }, {
      title: 'Khóa học Tiếng Anh Giao Tiếp A2',
      description: 'Luyện phản xạ giao tiếp tự tin hàng ngày',
      level: 'A2',
      isPublished: true
    });

    assert.strictEqual(res.status, 201, 'Tạo khóa học thành công phải trả về HTTP 201');
    assert.strictEqual(res.body.success, true);
    assert(res.body.data && res.body.data.id, 'Phải trả về ID khóa học vừa tạo');
    const createdCourseId = res.body.data.id;
    console.log(`✅ PASS: Tạo khóa học thành công (ID: ${createdCourseId}) trả về 201 Created`);

    // 3.2 Lấy chi tiết khóa học (GET /api/courses/:id) kèm topics & lessons
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/courses/${createdCourseId}`,
      method: 'GET'
    });

    assert.strictEqual(res.status, 200, 'Xem chi tiết khóa học phải trả về HTTP 200');
    assert.strictEqual(res.body.data.id, createdCourseId);
    assert(Array.isArray(res.body.data.topics), 'Chi tiết khóa học phải có mảng topics');
    console.log('✅ PASS: Lấy chi tiết khóa học kèm danh sách topics/lessons (200 OK)');

    // 3.3 Xem chi tiết ID không tồn tại -> 404 Not Found
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/courses/999999',
      method: 'GET'
    });

    assert.strictEqual(res.status, 404, 'Khóa học không tồn tại phải trả về HTTP 404');
    console.log('✅ PASS: Trả về 404 Not Found khi khóa học không tồn tại');

    // 3.4 Cập nhật khóa học (PUT /api/courses/:id)
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/courses/${createdCourseId}`,
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      }
    }, {
      title: 'Khóa học Tiếng Anh Giao Tiếp A2 (Đã cập nhật)',
      level: 'B1'
    });

    assert.strictEqual(res.status, 200, 'Cập nhật khóa học phải trả về HTTP 200');
    assert.strictEqual(res.body.data.title, 'Khóa học Tiếng Anh Giao Tiếp A2 (Đã cập nhật)');
    assert.strictEqual(res.body.data.level, 'B1');
    console.log('✅ PASS: Cập nhật khóa học thành công (200 OK)');

    // ------------------------------------------------------------------------
    // CASE 4: Ghi danh khóa học (Enrollment - WBS 3.11)
    // ------------------------------------------------------------------------
    console.log('\n--- 4. Kiểm thử Ghi danh khóa học (POST /api/courses/:id/enroll) ---');

    // 4.1 Ghi danh thành công với role Learner -> 201 Created
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/courses/${createdCourseId}/enroll`,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${learnerToken}`
      }
    });

    assert.strictEqual(res.status, 201, 'Ghi danh thành công phải trả về HTTP 201');
    assert.strictEqual(res.body.data.course_id, createdCourseId);
    console.log('✅ PASS: Học viên ghi danh khóa học thành công (201 Created)');

    // 4.2 Ghi danh trùng lặp (Edge Case) -> 409 Conflict
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/courses/${createdCourseId}/enroll`,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${learnerToken}`
      }
    });

    assert.strictEqual(res.status, 409, 'Ghi danh trùng lặp phải trả về HTTP 409');
    console.log('✅ PASS: Bắt lỗi ghi danh trùng lặp trả về 409 Conflict');

    // 4.3 Lấy danh sách khóa học của học viên (GET /api/courses/my-courses)
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/courses/my-courses',
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${learnerToken}`
      }
    });

    assert.strictEqual(res.status, 200);
    assert(Array.isArray(res.body.data), 'Phải trả về danh sách khóa học đã ghi danh');
    assert(res.body.data.some((c) => c.course_id === createdCourseId));
    console.log('✅ PASS: Lấy danh sách khóa học đã ghi danh thành công (200 OK)');

    // ------------------------------------------------------------------------
    // CASE 5: Xóa 1 khóa học & Xóa nhiều khóa học (WBS 3.6, 3.7)
    // ------------------------------------------------------------------------
    console.log('\n--- 5. Kiểm thử Xóa 1 khóa học & Xóa nhiều khóa học (Bulk Delete) ---');

    // 5.1 Xóa 1 khóa học thành công
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: `/api/courses/${createdCourseId}`,
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${adminToken}`
      }
    });

    assert.strictEqual(res.status, 200, 'Xóa khóa học phải trả về HTTP 200');
    console.log('✅ PASS: Xóa 1 khóa học thành công (200 OK)');

    // 5.2 Tạo 2 khóa học mới để kiểm thử Bulk Delete
    const c1 = await courseModel.create({ title: 'Course Bulk 1', level: 'A1', isPublished: true });
    const c2 = await courseModel.create({ title: 'Course Bulk 2', level: 'B2', isPublished: true });

    // 5.3 Gọi API Bulk Delete (POST /api/courses/bulk-delete)
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/courses/bulk-delete',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      }
    }, {
      ids: [c1.id, c2.id]
    });

    assert.strictEqual(res.status, 200, 'Bulk Delete phải trả về HTTP 200');
    assert.strictEqual(res.body.data.deletedCount, 2, 'Phải xóa đủ 2 khóa học');
    console.log('✅ PASS: Xóa nhiều khóa học bằng Transaction thành công (200 OK)');

    // 5.4 Bulk Delete với mảng rỗng -> 400 Bad Request
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/courses/bulk-delete',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${adminToken}`
      }
    }, {
      ids: []
    });

    assert.strictEqual(res.status, 400);
    console.log('✅ PASS: Bắt lỗi danh sách ID rỗng khi bulk-delete (400 Bad Request)');

    console.log('\n🎉 [Kết Quả] TẤT CẢ CÁC BÀI TEST PHÂN HỆ 3.0 ĐỀU ĐẠT 100%!');
    process.exit(0);
  } finally {
    server.close();
  }
};

runTests().catch((err) => {
  console.error('\n❌ TEST FAILED:', err);
  process.exit(1);
});
