function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number(value.slice(0, 4)) > 0 && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}

function validMonth(value) { return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && Number(value.slice(0, 4)) > 0; }

function validateStudent(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) body = {};
  const student = {
    roll_number: typeof body.roll_number === 'string' ? body.roll_number.trim() : '',
    full_name: typeof body.full_name === 'string' ? body.full_name.trim() : '',
    class_name: typeof body.class_name === 'string' ? body.class_name.trim() : '',
    email: typeof body.email === 'string' ? body.email.trim() : '',
    department: typeof body.department === 'string' ? body.department.trim() : '',
    study_year: body.study_year === '' || body.study_year == null ? null : Number(body.study_year),
  };
  if (!student.roll_number || student.roll_number.length > 40 || !student.full_name || [...student.full_name].length > 120 || !student.class_name || [...student.class_name].length > 80) {
    const error = new Error('Enter a roll number, student name, and class within the displayed limits.'); error.status = 400; throw error;
  }
  if (student.department.length > 100 || (student.study_year !== null && (!Number.isInteger(student.study_year) || student.study_year < 1 || student.study_year > 8))) {
    const error = new Error('Enter a department up to 100 characters and a study year from 1 to 8.'); error.status = 400; throw error;
  }
  if (student.email && (student.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(student.email))) {
    const error = new Error('Enter a valid email address.'); error.status = 400; throw error;
  }
  return student;
}

function validateAttendance(date, records) {
  if (!validDate(date) || !Array.isArray(records) || records.length === 0 || records.length > 5000) return false;
  const seen = new Set();
  for (const record of records) {
    const id = Number(record?.student_id);
    if (!Number.isSafeInteger(id) || id < 1 || !['Present', 'Absent'].includes(record.status) || seen.has(id)) return false;
    seen.add(id);
  }
  return true;
}

module.exports = { validDate, validMonth, validateStudent, validateAttendance };
