const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

test('.env.example lists runtime and admin-bootstrap configuration keys', () => {
  const source = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
  const keys = new Set([...source.matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map(match => match[1]));
  for (const key of ['NODE_ENV', 'PORT', 'APP_TIMEZONE', 'DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD', 'SESSION_SECRET', 'ADMIN_PASSWORD']) {
    assert.ok(keys.has(key), `missing ${key} from .env.example`);
  }
});

test('server configuration rejects missing session secrets and invalid time zones', () => {
  const { createApp } = require('../server/app');
  const { MemoryStore } = require('express-session');
  assert.throws(() => createApp({ sessionSecret: '', store: new MemoryStore() }), /SESSION_SECRET/);
  const previousTimeZone = process.env.APP_TIMEZONE;
  process.env.APP_TIMEZONE = 'not-a-time-zone';
  try { assert.throws(() => createApp({ sessionSecret: 'a'.repeat(48), store: new MemoryStore() }), /APP_TIMEZONE/); }
  finally { if (previousTimeZone === undefined) delete process.env.APP_TIMEZONE; else process.env.APP_TIMEZONE = previousTimeZone; }
});

test('PostgreSQL schema has transactional setup and duplicate-prevention constraints', () => {
  const schema = fs.readFileSync(path.join(root, 'database', 'schema.sql'), 'utf8');
  assert.match(schema, /^BEGIN;/m);
  assert.match(schema, /^COMMIT;/m);
  assert.match(schema, /CREATE TABLE IF NOT EXISTS admins/);
  assert.match(schema, /CREATE TABLE IF NOT EXISTS students/);
  assert.match(schema, /CREATE TABLE IF NOT EXISTS student_accounts/);
  assert.match(schema, /student_id BIGINT NOT NULL UNIQUE REFERENCES students\(id\)/);
  assert.match(schema, /ADD COLUMN IF NOT EXISTS department/);
  assert.match(schema, /ADD COLUMN IF NOT EXISTS study_year/);
  assert.match(schema, /CREATE TABLE IF NOT EXISTS attendance/);
  assert.match(schema, /UNIQUE \(student_id, attendance_date\)/);
  assert.match(schema, /ON CONFLICT \(roll_number\) DO NOTHING/);
  assert.doesNotMatch(schema, /AUTO_INCREMENT|ENGINE\s*=|\bMySQL\b/i);
});

test('PostgreSQL pool supports Render URL and production TLS with local discrete settings', () => {
  const { buildPoolConfig } = require('../server/db');
  const render = buildPoolConfig({ NODE_ENV: 'production', DATABASE_URL: 'postgres://render-host/example' });
  assert.equal(render.connectionString, 'postgres://render-host/example');
  assert.deepEqual(render.ssl, { rejectUnauthorized: false });
  const local = buildPoolConfig({ NODE_ENV: 'development', DB_HOST: 'localhost', DB_PORT: '5433', DB_NAME: 'attendy', DB_USER: 'app', DB_PASSWORD: 'local-test' });
  assert.deepEqual([local.host, local.port, local.database, local.user, local.password], ['localhost', 5433, 'attendy', 'app', 'local-test']);
  assert.equal(local.ssl, false);
  assert.equal(buildPoolConfig({ NODE_ENV: 'production', DB_SSL: 'false' }).ssl, false);
  assert.throws(() => buildPoolConfig({ DB_SSL: 'sometimes' }), /DB_SSL/);
});
