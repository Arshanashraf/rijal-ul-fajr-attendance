export type AttendanceStatus = 'present' | 'absent';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface Student {
  id: string;
  fullName: string;
  guardianName: string | null;
  notes: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceSession {
  id: string;
  attendanceDate: string; // ISO YYYY-MM-DD
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceRecord {
  id: string;
  sessionId: string;
  studentId: string;
  status: AttendanceStatus;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AppSetting {
  key: string;
  value: string;
}

export interface AttendanceCounts {
  totalStudents: number;
  presentCount: number;
  absentCount: number;
  notRecordedCount: number;
  attendancePercentage: number | null;
}
