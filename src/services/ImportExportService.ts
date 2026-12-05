import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as XLSX from 'xlsx';

import { getDatabase } from '@/database/db';
import { AttendanceRepository } from '@/database/repositories/AttendanceRepository';
import { SessionRepository } from '@/database/repositories/SessionRepository';
import { StudentRepository } from '@/database/repositories/StudentRepository';
import { DatabaseAdapter } from '@/database/types';
import {
  ImportCandidateRow,
  ImportParseIssue,
} from '@/features/import-export/excelParser';
import { buildExcelWorkbook, buildReportHtml } from '@/features/reports/exportTemplates';
import { AttendanceReport } from '@/services/ReportService';
import { Student } from '@/types/domain';
import { isValidIsoDate, todayIsoDate } from '@/utils/date';
import { normalizeName } from '@/utils/normalize';

export type DuplicatePolicy = 'skip' | 'overwrite';

export type UnknownStudentResolution =
  | { action: 'create'; guardianName?: string | null }
  | { action: 'map'; studentId: string }
  | { action: 'skip' };

export interface AnalyzedCandidateRow extends ImportCandidateRow {
  normalizedName: string;
  matchedStudentId: string | null;
  matchStatus: 'matched' | 'unknown' | 'ambiguous';
  candidateStudentOptions: Student[];
  isExistingDbDuplicate: boolean;
  isFileDuplicate: boolean;
}

export interface ImportAnalysisResult {
  validRows: AnalyzedCandidateRow[];
  invalidIssues: ImportParseIssue[];
  unknownStudentNames: {
    normalizedName: string;
    displayName: string;
    guardianName: string | null;
    rowCount: number;
    reason: 'unknown' | 'ambiguous';
    candidateOptions: Student[];
  }[];
  existingDuplicateCount: number;
  fileDuplicateCount: number;
}

export interface ImportCommitSummary {
  importedCount: number;
  updatedCount: number;
  skippedCount: number;
  failedCount: number;
  createdStudentsCount: number;
}

