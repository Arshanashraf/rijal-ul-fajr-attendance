import { format, isValid, parse, parseISO } from 'date-fns';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function todayIsoDate(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function currentYearMonth(): string {
  return format(new Date(), 'yyyy-MM');
}

export function nowIsoTimestamp(): string {
  return new Date().toISOString();
}

export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }
  const parsed = parseISO(value);
  return isValid(parsed) && format(parsed, 'yyyy-MM-dd') === value;
}

export function formatDisplayDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) {
    return isoDate;
  }
  return format(parseISO(isoDate), 'EEE, dd MMM yyyy');
}

export function formatShortDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) {
    return isoDate;
  }
  return format(parseISO(isoDate), 'dd MMM yyyy');
}

export function formatMonthLabel(yearMonth: string): string {
  const parsed = parse(`${yearMonth}-01`, 'yyyy-MM-dd', new Date());
  if (!isValid(parsed)) {
    return yearMonth;
  }
  return format(parsed, 'MMMM yyyy');
}

/**
 * Parses common date representations from Excel or text-based PDFs into YYYY-MM-DD.
 * Supports:
 *  - YYYY-MM-DD
 *  - DD/MM/YYYY, DD-MM-YYYY
 *  - YYYY/MM/DD
 *  - Excel serial numbers (days since 1899-12-30)
 */
export function parseFlexibleDate(raw: unknown): string | null {
  if (raw === null || raw === undefined) {
    return null;
  }

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 20000 && raw < 80000) {
    // Excel serial date (UTC epoch 1899-12-30)
    const utcDays = Math.floor(raw - 25569);
    const date = new Date(utcDays * 86400 * 1000);
    if (isValid(date)) {
      const iso = date.toISOString().slice(0, 10);
      return isValidIsoDate(iso) ? iso : null;
    }
    return null;
  }

  if (raw instanceof Date && isValid(raw)) {
    const iso = format(raw, 'yyyy-MM-dd');
    return isValidIsoDate(iso) ? iso : null;
  }

  const text = String(raw).trim();
  if (!text) {
    return null;
  }

  if (isValidIsoDate(text)) {
    return text;
  }

  const candidateFormats = [
    'yyyy/MM/dd',
    'dd/MM/yyyy',
    'dd-MM-yyyy',
    'd/M/yyyy',
    'd-M-yyyy',
    'dd MMM yyyy',
    'd MMM yyyy',
    'MMM dd, yyyy',
    'MM/dd/yyyy',
  ];

  for (const fmt of candidateFormats) {
    const parsed = parse(text, fmt, new Date());
    if (isValid(parsed)) {
      const iso = format(parsed, 'yyyy-MM-dd');
      if (isValidIsoDate(iso)) {
        return iso;
      }
    }
  }

  return null;
}
