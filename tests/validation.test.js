const test = require('node:test');
const assert = require('node:assert/strict');
const { validDate, validMonth, validateStudent, validateAttendance } = require('../server/validation');
const { requireAuth, verifyCsrf } = require('../server/middleware');

test('date and month inputs reject impossible calendar values', () => {
  assert.equal(validDate('2026-12-18'), true);
  assert.equal(validDate('2026-02-30'), false);
  assert.equal(validDate('18-12-2026'), false);
  assert.equal(validDate('0000-01-01'), false);
  assert.equal(validMonth('2026-12'), true);
  assert.equal(validMonth('2026-13'), false);
  assert.equal(validMonth('0000-12'), false);
});

test('student validation trims fields and allows an optional email', () => {
  assert.deepEqual(validateStudent({ full_name: '  Jordan Lee ', roll_number: ' JL-1 ', class_name: '  Year 1 ', email: ' jordan@example.edu ' }), {
    full_name: 'Jordan Lee', roll_number: 'JL-1', class_name: 'Year 1', email: 'jordan@example.edu', department: '', study_year: null,
  });
  assert.equal(validateStudent({ full_name: 'Jordan', roll_number: 'JL-1', class_name: 'Year 1' }).email, '');
  assert.throws(() => validateStudent({ full_name: '', roll_number: 'JL-1', class_name: 'Year 1' }), { status: 400 });
  assert.throws(() => validateStudent({ full_name: 'Jordan', roll_number: 'JL-1', class_name: 'Year 1', email: 'invalid' }), { status: 400 });
});

test('attendance payload accepts one status per student and rejects duplicates or invalid statuses', () => {
  assert.equal(validateAttendance('2026-12-18', [{ student_id: 1, status: 'Present' }, { student_id: '2', status: 'Absent' }]), true);
  assert.equal(validateAttendance('2026-12-18', []), false);
  assert.equal(validateAttendance('2026-12-18', [{ student_id: 1, status: 'Present' }, { student_id: 1, status: 'Absent' }]), false);
  assert.equal(validateAttendance('2026-12-18', [{ student_id: 1, status: 'Late' }]), false);
  assert.equal(validateAttendance('bad-date', []), false);
});

test('CSRF middleware rejects missing, mismatched, and wrong-length tokens safely', () => {
  const token = 'a'.repeat(64);
  for (const supplied of [undefined, 'wrong', 'b'.repeat(64)]) {
    let status;
    let nextCalled = false;
    const req = { get: () => supplied, session: { csrfToken: token } };
    const res = { status(code) { status = code; return this; }, json() { return this; } };
    verifyCsrf(req, res, () => { nextCalled = true; });
    assert.equal(status, 403);
    assert.equal(nextCalled, false);
  }
});

test('CSRF middleware accepts the session token and auth middleware guards private routes', () => {
  const token = 'a'.repeat(64);
  let nextCalled = false;
  verifyCsrf({ get: () => token, session: { csrfToken: token } }, { status() { return this; }, json() { return this; } }, () => { nextCalled = true; });
  assert.equal(nextCalled, true);

  let status;
  requireAuth({ session: {} }, { status(code) { status = code; return this; }, json() { return this; } }, () => assert.fail('Unauthenticated request must not continue.'));
  assert.equal(status, 401);
});
