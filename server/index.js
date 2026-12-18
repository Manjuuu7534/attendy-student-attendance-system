require('dotenv').config();
const { createApp } = require('./app');
const { pool } = require('./db');

const app = createApp();
const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer between 1 and 65535.');
const server = app.listen(port, '0.0.0.0', () => console.log(`Attendly is listening on 0.0.0.0:${port}`));

async function shutdown() {
  server.close(async () => {
    await app.locals.sessionStore.close();
    await pool.end();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
