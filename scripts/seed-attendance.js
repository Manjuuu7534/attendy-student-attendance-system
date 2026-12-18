require('dotenv').config();
const { pool } = require('../server/db');

(async () => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: process.env.APP_TIMEZONE || 'Asia/Kolkata' }).format(new Date());
  const students = await pool.query('SELECT id FROM students ORDER BY id LIMIT 5');
  for (const [index, student] of students.rows.entries()) {
    await pool.query(
      `INSERT INTO attendance (student_id, attendance_date, status) VALUES ($1, $2, $3)
       ON CONFLICT (student_id, attendance_date) DO NOTHING`, [student.id, today, index < 4 ? 'Present' : 'Absent']);
  }
  console.log(`Sample attendance created for ${students.rowCount} students on ${today}.`);
})().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => pool.end());
