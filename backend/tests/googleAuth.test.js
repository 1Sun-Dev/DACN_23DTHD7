/**
 * Test tích hợp đăng nhập / đăng ký bằng Google (POST /api/auth/google).
 * Không gọi Google thật: thay googleAuth.verifyIdToken bằng hàm giả theo "credential".
 * CHỈ chạy trên DB local (giống examSync.test.js).
 *   DB_HOST=127.0.0.1 ... npm run test:google-auth
 */
const assert = require('assert');

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', 'mysql_db']);
// app nạp backend/.env (không ghi đè biến đã đặt) -> kiểm tra DB_HOST sau khi nạp
const app = require('../src/app');
const { pool } = require('../src/config/db');
const googleAuth = require('../src/services/googleAuth');

if (!LOCAL_HOSTS.has(process.env.DB_HOST) && process.env.ALLOW_REMOTE_DB_TESTS !== '1') {
  console.error(`⛔ Từ chối chạy: DB_HOST=${process.env.DB_HOST} không phải DB local. Đặt DB_HOST=127.0.0.1 (hoặc ALLOW_REMOTE_DB_TESTS=1).`);
  process.exit(1);
}

const PORT = 5013;
const BASE = `http://localhost:${PORT}/api`;
const suffix = Date.now().toString(36);
const EMAIL_NEW = `gg_new_${suffix}@example.test`;
const EMAIL_EXISTING = `gg_existing_${suffix}@example.test`;

// credential giả -> payload Google tương ứng
const FAKE_TOKENS = {
  'tok-new': { sub: `sub-new-${suffix}`, email: EMAIL_NEW.toUpperCase(), email_verified: true, name: 'Nguyễn Văn Google', picture: 'https://lh3.googleusercontent.com/a/test' },
  'tok-link': { sub: `sub-link-${suffix}`, email: EMAIL_EXISTING, email_verified: true, name: 'Người Đã Có' },
  'tok-other-sub': { sub: `sub-other-${suffix}`, email: EMAIL_EXISTING, email_verified: true },
  'tok-unverified': { sub: `sub-unv-${suffix}`, email: `gg_unv_${suffix}@example.test`, email_verified: false }
};

const post = async (path, body) => {
  const res = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => ({})) };
};

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

test('Thiếu credential -> 400', async () => {
  const r = await post('/auth/google', {});
  assert.strictEqual(r.status, 400);
});

test('Token không hợp lệ -> 401', async () => {
  const r = await post('/auth/google', { credential: 'tok-bad' });
  assert.strictEqual(r.status, 401);
});

test('Email Google chưa xác minh -> 403', async () => {
  const r = await post('/auth/google', { credential: 'tok-unverified' });
  assert.strictEqual(r.status, 403);
});

test('Lần đầu -> tạo tài khoản Learner mới + JWT', async () => {
  const r = await post('/auth/google', { credential: 'tok-new' });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  assert.strictEqual(r.body.data.isNewUser, true);
  assert.ok(r.body.data.token);
  assert.strictEqual(r.body.data.user.email, EMAIL_NEW);
  assert.strictEqual(r.body.data.user.role, 'Learner');
  assert.strictEqual(r.body.data.user.username, 'Nguyễn Văn Google');
  const [[profile]] = await pool.query(
    'SELECT COUNT(*) n FROM learner_profiles lp JOIN users u ON u.id = lp.user_id WHERE u.email = ?',
    [EMAIL_NEW]
  );
  assert.strictEqual(Number(profile.n), 1);
});

test('Lần sau -> đăng nhập lại đúng tài khoản cũ', async () => {
  const r = await post('/auth/google', { credential: 'tok-new' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.data.isNewUser, false);
  const [[{ n }]] = await pool.query('SELECT COUNT(*) n FROM users WHERE email = ?', [EMAIL_NEW]);
  assert.strictEqual(Number(n), 1);
});

test('Tài khoản Google không đăng nhập được bằng mật khẩu đoán', async () => {
  const r = await post('/auth/login', { email: EMAIL_NEW, password: '' + suffix });
  assert.strictEqual(r.status, 401);
});

test('Email đã đăng ký thường -> liên kết Google, vẫn đăng nhập bằng mật khẩu được', async () => {
  const reg = await post('/auth/register', { username: 'existing', email: EMAIL_EXISTING, password: 'matkhau123' });
  assert.strictEqual(reg.status, 201);
  const r = await post('/auth/google', { credential: 'tok-link' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.data.isNewUser, false);
  assert.strictEqual(r.body.data.user.username, 'existing');
  const [[u]] = await pool.query('SELECT google_id FROM users WHERE email = ?', [EMAIL_EXISTING]);
  assert.strictEqual(u.google_id, `sub-link-${suffix}`);
  const login = await post('/auth/login', { email: EMAIL_EXISTING, password: 'matkhau123' });
  assert.strictEqual(login.status, 200);
});

test('Email đã liên kết Google khác -> 409', async () => {
  const r = await post('/auth/google', { credential: 'tok-other-sub' });
  assert.strictEqual(r.status, 409);
});

test('Tài khoản bị khóa -> 403', async () => {
  await pool.query('UPDATE users SET is_active = 0 WHERE email = ?', [EMAIL_NEW]);
  const r = await post('/auth/google', { credential: 'tok-new' });
  assert.strictEqual(r.status, 403);
});

test('Chưa cấu hình GOOGLE_CLIENT_ID -> 503', async () => {
  const saved = process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_ID;
  try {
    const r = await post('/auth/google', { credential: 'tok-new' });
    assert.strictEqual(r.status, 503);
  } finally {
    process.env.GOOGLE_CLIENT_ID = saved;
  }
});

(async () => {
  process.env.GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || 'test-client-id.apps.googleusercontent.com';
  googleAuth.verifyIdToken = async (credential) => {
    if (!FAKE_TOKENS[credential]) throw new Error('invalid token');
    return FAKE_TOKENS[credential];
  };

  const server = app.listen(PORT);
  let passed = 0;
  try {
    for (const [name, fn] of cases) {
      try {
        await fn();
        passed += 1;
        console.log(`  ✅ ${name}`);
      } catch (err) {
        console.log(`  ❌ ${name}: ${err.message}`);
      }
    }
  } finally {
    await pool.query('DELETE FROM users WHERE email IN (?)', [[EMAIL_NEW, EMAIL_EXISTING, `gg_unv_${suffix}@example.test`]]);
    server.close();
    await pool.end();
  }
  console.log(`\n${passed}/${cases.length} test đạt`);
  process.exit(passed === cases.length ? 0 : 1);
})();
