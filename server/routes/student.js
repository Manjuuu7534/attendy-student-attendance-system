const express = require('express');
const { pool } = require('../db');
const { asyncHandler, validMonth } = require('../middleware');
const router = express.Router();
router.get('/dashboard', asyncHandler(async (req, res) => {
  const id = req.session.student.id;
  const profile = await pool.query('SELECT id, roll_number, full_name, department, study_year, class_name FROM students WHERE id = $1', [id]);
  if (!profile.rowCount) return res.status(404).json({ error: 'Student record not found.' });
  const stats = await pool.query(`WITH workdays AS (SELECT COUNT(DISTINCT attendance_date)::int AS total FROM attendance), own AS (SELECT COUNT(*) FILTER (WHERE status = 'Present')::int AS present, COUNT(*) FILTER (WHERE status = 'Absent')::int AS absent FROM attendance WHERE student_id = $1) SELECT workdays.total, own.present, own.absent FROM workdays CROSS JOIN own`, [id]);
  const recent = await pool.query('SELECT attendance_date, status FROM attendance WHERE student_id = $1 ORDER BY attendance_date DESC LIMIT 10', [id]);
  res.json({ student: profile.rows[0], stats: stats.rows[0], attendancePercentage: stats.rows[0].total ? Math.round(stats.rows[0].present / stats.rows[0].total * 100) : 0, recent: recent.rows });
}));
router.get('/attendance', asyncHandler(async (req, res) => {
  const month = req.query.month;
  if (month && !validMonth(month)) return res.status(400).json({ error: 'Choose a valid report month.' });
  const result = month
    ? await pool.query(`SELECT attendance_date, status FROM attendance WHERE student_id = $1 AND attendance_date >= $2::date AND attendance_date < ($2::date + INTERVAL '1 month')::date ORDER BY attendance_date`, [req.session.student.id, `${month}-01`])
    : await pool.query('SELECT attendance_date, status FROM attendance WHERE student_id = $1 ORDER BY attendance_date DESC LIMIT 100', [req.session.student.id]);
  res.json({ records: result.rows });
}));
router.get('/reports/monthly', asyncHandler(async (req, res) => {
  const month = req.query.month;
  if (!validMonth(month)) return res.status(400).json({ error: 'Choose a valid report month.' });
  const result = await pool.query(`SELECT attendance_date, status FROM attendance WHERE student_id = $1 AND attendance_date >= $2::date AND attendance_date < ($2::date + INTERVAL '1 month')::date ORDER BY attendance_date`, [req.session.student.id, `${month}-01`]);
  const totalWorkingDays = await pool.query(`SELECT COUNT(DISTINCT attendance_date)::int AS total FROM attendance WHERE attendance_date >= $1::date AND attendance_date < ($1::date + INTERVAL '1 month')::date`, [`${month}-01`]);
  const present = result.rows.filter(row => row.status === 'Present').length;
  const absent = result.rows.filter(row => row.status === 'Absent').length;
  const working = totalWorkingDays.rows[0].total;
  res.json({ month, totalWorkingDays: working, presentDays: present, absentDays: absent, attendancePercentage: working ? Math.round(present / working * 100) : 0, records: result.rows });
}));
module.exports = router;
