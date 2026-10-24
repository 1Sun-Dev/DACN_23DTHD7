const assert = require('assert');
const http = require('http');
const app = require('../src/app');
const userModel = require('../src/models/userModel');
const authService = require('../src/services/authService');
const jwt = require('jsonwebtoken');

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
        } catch (e) {
          resolve({ status: res.statusCode, rawBody: data });
        }
      });
    });

    req.on('error', reject);

    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
};

const runTests = async () => {
  console.log('🧪 [Test Suite] Bắt đầu kiểm thử Phân hệ 2.0 (Quản lý người dùng - WBS 2.2 & 2.3)...');
  
  const testPort = 5002;
  const server = app.listen(testPort);

  try {
    // ------------------------------------------------------------------------
    // CASE 1: Validation Errors - Register (HTTP 400)
    // ------------------------------------------------------------------------
    console.log('\n--- 1. Kiểm thử Validation khi Đăng ký ---');
    
    // 1.1 Thiếu tất cả các trường
    let res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/auth/register',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {});

    assert.strictEqual(res.status, 400, 'Phải trả về HTTP 400 khi thiếu thông tin đăng ký');
    assert.strictEqual(res.body.success, false);
    assert(Array.isArray(res.body.errors), 'Phải có danh sách lỗi chi tiết');
    console.log('✅ PASS: Bắt lỗi thiếu thông tin đăng ký (400)');

    // 1.2 Mật khẩu dưới 6 ký tự
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/auth/register',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      username: 'john_doe',
      email: 'john@example.com',
      password: '123'
    });

    assert.strictEqual(res.status, 400);
    assert(res.body.errors.some(e => e.field === 'password'));
    console.log('✅ PASS: Bắt lỗi mật khẩu ngắn < 6 ký tự (400)');

    // 1.3 Email không hợp lệ
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/auth/register',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      username: 'john_doe',
      email: 'invalid-email',
      password: 'validPassword123'
    });

    assert.strictEqual(res.status, 400);
    assert(res.body.errors.some(e => e.field === 'email'));
    console.log('✅ PASS: Bắt lỗi định dạng email không đúng (400)');

    // ------------------------------------------------------------------------
    // CASE 2: Validation Errors - Login (HTTP 400)
    // ------------------------------------------------------------------------
    console.log('\n--- 2. Kiểm thử Validation khi Đăng nhập ---');

    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/auth/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      email: ''
    });

    assert.strictEqual(res.status, 400);
    assert.strictEqual(res.body.success, false);
    console.log('✅ PASS: Bắt lỗi thiếu email và password khi đăng nhập (400)');

    // ------------------------------------------------------------------------
    // CASE 3: Logic Đăng ký & Đăng nhập (Mock Model để kiểm thử Business Logic)
    // ------------------------------------------------------------------------
    console.log('\n--- 3. Kiểm thử Nghiệp vụ & Token JWT ---');

    // Lưu lại hàm gốc để mock
    const originalFindByEmail = userModel.findByEmail;
    const originalCreateUser = userModel.createUser;

    // Giả lập DB in-memory
    const inMemoryDB = [];

    userModel.findByEmail = async (email) => {
      return inMemoryDB.find(u => u.email === email) || null;
    };

    userModel.createUser = async ({ username, email, passwordHash, role }) => {
      const mockUser = {
        id: inMemoryDB.length + 1,
        username,
        email,
        password_hash: passwordHash,
        role: role || 'Learner',
        avatar_url: null,
        is_active: true,
        created_at: new Date()
      };
      inMemoryDB.push(mockUser);
      return {
        id: mockUser.id,
        username: mockUser.username,
        email: mockUser.email,
        role: mockUser.role
      };
    };

    // 3.1 Đăng ký tài khoản thành công (Happy Path)
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/auth/register',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      username: 'hocvien_test',
      email: 'hocvien@test.com',
      password: 'password123',
      role: 'Learner'
    });

    assert.strictEqual(res.status, 201, 'Đăng ký thành công phải trả về HTTP 201');
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.data.user.email, 'hocvien@test.com');
    assert.strictEqual(res.body.data.user.password_hash, undefined, 'Tuyệt đối không lộ password_hash');
    console.log('✅ PASS: Đăng ký thành công trả về 201 Created và không lộ password_hash');

    // 3.2 Đăng ký trùng email (Edge Case: HTTP 409 Conflict)
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/auth/register',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      username: 'hocvien_duplicate',
      email: 'hocvien@test.com',
      password: 'password123'
    });

    assert.strictEqual(res.status, 409, 'Email trùng phải trả về HTTP 409');
    assert.strictEqual(res.body.success, false);
    console.log('✅ PASS: Bắt lỗi trùng lặp email trả về 409 Conflict');

    // 3.3 Đăng nhập sai mật khẩu (HTTP 401 Unauthorized)
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/auth/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      email: 'hocvien@test.com',
      password: 'wrong_password'
    });

    assert.strictEqual(res.status, 401, 'Sai mật khẩu phải trả về HTTP 401');
    assert.strictEqual(res.body.success, false);
    console.log('✅ PASS: Đăng nhập sai mật khẩu trả về 401 Unauthorized');

    // 3.4 Đăng nhập email không tồn tại (HTTP 401 Unauthorized)
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/auth/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      email: 'nonexistent@test.com',
      password: 'password123'
    });

    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.body.success, false);
    console.log('✅ PASS: Email không tồn tại trả về 401 Unauthorized');

    // 3.5 Đăng nhập đúng thông tin (Happy Path: HTTP 200 OK)
    res = await request(server, {
      hostname: 'localhost',
      port: testPort,
      path: '/api/auth/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      email: 'hocvien@test.com',
      password: 'password123'
    });

    assert.strictEqual(res.status, 200, 'Đăng nhập đúng phải trả về HTTP 200');
    assert.strictEqual(res.body.success, true);
    assert(res.body.data.token, 'Phải có JWT Token trả về');
    assert.strictEqual(res.body.data.user.email, 'hocvien@test.com');

    // Kiểm tra cấu trúc payload của JWT Token
    const decoded = jwt.decode(res.body.data.token);
    assert.strictEqual(decoded.email, 'hocvien@test.com');
    assert.strictEqual(decoded.role, 'Learner');
    assert(decoded.exp > decoded.iat, 'Token phải có thời hạn hết hạn');
    console.log('✅ PASS: Đăng nhập thành công trả về 200 OK, JWT Token chứa đủ userId, email, role');

    // Khôi phục model
    userModel.findByEmail = originalFindByEmail;
    userModel.createUser = originalCreateUser;

    console.log('\n🎉 [Kết Quả] TẤT CẢ CÁC BÀI TEST ĐỀU ĐẠT 100%!');
  } finally {
    server.close();
  }
};

runTests().catch((err) => {
  console.error('\n❌ TEST FAILED:', err);
  process.exit(1);
});
