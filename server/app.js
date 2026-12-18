const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const { pool } = require('./db');
const { requireAuth, requireStudent, verifyCsrf } = require('./middleware');

function createApp({ store, sessionSecret = process.env.SESSION_SECRET } = {}) {
  if (!sessionSecret || sessionSecret.length < 32) {
    throw new Error('Set SESSION_SECRET to a random value of at least 32 characters.');
  }
  const timeZone = process.env.APP_TIMEZONE || 'Asia/Kolkata';
  try { new Intl.DateTimeFormat('en-US', { timeZone }); }
  catch { throw new Error('APP_TIMEZONE must be a valid IANA time zone.'); }

  const app = express();
  const production = process.env.NODE_ENV === 'production';
  if (production) app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: { directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    fontSrc: ["'self'", 'https://fonts.gstatic.com'],
    imgSrc: ["'self'", 'data:'],
    connectSrc: ["'self'"],
  } } }));
  app.use(express.json({ limit: '1mb' }));

  const sessionStore = store || new PgSession({ pool, tableName: 'user_sessions', createTableIfMissing: true });
  app.locals.sessionStore = sessionStore;
  app.use(session({
    name: 'attendance.sid',
    store: sessionStore,
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: production, maxAge: 8 * 60 * 60 * 1000 },
  }));

  app.use('/api', require('./routes/auth'));
  app.use('/api/student-auth', require('./routes/student-auth'));
  app.use('/api', (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD') return next();
    verifyCsrf(req, res, next);
  });
  app.use('/api/dashboard', requireAuth, require('./routes/dashboard'));
  app.use('/api/students', requireAuth, require('./routes/students'));
  app.use('/api/students', requireAuth, require('./routes/student-accounts'));
  app.use('/api/attendance', requireAuth, require('./routes/attendance'));
  app.use('/api/reports', requireAuth, require('./routes/reports'));
  app.use('/api/student', requireStudent, require('./routes/student'));

  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ ok: true, database: 'connected' });
    } catch (error) {
      console.error('PostgreSQL health check failed:', error.message);
      res.status(503).json({ ok: false, database: 'unavailable', error: 'PostgreSQL is unavailable. Check your .env database settings.' });
    }
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'API endpoint not found.' }));
  app.get('/README.md', (_req, res) => res.sendFile(path.join(__dirname, '..', 'README.md')));

  const frontendPath = path.join(__dirname, '..', 'frontend');
  app.get(['/student-login', '/student'], (_req, res) => res.sendFile(path.join(frontendPath, 'student.html')));
  app.use(express.static(frontendPath));
  app.get('*', (_req, res) => res.sendFile(path.join(frontendPath, 'index.html')));

  app.use((error, _req, res, _next) => {
    if (error.code === '23505') return res.status(409).json({ error: 'That roll number is already in use.' });
    if (error.status && error.status < 500) return res.status(error.status).json({ error: error.message });
    console.error('Request failed:', error.message);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  });

  return app;
}

module.exports = { createApp };
