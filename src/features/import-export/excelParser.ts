import * as XLSX from 'xlsx';

import { AttendanceStatus } from '@/types/domain';
import { parseFlexibleDate } from '@/utils/date';
import { cleanText, normalizeName, parseAttendanceStatus } from '@/utils/normalize';

export type ExcelSheetFormat = 'standard' | 'wide';

export interface ParsedSheetData {
  name: string;
  rows: unknown[][];
  detectedFormat: ExcelSheetFormat;
  headerRowIndex: number;
  headers: string[];
}

export interface StandardColumnMapping {
  dateCol: number;
  studentNameCol: number;
  statusCol: number;
  noteCol: number | null;
}

export interface WideColumnMapping {
  studentNameCol: number;
  headerRowIndex: number;
}

export interface ImportCandidateRow {
  rowNumber: number;
  sourceLabel: string;
  attendanceDate: string;
  studentName: string;
  status: AttendanceStatus;
  note: string | null;
  guardianName?: string | null;
}

export interface ImportParseIssue {
  rowNumber: number;
  sourceLabel: string;
  reason: string;
  rawPreview: string;
}

export interface ParsedWorkbook {
  sheetNames: string[];
  sheets: Record<string, ParsedSheetData>;
  studentMetadataByNormalizedName: Record<string, { guardianName: string | null; isActive: boolean }>;
}

function findHeaderRowIndex(rows: unknown[][]): number {
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const nonEmptyCount = (rows[i] ?? []).filter((cell) => cleanText(cell) !== '').length;
    if (nonEmptyCount >= 2) {
      return i;
    }
  }
  return 0;
}

function detectFormatFromHeaders(rows: unknown[][], headerRowIndex: number): ExcelSheetFormat {
  const headerRow = rows[headerRowIndex] ?? [];
  let dateHeaders = 0;
  for (let c = 0; c < headerRow.length; c++) {
    if (parseFlexibleDate(headerRow[c]) !== null) {
      dateHeaders += 1;
    }
  }
  return dateHeaders >= 2 ? 'wide' : 'standard';
}