export const ImportExportService = {
  async exportReportToExcel(
    report: AttendanceReport,
    options: { share?: boolean } = { share: true }
  ): Promise<{ uri: string; filename: string }> {
    const workbook = buildExcelWorkbook(report);
    const bytes = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer | number[];
    const uint8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const safePeriod = report.periodLabel.replace(/[^a-zA-Z0-9_-]+/g, '-');
    const filename = `rijal-ul-fajr-${report.reportType}-${safePeriod || todayIsoDate()}.xlsx`;

    const file = new File(Paths.cache, filename);
    await file.write(uint8);

    if (options.share !== false && (await Sharing.isAvailableAsync())) {
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        dialogTitle: 'Share Mohammadi Jamia Masjid Excel Report',
      });
    }

    return { uri: file.uri, filename };
  },

  async exportReportToPdf(
    report: AttendanceReport,
    options: { landscape?: boolean; share?: boolean } = {}
  ): Promise<{ uri: string; html: string }> {
    const html = buildReportHtml(report, { landscape: options.landscape });
    const { uri } = await Print.printToFileAsync({ html });

    if (options.share !== false && (await Sharing.isAvailableAsync())) {
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: 'Share Mohammadi Jamia Masjid PDF Report',
      });
    }

    return { uri, html };
  },

  async analyzeImportCandidates(
    candidates: ImportCandidateRow[],
    parseIssues: ImportParseIssue[],
    dbArg?: DatabaseAdapter
  ): Promise<ImportAnalysisResult> {
    const db = dbArg ?? (await getDatabase());
    const allStudents = await StudentRepository.findAll({ includeArchived: true }, db);

    const studentsByNorm = new Map<string, Student[]>();
    for (const student of allStudents) {
      const key = normalizeName(student.fullName);
      const list = studentsByNorm.get(key) ?? [];
      list.push(student);
      studentsByNorm.set(key, list);
    }

    // Fetch existing attendance keys (date::studentId)
    const existingRecords = await AttendanceRepository.findJoinedByDateRange(
      undefined,
      undefined,
      db
    );
    const existingPairKeys = new Set(
      existingRecords.map((r) => `${r.attendanceDate}::${r.studentId}`)
    );

    const invalidIssues: ImportParseIssue[] = [...parseIssues];
    const validRows: AnalyzedCandidateRow[] = [];
    const seenFileKeys = new Set<string>();
    const unknownMap = new Map<
      string,
      {
        normalizedName: string;
        displayName: string;
        guardianName: string | null;
        rowCount: number;
        reason: 'unknown' | 'ambiguous';
        candidateOptions: Student[];
      }
    >();

    let existingDuplicateCount = 0;
    let fileDuplicateCount = 0;

    for (const row of candidates) {
      if (!isValidIsoDate(row.attendanceDate)) {
        invalidIssues.push({
          rowNumber: row.rowNumber,
          sourceLabel: row.sourceLabel,
          reason: `Invalid date "${row.attendanceDate}".`,
          rawPreview: `${row.studentName} | ${row.attendanceDate}`,
        });
        continue;
      }

      if (row.studentName.trim().length < 2) {
        invalidIssues.push({
          rowNumber: row.rowNumber,
          sourceLabel: row.sourceLabel,
          reason: 'Student name must be at least 2 characters.',
          rawPreview: `${row.studentName} | ${row.attendanceDate}`,
        });
        continue;
      }

      const norm = normalizeName(row.studentName);
      const matches = studentsByNorm.get(norm) ?? [];

      let matchedStudentId: string | null = null;
      let matchStatus: 'matched' | 'unknown' | 'ambiguous' = 'unknown';

      if (matches.length === 1) {
        matchedStudentId = matches[0].id;
        matchStatus = 'matched';
      } else if (matches.length > 1) {
        matchStatus = 'ambiguous';
      }

      if (matchStatus !== 'matched') {
        const existingUnknown = unknownMap.get(norm);
        if (existingUnknown) {
          existingUnknown.rowCount += 1;
        } else {
          unknownMap.set(norm, {
            normalizedName: norm,
            displayName: row.studentName.trim(),
            guardianName: row.guardianName ?? null,
            rowCount: 1,
            reason: matchStatus,
            candidateOptions: matches,
          });
        }
      }

      const fileKey = `${row.attendanceDate}::${matchedStudentId ?? norm}`;
      const isFileDuplicate = seenFileKeys.has(fileKey);
      if (isFileDuplicate) {
        fileDuplicateCount += 1;
      } else {
        seenFileKeys.add(fileKey);
      }

      const isExistingDbDuplicate = matchedStudentId
        ? existingPairKeys.has(`${row.attendanceDate}::${matchedStudentId}`)
        : false;
      if (isExistingDbDuplicate) {
        existingDuplicateCount += 1;
      }

      validRows.push({
        ...row,
        normalizedName: norm,
        matchedStudentId,
        matchStatus,
        candidateStudentOptions: matches,
        isExistingDbDuplicate,
        isFileDuplicate,
      });
    }

    return {
      validRows,
      invalidIssues,
      unknownStudentNames: Array.from(unknownMap.values()),
      existingDuplicateCount,
      fileDuplicateCount,
    };
  },

  async commitAttendanceImport(
    input: {
      rows: AnalyzedCandidateRow[];
      resolutions: Record<string, UnknownStudentResolution>;
      duplicatePolicy: DuplicatePolicy;
    },
    dbArg?: DatabaseAdapter
  ): Promise<ImportCommitSummary> {
    const db = dbArg ?? (await getDatabase());

    let importedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    let createdStudentsCount = 0;

    await db.withTransactionAsync(async () => {
      const createdStudentIdByNorm = new Map<string, string>();
      const sessionIdByDate = new Map<string, string>();

      for (const row of input.rows) {
        if (row.isFileDuplicate && input.duplicatePolicy === 'skip') {
          skippedCount += 1;
          continue;
        }

        let targetStudentId = row.matchedStudentId;
        if (!targetStudentId) {
          const resolution = input.resolutions[row.normalizedName];
          if (!resolution || resolution.action === 'skip') {
            skippedCount += 1;
            continue;
          }
          if (resolution.action === 'map') {
            targetStudentId = resolution.studentId;
          } else if (resolution.action === 'create') {
            const cachedId = createdStudentIdByNorm.get(row.normalizedName);
            if (cachedId) {
              targetStudentId = cachedId;
            } else {
              const created = await StudentRepository.create(
                {
                  fullName: row.studentName.trim(),
                  guardianName: resolution.guardianName ?? row.guardianName ?? null,
                  isActive: true,
                },
                db
              );
              createdStudentIdByNorm.set(row.normalizedName, created.id);
              createdStudentsCount += 1;
              targetStudentId = created.id;
            }
          }
        }

        if (!targetStudentId) {
          failedCount += 1;
          continue;
        }

        let sessionId = sessionIdByDate.get(row.attendanceDate);
        if (!sessionId) {
          let session = await SessionRepository.findByDate(row.attendanceDate, db);
          if (!session) {
            session = await SessionRepository.create(
              { attendanceDate: row.attendanceDate },
              db
            );
          }
          sessionId = session.id;
          sessionIdByDate.set(row.attendanceDate, sessionId);
        }

        const existing = await AttendanceRepository.findBySessionAndStudent(
          sessionId,
          targetStudentId,
          db
        );

        if (existing) {
          if (input.duplicatePolicy === 'skip') {
            skippedCount += 1;
            continue;
          }
          await AttendanceRepository.upsert(
            {
              sessionId,
              studentId: targetStudentId,
              status: row.status,
              note: row.note,
            },
            db
          );
          await SessionRepository.touchOrUpdate(sessionId, undefined, db);
          updatedCount += 1;
        } else {
          await AttendanceRepository.upsert(
            {
              sessionId,
              studentId: targetStudentId,
              status: row.status,
              note: row.note,
            },
            db
          );
          importedCount += 1;
        }
      }
    });

    return {
      importedCount,
      updatedCount,
      skippedCount,
      failedCount,
      createdStudentsCount,
    };
  },
};
