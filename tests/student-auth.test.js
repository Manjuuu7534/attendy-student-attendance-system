const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const session = require('express-session');
process.env.SESSION_SECRET = 'student-auth-test-secret-at-least-32-characters-long';
process.env.APP_TIMEZONE = 'UTC';
const { pool } = require('../server/db');
const { createApp } = require('../server/app');

test('student accounts are private, role-scoped, and support login, password change, reports and logout', async t => {
  const password = 'StudentPassword123!';
  const hash = await bcrypt.hash(password, 4);
  const adminPassword = 'AdminTestPassword123!';
  const adminHash = await bcrypt.hash(adminPassword, 4);
  const accounts = new Map([[1, { password_hash: hash, is_active: true }], [2, { password_hash: hash, is_active: true }]]);
  let currentStudentId = null;
  pool.query = async (sql, values = []) => {
    const q = sql.replace(/\s+/g, ' ').trim();
    if (q.startsWith('SELECT id, username, password_hash FROM admins')) return values[0] === 'admin' ? { rows: [{ id: 1, username: 'admin', password_hash: adminHash }], rowCount: 1 } : { rows: [], rowCount: 0 };
    if (q.startsWith('INSERT INTO student_accounts')) {
      const id = Number(values[0]); if (accounts.has(id)) throw Object.assign(Error('duplicate'), { code: '23505' });
      accounts.set(id, { password_hash: values[1], is_active: true }); return { rows: [{ student_id: id, is_active: true }], rowCount: 1 };
    }
    if (q.includes('FROM students s JOIN student_accounts a')) {
      const found = values[0] === 'R-1' ? 1 : values[0] === 'R-2' ? 2 : values[0] === 'R-3' ? 3 : null;
      return found ? { rows: [{ id: found, roll_number: `R-${found}`, full_name: `Student ${found}`, department: 'Science', study_year: 2, class_name: 'Year 2', password_hash: accounts.get(found).password_hash, is_active: accounts.get(found).is_active }], rowCount: 1 } : { rows: [], rowCount: 0 };
    }
    if (q.startsWith('SELECT is_active FROM student_accounts')) return { rows: accounts.has(Number(values[0])) ? [{ is_active: accounts.get(Number(values[0])).is_active }] : [], rowCount: accounts.has(Number(values[0])) ? 1 : 0 };
    if (q.startsWith('SELECT id, roll_number, full_name, department, study_year, class_name FROM students')) return { rows: [{ id: values[0], roll_number: `R-${values[0]}`, full_name: `Student ${values[0]}`, department: 'Science', study_year: 2, class_name: 'Year 2' }], rowCount: 1 };
    if (q.startsWith('WITH workdays AS')) return { rows: [{ total: 3, present: values[0] === 1 ? 2 : 1, absent: values[0] === 1 ? 1 : 2 }], rowCount: 1 };
    if (q.startsWith('SELECT attendance_date, status FROM attendance WHERE student_id = $1 ORDER BY attendance_date DESC')) return { rows: [{ attendance_date: '2026-12-18', status: values[0] === 1 ? 'Present' : 'Absent' }], rowCount: 1 };
    if (q.startsWith('SELECT attendance_date, status FROM attendance WHERE student_id = $1 AND attendance_date')) return { rows: [{ attendance_date: '2026-12-18', status: values[0] === 1 ? 'Present' : 'Absent' }], rowCount: 1 };
    if (q.startsWith('SELECT COUNT(DISTINCT attendance_date)::int AS total FROM attendance WHERE')) return { rows: [{ total: 1 }], rowCount: 1 };
    if (q.startsWith('SELECT password_hash FROM student_accounts')) return { rows: [{ password_hash: accounts.get(Number(values[0])).password_hash }], rowCount: 1 };
    if (q.startsWith('UPDATE student_accounts SET password_hash')) { accounts.get(Number(values[1])).password_hash = values[0]; return { rows: [], rowCount: 1 }; }
    if (q.startsWith('UPDATE student_accounts SET is_active')) { const row = accounts.get(Number(values[1])); if (!row) return { rows: [], rowCount: 0 }; row.is_active = values[0]; return { rows: [{ student_id: Number(values[1]), is_active: row.is_active }], rowCount: 1 }; }
    if (q.startsWith('SELECT 1')) return { rows: [{ '?column?': 1 }], rowCount: 1 };
    throw Error(`Unhandled test query: ${q}`);
  };
  pool.connect = async () => ({ query: async () => ({ rows: [], rowCount: 0 }), release() {} });

  const app = createApp({ store: new session.MemoryStore() }); const server = app.listen(0);
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve)); const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';
  async function req(path, { method = 'GET', body, csrf } = {}) {
    const headers = {}; if (cookie) headers.Cookie = cookie; if (body !== undefined) headers['Content-Type'] = 'application/json'; if (csrf) headers['X-CSRF-Token'] = csrf;
    const response = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = response.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    return { status: response.status, data: await response.json() };
  }
  let response = await req('/api/student-auth/session'); const csrf = response.data.csrfToken;
  response = await req('/api/student-auth/login', { method: 'POST', csrf, body: { roll_number: 'R-1', password: 'wrong-password' } }); assert.equal(response.status, 401);
  response = await req('/api/student-auth/login', { method: 'POST', csrf, body: { roll_number: 'R-1', password } }); assert.equal(response.status, 200); assert.equal(response.data.student.roll_number, 'R-1'); let studentCsrf = response.data.csrfToken;
  response = await req('/api/students'); assert.equal(response.status, 403, 'student cannot access admin directory API');
  response = await req('/api/dashboard'); assert.equal(response.status, 403, 'student cannot access admin dashboard API');
  response = await req('/api/student/dashboard'); assert.equal(response.status, 200); assert.equal(response.data.student.roll_number, 'R-1'); assert.deepEqual([response.data.stats.total, response.data.stats.present, response.data.stats.absent], [3, 2, 1]);
  response = await req('/api/student/reports/monthly?month=2026-12'); assert.equal(response.status, 200); assert.equal(response.data.records[0].status, 'Present');
  response = await req('/api/student/attendance?student_id=2'); assert.equal(response.status, 200); assert.equal(response.data.records[0].status, 'Present', 'client student_id cannot change the authenticated scope');
  response = await req('/api/student-auth/change-password', { method: 'POST', csrf: studentCsrf, body: { current_password: 'wrong-current-password', new_password: 'NewStudentPassword123!' } }); assert.equal(response.status, 401);
  response = await req('/api/student-auth/change-password', { method: 'POST', csrf: studentCsrf, body: { current_password: password, new_password: 'NewStudentPassword123!' } }); assert.equal(response.status, 200);
  assert.equal(await bcrypt.compare('NewStudentPassword123!', accounts.get(1).password_hash), true);
  response = await req('/api/student-auth/logout', { method: 'POST', csrf: studentCsrf }); assert.equal(response.status, 200);
  response = await req('/api/student/dashboard'); assert.equal(response.status, 401, 'logout destroys the authenticated student session');
  response = await req('/api/student-auth/session');
  response = await req('/api/student-auth/login', { method: 'POST', csrf: response.data.csrfToken, body: { roll_number: 'R-1', password: 'NewStudentPassword123!' } }); assert.equal(response.status, 200, 'changed password can authenticate'); studentCsrf = response.data.csrfToken;
  response = await req('/api/student-auth/logout', { method: 'POST', csrf: studentCsrf }); assert.equal(response.status, 200);
  response = await req('/api/student-auth/session'); response = await req('/api/student-auth/login', { method: 'POST', csrf: response.data.csrfToken, body: { roll_number: 'R-2', password } }); assert.equal(response.status, 200);
  response = await req('/api/student/dashboard'); assert.equal(response.data.student.roll_number, 'R-2'); assert.equal(response.data.stats.present, 1, 'student 2 receives only their own statistics');
  response = await req('/api/student-auth/session'); response = await req('/api/student-auth/logout', { method: 'POST', csrf: response.data.csrfToken }); assert.equal(response.status, 200);
  response = await req('/api/session');
  response = await req('/api/login', { method: 'POST', csrf: response.data.csrfToken, body: { username: 'admin', password: adminPassword } }); assert.equal(response.status, 200, 'existing admin login still works');
  const adminCsrf = response.data.csrfToken;
  response = await req('/api/students/3/account', { method: 'POST', csrf: adminCsrf, body: { password: 'TemporaryStudent123!' } }); assert.equal(response.status, 201, 'admin can create one account for a student'); assert.equal(JSON.stringify(response.data).includes('password_hash'), false);
  response = await req('/api/students/3/account', { method: 'POST', csrf: adminCsrf, body: { password: 'TemporaryStudent123!' } }); assert.equal(response.status, 409, 'account creation does not replace an existing account');
  assert.equal(await bcrypt.compare('TemporaryStudent123!', accounts.get(3).password_hash), true, 'created account stores a bcrypt hash');
  response = await req('/api/students/3/account/reset-password', { method: 'POST', csrf: adminCsrf, body: { password: 'ResetStudentPassword123!' } }); assert.equal(response.status, 200, 'admin can reset a student password');
  response = await req('/api/logout', { method: 'POST', csrf: adminCsrf }); assert.equal(response.status, 200);
  response = await req('/api/session'); response = await req('/api/student-auth/login', { method: 'POST', csrf: response.data.csrfToken, body: { roll_number: 'R-3', password: 'ResetStudentPassword123!' } }); assert.equal(response.status, 200, 'reset password works for student sign-in'); const student3Cookie = cookie;
  cookie = '';
  response = await req('/api/session'); response = await req('/api/login', { method: 'POST', csrf: response.data.csrfToken, body: { username: 'admin', password: adminPassword } }); assert.equal(response.status, 200);
  response = await req('/api/students/3/account/status', { method: 'PATCH', csrf: response.data.csrfToken, body: { is_active: false } }); assert.equal(response.status, 200, 'admin can deactivate a student account');
  cookie = student3Cookie;
  response = await req('/api/student/dashboard'); assert.equal(response.status, 403, 'deactivation blocks an existing student session on its next API call');
  assert.equal(accounts.has(1) && accounts.has(2), true, 'each account remains linked to an existing student');
});
