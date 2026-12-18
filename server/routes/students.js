const express = require('express');
const { pool } = require('../db');
const { asyncHandler } = require('../middleware');
const { validateStudent } = require('../validation');

const router = express.Router();

router.get('/', asyncHandler(async (req, res) => {
  const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const result = await pool.query(
    `SELECT s.id, s.roll_number, s.full_name, s.email, s.class_name, s.department, s.study_year,
            a.is_active AS account_active, (a.student_id IS NOT NULL) AS has_account
       FROM students s LEFT JOIN student_accounts a ON a.student_id = s.id
      WHERE $1 = '' OR s.full_name ILIKE $2 OR s.roll_number ILIKE $2
      ORDER BY s.full_name`, [search, `%${search}%`]);
  res.json({ students: result.rows });
}));

router.post('/', asyncHandler(async (req, res) => {
  const student = validateStudent(req.body);
  const result = await pool.query(
    'INSERT INTO students (roll_number, full_name, email, class_name, department, study_year) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, roll_number, full_name, email, class_name, department, study_year',
    [student.roll_number, student.full_name, student.email || null, student.class_name, student.department, student.study_year]);
  res.status(201).json({ student: result.rows[0] });
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const student = validateStudent(req.body);
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid student ID.' });
  const result = await pool.query(
    `UPDATE students SET roll_number = $1, full_name = $2, email = $3, class_name = $4, department = $5, study_year = $6, updated_at = CURRENT_TIMESTAMP
      WHERE id = $7 RETURNING id, roll_number, full_name, email, class_name, department, study_year`,
    [student.roll_number, student.full_name, student.email || null, student.class_name, student.department, student.study_year, id]);
  if (!result.rowCount) return res.status(404).json({ error: 'Student not found.' });
  res.json({ student: result.rows[0] });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid student ID.' });
  const result = await pool.query('DELETE FROM students WHERE id = $1', [id]);
  if (!result.rowCount) return res.status(404).json({ error: 'Student not found.' });
  res.json({ ok: true });
}));

module.exports = router;
