import { DatabaseAdapter } from '@/database/types';

export interface Migration {
  version: number;
  name: string;
  up: (db: DatabaseAdapter) => Promise<void>;
}

export const migration001Initial: Migration = {
  version: 1,
  name: 'initial_schema',
  up: async (db: DatabaseAdapter) => {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS students (
        id TEXT PRIMARY KEY NOT NULL,
        full_name TEXT NOT NULL,
        guardian_name TEXT,
        notes TEXT,
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS attendance_sessions (
        id TEXT PRIMARY KEY NOT NULL,
        attendance_date TEXT NOT NULL UNIQUE,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS attendance (
        id TEXT PRIMARY KEY NOT NULL,
        session_id TEXT NOT NULL,
        student_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('present', 'absent')),
        note TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (session_id) REFERENCES attendance_sessions(id) ON DELETE CASCADE,
        FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE RESTRICT,
        UNIQUE (session_id, student_id)
      );

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_students_active_name
        ON students(is_active, full_name);

      CREATE INDEX IF NOT EXISTS idx_attendance_sessions_date
        ON attendance_sessions(attendance_date);

      CREATE INDEX IF NOT EXISTS idx_attendance_session_id
        ON attendance(session_id);

      CREATE INDEX IF NOT EXISTS idx_attendance_student_id
        ON attendance(student_id);
    `);
  },
};
