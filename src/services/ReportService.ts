import { getDatabase } from '@/database/db';
import {
  AttendanceRepository,
  JoinedAttendanceRow,
} from '@/database/repositories/AttendanceRepository';
import { SessionRepository } from '@/database/repositories/SessionRepository';
import { StudentRepository } from '@/database/repositories/StudentRepository';
import { DatabaseAdapter } from '@/database/types';
import { AttendanceCounts, AttendanceSession, Student } from '@/types/domain';
import { buildAttendanceCounts, calculateAttendancePercentage } from '@/utils/stats';

export interface SessionSummary {
  session: AttendanceSession;
  presentCount: number;
  absentCount: number;
  notRecordedCount: number;
  attendancePercentage: number | null;
  isModified: boolean;
}

export interface DashboardSummary {
  todayDate: string;
  activeStudentsCount: number;
  todayCounts: AttendanceCounts;
  hasTodaySession: boolean;
  todaySessionModified: boolean;
  recentSessions: SessionSummary[];
}

export interface StudentReportSummaryRow {
  studentId: string;
  studentName: string;
  guardianName: string | null;
  isActive: boolean;
  presentCount: number;
  absentCount: number;
  totalRecorded: number;
  attendancePercentage: number | null;
}

export interface AttendanceReport {
  reportType: 'daily' | 'monthly' | 'range' | 'student' | 'overall';
  title: string;
  periodLabel: string;
  startDate?: string;
  endDate?: string;
  sessionsCount: number;
  presentCount: number;
  absentCount: number;
  notRecordedCount: number;
  attendancePercentage: number | null;
  records: JoinedAttendanceRow[];
  studentSummaries: StudentReportSummaryRow[];
  sessionSummaries: SessionSummary[];
}

