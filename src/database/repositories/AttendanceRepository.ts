import { getDatabase } from '@/database/db';
import { DatabaseAdapter } from '@/database/types';
import { AttendanceRecord, AttendanceStatus } from '@/types/domain';
import { nowIsoTimestamp } from '@/utils/date';
import { generateId } from '@/utils/id';

interface AttendanceRow {
  id: string;
  session_id: string;
  student_id: string;
  status: AttendanceStatus;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface StudentAttendanceHistoryItem {
  recordId: string;
  sessionId: string;
  attendanceDate: string;
  status: AttendanceStatus;
  note: string | null;
  sessionNotes: string | null;
}

export interface JoinedAttendanceRow {
  recordId: string;
  sessionId: string;
  attendanceDate: string;
  studentId: string;
  studentName: string;
  guardianName: string | null;
  studentIsActive: boolean;
  status: AttendanceStatus;
  note: string | null;
}

function mapAttendanceRow(row: AttendanceRow): AttendanceRecord {
  return {
    id: row.id,
    sessionId: row.session_id,
    studentId: row.student_id,
    status: row.status,
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export const AttendanceRepository = {
  async findBySessionId(
    sessionId: string,
    dbArg?: DatabaseAdapter
  ): Promise<AttendanceRecord[]> {
    const db = dbArg ?? (await getDatabase());
    const rows = await db.getAllAsync<AttendanceRow>(
      `SELECT id, session_id, student_id, status, note, created_at, updated_at
       FROM attendance
       WHERE session_id = ?;`,
      [sessionId]
    );
    return rows.map(mapAttendanceRow);
  },

  async findBySessionAndStudent(
    sessionId: string,
    studentId: string,
    dbArg?: DatabaseAdapter
  ): Promise<AttendanceRecord | null> {
    const db = dbArg ?? (await getDatabase());
    const row = await db.getFirstAsync<AttendanceRow>(
      `SELECT id, session_id, student_id, status, note, created_at, updated_at
       FROM attendance
       WHERE session_id = ? AND student_id = ?;`,
      [sessionId, studentId]
    );
    return row ? mapAttendanceRow(row) : null;
  },

  async findHistoryByStudent(
    studentId: string,
    options: { startDate?: string; endDate?: string } = {},
    dbArg?: DatabaseAdapter
  ): Promise<StudentAttendanceHistoryItem[]> {
    const db = dbArg ?? (await getDatabase());
    const conditions = ['a.student_id = ?'];
    const params: (string | number | null)[] = [studentId];

    if (options.startDate) {
      conditions.push('s.attendance_date >= ?');
      params.push(options.startDate);
    }
    if (options.endDate) {
      conditions.push('s.attendance_date <= ?');
      params.push(options.endDate);
    }

    const rows = await db.getAllAsync<{
      record_id: string;
      session_id: string;
      attendance_date: string;
      status: AttendanceStatus;
      note: string | null;
      session_notes: string | null;
    }>(
      `SELECT a.id AS record_id, a.session_id, s.attendance_date, a.status, a.note, s.notes AS session_notes
       FROM attendance a
       INNER JOIN attendance_sessions s ON s.id = a.session_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY s.attendance_date DESC;`,
      params
    );

    return rows.map((row) => ({
      recordId: row.record_id,
      sessionId: row.session_id,
      attendanceDate: row.attendance_date,
      status: row.status,
      note: row.note,
      sessionNotes: row.session_notes,
    }));
  },

  async findJoinedByDateRange(
    startDate?: string,
    endDate?: string,
    dbArg?: DatabaseAdapter
  ): Promise<JoinedAttendanceRow[]> {
    const db = dbArg ?? (await getDatabase());
    const conditions: string[] = [];
    const params: (string | number | null)[] = [];

    if (startDate) {
      conditions.push('s.attendance_date >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('s.attendance_date <= ?');
      params.push(endDate);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await db.getAllAsync<{
      record_id: string;
      session_id: string;
      attendance_date: string;
      student_id: string;
      student_name: string;
      guardian_name: string | null;
      student_is_active: number;
      status: AttendanceStatus;
      note: string | null;
    }>(
      `SELECT a.id AS record_id, a.session_id, s.attendance_date,
              a.student_id, st.full_name AS student_name, st.guardian_name,
              st.is_active AS student_is_active, a.status, a.note
       FROM attendance a
       INNER JOIN attendance_sessions s ON s.id = a.session_id
       INNER JOIN students st ON st.id = a.student_id
       ${whereClause}
       ORDER BY s.attendance_date ASC, LOWER(st.full_name) ASC;`,
      params
    );

    return rows.map((row) => ({
      recordId: row.record_id,
      sessionId: row.session_id,
      attendanceDate: row.attendance_date,
      studentId: row.student_id,
      studentName: row.student_name,
      guardianName: row.guardian_name,
      studentIsActive: row.student_is_active === 1,
      status: row.status,
      note: row.note,
    }));
  },

  async upsert(
    input: {
      id?: string;
      sessionId: string;
      studentId: string;
      status: AttendanceStatus;
      note?: string | null;
    },
    dbArg?: DatabaseAdapter
  ): Promise<AttendanceRecord> {
    const db = dbArg ?? (await getDatabase());
    const existing = await AttendanceRepository.findBySessionAndStudent(
      input.sessionId,
      input.studentId,
      db
    );
    const now = nowIsoTimestamp();
    const note = input.note?.trim() || null;

    if (existing) {
      await db.runAsync(
        `UPDATE attendance
         SET status = ?, note = ?, updated_at = ?
         WHERE id = ?;`,
        [input.status, note, now, existing.id]
      );
      return {
        ...existing,
        status: input.status,
        note,
        updatedAt: now,
      };
    }

    const id = input.id ?? generateId();
    await db.runAsync(
      `INSERT INTO attendance (id, session_id, student_id, status, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?);`,
      [id, input.sessionId, input.studentId, input.status, note, now, now]
    );

    return {
      id,
      sessionId: input.sessionId,
      studentId: input.studentId,
      status: input.status,
      note,
      createdAt: now,
      updatedAt: now,
    };
  },

  async deleteBySessionAndStudent(
    sessionId: string,
    studentId: string,
    dbArg?: DatabaseAdapter
  ): Promise<void> {
    const db = dbArg ?? (await getDatabase());
    await db.runAsync('DELETE FROM attendance WHERE session_id = ? AND student_id = ?;', [
      sessionId,
      studentId,
    ]);
  },

  async getSessionCounts(
    sessionId: string,
    dbArg?: DatabaseAdapter
  ): Promise<{ presentCount: number; absentCount: number }> {
    const db = dbArg ?? (await getDatabase());
    const row = await db.getFirstAsync<{ present_count: number | null; absent_count: number | null }>(
      `SELECT
         SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) AS present_count,
         SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) AS absent_count
       FROM attendance
       WHERE session_id = ?;`,
      [sessionId]
    );
    return {
      presentCount: row?.present_count ?? 0,
      absentCount: row?.absent_count ?? 0,
    };
  },
};
