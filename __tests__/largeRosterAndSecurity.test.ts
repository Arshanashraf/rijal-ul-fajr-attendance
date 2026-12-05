import { SettingsRepository } from '@/database/repositories/SettingsRepository';
import { AttendanceService } from '@/services/AttendanceService';
import { ReportService } from '@/services/ReportService';
import { SecurityService } from '@/services/SecurityService';
import { StudentService } from '@/services/StudentService';

import { createInMemoryTestDatabase } from './helpers/sqliteTestAdapter';

describe('Large Student Roster Performance & Security', () => {
  let closeDb: () => void;

  beforeEach(async () => {
    const ctx = await createInMemoryTestDatabase();
    closeDb = ctx.close;
  });

  afterEach(() => {
    closeDb();
  });

  it('handles 120 students in a single transactional attendance session cleanly', async () => {
    const studentIds: string[] = [];
    for (let i = 1; i <= 120; i++) {
      const s = await StudentService.createStudent({
        fullName: `Student ${String(i).padStart(3, '0')}`,
      });
      studentIds.push(s.id);
    }

    const entries = studentIds.map((id, idx) => ({
      studentId: id,
      status: idx < 80 ? ('present' as const) : idx < 100 ? ('absent' as const) : null,
    }));

    const sheet = await AttendanceService.saveAttendanceSession({
      attendanceDate: '2026-12-05',
      entries,
    });

    expect(sheet.counts.totalStudents).toBe(120);
    expect(sheet.counts.presentCount).toBe(80);
    expect(sheet.counts.absentCount).toBe(20);
    expect(sheet.counts.notRecordedCount).toBe(20);
    expect(sheet.counts.attendancePercentage).toBe(80);

    const dashboard = await ReportService.getDashboardSummary('2026-12-05');
    expect(dashboard.activeStudentsCount).toBe(120);
    expect(dashboard.todayCounts.attendancePercentage).toBe(80);
  });

  it('hashes PIN with random salt and never stores plaintext PIN', async () => {
    await SecurityService.setPin('4589');
    const storedHash = await SettingsRepository.get('pin_hash');
    const storedSalt = await SettingsRepository.get('pin_salt');

    expect(storedHash).toBeTruthy();
    expect(storedSalt).toBeTruthy();
    expect(storedHash).not.toContain('4589');

    expect(await SecurityService.verifyPin('4589')).toBe(true);
    expect(await SecurityService.verifyPin('0000')).toBe(false);

    await expect(SecurityService.disablePin('0000')).rejects.toThrow(/Incorrect/i);
    await SecurityService.disablePin('4589');
    expect(await SecurityService.isPinEnabled()).toBe(false);
  });
});
