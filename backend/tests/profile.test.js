const assert = require('assert');
const http = require('http');
const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
// Token trong test là token tự ký cho id giả: bỏ tra cứu DB, giữ vai trò trong token
require('../src/middlewares/authMiddleware').setAccountLookup(async () => ({ is_active: 1 }));
const { pool } = require('../src/config/db');

// Helper gửi request JSON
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
      if (Buffer.isBuffer(body)) {
        req.write(body);
      } else {
        req.write(JSON.stringify(body));
      }
    }
    req.end();
  });
};

const runTests = async () => {
  console.log('🧪 [Profile Test Suite] Bắt đầu kiểm thử Phân hệ Hồ sơ cá nhân (User Profile - WBS 2.5, 2.7, 2.8, 2.11)...');

  const testPort = 5003;
  const server = app.listen(testPort);

  try {
    // 1. Tạo JWT Token hợp lệ cho User 1 (Learner)
    const secret = process.env.JWT_SECRET || 'super_secret_jwt_key_learning_english_2026';
    const testUserId = 1;
    const validToken = jwt.sign(
      { userId: testUserId, email: 'truong@gmail.com', role: 'Learner' },
      secret,
      { expiresIn: '1h' }
    );

    // ------------------------------------------------------------------------
    // CASE 1: Authentication Error (HTTP 401)
    // ------------------------------------------------------------------------
    console.log('\n--- 1. Kiểm thử Bảo mật & Xác thực JWT (HTTP 401) ---');
    let res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/profile',
      method: 'GET'
    });
    assert.strictEqual(res.status, 401, 'Phải trả về HTTP 401 khi không có JWT Token');
    assert.strictEqual(res.body.success, false);
    console.log('✅ PASS: Chặn truy cập khi thiếu JWT token (401)');

    // ------------------------------------------------------------------------
    // CASE 2: Happy Path - Lấy thông tin hồ sơ cá nhân (HTTP 200)
    // ------------------------------------------------------------------------
    console.log('\n--- 2. Kiểm thử Lấy thông tin Hồ sơ cá nhân (GET /api/profile) ---');
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/profile',
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${validToken}`,
        'Content-Type': 'application/json'
      }
    });

    assert.strictEqual(res.status, 200, 'Lấy profile thành công trả về HTTP 200');
    assert.strictEqual(res.body.success, true);
    assert(res.body.data.user, 'Phải có trường user');
    assert.strictEqual(res.body.data.user.password_hash, undefined, 'Tuyệt đối KHÔNG trả về password_hash');
    assert(res.body.data.learnerProfile, 'Phải có learnerProfile');
    assert(Array.isArray(res.body.data.enrolledCourses), 'enrolledCourses phải là mảng');
    assert(Array.isArray(res.body.data.examAttempts), 'examAttempts phải là mảng');
    assert(Array.isArray(res.body.data.certificates), 'certificates phải là mảng');
    console.log('✅ PASS: Lấy đầy đủ cấu trúc dữ liệu Profile (200)');

    // ------------------------------------------------------------------------
    // CASE 3: Validation Error - Cập nhật thông tin không hợp lệ (HTTP 400)
    // ------------------------------------------------------------------------
    console.log('\n--- 3. Kiểm thử Validation khi Cập nhật Profile (PUT /api/profile) ---');
    // 3.1 daily_goal_minutes < 5
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/profile',
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${validToken}`,
        'Content-Type': 'application/json'
      }
    }, { daily_goal_minutes: 2 });
    assert.strictEqual(res.status, 400, 'Mục tiêu dưới 5 phút phải trả về 400');
    console.log('✅ PASS: Bắt lỗi daily_goal_minutes < 5 (400)');

    // 3.2 daily_goal_minutes > 300
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/profile',
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${validToken}`,
        'Content-Type': 'application/json'
      }
    }, { daily_goal_minutes: 500 });
    assert.strictEqual(res.status, 400, 'Mục tiêu trên 300 phút phải trả về 400');
    console.log('✅ PASS: Bắt lỗi daily_goal_minutes > 300 (400)');

    // 3.3 Số điện thoại không đúng định dạng
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/profile',
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${validToken}`,
        'Content-Type': 'application/json'
      }
    }, { phone: 'abcxyz123' });
    assert.strictEqual(res.status, 400, 'Số điện thoại sai định dạng phải trả về 400');
    console.log('✅ PASS: Bắt lỗi phone không đúng định dạng (400)');

    // ------------------------------------------------------------------------
    // CASE 4: Happy Path - Cập nhật Profile hợp lệ (HTTP 200)
    // ------------------------------------------------------------------------
    console.log('\n--- 4. Kiểm thử Cập nhật Profile hợp lệ (PUT /api/profile) ---');
    const updatePayload = {
      full_name: 'Nguyễn Văn Trường (Test)',
      phone: '0987654321',
      daily_goal_minutes: 45,
      current_level: 'B1'
    };

    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/profile',
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${validToken}`,
        'Content-Type': 'application/json'
      }
    }, updatePayload);

    assert.strictEqual(res.status, 200, 'Cập nhật thành công trả về 200');
    assert.strictEqual(res.body.data.user.full_name, updatePayload.full_name);
    assert.strictEqual(res.body.data.user.phone, updatePayload.phone);
    assert.strictEqual(res.body.data.learnerProfile.daily_goal_minutes, 45);
    assert.strictEqual(res.body.data.learnerProfile.current_level, 'B1');
    console.log('✅ PASS: Cập nhật thành công Profile và Mục tiêu học tập (200)');

    // ------------------------------------------------------------------------
    // CASE 5: Upload Avatar (POST /api/profile/avatar)
    // ------------------------------------------------------------------------
    console.log('\n--- 5. Kiểm thử Tải lên Avatar (POST /api/profile/avatar) ---');
    // 5.1 Gửi request không có file (400)
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/profile/avatar',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${validToken}`,
        'Content-Type': 'multipart/form-data; boundary=----WebKitFormBoundaryXYZ'
      }
    }, Buffer.from('------WebKitFormBoundaryXYZ--\r\n'));
    assert.strictEqual(res.status, 400, 'Không có file tải lên phải trả về 400');
    console.log('✅ PASS: Bắt lỗi khi không đính kèm file ảnh (400)');

    // 5.2 Upload file ảnh PNG hợp lệ
    const boundary = '----WebKitFormBoundary7MA4YWxkTrZu0gW';
    const fakePng = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489', 'hex');
    const headerPart = Buffer.from(
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="avatar"; filename="avatar_test.png"\r\n` +
      `Content-Type: image/png\r\n\r\n`
    );
    const footerPart = Buffer.from(`\r\n--${boundary}--\r\n`);
    const multipartBody = Buffer.concat([headerPart, fakePng, footerPart]);

    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/profile/avatar',
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${validToken}`,
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': multipartBody.length
      }
    }, multipartBody);

    assert.strictEqual(res.status, 200, 'Tải ảnh đại diện thành công trả về 200');
    assert.strictEqual(res.body.success, true);
    assert(res.body.data.avatar_url.startsWith('/uploads/avatars/avatar-1-'), 'Tên file avatar phải theo chuẩn avatar-<userId>-<timestamp>');
    console.log(`✅ PASS: Upload avatar thành công: ${res.body.data.avatar_url} (200)`);

    // ------------------------------------------------------------------------
    // CASE 6: Đổi mật khẩu (PUT /api/profile/change-password)
    // ------------------------------------------------------------------------
    console.log('\n--- 6. Kiểm thử Đổi mật khẩu (PUT /api/profile/change-password) ---');
    // 6.1 Mật khẩu mới dưới 6 ký tự
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/profile/change-password',
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${validToken}`,
        'Content-Type': 'application/json'
      }
    }, { currentPassword: 'any_password', newPassword: '123' });
    assert.strictEqual(res.status, 400);
    console.log('✅ PASS: Bắt lỗi mật khẩu mới dưới 6 ký tự (400)');

    // 6.2 Sai mật khẩu hiện tại
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/profile/change-password',
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${validToken}`,
        'Content-Type': 'application/json'
      }
    }, { currentPassword: 'wrong_current_password_9999', newPassword: 'new_password_valid_123' });
    assert.strictEqual(res.status, 400);
    console.log('✅ PASS: Bắt lỗi sai mật khẩu hiện tại (400)');

    console.log('\n======================================================');
    console.log('🎉 TẤT CẢ TEST CASES PHÂN HỆ PROFILE ĐỀU ĐẠT CHUẨN 100%!');
    console.log('======================================================\n');
  } catch (error) {
    console.error('❌ Test Profile Thất bại:', error);
    process.exitCode = 1;
  } finally {
    server.close();
    await pool.end();
  }
};

runTests();
