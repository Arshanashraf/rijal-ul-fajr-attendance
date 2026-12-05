import { AttendanceCounts } from '@/types/domain';

/**
 * Computes Attendance Percentage = Present / (Present + Absent) * 100.
 * Unrecorded entries are strictly excluded from the denominator.
 * Returns null when Present + Absent === 0.
 */
export function calculateAttendancePercentage(
  presentCount: number,
  absentCount: number
): number | null {
  const recorded = presentCount + absentCount;
  if (recorded <= 0) {
    return null;
  }
  return Math.round((presentCount / recorded) * 1000) / 10;
}

export function formatPercentage(percentage: number | null): string {
  if (percentage === null) {
    return '—';
  }
  return `${percentage.toFixed(1)}%`;
}

export function buildAttendanceCounts(
  totalStudents: number,
  presentCount: number,
  absentCount: number
): AttendanceCounts {
  const notRecordedCount = Math.max(0, totalStudents - presentCount - absentCount);
  return {
    totalStudents,
    presentCount,
    absentCount,
    notRecordedCount,
    attendancePercentage: calculateAttendancePercentage(presentCount, absentCount),
  };
}