export const ReportService = {
  async getSessionSummaries(
    options: { yearMonth?: string; startDate?: string; endDate?: string; limit?: number } = {},
    dbArg?: DatabaseAdapter
  ): Promise<SessionSummary[]> {
    const db = dbArg ?? (await getDatabase());
    const activeCount = await StudentRepository.countActive(db);

    let sessions: AttendanceSession[];
    if (options.yearMonth) {
      sessions = await SessionRepository.findByMonth(options.yearMonth, db);
    } else if (options.startDate && options.endDate) {
      sessions = await SessionRepository.findByDateRange(options.startDate, options.endDate, db);
    } else {
      sessions = await SessionRepository.findAll(options.limit, db);
    }

    const summaries: SessionSummary[] = [];
    for (const session of sessions) {
      const counts = await AttendanceRepository.getSessionCounts(session.id, db);
      const recorded = counts.presentCount + counts.absentCount;
      const notRecordedCount = Math.max(0, activeCount - recorded);
      summaries.push({
        session,
        presentCount: counts.presentCount,
        absentCount: counts.absentCount,
        notRecordedCount,
        attendancePercentage: calculateAttendancePercentage(
          counts.presentCount,
          counts.absentCount
        ),
        isModified: session.updatedAt !== session.createdAt,
      });
    }

    return summaries;
  },

  async getDashboardSummary(todayDate: string, dbArg?: DatabaseAdapter): Promise<DashboardSummary> {
    const db = dbArg ?? (await getDatabase());
    const activeStudentsCount = await StudentRepository.countActive(db);
    const todaySession = await SessionRepository.findByDate(todayDate, db);

    let todayCounts: AttendanceCounts;
    if (todaySession) {
      const counts = await AttendanceRepository.getSessionCounts(todaySession.id, db);
      todayCounts = buildAttendanceCounts(
        activeStudentsCount,
        counts.presentCount,
        counts.absentCount
      );
    } else {
      todayCounts = buildAttendanceCounts(activeStudentsCount, 0, 0);
    }

    const recentSessions = await ReportService.getSessionSummaries({ limit: 7 }, db);

    return {
      todayDate,
      activeStudentsCount,
      todayCounts,
      hasTodaySession: Boolean(todaySession),
      todaySessionModified: Boolean(
        todaySession && todaySession.updatedAt !== todaySession.createdAt
      ),
      recentSessions,
    };
  },

  async generateDailyReport(date: string, dbArg?: DatabaseAdapter): Promise<AttendanceReport> {
    const db = dbArg ?? (await getDatabase());
    const activeCount = await StudentRepository.countActive(db);
    const session = await SessionRepository.findByDate(date, db);
    const records = await AttendanceRepository.findJoinedByDateRange(date, date, db);

    let presentCount = 0;
    let absentCount = 0;
    for (const rec of records) {
      if (rec.status === 'present') presentCount += 1;
      else absentCount += 1;
    }

    const notRecordedCount = Math.max(0, activeCount - (presentCount + absentCount));
    const studentSummaries = buildStudentSummaryRows(records);
    const sessionSummaries: SessionSummary[] = session
      ? [
          {
            session,
            presentCount,
            absentCount,
            notRecordedCount,
            attendancePercentage: calculateAttendancePercentage(presentCount, absentCount),
            isModified: session.updatedAt !== session.createdAt,
          },
        ]
      : [];

    return {
      reportType: 'daily',
      title: 'Daily Fajr Attendance Report',
      periodLabel: date,
      startDate: date,
      endDate: date,
      sessionsCount: session ? 1 : 0,
      presentCount,
      absentCount,
      notRecordedCount,
      attendancePercentage: calculateAttendancePercentage(presentCount, absentCount),
      records,
      studentSummaries,
      sessionSummaries,
    };
  },

  async generateMonthlyReport(
    yearMonth: string,
    dbArg?: DatabaseAdapter
  ): Promise<AttendanceReport> {
    const startDate = `${yearMonth}-01`;
    const endDate = `${yearMonth}-31`;
    const report = await ReportService.generateDateRangeReport(startDate, endDate, dbArg);
    return {
      ...report,
      reportType: 'monthly',
      title: 'Monthly Fajr Attendance Report',
      periodLabel: yearMonth,
    };
  },

  async generateDateRangeReport(
    startDate: string,
    endDate: string,
    dbArg?: DatabaseAdapter
  ): Promise<AttendanceReport> {
    const db = dbArg ?? (await getDatabase());
    const [records, sessionSummaries] = await Promise.all([
      AttendanceRepository.findJoinedByDateRange(startDate, endDate, db),
      ReportService.getSessionSummaries({ startDate, endDate }, db),
    ]);

    let presentCount = 0;
    let absentCount = 0;
    for (const rec of records) {
      if (rec.status === 'present') presentCount += 1;
      else absentCount += 1;
    }

    const notRecordedCount = sessionSummaries.reduce(
      (sum, item) => sum + item.notRecordedCount,
      0
    );

    return {
      reportType: 'range',
      title: 'Custom Range Fajr Attendance Report',
      periodLabel: `${startDate} to ${endDate}`,
      startDate,
      endDate,
      sessionsCount: sessionSummaries.length,
      presentCount,
      absentCount,
      notRecordedCount,
      attendancePercentage: calculateAttendancePercentage(presentCount, absentCount),
      records,
      studentSummaries: buildStudentSummaryRows(records),
      sessionSummaries,
    };
  },

  async generateStudentReport(
    studentId: string,
    startDate?: string,
    endDate?: string,
    dbArg?: DatabaseAdapter
  ): Promise<AttendanceReport> {
    const db = dbArg ?? (await getDatabase());
    const student = await StudentRepository.findById(studentId, db);
    if (!student) {
      throw new Error('Student not found.');
    }

    const history = await AttendanceRepository.findHistoryByStudent(
      studentId,
      { startDate, endDate },
      db
    );

    const records: JoinedAttendanceRow[] = history
      .slice()
      .reverse()
      .map((item) => ({
        recordId: item.recordId,
        sessionId: item.sessionId,
        attendanceDate: item.attendanceDate,
        studentId: student.id,
        studentName: student.fullName,
        guardianName: student.guardianName,
        studentIsActive: student.isActive,
        status: item.status,
        note: item.note,
      }));

    let presentCount = 0;
    let absentCount = 0;
    for (const rec of records) {
      if (rec.status === 'present') presentCount += 1;
      else absentCount += 1;
    }

    const periodLabel =
      startDate && endDate ? `${startDate} to ${endDate}` : 'All Recorded Dates';

    return {
      reportType: 'student',
      title: `Student Report: ${student.fullName}`,
      periodLabel,
      startDate,
      endDate,
      sessionsCount: records.length,
      presentCount,
      absentCount,
      notRecordedCount: 0,
      attendancePercentage: calculateAttendancePercentage(presentCount, absentCount),
      records,
      studentSummaries: buildStudentSummaryRows(records, student),
      sessionSummaries: [],
    };
  },

  async generateOverallSummary(dbArg?: DatabaseAdapter): Promise<AttendanceReport> {
    const db = dbArg ?? (await getDatabase());
    const [records, sessionSummaries] = await Promise.all([
      AttendanceRepository.findJoinedByDateRange(undefined, undefined, db),
      ReportService.getSessionSummaries({}, db),
    ]);

    let presentCount = 0;
    let absentCount = 0;
    for (const rec of records) {
      if (rec.status === 'present') presentCount += 1;
      else absentCount += 1;
    }

    const notRecordedCount = sessionSummaries.reduce(
      (sum, item) => sum + item.notRecordedCount,
      0
    );

    return {
      reportType: 'overall',
      title: 'Overall Fajr Attendance Summary',
      periodLabel: 'All Recorded Sessions',
      sessionsCount: sessionSummaries.length,
      presentCount,
      absentCount,
      notRecordedCount,
      attendancePercentage: calculateAttendancePercentage(presentCount, absentCount),
      records,
      studentSummaries: buildStudentSummaryRows(records),
      sessionSummaries,
    };
  },
};

function buildStudentSummaryRows(
  records: JoinedAttendanceRow[],
  fallbackStudent?: Student
): StudentReportSummaryRow[] {
  const byStudent = new Map<string, StudentReportSummaryRow>();

  for (const rec of records) {
    let row = byStudent.get(rec.studentId);
    if (!row) {
      row = {
        studentId: rec.studentId,
        studentName: rec.studentName,
        guardianName: rec.guardianName,
        isActive: rec.studentIsActive,
        presentCount: 0,
        absentCount: 0,
        totalRecorded: 0,
        attendancePercentage: null,
      };
      byStudent.set(rec.studentId, row);
    }

    if (rec.status === 'present') {
      row.presentCount += 1;
    } else {
      row.absentCount += 1;
    }
    row.totalRecorded = row.presentCount + row.absentCount;
    row.attendancePercentage = calculateAttendancePercentage(row.presentCount, row.absentCount);
  }

  if (byStudent.size === 0 && fallbackStudent) {
    byStudent.set(fallbackStudent.id, {
      studentId: fallbackStudent.id,
      studentName: fallbackStudent.fullName,
      guardianName: fallbackStudent.guardianName,
      isActive: fallbackStudent.isActive,
      presentCount: 0,
      absentCount: 0,
      totalRecorded: 0,
      attendancePercentage: null,
    });
  }

  return Array.from(byStudent.values()).sort((a, b) =>
    a.studentName.localeCompare(b.studentName)
  );
}
