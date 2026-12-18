require('dotenv').config();
const { pool } = require('../server/db');
const { createAdmin } = require('../server/admin');

(async () => {
  const username = (process.argv[2] || '').trim();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!username) throw new Error('Usage: npm run create-admin -- <username>; usernames must be 3-80 letters, numbers, dots, dashes, or underscores.');
  await createAdmin(pool, username, password);
  console.log(`Admin account "${username}" created.`);
})().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => pool.end());
