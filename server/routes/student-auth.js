const express = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const crypto = require('node:crypto');
const { pool } = require('../db');
const { ensureCsrfToken, verifyCsrf, asyncHandler } = require('../middleware');

const router = express.Router();
const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false });
function validPassword(password) { return typeof password === 'string' && Buffer.byteLength(password, 'utf8') >= 12 && Buffer.byteLength(password, 'utf8') <= 72; }
router.get('/session', ensureCsrfToken, (req, res) => res.json({ student: req.session.student || null, admin: req.session.admin || null, csrfToken: req.session.csrfToken }));
router.post('/login', loginLimit, verifyCsrf, asyncHandler(async (req, res) => {
  const roll = typeof req.body.roll_number === 'string' ? req.body.roll_number.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!roll || roll.length > 40 || !password || Buffer.byteLength(password, 'utf8') > 72) return res.status(400).json({ error: 'Enter your roll number and password.' });
  const result = await pool.query(`SELECT s.id, s.roll_number, s.full_name, s.department, s.study_year, s.class_name, a.password_hash, a.is_active
    FROM students s JOIN student_accounts a ON a.student_id = s.id WHERE s.roll_number = $1`, [roll]);
  const row = result.rows[0];
  if (!row || !row.is_active || !(await bcrypt.compare(password, row.password_hash))) return res.status(401).json({ error: 'The roll number or password is incorrect.' });
  await new Promise((resolve, reject) => req.session.regenerate(error => error ? reject(error) : resolve()));
  req.session.student = { id: row.id, roll_number: row.roll_number, full_name: row.full_name, department: row.department, study_year: row.study_year, class_name: row.class_name };
  req.session.role = 'student';
  req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  await new Promise((resolve, reject) => req.session.save(error => error ? reject(error) : resolve()));
  res.json({ student: req.session.student, csrfToken: req.session.csrfToken });
}));
router.post('/logout', verifyCsrf, (req, res, next) => req.session.destroy(error => { if (error) return next(error); res.clearCookie('attendance.sid'); res.json({ ok: true }); }));
router.post('/change-password', verifyCsrf, asyncHandler(async (req, res) => {
  if (!req.session.student || req.session.admin) return res.status(401).json({ error: 'Sign in with a student account.' });
  const current = typeof req.body.current_password === 'string' ? req.body.current_password : '';
  const next = typeof req.body.new_password === 'string' ? req.body.new_password : '';
  if (Buffer.byteLength(current, 'utf8') > 72) return res.status(401).json({ error: 'Current password is incorrect.' });
  if (!validPassword(next)) return res.status(400).json({ error: 'New password must be at least 12 characters and no more than 72 UTF-8 bytes.' });
  const result = await pool.query('SELECT password_hash FROM student_accounts WHERE student_id = $1 AND is_active = TRUE', [req.session.student.id]);
  if (!result.rows[0] || !(await bcrypt.compare(current, result.rows[0].password_hash))) return res.status(401).json({ error: 'Current password is incorrect.' });
  const hash = await bcrypt.hash(next, 12);
  await pool.query('UPDATE student_accounts SET password_hash = $1, password_changed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE student_id = $2', [hash, req.session.student.id]);
  res.json({ ok: true });
}));
module.exports = router;
