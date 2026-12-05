import { getDatabase } from '@/database/db';
import { DatabaseAdapter } from '@/database/types';
import { Student } from '@/types/domain';
import { nowIsoTimestamp } from '@/utils/date';
import { generateId } from '@/utils/id';

interface StudentRow {
  id: string;
  full_name: string;
  guardian_name: string | null;
  notes: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
}

function mapStudentRow(row: StudentRow): Student {
  return {
    id: row.id,
    fullName: row.full_name,
    guardianName: row.guardian_name,
    notes: row.notes,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface CreateStudentRecordInput {
  id?: string;
  fullName: string;
  guardianName?: string | null;
  notes?: string | null;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface UpdateStudentRecordInput {
  fullName?: string;
  guardianName?: string | null;
  notes?: string | null;
  isActive?: boolean;
}

export const StudentRepository = {
  async findAll(
    options: { includeArchived?: boolean; search?: string } = {},
    dbArg?: DatabaseAdapter
  ): Promise<Student[]> {
    const db = dbArg ?? (await getDatabase());
    const conditions: string[] = [];
    const params: (string | number | null)[] = [];

    if (!options.includeArchived) {
      conditions.push('is_active = 1');
    }

    const searchTerm = options.search?.trim();
    if (searchTerm) {
      conditions.push('(LOWER(full_name) LIKE ? OR LOWER(COALESCE(guardian_name, \'\')) LIKE ?)');
      const pattern = `%${searchTerm.toLowerCase()}%`;
      params.push(pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await db.getAllAsync<StudentRow>(
      `SELECT id, full_name, guardian_name, notes, is_active, created_at, updated_at
       FROM students
       ${whereClause}
       ORDER BY is_active DESC, LOWER(full_name) ASC;`,
      params
    );
    return rows.map(mapStudentRow);
  },

  async findById(id: string, dbArg?: DatabaseAdapter): Promise<Student | null> {
    const db = dbArg ?? (await getDatabase());
    const row = await db.getFirstAsync<StudentRow>(
      `SELECT id, full_name, guardian_name, notes, is_active, created_at, updated_at
       FROM students
       WHERE id = ?;`,
      [id]
    );
    return row ? mapStudentRow(row) : null;
  },

  async findByIds(ids: string[], dbArg?: DatabaseAdapter): Promise<Student[]> {
    if (ids.length === 0) {
      return [];
    }
    const db = dbArg ?? (await getDatabase());
    const placeholders = ids.map(() => '?').join(', ');
    const rows = await db.getAllAsync<StudentRow>(
      `SELECT id, full_name, guardian_name, notes, is_active, created_at, updated_at
       FROM students
       WHERE id IN (${placeholders})
       ORDER BY LOWER(full_name) ASC;`,
      ids
    );
    return rows.map(mapStudentRow);
  },

  async countActive(dbArg?: DatabaseAdapter): Promise<number> {
    const db = dbArg ?? (await getDatabase());
    const row = await db.getFirstAsync<{ total: number }>(
      'SELECT COUNT(*) AS total FROM students WHERE is_active = 1;'
    );
    return row?.total ?? 0;
  },

  async create(input: CreateStudentRecordInput, dbArg?: DatabaseAdapter): Promise<Student> {
    const db = dbArg ?? (await getDatabase());
    const id = input.id ?? generateId();
    const now = nowIsoTimestamp();
    const createdAt = input.createdAt ?? now;
    const updatedAt = input.updatedAt ?? now;
    const isActive = input.isActive ?? true;

    await db.runAsync(
      `INSERT INTO students (id, full_name, guardian_name, notes, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        input.fullName.trim(),
        input.guardianName?.trim() || null,
        input.notes?.trim() || null,
        isActive ? 1 : 0,
        createdAt,
        updatedAt,
      ]
    );

    return {
      id,
      fullName: input.fullName.trim(),
      guardianName: input.guardianName?.trim() || null,
      notes: input.notes?.trim() || null,
      isActive,
      createdAt,
      updatedAt,
    };
  },

  async update(
    id: string,
    input: UpdateStudentRecordInput,
    dbArg?: DatabaseAdapter
  ): Promise<Student | null> {
    const db = dbArg ?? (await getDatabase());
    const existing = await StudentRepository.findById(id, db);
    if (!existing) {
      return null;
    }

    const updatedAt = nowIsoTimestamp();
    const fullName = input.fullName !== undefined ? input.fullName.trim() : existing.fullName;
    const guardianName =
      input.guardianName !== undefined ? input.guardianName?.trim() || null : existing.guardianName;
    const notes = input.notes !== undefined ? input.notes?.trim() || null : existing.notes;
    const isActive = input.isActive !== undefined ? input.isActive : existing.isActive;

    await db.runAsync(
      `UPDATE students
       SET full_name = ?, guardian_name = ?, notes = ?, is_active = ?, updated_at = ?
       WHERE id = ?;`,
      [fullName, guardianName, notes, isActive ? 1 : 0, updatedAt, id]
    );

    return {
      ...existing,
      fullName,
      guardianName,
      notes,
      isActive,
      updatedAt,
    };
  },

  async hasAttendanceHistory(id: string, dbArg?: DatabaseAdapter): Promise<boolean> {
    const db = dbArg ?? (await getDatabase());
    const row = await db.getFirstAsync<{ total: number }>(
      'SELECT COUNT(*) AS total FROM attendance WHERE student_id = ?;',
      [id]
    );
    return (row?.total ?? 0) > 0;
  },

  async deleteIfUnused(id: string, dbArg?: DatabaseAdapter): Promise<boolean> {
    const db = dbArg ?? (await getDatabase());
    const hasHistory = await StudentRepository.hasAttendanceHistory(id, db);
    if (hasHistory) {
      return false;
    }
    const result = await db.runAsync('DELETE FROM students WHERE id = ?;', [id]);
    return result.changes > 0;
  },
};
