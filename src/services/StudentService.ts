import { getDatabase } from '@/database/db';
import {
  AttendanceRepository,
  StudentAttendanceHistoryItem,
} from '@/database/repositories/AttendanceRepository';
import { StudentRepository } from '@/database/repositories/StudentRepository';
import { DatabaseAdapter } from '@/database/types';
import { StudentFormValues, studentFormSchema } from '@/schemas/student.schema';
import { Student } from '@/types/domain';
import { calculateAttendancePercentage } from '@/utils/stats';

export interface StudentWithSummary {
  student: Student;
  presentCount: number;
  absentCount: number;
  totalRecorded: number;
  attendancePercentage: number | null;
  history: StudentAttendanceHistoryItem[];
}

export interface StudentListItem extends Student {
  presentCount: number;
  absentCount: number;
  attendancePercentage: number | null;
}

export const StudentService = {
  async listStudents(
    options: { includeArchived?: boolean; search?: string } = {},
    dbArg?: DatabaseAdapter
  ): Promise<StudentListItem[]> {
    const db = dbArg ?? (await getDatabase());
    const students = await StudentRepository.findAll(options, db);
    const allRecords = await AttendanceRepository.findJoinedByDateRange(undefined, undefined, db);

    const statsByStudent = new Map<string, { present: number; absent: number }>();
    for (const rec of allRecords) {
      const current = statsByStudent.get(rec.studentId) ?? { present: 0, absent: 0 };
      if (rec.status === 'present') {
        current.present += 1;
      } else {
        current.absent += 1;
      }
      statsByStudent.set(rec.studentId, current);
    }

    return students.map((student) => {
      const counts = statsByStudent.get(student.id) ?? { present: 0, absent: 0 };
      return {
        ...student,
        presentCount: counts.present,
        absentCount: counts.absent,
        attendancePercentage: calculateAttendancePercentage(counts.present, counts.absent),
      };
    });
  },

  async getStudentDetail(
    id: string,
    dbArg?: DatabaseAdapter
  ): Promise<StudentWithSummary | null> {
    const db = dbArg ?? (await getDatabase());
    const student = await StudentRepository.findById(id, db);
    if (!student) {
      return null;
    }

    const history = await AttendanceRepository.findHistoryByStudent(id, {}, db);
    let presentCount = 0;
    let absentCount = 0;
    for (const item of history) {
      if (item.status === 'present') {
        presentCount += 1;
      } else {
        absentCount += 1;
      }
    }

    return {
      student,
      presentCount,
      absentCount,
      totalRecorded: presentCount + absentCount,
      attendancePercentage: calculateAttendancePercentage(presentCount, absentCount),
      history,
    };
  },

  async createStudent(values: StudentFormValues, dbArg?: DatabaseAdapter): Promise<Student> {
    const parsed = studentFormSchema.parse(values);
    const db = dbArg ?? (await getDatabase());
    return StudentRepository.create(
      {
        fullName: parsed.fullName,
        guardianName: parsed.guardianName || null,
        notes: parsed.notes || null,
        isActive: true,
      },
      db
    );
  },

  async updateStudent(
    id: string,
    values: StudentFormValues,
    dbArg?: DatabaseAdapter
  ): Promise<Student> {
    const parsed = studentFormSchema.parse(values);
    const db = dbArg ?? (await getDatabase());
    const updated = await StudentRepository.update(
      id,
      {
        fullName: parsed.fullName,
        guardianName: parsed.guardianName || null,
        notes: parsed.notes || null,
      },
      db
    );
    if (!updated) {
      throw new Error('Student not found.');
    }
    return updated;
  },

  async archiveStudent(id: string, dbArg?: DatabaseAdapter): Promise<Student> {
    const db = dbArg ?? (await getDatabase());
    const updated = await StudentRepository.update(id, { isActive: false }, db);
    if (!updated) {
      throw new Error('Student not found.');
    }
    return updated;
  },

  async reactivateStudent(id: string, dbArg?: DatabaseAdapter): Promise<Student> {
    const db = dbArg ?? (await getDatabase());
    const updated = await StudentRepository.update(id, { isActive: true }, db);
    if (!updated) {
      throw new Error('Student not found.');
    }
    return updated;
  },

  async canPermanentlyDelete(id: string, dbArg?: DatabaseAdapter): Promise<boolean> {
    const db = dbArg ?? (await getDatabase());
    const hasHistory = await StudentRepository.hasAttendanceHistory(id, db);
    return !hasHistory;
  },

  async deleteStudentWithoutHistory(id: string, dbArg?: DatabaseAdapter): Promise<boolean> {
    const db = dbArg ?? (await getDatabase());
    const hasHistory = await StudentRepository.hasAttendanceHistory(id, db);
    if (hasHistory) {
      throw new Error(
        'Students with attendance history cannot be permanently deleted. Archive the student instead.'
      );
    }
    return StudentRepository.deleteIfUnused(id, db);
  },
};
