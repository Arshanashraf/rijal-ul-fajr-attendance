import { z } from 'zod';

export const BACKUP_SCHEMA_VERSION = 1;

export const backupStudentSchema = z.object({
  id: z.string().min(1),
  fullName: z.string().min(1),
  guardianName: z.string().nullable(),
  notes: z.string().nullable(),
  isActive: z.boolean(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const backupSessionSchema = z.object({
  id: z.string().min(1),
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().nullable(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const backupAttendanceSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().min(1),
  studentId: z.string().min(1),
  status: z.enum(['present', 'absent']),
  note: z.string().nullable(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const backupSettingSchema = z.object({
  key: z.string().min(1),
  value: z.string(),
});

export const backupPayloadSchema = z.object({
  schemaVersion: z.number().int().min(1).max(BACKUP_SCHEMA_VERSION),
  appName: z.string().min(1),
  exportedAt: z.string().min(1),
  mosque: z.object({
    urdu: z.string(),
    english: z.string(),
    program: z.string(),
  }),
  data: z.object({
    students: z.array(backupStudentSchema),
    attendanceSessions: z.array(backupSessionSchema),
    attendance: z.array(backupAttendanceSchema),
    settings: z.array(backupSettingSchema),
  }),
});

export type BackupPayload = z.infer<typeof backupPayloadSchema>;
