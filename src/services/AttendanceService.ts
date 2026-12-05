import { getDatabase } from '@/database/db';
import { AttendanceRepository } from '@/database/repositories/AttendanceRepository';
import { SessionRepository } from '@/database/repositories/SessionRepository';
import { StudentRepository } from '@/database/repositories/StudentRepository';
import { DatabaseAdapter } from '@/database/types';
import {
  AttendanceCounts,
  AttendanceSession,
  AttendanceStatus,
  Student,
} from '@/types/domain';
import { isValidIsoDate } from '@/utils/date';
import { buildAttendanceCounts } from '@/utils/stats';

export interface AttendanceSheetRow {
  student: Student;
  status: AttendanceStatus | null;
  note: string | null;
}

export interface AttendanceSheet {
  attendanceDate: string;
  session: AttendanceSession | null;
  isModified: boolean;
  rows: AttendanceSheetRow[];
  counts: AttendanceCounts;
}

export interface SaveAttendanceEntry {
  studentId: string;
  status: AttendanceStatus | null;
  note?: string | null;
}

export const AttendanceService = {
  async getAttendanceSheetForDate(
    attendanceDate: string,
    dbArg?: DatabaseAdapter
  ): Promise<AttendanceSheet> {
    if (!isValidIsoDate(attendanceDate)) {
      throw new Error(`Invalid attendance date: ${attendanceDate}`);
    }

    const db = dbArg ?? (await getDatabase());
    const session = await SessionRepository.findByDate(attendanceDate, db);
    const activeStudents = await StudentRepository.findAll({ includeArchived: false }, db);
    const existingRecords = session
      ? await AttendanceRepository.findBySessionId(session.id, db)
      : [];

    const recordMap = new Map(existingRecords.map((rec) => [rec.studentId, rec]));
    const activeIds = new Set(activeStudents.map((s) => s.id));

    // Include archived students who already have a recorded entry in this session
    // so historical sessions stay complete and editable without altering history.
    const extraStudentIds = existingRecords
      .map((rec) => rec.studentId)
      .filter((id) => !activeIds.has(id));
    const extraStudents = await StudentRepository.findByIds(extraStudentIds, db);

    const allSheetStudents = [...activeStudents, ...extraStudents].sort((a, b) =>
      a.fullName.localeCompare(b.fullName)
    );

    let presentCount = 0;
    let absentCount = 0;

    const rows: AttendanceSheetRow[] = allSheetStudents.map((student) => {
      const record = recordMap.get(student.id);
      const status = record?.status ?? null;
      if (status === 'present') {
        presentCount += 1;
      } else if (status === 'absent') {
        absentCount += 1;
      }
      return {
        student,
        status,
        note: record?.note ?? null,
      };
    });

    const isModified = Boolean(session && session.updatedAt !== session.createdAt);

    return {
      attendanceDate,
      session,
      isModified,
      rows,
      counts: buildAttendanceCounts(rows.length, presentCount, absentCount),
    };
  },

  async saveAttendanceSession(
    input: {
      attendanceDate: string;
      entries: SaveAttendanceEntry[];
      notes?: string | null;
    },
    dbArg?: DatabaseAdapter
  ): Promise<AttendanceSheet> {
    if (!isValidIsoDate(input.attendanceDate)) {
      throw new Error(`Invalid attendance date: ${input.attendanceDate}`);
    }

    // Deduplicate entries by studentId (last entry wins if caller passed duplicates)
    const deduped = new Map<string, SaveAttendanceEntry>();
    for (const entry of input.entries) {
      deduped.set(entry.studentId, entry);
    }

    const db = dbArg ?? (await getDatabase());

    await db.withTransactionAsync(async () => {
      let session = await SessionRepository.findByDate(input.attendanceDate, db);
      if (!session) {
        session = await SessionRepository.create(
          {
            attendanceDate: input.attendanceDate,
            notes: input.notes ?? null,
          },
          db
        );
      } else {
        await SessionRepository.touchOrUpdate(session.id, input.notes, db);
      }

      for (const entry of deduped.values()) {
        if (entry.status === null) {
          await AttendanceRepository.deleteBySessionAndStudent(session.id, entry.studentId, db);
        } else {
          await AttendanceRepository.upsert(
            {
              sessionId: session.id,
              studentId: entry.studentId,
              status: entry.status,
              note: entry.note ?? null,
            },
            db
          );
        }
      }
    });

    return AttendanceService.getAttendanceSheetForDate(input.attendanceDate, db);
  },
};
