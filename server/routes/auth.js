const express = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const { pool } = require('../db');
const { ensureCsrfToken, verifyCsrf, asyncHandler } = require('../middleware');

const router = express.Router();
const loginLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many sign-in attempts. Wait a few minutes and try again.' } });

router.get('/session', ensureCsrfToken, (req, res) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: process.env.APP_TIMEZONE || 'Asia/Kolkata' }).format(new Date());
  res.json({ admin: req.session.admin || null, student: req.session.student || null, csrfToken: req.session.csrfToken, today });
});

router.post('/login', loginLimit, verifyCsrf, asyncHandler(async (req, res) => {
  const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!username || !password || username.length > 80 || password.length > 1024) return res.status(400).json({ error: 'Enter your username and password.' });

  const result = await pool.query('SELECT id, username, password_hash FROM admins WHERE username = $1', [username]);
  const admin = result.rows[0];
  if (!admin || !(await bcrypt.compare(password, admin.password_hash))) return res.status(401).json({ error: 'The username or password is incorrect.' });

  await new Promise((resolve, reject) => req.session.regenerate(error => error ? reject(error) : resolve()));
  req.session.admin = { id: admin.id, username: admin.username };
  req.session.role = 'admin';
  req.session.csrfToken = require('node:crypto').randomBytes(32).toString('hex');
  await new Promise((resolve, reject) => req.session.save(error => error ? reject(error) : resolve()));
  res.json({ admin: req.session.admin, csrfToken: req.session.csrfToken });
}));

router.post('/logout', verifyCsrf, (req, res, next) => {
  req.session.destroy(error => {
    if (error) return next(error);
    res.clearCookie('attendance.sid');
    res.json({ ok: true });
  });
});

module.exports = router;
