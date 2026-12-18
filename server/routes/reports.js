const express = require('express');
const { pool } = require('../db');
const { asyncHandler, validDate, validMonth } = require('../middleware');

const router = express.Router();
router.get('/', asyncHandler(async (req, res) => {
  const type = req.query.type === 'monthly' ? 'monthly' : 'daily';
  if (type === 'daily') {
    const date = req.query.date;
    if (!validDate(date)) return res.status(400).json({ error: 'Choose a valid report date.' });
    const result = await pool.query(
      `SELECT s.id, s.full_name, s.roll_number, s.class_name, a.status
         FROM students s LEFT JOIN attendance a ON a.student_id = s.id AND a.attendance_date = $1
        ORDER BY s.full_name`, [date]);
    const students = result.rows;
    const present = students.filter(row => row.status === 'Present').length;
    const absent = students.filter(row => row.status === 'Absent').length;
    const total = students.length;
    const marked = present + absent;
    res.json({ type, date, students, summary: { students: total, present, absent, unmarked: total - marked, attendancePercentage: marked ? Math.round(present / marked * 100) : 0 } });
    return;
  }

  const month = req.query.month;
  if (!validMonth(month)) return res.status(400).json({ error: 'Choose a valid report month.' });
  const start = `${month}-01`;
  const result = await pool.query(
    `SELECT s.id, s.full_name, s.roll_number, s.class_name,
            COUNT(a.id)::int AS marked_days,
            COUNT(a.id) FILTER (WHERE a.status = 'Present')::int AS present_days,
            COUNT(a.id) FILTER (WHERE a.status = 'Absent')::int AS absent_days
       FROM students s LEFT JOIN attendance a
         ON a.student_id = s.id AND a.attendance_date >= $1::date AND a.attendance_date < ($1::date + INTERVAL '1 month')::date
      GROUP BY s.id ORDER BY s.full_name`, [start]);
  const students = result.rows;
  const present = students.reduce((total, row) => total + row.present_days, 0);
  const absent = students.reduce((total, row) => total + row.absent_days, 0);
  res.json({ type, month, students, summary: { students: students.length, present, absent, records: present + absent, attendancePercentage: present + absent ? Math.round(present / (present + absent) * 100) : 0 } });
}));

module.exports = router;
