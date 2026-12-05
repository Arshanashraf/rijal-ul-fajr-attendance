import { getDatabase } from '@/database/db';
import { DatabaseAdapter } from '@/database/types';
import { AttendanceSession } from '@/types/domain';
import { nowIsoTimestamp } from '@/utils/date';
import { generateId } from '@/utils/id';

interface SessionRow {
  id: string;
  attendance_date: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

function mapSessionRow(row: SessionRow): AttendanceSession {
  return {
    id: row.id,
    attendanceDate: row.attendance_date,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const SessionRepository = {
  async findByDate(
    attendanceDate: string,
    dbArg?: DatabaseAdapter
  ): Promise<AttendanceSession | null> {
    const db = dbArg ?? (await getDatabase());
    const row = await db.getFirstAsync<SessionRow>(
      `SELECT id, attendance_date, notes, created_at, updated_at
       FROM attendance_sessions
       WHERE attendance_date = ?;`,
      [attendanceDate]
    );
    return row ? mapSessionRow(row) : null;
  },

  async findById(id: string, dbArg?: DatabaseAdapter): Promise<AttendanceSession | null> {
    const db = dbArg ?? (await getDatabase());
    const row = await db.getFirstAsync<SessionRow>(
      `SELECT id, attendance_date, notes, created_at, updated_at
       FROM attendance_sessions
       WHERE id = ?;`,
      [id]
    );
    return row ? mapSessionRow(row) : null;
  },

  async findAll(limit?: number, dbArg?: DatabaseAdapter): Promise<AttendanceSession[]> {
    const db = dbArg ?? (await getDatabase());
    const limitClause = typeof limit === 'number' ? 'LIMIT ?' : '';
    const params = typeof limit === 'number' ? [limit] : [];
    const rows = await db.getAllAsync<SessionRow>(
      `SELECT id, attendance_date, notes, created_at, updated_at
       FROM attendance_sessions
       ORDER BY attendance_date DESC
       ${limitClause};`,
      params
    );
    return rows.map(mapSessionRow);
  },

  async findByMonth(yearMonth: string, dbArg?: DatabaseAdapter): Promise<AttendanceSession[]> {
    const db = dbArg ?? (await getDatabase());
    const rows = await db.getAllAsync<SessionRow>(
      `SELECT id, attendance_date, notes, created_at, updated_at
       FROM attendance_sessions
       WHERE attendance_date LIKE ?
       ORDER BY attendance_date DESC;`,
      [`${yearMonth}-%`]
    );
    return rows.map(mapSessionRow);
  },

  async findByDateRange(
    startDate: string,
    endDate: string,
    dbArg?: DatabaseAdapter
  ): Promise<AttendanceSession[]> {
    const db = dbArg ?? (await getDatabase());
    const rows = await db.getAllAsync<SessionRow>(
      `SELECT id, attendance_date, notes, created_at, updated_at
       FROM attendance_sessions
       WHERE attendance_date >= ? AND attendance_date <= ?
       ORDER BY attendance_date ASC;`,
      [startDate, endDate]
    );
    return rows.map(mapSessionRow);
  },

  async create(
    input: {
      id?: string;
      attendanceDate: string;
      notes?: string | null;
      createdAt?: string;
      updatedAt?: string;
    },
    dbArg?: DatabaseAdapter
  ): Promise<AttendanceSession> {
    const db = dbArg ?? (await getDatabase());
    const id = input.id ?? generateId();
    const now = nowIsoTimestamp();
    const createdAt = input.createdAt ?? now;
    const updatedAt = input.updatedAt ?? now;
    const notes = input.notes?.trim() || null;

    await db.runAsync(
      `INSERT INTO attendance_sessions (id, attendance_date, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?);`,
      [id, input.attendanceDate, notes, createdAt, updatedAt]
    );

    return {
      id,
      attendanceDate: input.attendanceDate,
      notes,
      createdAt,
      updatedAt,
    };
  },

  async touchOrUpdate(
    id: string,
    notes?: string | null,
    dbArg?: DatabaseAdapter
  ): Promise<AttendanceSession | null> {
    const db = dbArg ?? (await getDatabase());
    const existing = await SessionRepository.findById(id, db);
    if (!existing) {
      return null;
    }

    const updatedAt = nowIsoTimestamp();
    const nextNotes = notes !== undefined ? notes?.trim() || null : existing.notes;
    await db.runAsync(
      `UPDATE attendance_sessions
       SET notes = ?, updated_at = ?
       WHERE id = ?;`,
      [nextNotes, updatedAt, id]
    );

    return {
      ...existing,
      notes: nextNotes,
      updatedAt,
    };
  },
};
