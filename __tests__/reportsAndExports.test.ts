import * as XLSX from 'xlsx';

import { BRANDING } from '@/constants/branding';
import { buildExcelWorkbook, buildReportHtml } from '@/features/reports/exportTemplates';
import { AttendanceService } from '@/services/AttendanceService';
import { ReportService } from '@/services/ReportService';
import { StudentService } from '@/services/StudentService';

import { createInMemoryTestDatabase } from './helpers/sqliteTestAdapter';

describe('Reports, Excel Export & PDF HTML Generation', () => {
  let closeDb: () => void;

  beforeEach(async () => {
    const ctx = await createInMemoryTestDatabase();
    closeDb = ctx.close;
  });

  afterEach(() => {
    closeDb();
  });

  it('computes daily, monthly, date-range, student, and overall reports accurately', async () => {
    const s1 = await StudentService.createStudent({ fullName: 'Saad Mahmood', guardianName: 'Mahmood' });
    const s2 = await StudentService.createStudent({ fullName: 'Talha Zubair', guardianName: 'Zubair' });

    await AttendanceService.saveAttendanceSession({
      attendanceDate: '2026-11-10',
      entries: [
        { studentId: s1.id, status: 'present' },
        { studentId: s2.id, status: 'absent' },
      ],
    });
    await AttendanceService.saveAttendanceSession({
      attendanceDate: '2026-11-11',
      entries: [
        { studentId: s1.id, status: 'present' },
        { studentId: s2.id, status: 'present' },
      ],
    });

    const daily = await ReportService.generateDailyReport('2026-11-10');
    expect(daily.presentCount).toBe(1);
    expect(daily.absentCount).toBe(1);
    expect(daily.attendancePercentage).toBe(50);

    const monthly = await ReportService.generateMonthlyReport('2026-11');
    expect(monthly.sessionsCount).toBe(2);
    expect(monthly.presentCount).toBe(3);
    expect(monthly.absentCount).toBe(1);
    expect(monthly.attendancePercentage).toBe(75);

    const studentReport = await ReportService.generateStudentReport(s1.id);
    expect(studentReport.presentCount).toBe(2);
    expect(studentReport.absentCount).toBe(0);
    expect(studentReport.attendancePercentage).toBe(100);

    const overall = await ReportService.generateOverallSummary();
    expect(overall.records).toHaveLength(4);
  });

  it('generates branded Excel workbook and RTL Urdu PDF HTML output', async () => {
    const s1 = await StudentService.createStudent({ fullName: 'Yusuf Ibrahim' });
    await AttendanceService.saveAttendanceSession({
      attendanceDate: '2026-12-05',
      entries: [{ studentId: s1.id, status: 'present' }],
    });

    const report = await ReportService.generateDailyReport('2026-12-05');

    // Excel workbook verification
    const wb = buildExcelWorkbook(report);
    expect(wb.SheetNames).toEqual(['Summary', 'Attendance', 'Student Summary']);
    const summaryRows = XLSX.utils.sheet_to_json<string[]>(wb.Sheets['Summary'], { header: 1 });
    expect(summaryRows[0]).toContain(BRANDING.mosqueNameEnglish);
    expect(summaryRows[0]).toContain(BRANDING.mosqueNameUrdu);
    expect(summaryRows[1]).toContain(BRANDING.programNameEnglish);
    expect(summaryRows[1]).toContain(BRANDING.programNameUrdu);

    // PDF HTML verification
    const html = buildReportHtml(report);
    expect(html).toContain(BRANDING.mosqueNameUrdu);
    expect(html).toContain(BRANDING.mosqueNameEnglish);
    expect(html).toContain(BRANDING.programNameUrdu);
    expect(html).toContain(BRANDING.programNameEnglish);
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('Yusuf Ibrahim');
  });
});
