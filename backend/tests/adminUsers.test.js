/**
 * Quản trị tài khoản: phân quyền, khóa / mở khóa, khóa có hiệu lực ngay với token cũ.
 * Dùng dữ liệu giả trong bộ nhớ – không đụng DB thật.
 */
const assert = require('assert');
const http = require('http');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret';
const app = require('../src/app');
const adminUserModel = require('../src/models/adminUserModel');
const courseTeacherModel = require('../src/models/courseTeacherModel');
const { setAccountLookup } = require('../src/middlewares/authMiddleware');

// ---- DB giả ----
const users = new Map();
const seed = () => {
  users.clear();
  [
    [1, 'admin1', 'Admin', 1],
    [2, 'teacher1', 'Teacher', 1],
    [3, 'learner1', 'Learner', 1],
    [4, 'learner2', 'Learner', 0]
  ].forEach(([id, username, role, is_active]) =>
    users.set(id, { id, username, full_name: null, email: `${username}@test.com`, phone: null, role, avatar_url: null, is_active, has_google: 0, created_at: new Date(), updated_at: new Date() })
  );
};
setAccountLookup(async (id) => {
  const u = users.get(Number(id));
  return u ? { role: u.role, is_active: u.is_active } : null;
});
Object.assign(adminUserModel, {
  async listUsers({ search, role, status, page, limit }) {
    let rows = [...users.values()];
    if (search) rows = rows.filter((u) => u.username.includes(search) || u.email.includes(search));
    if (role) rows = rows.filter((u) => u.role === role);
    if (status) rows = rows.filter((u) => Boolean(u.is_active) === (status === 'active'));
    return { rows: rows.slice((page - 1) * limit, page * limit), total: rows.length };
  },
  async getStats() {
    const all = [...users.values()];
    return { total: all.length, active: all.filter((u) => u.is_active).length, locked: all.filter((u) => !u.is_active).length, byRole: {} };
  },
  async findUser(id) { return users.has(id) ? { ...users.get(id) } : null; },
  async getActivity() { return { enrollments: 2, submissions: 1, exam_attempts: 0, discussions: 3 }; },
  async listEnrollments() { return [{ id: 7, title: 'Khóa A', level: 'A1', progress_percentage: 40 }]; },
  async countActiveAdmins() { return [...users.values()].filter((u) => u.role === 'Admin' && u.is_active).length; },
  async updateRole(id, role) { users.get(id).role = role; },
  async updateActive(id, isActive) { users.get(id).is_active = isActive ? 1 : 0; }
});

courseTeacherModel.listCoursesOfTeacher = async () => [{ id: 7, title: 'Khóa A', assignment: 'assigned' }];

const tokenFor = (id, role) => jwt.sign({ userId: id, email: `u${id}@test.com`, role }, process.env.JWT_SECRET);

let server;
let port;
const call = (method, path, token, body) =>
  new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(
      { host: '127.0.0.1', port, method, path, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) } },
      (res) => {
        let raw = '';
        res.on('data', (c) => { raw += c; });
        res.on('end', () => resolve({ status: res.statusCode, body: raw ? JSON.parse(raw) : {} }));
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });

const admin = () => tokenFor(1, 'Admin');

