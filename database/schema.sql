-- PostgreSQL schema for Student Attendance Management System
BEGIN;

CREATE TABLE IF NOT EXISTS admins (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username VARCHAR(80) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS students (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    roll_number VARCHAR(40) NOT NULL UNIQUE,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(254),
    class_name VARCHAR(80) NOT NULL,
    department VARCHAR(100) NOT NULL DEFAULT '',
    study_year SMALLINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE students ADD COLUMN IF NOT EXISTS department VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE students ADD COLUMN IF NOT EXISTS study_year SMALLINT;
CREATE INDEX IF NOT EXISTS idx_students_name ON students (lower(full_name));

CREATE TABLE IF NOT EXISTS attendance (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    attendance_date DATE NOT NULL,
    status VARCHAR(10) NOT NULL CHECK (status IN ('Present', 'Absent')),
    marked_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT attendance_student_date_unique UNIQUE (student_id, attendance_date)
);
CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance (attendance_date);

CREATE TABLE IF NOT EXISTS student_accounts (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    student_id BIGINT NOT NULL UNIQUE REFERENCES students(id) ON DELETE CASCADE,
    password_hash VARCHAR(255) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    password_changed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Optional synthetic demo students. Safe to run more than once.
INSERT INTO students (roll_number, full_name, email, class_name) VALUES
('DEMO-001', 'Demo Student 1', 'student1@example.invalid', 'Demo Class A'),
('DEMO-002', 'Demo Student 2', 'student2@example.invalid', 'Demo Class A'),
('DEMO-003', 'Demo Student 3', 'student3@example.invalid', 'Demo Class B'),
('DEMO-004', 'Demo Student 4', 'student4@example.invalid', 'Demo Class B'),
('DEMO-005', 'Demo Student 5', 'student5@example.invalid', 'Demo Class C')
ON CONFLICT (roll_number) DO NOTHING;

COMMIT;
