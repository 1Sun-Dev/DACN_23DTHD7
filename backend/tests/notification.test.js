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
  console.log('🧪 [Test Suite] Bắt đầu kiểm thử Phân hệ 11.0 (Thông báo hệ thống & Đặt lịch nhắc học - WBS 11.2 -> 11.7)...');

  const testPort = 5010;
  const server = app.listen(testPort);

  // 1. Chuẩn bị 2 tài khoản học viên và 1 tài khoản giảng viên
  const [learner1Rows] = await pool.execute("SELECT id FROM users WHERE email = 'learner_notif1@example.com'");
  let learner1Id;
  if (learner1Rows.length > 0) {
    learner1Id = learner1Rows[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('learner_notif1', 'learner_notif1@example.com', 'dummy_hash', 'Learner')"
    );
    learner1Id = inserted.insertId;
  }

  const [learner2Rows] = await pool.execute("SELECT id FROM users WHERE email = 'learner_notif2@example.com'");
  let learner2Id;
  if (learner2Rows.length > 0) {
    learner2Id = learner2Rows[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('learner_notif2', 'learner_notif2@example.com', 'dummy_hash', 'Learner')"
    );
    learner2Id = inserted.insertId;
  }

  const [teacherRows] = await pool.execute("SELECT id FROM users WHERE email = 'teacher_notif@example.com'");
  let teacherId;
  if (teacherRows.length > 0) {
    teacherId = teacherRows[0].id;
  } else {
    const [inserted] = await pool.execute(
      "INSERT INTO users (username, email, password_hash, role) VALUES ('teacher_notif', 'teacher_notif@example.com', 'dummy_hash', 'Teacher')"
    );
    teacherId = inserted.insertId;
  }

  const jwtSecret = process.env.JWT_SECRET || 'secret';
  const tokenLearner1 = jwt.sign({ userId: learner1Id, role: 'Learner', email: 'learner_notif1@example.com' }, jwtSecret);
  const tokenLearner2 = jwt.sign({ userId: learner2Id, role: 'Learner', email: 'learner_notif2@example.com' }, jwtSecret);
  const tokenTeacher = jwt.sign({ userId: teacherId, role: 'Teacher', email: 'teacher_notif@example.com' }, jwtSecret);

  // Đảm bảo dọn dẹp dữ liệu cũ của test users để đảm bảo tính idempotent
  await pool.query('DELETE FROM user_notifications WHERE user_id IN (?, ?, ?)', [learner1Id, learner2Id, teacherId]);
  await pool.query('DELETE FROM notifications WHERE sender_id IN (?, ?, ?)', [learner1Id, learner2Id, teacherId]);
  await pool.query('DELETE FROM study_reminders WHERE user_id IN (?, ?, ?)', [learner1Id, learner2Id, teacherId]);

  try {
    // -------------------------------------------------------------
    // Nhóm 1: Kiểm thử Xác thực & Phân quyền bảo mật (WBS 11.2, 11.3)
    // -------------------------------------------------------------
    console.log('\n--- 1. Kiểm thử Xác thực & Phân quyền ---');

    // 1.1 Truy cập thông báo khi chưa đăng nhập (401)
    const resNoAuth = await request(server, {
      method: 'GET',
      path: '/api/notifications',
      port: testPort
    });
    assert.strictEqual(resNoAuth.status, 401);
    console.log('✅ PASS: Chặn truy cập thông báo khi chưa đăng nhập (401 Unauthorized)');

    // 1.2 Học viên cố tình phát thông báo (403 Forbidden)
    const resForbiddenCreate = await request(server, {
      method: 'POST',
      path: '/api/notifications',
      port: testPort,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenLearner1}`
      }
    }, { title: 'Thông báo giả', content: 'Nội dung giả' });
    assert.strictEqual(resForbiddenCreate.status, 403);
    console.log('✅ PASS: Chặn học viên tự ý tạo và phát thông báo hệ thống (403 Forbidden)');

    // 1.3 Bắt lỗi thiếu tiêu đề hoặc nội dung (400 Bad Request)
    const resEmptyTitle = await request(server, {
      method: 'POST',
      path: '/api/notifications',
      port: testPort,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenTeacher}`
      }
    }, { title: '', content: 'Nội dung hợp lệ' });
    assert.strictEqual(resEmptyTitle.status, 400);
    console.log('✅ PASS: Bắt lỗi tiêu đề thông báo để trống (400 Bad Request)');

    // -------------------------------------------------------------
    // Nhóm 2: Tạo thông báo & Đánh dấu đã đọc (WBS 11.2, 11.3.3)
    // -------------------------------------------------------------
    console.log('\n--- 2. Kiểm thử Tạo thông báo & Đánh dấu đã đọc ---');

    // 2.1 Giảng viên tạo thông báo mới gửi toàn hệ thống
    const resCreate = await request(server, {
      method: 'POST',
      path: '/api/notifications',
      port: testPort,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenTeacher}`
      }
    }, {
      title: 'Khai giảng khóa luyện đề TOEIC 750+ tháng tới',
      content: 'Chào các bạn, khóa luyện đề TOEIC chuyên sâu sẽ chính thức bắt đầu vào thứ Hai tuần tới. Các bạn nhớ hoàn thành bài kiểm tra đầu vào nhé!'
    });
    assert.strictEqual(resCreate.status, 201);
    assert.ok(resCreate.body.data.id);
    const notif1Id = resCreate.body.data.id;
    console.log(`✅ PASS: Giảng viên tạo thông báo hệ thống thành công (ID: ${notif1Id}, Người nhận: ${resCreate.body.data.recipient_count}) (201 Created)`);

    // 2.2 Tạo thêm thông báo thứ hai để test danh sách và bulk delete
    const resCreate2 = await request(server, {
      method: 'POST',
      path: '/api/notifications',
      port: testPort,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenTeacher}`
      }
    }, {
      title: 'Bảo trì máy chủ cuối tuần',
      content: 'Hệ thống sẽ tạm thời bảo trì trong vòng 30 phút vào rạng sáng Chủ Nhật.'
    });
    assert.strictEqual(resCreate2.status, 201);
    const notif2Id = resCreate2.body.data.id;

    // 2.3 Học viên kiểm tra danh sách thông báo & unreadCount (WBS 11.2)
    const resListLearner = await request(server, {
      method: 'GET',
      path: '/api/notifications',
      port: testPort,
      headers: { Authorization: `Bearer ${tokenLearner1}` }
    });
    assert.strictEqual(resListLearner.status, 200);
    assert.ok(Array.isArray(resListLearner.body.data));
    assert.ok(resListLearner.body.unreadCount >= 2);
    console.log(`✅ PASS: Học viên nhận thông báo thành công (Số chưa đọc: ${resListLearner.body.unreadCount}) (200 OK)`);

    // 2.4 Đánh dấu 1 thông báo là đã đọc (WBS 11.2)
    const resReadOne = await request(server, {
      method: 'PUT',
      path: `/api/notifications/${notif1Id}/read`,
      port: testPort,
      headers: { Authorization: `Bearer ${tokenLearner1}` }
    });
    assert.strictEqual(resReadOne.status, 200);
    assert.strictEqual(resReadOne.body.data.is_read, true);
    console.log(`✅ PASS: Đánh dấu 1 thông báo đã đọc thành công (Unread còn lại: ${resReadOne.body.data.unreadCount})`);

    // 2.5 Đánh dấu tất cả thông báo là đã đọc
    const resReadAll = await request(server, {
      method: 'PUT',
      path: '/api/notifications/read-all',
      port: testPort,
      headers: { Authorization: `Bearer ${tokenLearner1}` }
    });
    assert.strictEqual(resReadAll.status, 200);
    assert.strictEqual(resReadAll.body.data.unreadCount, 0);
    console.log('✅ PASS: Đánh dấu tất cả thông báo đã đọc thành công (Unread = 0)');

    // -------------------------------------------------------------
    // Nhóm 3: Sao chép thông báo (Clone Notification - WBS 11.3.4)
    // -------------------------------------------------------------
    console.log('\n--- 3. Kiểm thử Sao chép bài thông báo (Clone) ---');

    const resClone = await request(server, {
      method: 'POST',
      path: `/api/notifications/${notif1Id}/clone`,
      port: testPort,
      headers: { Authorization: `Bearer ${tokenTeacher}` }
    });
    assert.strictEqual(resClone.status, 201);
    assert.ok(resClone.body.data.title.includes('[Bản sao]'));
    const clonedNotifId = resClone.body.data.id;
    console.log(`✅ PASS: Sao chép bài thông báo thành công: "${resClone.body.data.title}" (ID: ${clonedNotifId}) (201 Created)`);

    // -------------------------------------------------------------
    // Nhóm 4: Chỉnh sửa bài thông báo (WBS 11.4)
    // -------------------------------------------------------------
    console.log('\n--- 4. Kiểm thử Chỉnh sửa bài thông báo ---');

    // 4.1 Học viên cố tình sửa thông báo (403 Forbidden)
    const resForbiddenUpdate = await request(server, {
      method: 'PUT',
      path: `/api/notifications/${notif1Id}`,
      port: testPort,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenLearner1}`
      }
    }, { title: 'Hack thông báo', content: 'Hack content' });
    assert.strictEqual(resForbiddenUpdate.status, 403);
    console.log('✅ PASS: Chặn học viên sửa thông báo (403 Forbidden)');

    // 4.2 Giảng viên cập nhật thông báo (200 OK)
    const resUpdate = await request(server, {
      method: 'PUT',
      path: `/api/notifications/${notif1Id}`,
      port: testPort,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenTeacher}`
      }
    }, {
      title: 'Khai giảng khóa luyện đề TOEIC 750+ (Cập nhật lịch)',
      content: 'Lớp học sẽ bắt đầu lúc 19:30 tối thứ Ba thay vì thứ Hai.'
    });
    assert.strictEqual(resUpdate.status, 200);
    assert.ok(resUpdate.body.data.title.includes('Cập nhật lịch'));
    console.log('✅ PASS: Giảng viên chỉnh sửa bài thông báo thành công (200 OK)');

    // -------------------------------------------------------------
    // Nhóm 5: Đặt lịch nhắc nhở học tập hàng ngày & Gửi Email (WBS 11.7)
    // -------------------------------------------------------------
    console.log('\n--- 5. Kiểm thử Đặt lịch nhắc học hàng ngày & Email ---');

    // 5.1 Lấy cấu hình lịch nhắc nhở mặc định (WBS 11.7.3)
    const resGetReminder = await request(server, {
      method: 'GET',
      path: '/api/notifications/reminder',
      port: testPort,
      headers: { Authorization: `Bearer ${tokenLearner1}` }
    });
    assert.strictEqual(resGetReminder.status, 200);
    assert.ok(resGetReminder.body.data.reminder_time);
    console.log(`✅ PASS: Lấy cấu hình lịch nhắc nhở thành công (${resGetReminder.body.data.reminder_time}) (200 OK)`);

    // 5.2 Học viên cập nhật lịch hẹn học lúc 21:15 (WBS 11.7.3)
    const resSetReminder = await request(server, {
      method: 'POST',
      path: '/api/notifications/reminder',
      port: testPort,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenLearner1}`
      }
    }, { reminder_time: '21:15', is_enabled: true });
    assert.strictEqual(resSetReminder.status, 200);
    assert.strictEqual(resSetReminder.body.data.reminder_time, '21:15:00');
    assert.strictEqual(resSetReminder.body.data.is_enabled, 1);
    console.log('✅ PASS: Cập nhật lịch hẹn nhắc học 21:15 hàng ngày thành công (200 OK)');

    // 5.3 Thử nghiệm gửi email nhắc nhở học tập theo giờ hẹn (WBS 11.7.3)
    const resTestEmail = await request(server, {
      method: 'POST',
      path: '/api/notifications/reminder/test-send',
      port: testPort,
      headers: { Authorization: `Bearer ${tokenLearner1}` }
    });
    assert.strictEqual(resTestEmail.status, 200);
    assert.strictEqual(resTestEmail.body.data.email, 'learner_notif1@example.com');
    assert.strictEqual(resTestEmail.body.data.reminderTime, '21:15');
    console.log(`✅ PASS: Gửi email nhắc nhở học tập qua Nodemailer thành công tới ${resTestEmail.body.data.email} (200 OK)`);

    // -------------------------------------------------------------
    // Nhóm 6: Xóa 1 thông báo & Xóa nhiều thông báo (WBS 11.5, 11.6)
    // -------------------------------------------------------------
    console.log('\n--- 6. Kiểm thử Xóa thông báo & Xóa hàng loạt ---');

    // 6.1 Học viên cố tình xóa thông báo (403 Forbidden)
    const resForbiddenDelete = await request(server, {
      method: 'DELETE',
      path: `/api/notifications/${notif1Id}`,
      port: testPort,
      headers: { Authorization: `Bearer ${tokenLearner1}` }
    });
    assert.strictEqual(resForbiddenDelete.status, 403);
    console.log('✅ PASS: Chặn học viên xóa bài thông báo (403 Forbidden)');

    // 6.2 Giảng viên xóa 1 thông báo (WBS 11.5)
    const resDeleteOne = await request(server, {
      method: 'DELETE',
      path: `/api/notifications/${clonedNotifId}`,
      port: testPort,
      headers: { Authorization: `Bearer ${tokenTeacher}` }
    });
    assert.strictEqual(resDeleteOne.status, 200);
    console.log('✅ PASS: Giảng viên xóa 1 bài thông báo thành công (200 OK)');

    // 6.3 Giảng viên xóa nhiều thông báo cùng lúc (WBS 11.6)
    const resBulkDelete = await request(server, {
      method: 'POST',
      path: '/api/notifications/bulk-delete',
      port: testPort,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokenTeacher}`
      }
    }, { ids: [notif1Id, notif2Id] });
    assert.strictEqual(resBulkDelete.status, 200);
    assert.strictEqual(resBulkDelete.body.data.deletedCount, 2);
    console.log(`✅ PASS: Xóa hàng loạt ${resBulkDelete.body.data.deletedCount} bài thông báo trong Transaction thành công (200 OK)`);

    console.log('\n🎉 [Kết Quả] TẤT CẢ CÁC BÀI TEST PHÂN HỆ 11.0 ĐỀU ĐẠT 100%!\n');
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