const tests = [
  ['chưa đăng nhập → 401, Learner/Teacher → 403', async () => {
    assert.strictEqual((await call('GET', '/api/admin/users')).status, 401);
    assert.strictEqual((await call('GET', '/api/admin/users', tokenFor(3, 'Learner'))).status, 403);
    assert.strictEqual((await call('GET', '/api/admin/users', tokenFor(2, 'Teacher'))).status, 403);
  }],
  ['token tự nhận Admin nhưng DB là Learner → 403 (vai trò lấy từ DB)', async () => {
    assert.strictEqual((await call('GET', '/api/admin/users', tokenFor(3, 'Admin'))).status, 403);
  }],
  ['Admin xem danh sách có lọc + phân trang', async () => {
    const res = await call('GET', '/api/admin/users?role=Learner&status=locked&limit=5', admin());
    assert.strictEqual(res.status, 200);
    assert.deepStrictEqual(res.body.data.users.map((u) => u.id), [4]);
    assert.strictEqual(res.body.data.users[0].is_active, false);
    assert.strictEqual(res.body.data.pagination.totalCount, 1);
    assert.ok(!('password_hash' in res.body.data.users[0]));
  }],
  ['xem chi tiết kèm số liệu hoạt động; id lạ → 404, id sai định dạng → 400', async () => {
    const res = await call('GET', '/api/admin/users/3', admin());
    assert.strictEqual(res.body.data.activity.discussions, 3);
    assert.strictEqual(res.body.data.enrolledCourses[0].title, 'Khóa A');
    assert.deepStrictEqual(res.body.data.teachingCourses, []); // học viên không phụ trách khóa nào
    const teacher = await call('GET', '/api/admin/users/2', admin());
    assert.strictEqual(teacher.body.data.teachingCourses[0].assignment, 'assigned');
    assert.strictEqual((await call('GET', '/api/admin/users/999', admin())).status, 404);
    assert.strictEqual((await call('GET', '/api/admin/users/abc', admin())).status, 400);
  }],
  ['đổi vai trò; vai trò lạ → 400; tự đổi chính mình → 409', async () => {
    const res = await call('PATCH', '/api/admin/users/3/role', admin(), { role: 'Teacher' });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(users.get(3).role, 'Teacher');
    assert.strictEqual((await call('PATCH', '/api/admin/users/3/role', admin(), { role: 'Boss' })).status, 400);
    assert.strictEqual((await call('PATCH', '/api/admin/users/1/role', admin(), { role: 'Learner' })).status, 409);
  }],
  ['khóa tài khoản → token cũ của người đó bị chặn ngay (403 ACCOUNT_LOCKED)', async () => {
    const learnerToken = tokenFor(3, 'Teacher');
    assert.strictEqual((await call('GET', '/api/admin/users/3', learnerToken)).status, 403); // Teacher không phải Admin
    const res = await call('PATCH', '/api/admin/users/3/status', admin(), { is_active: false });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.data.is_active, false);
    const blocked = await call('GET', '/api/admin/users', learnerToken);
    assert.strictEqual(blocked.status, 403);
    assert.strictEqual(blocked.body.code, 'ACCOUNT_LOCKED');
  }],
  ['mở khóa → dùng lại được; is_active không phải boolean → 400', async () => {
    assert.strictEqual((await call('PATCH', '/api/admin/users/3/status', admin(), { is_active: 'yes' })).status, 400);
    const res = await call('PATCH', '/api/admin/users/3/status', admin(), { is_active: true });
    assert.strictEqual(res.body.data.is_active, true);
  }],
  ['hạ quyền Admin khác → token cũ của người đó mất quyền Admin ngay', async () => {
    users.set(5, { ...users.get(2), id: 5, username: 'admin2', role: 'Admin', is_active: 1 });
    assert.strictEqual((await call('PATCH', '/api/admin/users/5/role', admin(), { role: 'Teacher' })).status, 200);
    assert.strictEqual((await call('GET', '/api/admin/users', tokenFor(5, 'Admin'))).status, 403);
  }],
  ['service không cho khóa / hạ quyền Admin hoạt động cuối cùng', async () => {
    const adminUserService = require('../src/services/adminUserService');
    const original = adminUserModel.countActiveAdmins;
    adminUserModel.countActiveAdmins = async () => 1; // vd. người thao tác vừa bị khóa nhưng còn cache
    users.set(6, { ...users.get(2), id: 6, username: 'admin3', role: 'Admin', is_active: 1 });
    try {
      await assert.rejects(adminUserService.setActive(1, 6, false), (e) => e.statusCode === 409);
      await assert.rejects(adminUserService.changeRole(1, 6, 'Learner'), (e) => e.statusCode === 409);
      assert.strictEqual(users.get(6).role, 'Admin');
    } finally {
      adminUserModel.countActiveAdmins = original;
    }
  }],
  ['tài khoản đã bị xóa khỏi DB → 401', async () => {
    const res = await call('GET', '/api/admin/users', tokenFor(77, 'Admin'));
    assert.strictEqual(res.status, 401);
    assert.strictEqual(res.body.code, 'ACCOUNT_NOT_FOUND');
  }]
];

(async () => {
  seed();
  server = app.listen(0);
  port = server.address().port;
  let failed = 0;
  console.log('🧪 [Test Suite] Quản trị tài khoản (phân quyền, khóa / mở khóa)');
  for (const [name, fn] of tests) {
    try {
      await fn();
      console.log(`  ✅ ${name}`);
    } catch (err) {
      failed += 1;
      console.error(`  ❌ ${name}\n     ${err.message}`);
    }
  }
  server.close();
  console.log(`\n${tests.length - failed}/${tests.length} test đạt`);
  process.exit(failed > 0 ? 1 : 0);
})();