export function autoDetectStandardMapping(headers: string[]): StandardColumnMapping {
  const normalized = headers.map((h) => h.toLowerCase().trim());

  const findBestIndex = (patterns: RegExp[], exclude = new Set<number>()): number => {
    for (const re of patterns) {
      const idx = normalized.findIndex((h, i) => !exclude.has(i) && re.test(h));
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const used = new Set<number>();
  const dateCol = findBestIndex([/^attendance_date$/, /^date$/, /date/, /day/, /تاریخ/], used);
  if (dateCol >= 0) used.add(dateCol);

  const studentNameCol = findBestIndex(
    [/^student_name$/, /^full_name$/, /^name$/, /student/, /child/, /نام/],
    used
  );
  if (studentNameCol >= 0) used.add(studentNameCol);

  const statusCol = findBestIndex([/^status$/, /status/, /present/, /حاضری/, /attendance/], used);
  if (statusCol >= 0) used.add(statusCol);

  const noteColIdx = findBestIndex([/^note$/, /note/, /remark/, /comment/], used);

  return {
    dateCol: dateCol >= 0 ? dateCol : 0,
    studentNameCol:
      studentNameCol >= 0 ? studentNameCol : Math.min(1, Math.max(0, headers.length - 1)),
    statusCol: statusCol >= 0 ? statusCol : Math.min(2, Math.max(0, headers.length - 1)),
    noteCol: noteColIdx >= 0 ? noteColIdx : null,
  };
}

export function autoDetectWideMapping(
  headers: string[],
  headerRowIndex: number
): WideColumnMapping {
  const normalized = headers.map((h) => h.toLowerCase().trim());
  const nameIdx = normalized.findIndex((h) =>
    [/student/, /child/, /full_name/, /^name$/, /نام/].some((re) => re.test(h))
  );
  return {
    studentNameCol: nameIdx >= 0 ? nameIdx : 0,
    headerRowIndex,
  };
}

function validateSpreadsheetBytes(bytes: Uint8Array): void {
  if (bytes.length < 4) {
    throw new Error('The selected file is empty or too small to be a valid spreadsheet.');
  }

  // XLSX / ODS (ZIP magic PK\x03\x04)
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  // Legacy XLS (OLE2 Compound File)
  const isOle2 =
    bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;

  if (isZip || isOle2) {
    return;
  }

  // Allow UTF-8/ASCII CSV or XML spreadsheets (must not contain NUL bytes or control garbage)
  const sampleLen = Math.min(bytes.length, 512);
  for (let i = 0; i < sampleLen; i++) {
    const b = bytes[i];
    if (b === 0 || (b < 32 && b !== 9 && b !== 10 && b !== 13)) {
      throw new Error(
        'Invalid or unsupported file format. Please select a valid .xlsx, .xls, or .csv file.'
      );
    }
  }
}

export function parseExcelWorkbook(bytes: Uint8Array): ParsedWorkbook {
  validateSpreadsheetBytes(bytes);
  const workbook = XLSX.read(bytes, { type: 'array', cellDates: false });
  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('The selected Excel file contains no worksheets.');
  }

  const sheets: Record<string, ParsedSheetData> = {};
  const studentMetadataByNormalizedName: Record<
    string,
    { guardianName: string | null; isActive: boolean }
  > = {};

  for (const name of workbook.SheetNames) {
    const ws = workbook.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      raw: true,
      defval: '',
    });
    const headerRowIndex = findHeaderRowIndex(rows);
    const rawHeaderRow = rows[headerRowIndex] ?? [];
    const maxCols = rows.reduce((max, row) => Math.max(max, row.length), rawHeaderRow.length);
    const headers: string[] = [];
    for (let c = 0; c < maxCols; c++) {
      const cell = rawHeaderRow[c];
      const parsedDate = parseFlexibleDate(cell);
      headers.push(parsedDate ?? (cleanText(cell) || `Column ${c + 1}`));
    }

    sheets[name] = {
      name,
      rows,
      detectedFormat: detectFormatFromHeaders(rows, headerRowIndex),
      headerRowIndex,
      headers,
    };

    if (name.trim().toLowerCase() === 'students') {
      const normHeaders = headers.map((h) => h.toLowerCase());
      const nameCol = normHeaders.findIndex((h) => /student|name/.test(h));
      const guardianCol = normHeaders.findIndex((h) => /guardian|parent|father/.test(h));
      const activeCol = normHeaders.findIndex((h) => /active|status/.test(h));

      if (nameCol >= 0) {
        for (let r = headerRowIndex + 1; r < rows.length; r++) {
          const row = rows[r] ?? [];
          const studentName = cleanText(row[nameCol]);
          if (!studentName) continue;
          const guardian = guardianCol >= 0 ? cleanText(row[guardianCol]) || null : null;
          const activeRaw = activeCol >= 0 ? cleanText(row[activeCol]).toLowerCase() : 'true';
          const isActive = !['0', 'false', 'no', 'archived', 'inactive'].includes(activeRaw);
          studentMetadataByNormalizedName[normalizeName(studentName)] = {
            guardianName: guardian,
            isActive,
          };
        }
      }
    }
  }

  return {
    sheetNames: workbook.SheetNames,
    sheets,
    studentMetadataByNormalizedName,
  };
}

