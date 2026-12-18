const express = require('express');
const { pool } = require('../db');
const { asyncHandler, validDate } = require('../middleware');

const router = express.Router();
router.get('/', asyncHandler(async (req, res) => {
  const date = req.query.date || new Intl.DateTimeFormat('en-CA', { timeZone: process.env.APP_TIMEZONE || 'Asia/Kolkata' }).format(new Date());
  if (!validDate(date)) return res.status(400).json({ error: 'Choose a valid date.' });
  const stats = await pool.query(
    `SELECT COUNT(s.id)::int AS total,
            COUNT(a.id) FILTER (WHERE a.status = 'Present')::int AS present,
            COUNT(a.id) FILTER (WHERE a.status = 'Absent')::int AS absent,
            COUNT(a.id)::int AS marked
       FROM students s LEFT JOIN attendance a ON a.student_id = s.id AND a.attendance_date = $1`, [date]);
  const recent = await pool.query(
    `SELECT s.full_name, s.roll_number, s.class_name, a.status, a.marked_at
       FROM attendance a JOIN students s ON s.id = a.student_id
      WHERE a.attendance_date = $1 ORDER BY a.marked_at DESC LIMIT 6`, [date]);
  res.json({ date, stats: stats.rows[0], attendancePercentage: stats.rows[0].total ? Math.round(stats.rows[0].present / stats.rows[0].total * 100) : 0, recent: recent.rows });
}));

module.exports = router;
