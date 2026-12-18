const { Pool } = require('pg');

const port = Number(process.env.DB_PORT || 5432);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('DB_PORT must be an integer between 1 and 65535.');
}

const pool = new Pool({
  host: process.env.DB_HOST || '127.0.0.1',
  port,
  database: process.env.DB_NAME || 'student_attendance',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
  max: 12,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on('error', error => console.error('Unexpected PostgreSQL pool error:', error.message));

module.exports = { pool };