export function extractCandidatesFromStandardSheet(
  sheet: ParsedSheetData,
  mapping: StandardColumnMapping,
  studentMeta: Record<string, { guardianName: string | null; isActive: boolean }> = {}
): { candidates: ImportCandidateRow[]; issues: ImportParseIssue[] } {
  const candidates: ImportCandidateRow[] = [];
  const issues: ImportParseIssue[] = [];

  for (let r = sheet.headerRowIndex + 1; r < sheet.rows.length; r++) {
    const row = sheet.rows[r] ?? [];
    const isEmptyRow = row.every((cell) => cleanText(cell) === '');
    if (isEmptyRow) {
      continue;
    }

    const rowNumber = r + 1;
    const rawDate = row[mapping.dateCol];
    const rawName = row[mapping.studentNameCol];
    const rawStatus = row[mapping.statusCol];
    const rawNote = mapping.noteCol !== null ? row[mapping.noteCol] : '';

    const studentName = cleanText(rawName);
    const parsedDate = parseFlexibleDate(rawDate);
    const parsedStatus = parseAttendanceStatus(rawStatus);
    const note = cleanText(rawNote) || null;
    const rawPreview = [cleanText(rawDate), studentName, cleanText(rawStatus)]
      .filter(Boolean)
      .join(' | ');

    if (!studentName) {
      issues.push({
        rowNumber,
        sourceLabel: `Row ${rowNumber}`,
        reason: 'Missing student name.',
        rawPreview,
      });
      continue;
    }

    if (!parsedDate) {
      issues.push({
        rowNumber,
        sourceLabel: `Row ${rowNumber}`,
        reason: `Unrecognized date "${cleanText(rawDate)}". Use YYYY-MM-DD or DD/MM/YYYY.`,
        rawPreview,
      });
      continue;
    }

    if (parsedStatus === null || parsedStatus === 'invalid') {
      issues.push({
        rowNumber,
        sourceLabel: `Row ${rowNumber}`,
        reason:
          parsedStatus === null
            ? 'Missing attendance status.'
            : `Unrecognized status "${cleanText(rawStatus)}". Expected Present/P or Absent/A.`,
        rawPreview,
      });
      continue;
    }

    const meta = studentMeta[normalizeName(studentName)];
    candidates.push({
      rowNumber,
      sourceLabel: `Row ${rowNumber}`,
      attendanceDate: parsedDate,
      studentName,
      status: parsedStatus,
      note,
      guardianName: meta?.guardianName ?? null,
    });
  }

  return { candidates, issues };
}

export function extractCandidatesFromWideSheet(
  sheet: ParsedSheetData,
  mapping: WideColumnMapping,
  studentMeta: Record<string, { guardianName: string | null; isActive: boolean }> = {}
): { candidates: ImportCandidateRow[]; issues: ImportParseIssue[] } {
  const candidates: ImportCandidateRow[] = [];
  const issues: ImportParseIssue[] = [];
  const headerRow = sheet.rows[mapping.headerRowIndex] ?? [];

  const dateColumns: { colIndex: number; isoDate: string }[] = [];
  for (let c = 0; c < headerRow.length; c++) {
    if (c === mapping.studentNameCol) continue;
    const parsedDate = parseFlexibleDate(headerRow[c]);
    if (parsedDate) {
      dateColumns.push({ colIndex: c, isoDate: parsedDate });
    }
  }

  if (dateColumns.length === 0) {
    issues.push({
      rowNumber: mapping.headerRowIndex + 1,
      sourceLabel: `Header row ${mapping.headerRowIndex + 1}`,
      reason: 'No valid date columns were detected in the selected header row.',
      rawPreview: headerRow.map(cleanText).join(' | '),
    });
    return { candidates, issues };
  }

  for (let r = mapping.headerRowIndex + 1; r < sheet.rows.length; r++) {
    const row = sheet.rows[r] ?? [];
    const isEmptyRow = row.every((cell) => cleanText(cell) === '');
    if (isEmptyRow) continue;

    const rowNumber = r + 1;
    const studentName = cleanText(row[mapping.studentNameCol]);
    if (!studentName) {
      issues.push({
        rowNumber,
        sourceLabel: `Row ${rowNumber}`,
        reason: 'Missing student name in wide-format sheet.',
        rawPreview: row.map(cleanText).filter(Boolean).slice(0, 4).join(' | '),
      });
      continue;
    }

    const meta = studentMeta[normalizeName(studentName)];

    for (const { colIndex, isoDate } of dateColumns) {
      const cellVal = row[colIndex];
      const status = parseAttendanceStatus(cellVal);
      if (status === null) {
        // Blank cell = not recorded; never silently mark absent!
        continue;
      }
      if (status === 'invalid') {
        issues.push({
          rowNumber,
          sourceLabel: `Row ${rowNumber} (${isoDate})`,
          reason: `Invalid status "${cleanText(cellVal)}" for ${studentName} on ${isoDate}.`,
          rawPreview: `${studentName} | ${isoDate} | ${cleanText(cellVal)}`,
        });
        continue;
      }

      candidates.push({
        rowNumber,
        sourceLabel: `Row ${rowNumber} (${isoDate})`,
        attendanceDate: isoDate,
        studentName,
        status,
        note: null,
        guardianName: meta?.guardianName ?? null,
      });
    }
  }

  return { candidates, issues };
}
