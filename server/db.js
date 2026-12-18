const { Pool } = require('pg');

function buildPoolConfig(env = process.env) {
  if (env.DB_SSL && !['true', 'false'].includes(env.DB_SSL.toLowerCase())) {
    throw new Error('DB_SSL must be either true or false.');
  }
  const sslEnabled = env.DB_SSL ? env.DB_SSL.toLowerCase() === 'true' : env.NODE_ENV === 'production';
  const config = {
    max: 12,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    ssl: sslEnabled ? { rejectUnauthorized: false } : false,
  };
  if (env.DATABASE_URL) {
    config.connectionString = env.DATABASE_URL;
  } else {
    const port = Number(env.DB_PORT || 5432);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('DB_PORT must be an integer between 1 and 65535.');
    }
    Object.assign(config, {
      host: env.DB_HOST || '127.0.0.1',
      port,
      database: env.DB_NAME || 'student_attendance',
      user: env.DB_USER || 'postgres',
      password: env.DB_PASSWORD || '',
    });
  }
  return config;
}

const pool = new Pool(buildPoolConfig());

pool.on('error', error => console.error('Unexpected PostgreSQL pool error:', error.message));

module.exports = { pool, buildPoolConfig };
