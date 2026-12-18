# Attendly · Student Attendance Management System

Attendly is a college attendance manager built with HTML5, CSS3, vanilla JavaScript, Node.js, Express, and PostgreSQL. The browser UI uses JSON APIs; Express owns authentication and all database operations.

## Requirements

- Node.js 18 or newer and npm
- PostgreSQL 13 or newer

## Install and configure

1. Create the application database and a PostgreSQL role with permission to create tables and read/write application rows.

   ```sql
   CREATE DATABASE student_attendance;
   ```

2. Copy `.env.example` to `.env` and configure the required values below. Do not commit `.env` or share its contents.

   | Variable | Required | Purpose |
   | --- | --- | --- |
   | `DB_HOST` | No | PostgreSQL host; defaults to `127.0.0.1` |
   | `DB_PORT` | No | PostgreSQL port; defaults to `5432` and must be between 1 and 65535 |
   | `DB_NAME` | No | Database name; defaults to `student_attendance` |
   | `DB_USER` | No | PostgreSQL role; defaults to `postgres` |
   | `DB_PASSWORD` | Depends on PostgreSQL auth | Password for that role; leave empty only if the server is configured to allow it |
   | `SESSION_SECRET` | Yes | Random value of at least 32 characters for signing sessions; the server refuses to start without it |
   | `ADMIN_PASSWORD` | Once, for admin creation | Initial/reset password; at least 12 characters |
   | `NODE_ENV` | No | Use `production` when deploying |
   | `PORT` | No | Express listen port; defaults to `3000` |
   | `APP_TIMEZONE` | No | Reporting date timezone; defaults to `Asia/Kolkata` |

   Generate a session secret without reading or exposing any existing credentials:

   ```sh
   node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
   ```

   On PowerShell, copy the template with `Copy-Item .env.example .env`. Enter your own PostgreSQL settings and generated secret in the local `.env` file.

3. Install dependencies:

   ```sh
   npm install
   ```

4. Apply the PostgreSQL schema and sample student records:

   ```sh
   psql -v ON_ERROR_STOP=1 -U postgres -d student_attendance -f database/schema.sql
   ```

   Alternatively, once the database exists and `.env` points to it, run `npm run db:init`.

   The schema uses a transaction, `CREATE TABLE IF NOT EXISTS`, and `ON CONFLICT DO NOTHING` for sample students. It keeps the existing `admins`, `students`, and `attendance` table layouts and constraints, so existing PostgreSQL data can stay in place. Existing bcrypt password hashes remain compatible with the Node login verifier. PostgreSQL must be running and the role must be allowed to create tables and indexes.

5. Create an administrator. Set `ADMIN_PASSWORD` in `.env` to a password of at least 12 characters, then run:

   ```sh
   npm run create-admin -- admin
   ```

   The script hashes the password with bcrypt before writing it. If that username already exists, the script exits without changing the existing account. Remove or clear `ADMIN_PASSWORD` from `.env` after setup if you do not want the utility to keep reading it.

6. Optional: create today's sample attendance for up to five students:

   ```sh
   npm run seed-attendance
   ```

7. Start the app:

   ```sh
   npm start
   ```

   Open <http://localhost:3000>. For development auto-restart, use `npm run dev`.

   On PowerShell where the `npm.ps1` execution policy is blocked, use `npm.cmd` in place of `npm` (for example, `npm.cmd install`).

## Features

- Responsive admin dashboard with database-backed student totals, present/absent counts, attendance rate, and recent check-ins.
- Session-based admin login/logout, bcrypt password verification, HTTP-only session cookies, CSRF tokens, and sign-in rate limiting.
- Student search by name or roll number, plus add, edit, and delete operations.
- Separate student sign-in at `/student-login`, using roll number and a bcrypt password; the student portal shows personal attendance stats, history, monthly records, and a month-by-day chart.
- One-to-one student login accounts linked to existing student records. Admins create, reset, activate, and deactivate accounts in the Students page. New passwords must contain at least 12 characters; hashes are never returned by the APIs.
- Students can change their password after confirming their current password. Student endpoints take the student ID exclusively from the server session, and account deactivation blocks the next student API request.
- Student department and study year fields are available in the database for the student profile.
- Daily attendance marking with transactional PostgreSQL upserts and a unique `(student_id, attendance_date)` constraint to prevent duplicate rows.
- Daily and monthly reports with attendance totals and percentages.
- Parameterized SQL for all API database operations.

