import * as XLSX from 'xlsx';

import {
  autoDetectStandardMapping,
  autoDetectWideMapping,
  extractCandidatesFromStandardSheet,
  extractCandidatesFromWideSheet,
  parseExcelWorkbook,
} from '@/features/import-export/excelParser';
import { extractAttendanceFromPdfBytes } from '@/features/import-export/pdfParser';
import { AttendanceService } from '@/services/AttendanceService';
import { BackupService } from '@/services/BackupService';
import { ImportExportService } from '@/services/ImportExportService';
import { SecurityService } from '@/services/SecurityService';
import { StudentService } from '@/services/StudentService';

import { createInMemoryTestDatabase } from './helpers/sqliteTestAdapter';

function workbookToUint8Array(wb: XLSX.WorkBook): Uint8Array {
  const arr = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Uint8Array(arr);
}

describe('Excel Import, PDF Import & Backup/Restore', () => {
  let closeDb: () => void;

  beforeEach(async () => {
    const ctx = await createInMemoryTestDatabase();
    closeDb = ctx.close;
  });

  afterEach(() => {
    closeDb();
  });

  it('parses standard & wide Excel formats, detects invalid/duplicate/unknown rows, and commits atomically', async () => {
    const existing = await StudentService.createStudent({ fullName: 'Umar Farooq' });
    await AttendanceService.saveAttendanceSession({
      attendanceDate: '2026-12-01',
      entries: [{ studentId: existing.id, status: 'present' }],
    });

    // Standard workbook with 1 existing duplicate, 1 unknown student, and 1 invalid row
    const wb = XLSX.utils.book_new();
    const stdSheet = XLSX.utils.aoa_to_sheet([
      ['attendance_date', 'student_name', 'status', 'note'],
      ['2026-12-01', 'Umar Farooq', 'Absent', 'Duplicate date'],
      ['2026-12-02', 'New Child', 'P', 'Came on time'],
      ['not-a-date', 'Bad Row', 'Present', ''],
    ]);
    XLSX.utils.book_append_sheet(wb, stdSheet, 'Attendance');

    const parsed = parseExcelWorkbook(workbookToUint8Array(wb));
    const sheet = parsed.sheets['Attendance'];
    expect(sheet.detectedFormat).toBe('standard');

    const mapping = autoDetectStandardMapping(sheet.headers);
    const extracted = extractCandidatesFromStandardSheet(sheet, mapping);
    expect(extracted.candidates).toHaveLength(2);
    expect(extracted.issues).toHaveLength(1);

    const analysis = await ImportExportService.analyzeImportCandidates(
      extracted.candidates,
      extracted.issues
    );
    expect(analysis.existingDuplicateCount).toBe(1);
    expect(analysis.unknownStudentNames).toHaveLength(1);
    expect(analysis.unknownStudentNames[0].displayName).toBe('New Child');

    // Commit with default skip duplicates + create unknown student
    const summary = await ImportExportService.commitAttendanceImport({
      rows: analysis.validRows,
      resolutions: {
        'new child': { action: 'create', guardianName: null },
      },
      duplicatePolicy: 'skip',
    });

    expect(summary.importedCount).toBe(1);
    expect(summary.skippedCount).toBe(1);
    expect(summary.createdStudentsCount).toBe(1);

    // Existing record should remain 'present' because duplicatePolicy was 'skip'
    const dec1 = await AttendanceService.getAttendanceSheetForDate('2026-12-01');
    expect(dec1.rows.find((r) => r.student.id === existing.id)?.status).toBe('present');

    // Wide format test
    const wideWb = XLSX.utils.book_new();
    const wideSheet = XLSX.utils.aoa_to_sheet([
      ['Student Name', '2026-12-03', '2026-12-04'],
      ['Umar Farooq', 'P', ''],
    ]);
    XLSX.utils.book_append_sheet(wideWb, wideSheet, 'Sheet1');
    const parsedWide = parseExcelWorkbook(workbookToUint8Array(wideWb));
    const wSheet = parsedWide.sheets['Sheet1'];
    expect(wSheet.detectedFormat).toBe('wide');
    const wExtracted = extractCandidatesFromWideSheet(
      wSheet,
      autoDetectWideMapping(wSheet.headers, wSheet.headerRowIndex)
    );
    // Blank cell on 2026-12-04 is skipped (never treated as Absent!)
    expect(wExtracted.candidates).toHaveLength(1);
    expect(wExtracted.candidates[0].attendanceDate).toBe('2026-12-03');
    expect(wExtracted.candidates[0].status).toBe('present');
  });

  it('rejects invalid non-Excel/corrupt files cleanly', () => {
    expect(() => parseExcelWorkbook(new Uint8Array([0, 1, 2, 3]))).toThrow();
  });

  it('extracts text-based PDFs and flags scanned PDFs honestly', () => {
    const textPdf = `%PDF-1.4
1 0 obj
<< /Length 70 >>
stream
BT
(2026-12-05 | Ali Hassan | Present) Tj
(2026-12-05 | Zain Tariq | Absent) Tj
ET
endstream
endobj`;
    const bytes = new TextEncoder().encode(textPdf);
    const result = extractAttendanceFromPdfBytes(bytes);
    expect(result.isLikelyScanned).toBe(false);
    expect(result.candidates).toHaveLength(2);
    expect(result.candidates[0]).toMatchObject({
      attendanceDate: '2026-12-05',
      studentName: 'Ali Hassan',
      status: 'present',
    });

    const scannedPdf = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<< /Subtype /Image >>\nendobj');
    const scannedRes = extractAttendanceFromPdfBytes(scannedPdf);
    expect(scannedRes.isLikelyScanned).toBe(true);
    expect(scannedRes.candidates).toHaveLength(0);
  });

  it('exports validated JSON backup without PIN secrets and restores atomically', async () => {
    const s1 = await StudentService.createStudent({ fullName: 'Hassan Raza' });
    await AttendanceService.saveAttendanceSession({
      attendanceDate: '2026-12-05',
      entries: [{ studentId: s1.id, status: 'present' }],
    });
    await SecurityService.setPin('1234');

    const payload = await BackupService.createBackupPayload();
    const json = JSON.stringify(payload);

    // Ensure PIN secrets are excluded from backup
    expect(json).not.toContain('pin_hash');
    expect(json).not.toContain('pin_salt');
    expect(json).not.toContain('1234');

    const preview = BackupService.parseAndValidateBackup(json);
    expect(preview.studentCount).toBe(1);
    expect(preview.sessionCount).toBe(1);
    expect(preview.attendanceCount).toBe(1);

    // Direct service callers must also be rejected before restore clears data.
    const invalidPayload = structuredClone(preview.payload);
    invalidPayload.data.attendance[0].studentId = 'missing-student';
    await expect(BackupService.restoreFromBackup(invalidPayload)).rejects.toThrow(
      /unknown student/i
    );
    expect((await StudentService.listStudents({ includeArchived: true })).map((s) => s.id)).toEqual([
      s1.id,
    ]);

    // Wipe / add extra student, then restore
    await StudentService.createStudent({ fullName: 'Extra Unbacked Student' });
    await BackupService.restoreFromBackup(preview.payload);

    const studentsAfter = await StudentService.listStudents({ includeArchived: true });
    expect(studentsAfter).toHaveLength(1);
    expect(studentsAfter[0].fullName).toBe('Hassan Raza');

    // Local PIN remains intact after restore
    expect(await SecurityService.isPinEnabled()).toBe(true);
    expect(await SecurityService.verifyPin('1234')).toBe(true);

    // Invalid JSON rejected
    expect(() => BackupService.parseAndValidateBackup('not-json')).toThrow(/not valid JSON/i);
  });
});
