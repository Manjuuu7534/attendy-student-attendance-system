const express = require('express');
const { pool } = require('../db');
const { asyncHandler } = require('../middleware');
const { validDate, validateAttendance } = require('../validation');

const router = express.Router();

router.get('/', asyncHandler(async (req, res) => {
  const date = req.query.date;
  if (!validDate(date)) return res.status(400).json({ error: 'Choose a valid attendance date.' });
  const result = await pool.query(
    `SELECT s.id, s.roll_number, s.full_name, s.class_name, a.status
       FROM students s LEFT JOIN attendance a ON a.student_id = s.id AND a.attendance_date = $1
      ORDER BY s.full_name`, [date]);
  res.json({ date, students: result.rows });
}));

router.post('/', asyncHandler(async (req, res) => {
  const { date, records } = req.body;
  if (!validDate(date) || !Array.isArray(records) || records.length > 5000) return res.status(400).json({ error: 'Provide a valid date and attendance list.' });
  if (!validateAttendance(date, records)) return res.status(400).json({ error: 'Each student needs one valid Present or Absent status.' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const statement = `INSERT INTO attendance (student_id, attendance_date, status)
                       VALUES ($1, $2, $3)
                       ON CONFLICT (student_id, attendance_date)
                       DO UPDATE SET status = EXCLUDED.status, marked_at = CURRENT_TIMESTAMP`;
    for (const record of records) await client.query(statement, [Number(record.student_id), date, record.status]);
    await client.query('COMMIT');
    res.json({ ok: true, saved: records.length, date });
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23503') return res.status(400).json({ error: 'One or more students no longer exist. Refresh the attendance list.' });
    throw error;
  } finally { client.release(); }
}));

module.exports = router;