## API map

All mutating requests require the `X-CSRF-Token` header. Get a token with `GET /api/session`; the frontend handles this automatically.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/session` | Current admin and CSRF token |
| POST | `/api/login` | Sign in |
| POST | `/api/logout` | Sign out |
| GET | `/api/dashboard?date=YYYY-MM-DD` | Dashboard statistics |
| GET | `/api/students?q=term` | List/search students |
| POST | `/api/students` | Add student |
| PUT | `/api/students/:id` | Edit student |
| DELETE | `/api/students/:id` | Delete student and attendance history |
| GET | `/api/attendance?date=YYYY-MM-DD` | Student attendance roster |
| POST | `/api/attendance` | Save attendance records |
| GET | `/api/reports?type=daily&date=YYYY-MM-DD` | Daily report |
| GET | `/api/reports?type=monthly&month=YYYY-MM` | Monthly report |
| GET | `/api/health` | Server and PostgreSQL connectivity check |

Student API routes are protected separately from admin routes. `GET /api/student-auth/session` supplies the CSRF token used by the student portal; `POST /api/student-auth/login` accepts `roll_number` and `password`; `POST /api/student-auth/logout` ends the student session; `POST /api/student-auth/change-password` accepts `current_password` and `new_password`. The authenticated student's own data is available at `GET /api/student/dashboard`, `GET /api/student/attendance`, and `GET /api/student/reports/monthly?month=YYYY-MM`.

The schema adds `department` and `study_year` to `students` and creates `student_accounts` with a unique student foreign key. Running `npm run db:init` applies these additions without deleting existing student or attendance rows. Admins create student accounts from the account panel under Students; no default student passwords are created.

## Structure

```text
frontend/                 Static HTML, CSS, and vanilla JavaScript
  index.html
  student.html
  assets/css/style.css
  assets/js/app.js
  assets/js/student.js
  assets/js/admin-accounts.js
server/                   Express server, PostgreSQL pool, middleware, and APIs
  index.js
  db.js
  middleware.js
  validation.js
  routes/
    student-auth.js
    student-accounts.js
    student.js
database/schema.sql       PostgreSQL schema and sample students
scripts/                  Admin creation and optional sample attendance
  init-db.js               Applies database/schema.sql through pg
tests/                    Node built-in validation tests
.env.example              Database and session configuration template
```

## Verification

Run syntax checks and tests with:

```sh
npm run check
npm test
```

After PostgreSQL and `.env` are configured, start the app and check `http://localhost:3000/api/health`. Then sign in and exercise student CRUD/search, attendance updates, and both report periods.

The automated HTTP workflows use an in-memory session store and a mocked PostgreSQL pool. They cover admin login/logout and student CRUD, attendance, reports, plus student account creation/reset/deactivation, student login/password change/logout, role boundaries, and own-record scoping. They do not replace the live PostgreSQL health check.

On PowerShell, a health check can be run with `Invoke-RestMethod http://localhost:3000/api/health`. A `503` response means the server cannot authenticate to or reach PostgreSQL; verify the `.env` values and that the schema command completed.

## Production notes

- Set `NODE_ENV=production` and a strong `SESSION_SECRET`. Every app startup requires a secret of at least 32 characters; production also enables secure cookies.
- Use HTTPS and a least-privilege database role. Keep `.env` private.
- Student deletion intentionally cascades to that student's attendance history. Back up PostgreSQL regularly.
