import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { BRANDING } from '@/constants/branding';
import { getDatabase } from '@/database/db';
import { AttendanceRepository } from '@/database/repositories/AttendanceRepository';
import { SessionRepository } from '@/database/repositories/SessionRepository';
import { SettingsRepository } from '@/database/repositories/SettingsRepository';
import { StudentRepository } from '@/database/repositories/StudentRepository';
import { DatabaseAdapter } from '@/database/types';
import {
  BACKUP_SCHEMA_VERSION,
  BackupPayload,
  backupPayloadSchema,
} from '@/schemas/backup.schema';
import { nowIsoTimestamp, todayIsoDate } from '@/utils/date';

export interface BackupPreview {
  payload: BackupPayload;
  studentCount: number;
  activeStudentCount: number;
  sessionCount: number;
  attendanceCount: number;
  exportedAt: string;
}

export const BackupService = {
  async createBackupPayload(dbArg?: DatabaseAdapter): Promise<BackupPayload> {
    const db = dbArg ?? (await getDatabase());
    const [students, attendanceSessions, rawAttendance, settings] = await Promise.all([
      StudentRepository.findAll({ includeArchived: true }, db),
      SessionRepository.findAll(undefined, db),
      db.getAllAsync<{
        id: string;
        session_id: string;
        student_id: string;
        status: 'present' | 'absent';
        note: string | null;
        created_at: string;
        updated_at: string;
      }>(
        'SELECT id, session_id, student_id, status, note, created_at, updated_at FROM attendance;'
      ),
      SettingsRepository.getAllSafeForBackup(db),
    ]);

    return {
      schemaVersion: BACKUP_SCHEMA_VERSION,
      appName: BRANDING.appName,
      exportedAt: nowIsoTimestamp(),
      mosque: {
        urdu: BRANDING.mosqueNameUrdu,
        english: BRANDING.mosqueNameEnglish,
        program: BRANDING.programNameEnglish,
      },
      data: {
        students,
        attendanceSessions,
        attendance: rawAttendance.map((row) => ({
          id: row.id,
          sessionId: row.session_id,
          studentId: row.student_id,
          status: row.status,
          note: row.note,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        })),
        settings,
      },
    };
  },

  async exportBackupToFile(dbArg?: DatabaseAdapter): Promise<{ uri: string; payload: BackupPayload }> {
    const payload = await BackupService.createBackupPayload(dbArg);
    const filename = `rijal-ul-fajr-backup-${todayIsoDate()}.json`;
    const file = new File(Paths.cache, filename);
    await file.write(JSON.stringify(payload, null, 2));

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        dialogTitle: 'Share Mohammadi Jamia Masjid Backup',
      });
    }

    return { uri: file.uri, payload };
  },

  parseAndValidateBackup(jsonText: string): BackupPreview {
    let raw: unknown;
    try {
      raw = JSON.parse(jsonText);
    } catch {
      throw new Error('The selected file is not valid JSON.');
    }

    const result = backupPayloadSchema.safeParse(raw);
    if (!result.success) {
      throw new Error(
        `Invalid backup format: ${result.error.issues[0]?.message ?? 'schema mismatch'}`
      );
    }

    const payload = result.data;
    const studentIds = new Set(payload.data.students.map((s) => s.id));
    const sessionIds = new Set(payload.data.attendanceSessions.map((s) => s.id));
    const seenDates = new Set<string>();
    const seenSessionStudent = new Set<string>();

    for (const session of payload.data.attendanceSessions) {
      if (seenDates.has(session.attendanceDate)) {
        throw new Error(`Backup contains duplicate session date: ${session.attendanceDate}`);
      }
      seenDates.add(session.attendanceDate);
    }

    for (const record of payload.data.attendance) {
      if (!studentIds.has(record.studentId)) {
        throw new Error(`Backup integrity error: attendance references unknown student ${record.studentId}`);
      }
      if (!sessionIds.has(record.sessionId)) {
        throw new Error(`Backup integrity error: attendance references unknown session ${record.sessionId}`);
      }
      const pairKey = `${record.sessionId}::${record.studentId}`;
      if (seenSessionStudent.has(pairKey)) {
        throw new Error('Backup integrity error: duplicate attendance record for the same student and session.');
      }
      seenSessionStudent.add(pairKey);
    }

    return {
      payload,
      studentCount: payload.data.students.length,
      activeStudentCount: payload.data.students.filter((s) => s.isActive).length,
      sessionCount: payload.data.attendanceSessions.length,
      attendanceCount: payload.data.attendance.length,
      exportedAt: payload.exportedAt,
    };
  },

  async restoreFromBackup(payload: BackupPayload, dbArg?: DatabaseAdapter): Promise<void> {
    // Validate here as well as in the import screen so every caller gets the
    // same integrity checks before any existing data is removed.
    BackupService.parseAndValidateBackup(JSON.stringify(payload));

    const db = dbArg ?? (await getDatabase());
    const sensitiveKeys = ['pin_enabled', 'pin_hash', 'pin_salt'];

    await db.withTransactionAsync(async () => {
      // Preserve existing PIN security settings on this device
      const preservedSecurity: { key: string; value: string }[] = [];
      for (const key of sensitiveKeys) {
        const val = await SettingsRepository.get(key, db);
        if (val !== null) {
          preservedSecurity.push({ key, value: val });
        }
      }

      // Clear tables in foreign-key-safe order
      await db.execAsync('DELETE FROM attendance;');
      await db.execAsync('DELETE FROM attendance_sessions;');
      await db.execAsync('DELETE FROM students;');
      await db.execAsync('DELETE FROM app_settings;');

      for (const student of payload.data.students) {
        await StudentRepository.create(
          {
            id: student.id,
            fullName: student.fullName,
            guardianName: student.guardianName,
            notes: student.notes,
            isActive: student.isActive,
            createdAt: student.createdAt,
            updatedAt: student.updatedAt,
          },
          db
        );
      }

      for (const session of payload.data.attendanceSessions) {
        await SessionRepository.create(
          {
            id: session.id,
            attendanceDate: session.attendanceDate,
            notes: session.notes,
            createdAt: session.createdAt,
            updatedAt: session.updatedAt,
          },
          db
        );
      }

      for (const record of payload.data.attendance) {
        await db.runAsync(
          `INSERT INTO attendance (id, session_id, student_id, status, note, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?);`,
          [
            record.id,
            record.sessionId,
            record.studentId,
            record.status,
            record.note,
            record.createdAt,
            record.updatedAt,
          ]
        );
      }

      for (const setting of payload.data.settings) {
        if (!sensitiveKeys.includes(setting.key)) {
          await SettingsRepository.set(setting.key, setting.value, db);
        }
      }

      for (const item of preservedSecurity) {
        await SettingsRepository.set(item.key, item.value, db);
      }
    });

    // Sanity check via repository query
    await AttendanceRepository.findJoinedByDateRange(undefined, undefined, db);
  },
};
