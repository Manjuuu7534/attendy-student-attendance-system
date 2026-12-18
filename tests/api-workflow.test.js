const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const expressSession = require('express-session');

process.env.SESSION_SECRET = 'route-test-secret-that-is-at-least-32-characters';
process.env.APP_TIMEZONE = 'UTC';
const { pool } = require('../server/db');
const { createApp } = require('../server/app');
const { createAdmin } = require('../server/admin');

test('HTTP workflow covers login/logout, student CRUD/search, attendance, reports, and dashboard', async t => {
  const adminPassword = 'RouteTestPassword123!';
  let admin = null;
  const state = { students: [], attendance: [], nextStudentId: 1 };
  const pgError = code => Object.assign(new Error('mock database constraint'), { code });

  pool.query = async (sql, values = []) => {
    const query = sql.replace(/\s+/g, ' ').trim();
    if (query.startsWith('INSERT INTO admins')) {
      if (admin && admin.username === values[0]) return { rows: [], rowCount: 0 };
      admin = { id: '1', username: values[0], password_hash: values[1] };
      return { rows: [{ id: admin.id }], rowCount: 1 };
    }
    if (query.startsWith('SELECT id, username, password_hash FROM admins')) return { rows: values[0] === admin.username ? [admin] : [], rowCount: values[0] === admin.username ? 1 : 0 };
    if (query.startsWith('SELECT s.id, s.roll_number, s.full_name, s.email, s.class_name, s.department')) {
      const search = values[0].toLowerCase();
      const rows = state.students.filter(student => !search || student.full_name.toLowerCase().includes(search) || student.roll_number.toLowerCase().includes(search));
      return { rows, rowCount: rows.length };
    }
    if (query.startsWith('INSERT INTO students')) {
      if (state.students.some(student => student.roll_number === values[0])) throw pgError('23505');
      const student = { id: String(state.nextStudentId++), roll_number: values[0], full_name: values[1], email: values[2], class_name: values[3], department: values[4], study_year: values[5], has_account: false, account_active: null };
      state.students.push(student);
      return { rows: [student], rowCount: 1 };
    }
    if (query.startsWith('UPDATE students SET')) {
      const [roll, name, email, className, department, studyYear, id] = values;
      if (state.students.some(student => student.roll_number === roll && student.id !== String(id))) throw pgError('23505');
      const student = state.students.find(row => row.id === String(id));
      if (!student) return { rows: [], rowCount: 0 };
      Object.assign(student, { roll_number: roll, full_name: name, email, class_name: className, department, study_year: studyYear });
      return { rows: [student], rowCount: 1 };
    }
    if (query.startsWith('DELETE FROM students')) {
      const id = String(values[0]); const before = state.students.length;
      state.students = state.students.filter(student => student.id !== id);
      state.attendance = state.attendance.filter(record => record.student_id !== id);
      return { rows: [], rowCount: before - state.students.length };
    }
    if (query.startsWith('SELECT COUNT(s.id)::int AS total')) {
      const date = values[0]; const records = state.attendance.filter(record => record.attendance_date === date);
      const stats = { total: state.students.length, present: records.filter(row => row.status === 'Present').length, absent: records.filter(row => row.status === 'Absent').length, marked: records.length };
      return { rows: [stats], rowCount: 1 };
    }
    if (query.startsWith('SELECT s.full_name, s.roll_number, s.class_name, a.status, a.marked_at')) {
      const records = state.attendance.filter(record => record.attendance_date === values[0]).map(record => {
        const student = state.students.find(row => row.id === record.student_id);
        return { ...student, status: record.status, marked_at: record.marked_at };
      }).sort((a, b) => b.marked_at - a.marked_at).slice(0, 6);
      return { rows: records, rowCount: records.length };
    }
    if (query.startsWith('SELECT s.id, s.roll_number, s.full_name, s.class_name, a.status')) {
      const rows = state.students.map(student => ({ ...student, status: state.attendance.find(row => row.student_id === student.id && row.attendance_date === values[0])?.status || null }));
      return { rows, rowCount: rows.length };
    }
    if (query.startsWith('SELECT s.id, s.full_name, s.roll_number, s.class_name, a.status')) {
      const rows = state.students.map(student => ({ ...student, status: state.attendance.find(row => row.student_id === student.id && row.attendance_date === values[0])?.status || null }));
      return { rows, rowCount: rows.length };
    }
    if (query.startsWith('SELECT s.id, s.full_name, s.roll_number, s.class_name, COUNT(a.id)::int AS marked_days')) {
      const start = values[0]; const month = start.slice(0, 7);
      const rows = state.students.map(student => {
        const records = state.attendance.filter(row => row.student_id === student.id && row.attendance_date.startsWith(month));
        return { ...student, marked_days: records.length, present_days: records.filter(row => row.status === 'Present').length, absent_days: records.filter(row => row.status === 'Absent').length };
      });
      return { rows, rowCount: rows.length };
    }
    if (query === 'SELECT 1') return { rows: [{ '?column?': 1 }], rowCount: 1 };
    throw new Error(`Unhandled mock query: ${query}`);
  };

  await createAdmin(pool, 'route-admin', adminPassword);
  admin.password_hash = admin.password_hash.replace(/^\$2a\$/, '$2y$');
  assert.equal(await bcrypt.compare(adminPassword, admin.password_hash), true, 'admin bootstrap stores a bcrypt hash');
  const originalAdminHash = admin.password_hash;
  await assert.rejects(createAdmin(pool, 'route-admin', 'ReplacementPassword123!'), /already exists/);
  assert.equal(admin.password_hash, originalAdminHash, 'bootstrap does not overwrite an existing admin');

  pool.connect = async () => ({
    query: async (sql, values = []) => {
      const query = sql.replace(/\s+/g, ' ').trim();
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(query)) return { rows: [], rowCount: 0 };
      if (query.startsWith('INSERT INTO attendance')) {
        const [studentId, date, status] = values.map(String);
        if (!state.students.some(student => student.id === studentId)) throw pgError('23503');
        const existing = state.attendance.find(record => record.student_id === studentId && record.attendance_date === date);
        if (existing) Object.assign(existing, { status, marked_at: new Date() });
        else state.attendance.push({ student_id: studentId, attendance_date: date, status, marked_at: new Date() });
        return { rows: [], rowCount: 1 };
      }
      throw new Error(`Unhandled mock client query: ${query}`);
    },
    release() {},
  });

  const app = createApp({ store: new expressSession.MemoryStore() });
  const server = app.listen(0);
  t.after(() => new Promise(resolve => server.close(resolve)));
  await new Promise(resolve => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';
  async function request(path, { method = 'GET', body, csrf } = {}) {
    const headers = {};
    if (cookie) headers.Cookie = cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (csrf) headers['X-CSRF-Token'] = csrf;
    const response = await fetch(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const setCookie = response.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    return { status: response.status, data: await response.json() };
  }

  const session = await request('/api/session');
  assert.equal(session.status, 200);
  assert.equal(session.data.admin, null);
  let response = await request('/api/students');
  assert.equal(response.status, 401, 'student routes require authentication');

  response = await request('/api/login', { method: 'POST', csrf: session.data.csrfToken, body: { username: admin.username, password: 'wrong-password-123' } });
  assert.equal(response.status, 401, 'invalid credentials are rejected');
  response = await request('/api/login', { method: 'POST', csrf: session.data.csrfToken, body: { username: admin.username, password: adminPassword } });
  assert.equal(response.status, 200);
  assert.equal(response.data.admin.username, admin.username);
  let csrf = response.data.csrfToken;

  response = await request('/api/students', { method: 'POST', csrf, body: { full_name: 'Taylor Reed', roll_number: 'T-100', class_name: 'Year 1', email: '' } });
  assert.equal(response.status, 201);
  const studentId = response.data.student.id;
  response = await request('/api/students', { method: 'POST', csrf, body: { full_name: 'Other Name', roll_number: 'T-100', class_name: 'Year 1' } });
  assert.equal(response.status, 409, 'duplicate roll numbers are rejected');

  response = await request('/api/students?q=taylor');
  assert.equal(response.status, 200);
  assert.equal(response.data.students.length, 1, 'search matches names');
  response = await request('/api/students?q=T-100');
  assert.equal(response.data.students.length, 1, 'search matches roll numbers');
  response = await request(`/api/students/${studentId}`, { method: 'PUT', csrf, body: { full_name: 'Taylor Reed Updated', roll_number: 'T-101', class_name: 'Year 2', email: 'taylor@example.edu' } });
  assert.equal(response.status, 200);
  assert.equal(response.data.student.class_name, 'Year 2');

  const date = '2026-12-18'; const month = '2026-12';
  response = await request(`/api/dashboard?date=${date}`);
  assert.equal(response.data.stats.total, 1);
  assert.equal(response.data.attendancePercentage, 0);
  response = await request(`/api/attendance?date=${date}`);
  assert.equal(response.data.students[0].status, null);
  response = await request('/api/attendance', { method: 'POST', csrf, body: { date, records: [] } });
  assert.equal(response.status, 400, 'empty attendance submissions are rejected');
  response = await request('/api/attendance', { method: 'POST', csrf, body: { date, records: [{ student_id: studentId, status: 'Present' }] } });
  assert.equal(response.status, 200);
  response = await request('/api/attendance', { method: 'POST', csrf, body: { date, records: [{ student_id: studentId, status: 'Present' }, { student_id: studentId, status: 'Absent' }] } });
  assert.equal(response.status, 400, 'duplicate student records in one submission are rejected');
  response = await request('/api/attendance', { method: 'POST', csrf, body: { date, records: [{ student_id: studentId, status: 'Absent' }] } });
  assert.equal(response.status, 200, 'marking the same student/date again updates the existing record');
  assert.equal(state.attendance.length, 1, 'the same student/date has one attendance row');

  response = await request(`/api/dashboard?date=${date}`);
  assert.deepEqual([response.data.stats.present, response.data.stats.absent, response.data.attendancePercentage], [0, 1, 0]);
  response = await request(`/api/reports?type=daily&date=${date}`);
  assert.deepEqual([response.data.summary.present, response.data.summary.absent], [0, 1]);
  response = await request(`/api/reports?type=monthly&month=${month}`);
  assert.equal(response.data.summary.records, 1);
  assert.equal(response.data.students[0].absent_days, 1);

  response = await request('/api/students', { method: 'POST', csrf, body: { full_name: 'Morgan Vale', roll_number: 'M-200', class_name: 'Year 1' } });
  assert.equal(response.status, 201);
  response = await request(`/api/students/${studentId}`, { method: 'DELETE', csrf });
  assert.equal(response.status, 200);
  assert.equal(state.attendance.length, 0, 'deleting a student cascades attendance records');

  response = await request('/api/logout', { method: 'POST', csrf });
  assert.equal(response.status, 200);
  response = await request('/api/students');
  assert.equal(response.status, 401, 'logout removes access to private APIs');
});
