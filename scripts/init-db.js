require('dotenv').config();
const fs = require('node:fs/promises');
const path = require('node:path');
const { pool } = require('../server/db');

(async () => {
  const schemaPath = path.join(__dirname, '..', 'database', 'schema.sql');
  const schemaSql = await fs.readFile(schemaPath, 'utf8');
  await pool.query(schemaSql);
  console.log('PostgreSQL schema initialized successfully.');
})().catch(error => {
  console.error(`Schema initialization failed: ${error.message}`);
  process.exitCode = 1;
}).finally(() => pool.end());
