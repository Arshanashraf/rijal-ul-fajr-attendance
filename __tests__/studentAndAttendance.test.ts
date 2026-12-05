import { AttendanceRepository } from '@/database/repositories/AttendanceRepository';
import { AttendanceService } from '@/services/AttendanceService';
import { StudentService } from '@/services/StudentService';

import { createInMemoryTestDatabase } from './helpers/sqliteTestAdapter';

describe('Student Management & Daily Attendance Rules', () => {
  let closeDb: () => void;

  beforeEach(async () => {
    const ctx = await createInMemoryTestDatabase();
    closeDb = ctx.close;
  });

  afterEach(() => {
    closeDb();
  });

  it('adds, edits, searches, archives, and preserves attendance history for students', async () => {
    const ahmed = await StudentService.createStudent({
      fullName: 'Ahmed Raza',
      guardianName: 'Raza Khan',
      notes: 'Front row',
    });
    const bilal = await StudentService.createStudent({
      fullName: 'Bilal Siddiqui',
      guardianName: 'Tariq Siddiqui',
      notes: '',
    });

    const edited = await StudentService.updateStudent(ahmed.id, {
      fullName: 'Ahmed Raza Khan',
      guardianName: 'Raza Khan',
      notes: 'Updated note',
    });
    expect(edited.fullName).toBe('Ahmed Raza Khan');

    const searchResults = await StudentService.listStudents({ search: 'Bilal' });
    expect(searchResults).toHaveLength(1);
    expect(searchResults[0].id).toBe(bilal.id);

    // Record attendance on 2026-12-01 for Ahmed only
    await AttendanceService.saveAttendanceSession({
      attendanceDate: '2026-12-01',
      entries: [
        { studentId: ahmed.id, status: 'present' },
        { studentId: bilal.id, status: null }, // unrecorded
      ],
    });

    // Ahmed has history -> cannot be permanently deleted
    await expect(StudentService.deleteStudentWithoutHistory(ahmed.id)).rejects.toThrow(
      /cannot be permanently deleted/i
    );

    // Bilal has no recorded rows -> can be deleted if unused
    expect(await StudentService.canPermanentlyDelete(bilal.id)).toBe(true);

    // Archive Ahmed -> hidden from active list, preserved in historical session and detail
    await StudentService.archiveStudent(ahmed.id);
    const activeOnly = await StudentService.listStudents({ includeArchived: false });
    expect(activeOnly.map((s) => s.id)).not.toContain(ahmed.id);

    const detail = await StudentService.getStudentDetail(ahmed.id);
    expect(detail?.presentCount).toBe(1);
    expect(detail?.attendancePercentage).toBe(100);

    const historicalSheet = await AttendanceService.getAttendanceSheetForDate('2026-12-01');
    expect(historicalSheet.rows.some((r) => r.student.id === ahmed.id && r.status === 'present')).toBe(
      true
    );
  });

  it('records and edits attendance, prevents duplicates, and excludes unrecorded entries from percentage', async () => {
    const s1 = await StudentService.createStudent({ fullName: 'Zaid Ali' });
    const s2 = await StudentService.createStudent({ fullName: 'Hamza Noor' });
    const s3 = await StudentService.createStudent({ fullName: 'Usman Farooq' });

    const saved = await AttendanceService.saveAttendanceSession({
      attendanceDate: '2026-12-05',
      entries: [
        { studentId: s1.id, status: 'present' },
        { studentId: s2.id, status: 'absent' },
        { studentId: s3.id, status: null }, // Not recorded
      ],
    });

    // 1 Present, 1 Absent, 1 Not Recorded => 50.0% (unrecorded excluded from denominator!)
    expect(saved.counts.presentCount).toBe(1);
    expect(saved.counts.absentCount).toBe(1);
    expect(saved.counts.notRecordedCount).toBe(1);
    expect(saved.counts.attendancePercentage).toBe(50);

    // Verify SQLite UNIQUE(session_id, student_id) rejects raw duplicate insert
    const { adapter } = await createInMemoryTestDatabase();
    const stu = await StudentService.createStudent({ fullName: 'Test Duplicate' }, adapter);
    const firstSave = await AttendanceService.saveAttendanceSession(
      {
        attendanceDate: '2026-12-05',
        entries: [{ studentId: stu.id, status: 'present' }],
      },
      adapter
    );
    const sessionId = firstSave.session!.id;

    await expect(
      adapter.runAsync(
        `INSERT INTO attendance (id, session_id, student_id, status, note, created_at, updated_at)
         VALUES ('dup-id', ?, ?, 'absent', NULL, '2026-12-05T00:00:00Z', '2026-12-05T00:00:00Z');`,
        [sessionId, stu.id]
      )
    ).rejects.toThrow();

    // Edit session via service: updates status cleanly and marks session modified
    await new Promise((r) => setTimeout(r, 5));
    const edited = await AttendanceService.saveAttendanceSession(
      {
        attendanceDate: '2026-12-05',
        entries: [{ studentId: stu.id, status: 'absent' }],
      },
      adapter
    );
    expect(edited.isModified).toBe(true);
    expect(edited.counts.presentCount).toBe(0);
    expect(edited.counts.absentCount).toBe(1);

    const records = await AttendanceRepository.findBySessionId(sessionId, adapter);
    expect(records).toHaveLength(1);
    expect(records[0].status).toBe('absent');
  });
});
