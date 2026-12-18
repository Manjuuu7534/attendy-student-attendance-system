const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('../db');
const { asyncHandler } = require('../middleware');
const router = express.Router();
function password(body) {
  const value = typeof body?.password === 'string' ? body.password : '';
  if (Buffer.byteLength(value, 'utf8') < 12 || Buffer.byteLength(value, 'utf8') > 72) { const e = new Error('Password must be at least 12 characters and no more than 72 UTF-8 bytes.'); e.status = 400; throw e; }
  return value;
}
router.post('/:id/account', asyncHandler(async (req, res) => {
  const id = Number(req.params.id); if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid student ID.' });
  const pass = password(req.body); const hash = await bcrypt.hash(pass, 12);
  let result;
  try { result = await pool.query('INSERT INTO student_accounts (student_id, password_hash) VALUES ($1, $2) RETURNING student_id, is_active', [id, hash]); }
  catch (error) { if (error.code === '23505') return res.status(409).json({ error: 'A login account already exists for this student.' }); throw error; }
  res.status(201).json({ account: result.rows[0] });
}));
router.post('/:id/account/reset-password', asyncHandler(async (req, res) => {
  const id = Number(req.params.id); if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid student ID.' });
  const hash = await bcrypt.hash(password(req.body), 12);
  const result = await pool.query('UPDATE student_accounts SET password_hash = $1, password_changed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE student_id = $2 RETURNING student_id', [hash, id]);
  if (!result.rowCount) return res.status(404).json({ error: 'Student login account not found.' });
  res.json({ ok: true });
}));
router.patch('/:id/account/status', asyncHandler(async (req, res) => {
  const id = Number(req.params.id); if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid student ID.' });
  if (typeof req.body?.is_active !== 'boolean') return res.status(400).json({ error: 'Choose an account status.' });
  const result = await pool.query('UPDATE student_accounts SET is_active = $1, updated_at = CURRENT_TIMESTAMP WHERE student_id = $2 RETURNING student_id, is_active', [req.body.is_active, id]);
  if (!result.rowCount) return res.status(404).json({ error: 'Student login account not found.' });
  res.json({ account: result.rows[0] });
}));
module.exports = router;
