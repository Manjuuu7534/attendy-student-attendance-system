const bcrypt = require('bcryptjs');

async function createAdmin(pool, username, password) {
  if (typeof username !== 'string' || !/^[A-Za-z0-9_.-]{3,80}$/.test(username)) {
    throw new Error('Username must be 3-80 letters, numbers, dots, dashes, or underscores.');
  }
  if (typeof password !== 'string' || password.length < 12) {
    throw new Error('Password must contain at least 12 characters.');
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const result = await pool.query(
    `INSERT INTO admins (username, password_hash) VALUES ($1, $2)
     ON CONFLICT (username) DO NOTHING RETURNING id`, [username, passwordHash]);
  if (!result.rowCount) throw new Error('Admin account already exists; no changes were made.');
  return { username, passwordHash };
}

module.exports = { createAdmin };
