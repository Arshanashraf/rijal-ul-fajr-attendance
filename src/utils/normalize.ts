import { AttendanceStatus } from '@/types/domain';

export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function cleanText(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value).trim().replace(/\s+/g, ' ');
}

/**
 * Normalizes status values found in Excel sheets or PDF text into 'present' | 'absent'.
 * Returns null for blank cells; returns 'invalid' for unrecognized non-empty tokens.
 */
export function parseAttendanceStatus(raw: unknown): AttendanceStatus | null | 'invalid' {
  const text = cleanText(raw).toLowerCase();
  if (!text || text === '-' || text === '—' || text === 'n/a') {
    return null;
  }

  if (
    text === 'p' ||
    text === 'present' ||
    text === 'yes' ||
    text === 'y' ||
    text === '1' ||
    text === '✓' ||
    text === '✔' ||
    text === 'حاضر'
  ) {
    return 'present';
  }

  if (
    text === 'a' ||
    text === 'absent' ||
    text === 'no' ||
    text === 'n' ||
    text === '0' ||
    text === '✗' ||
    text === '✘' ||
    text === 'x' ||
    text === 'غیر حاضر'
  ) {
    return 'absent';
  }

  return 'invalid';
}
