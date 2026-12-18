const crypto = require('node:crypto');
const { validDate, validMonth } = require('./validation');
const { pool } = require('./db');

function requireAuth(req, res, next) {
  if (req.session.student) return res.status(403).json({ error: 'Administrator access is required.' });
  if (!req.session.admin) return res.status(401).json({ error: 'Please sign in to continue.' });
  next();
}

function requireStudent(req, res, next) {
  if (req.session.admin) return res.status(403).json({ error: 'Student access is required.' });
  if (!req.session.student) return res.status(401).json({ error: 'Please sign in with a student account.' });
  pool.query('SELECT is_active FROM student_accounts WHERE student_id = $1', [req.session.student.id])
    .then(result => {
      if (result.rows[0]?.is_active) return next();
      req.session.destroy(() => {});
      res.status(403).json({ error: 'This student account is inactive.' });
    }).catch(next);
}

function ensureCsrfToken(req, res, next) {
  if (!req.session.csrfToken) req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  next();
}

function verifyCsrf(req, res, next) {
  const token = req.get('X-CSRF-Token');
  const expected = req.session.csrfToken;
  if (!token || !expected || Buffer.byteLength(token) !== Buffer.byteLength(expected) || !crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected))) {
    return res.status(403).json({ error: 'Security token expired. Refresh and try again.' });
  }
  next();
}

function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

module.exports = { requireAuth, requireStudent, ensureCsrfToken, verifyCsrf, validDate, validMonth, asyncHandler };
