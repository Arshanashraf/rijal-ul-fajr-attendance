import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { Card } from '@/components/Card';
import { ScreenContainer } from '@/components/ScreenContainer';
import { StatusBadge } from '@/components/StatusBadge';
import { Radii, Spacing } from '@/constants/theme';
import { StudentRepository } from '@/database/repositories/StudentRepository';
import {
  autoDetectStandardMapping,
  autoDetectWideMapping,
  ExcelSheetFormat,
  extractCandidatesFromStandardSheet,
  extractCandidatesFromWideSheet,
  ParsedWorkbook,
  parseExcelWorkbook,
  StandardColumnMapping,
  WideColumnMapping,
} from '@/features/import-export/excelParser';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  DuplicatePolicy,
  ImportAnalysisResult,
  ImportCommitSummary,
  ImportExportService,
  UnknownStudentResolution,
} from '@/services/ImportExportService';
import { Student } from '@/types/domain';

export default function ExcelImportScreen() {
  const { colors } = useAppTheme();

  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null);
  const [selectedSheetName, setSelectedSheetName] = useState<string | null>(null);
  const [formatMode, setFormatMode] = useState<ExcelSheetFormat>('standard');
  const [standardMapping, setStandardMapping] = useState<StandardColumnMapping>({
    dateCol: 0,
    studentNameCol: 1,
    statusCol: 2,
    noteCol: null,
  });
  const [wideMapping, setWideMapping] = useState<WideColumnMapping>({
    studentNameCol: 0,
    headerRowIndex: 0,
  });

  const [existingStudents, setExistingStudents] = useState<Student[]>([]);
  const [analysis, setAnalysis] = useState<ImportAnalysisResult | null>(null);
  const [resolutions, setResolutions] = useState<Record<string, UnknownStudentResolution>>({});
  const [duplicatePolicy, setDuplicatePolicy] = useState<DuplicatePolicy>('skip');
  const [commitSummary, setCommitSummary] = useState<ImportCommitSummary | null>(null);

  const selectedSheet = useMemo(() => {
    if (!workbook || !selectedSheetName) return null;
    return workbook.sheets[selectedSheetName] ?? null;
  }, [workbook, selectedSheetName]);

  const runAnalysis = async (
    wb: ParsedWorkbook,
    sheetName: string,
    mode: ExcelSheetFormat,
    stdMap: StandardColumnMapping,
    wideMap: WideColumnMapping
  ) => {
    const sheet = wb.sheets[sheetName];
    if (!sheet) return;
    setBusy(true);
    try {
      const students = await StudentRepository.findAll({ includeArchived: true });
      setExistingStudents(students);

      const extracted =
        mode === 'wide'
          ? extractCandidatesFromWideSheet(sheet, wideMap, wb.studentMetadataByNormalizedName)
          : extractCandidatesFromStandardSheet(
              sheet,
              stdMap,
              wb.studentMetadataByNormalizedName
            );

      const result = await ImportExportService.analyzeImportCandidates(
        extracted.candidates,
        extracted.issues
      );
      setAnalysis(result);

      const initialResolutions: Record<string, UnknownStudentResolution> = {};
      for (const unk of result.unknownStudentNames) {
        initialResolutions[unk.normalizedName] = {
          action: unk.reason === 'unknown' ? 'create' : 'skip',
          guardianName: unk.guardianName,
        };
      }
      setResolutions(initialResolutions);
      setCommitSummary(null);
    } finally {
      setBusy(false);
    }
  };

  const applySheetDefaults = async (wb: ParsedWorkbook, sheetName: string) => {
    const sheet = wb.sheets[sheetName];
    if (!sheet) return;
    const mode = sheet.detectedFormat;
    const stdMap = autoDetectStandardMapping(sheet.headers);
    const wideMap = autoDetectWideMapping(sheet.headers, sheet.headerRowIndex);
    setSelectedSheetName(sheetName);
    setFormatMode(mode);
    setStandardMapping(stdMap);
    setWideMapping(wideMap);
    await runAnalysis(wb, sheetName, mode, stdMap, wideMap);
  };

  const handlePickExcel = async () => {
    setBusy(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.ms-excel',
          'text/csv',
          '*/*',
        ],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) {
        return;
      }

      const asset = result.assets[0];
      if (asset.size && asset.size > 15 * 1024 * 1024) {
        Alert.alert('File Too Large', 'Please choose an Excel workbook smaller than 15 MB.');
        return;
      }

      const file = new File(asset.uri);
      const bytes = await file.bytes();
      const parsed = parseExcelWorkbook(bytes);

      // Prefer Attendance sheet if present
      const preferredSheet =
        parsed.sheetNames.find((s) => s.toLowerCase().includes('attendance')) ??
        parsed.sheetNames[0];

      setFileName(asset.name);
      setWorkbook(parsed);
      await applySheetDefaults(parsed, preferredSheet);
    } catch (err) {
      Alert.alert(
        'Cannot Read Workbook',
        err instanceof Error ? err.message : 'Unable to parse the selected Excel file.'
      );
    } finally {
      setBusy(false);
    }
  };

  const cycleColumn = (field: 'dateCol' | 'studentNameCol' | 'statusCol' | 'noteCol') => {
    if (!workbook || !selectedSheet || !selectedSheetName) return;
    const totalCols = Math.max(1, selectedSheet.headers.length);
    const nextMap = { ...standardMapping };

    if (field === 'noteCol') {
      nextMap.noteCol =
        nextMap.noteCol === null
          ? 0
          : nextMap.noteCol + 1 >= totalCols
            ? null
            : nextMap.noteCol + 1;
    } else {
      nextMap[field] = (nextMap[field] + 1) % totalCols;
    }

    setStandardMapping(nextMap);
    runAnalysis(workbook, selectedSheetName, formatMode, nextMap, wideMapping);
  };

  const cycleWideNameCol = () => {
    if (!workbook || !selectedSheet || !selectedSheetName) return;
    const totalCols = Math.max(1, selectedSheet.headers.length);
    const nextWide = {
      ...wideMapping,
      studentNameCol: (wideMapping.studentNameCol + 1) % totalCols,
    };
    setWideMapping(nextWide);
    runAnalysis(workbook, selectedSheetName, formatMode, standardMapping, nextWide);
  };

  const handleConfirmImport = () => {
    if (!analysis || analysis.validRows.length === 0) return;

    const overwriteWarning =
      duplicatePolicy === 'overwrite' && analysis.existingDuplicateCount > 0
        ? `\n\nWARNING: ${analysis.existingDuplicateCount} existing attendance records in the database WILL BE OVERWRITTEN.`
        : '';

    Alert.alert(
      'Confirm Historical Import',
      `Ready to import ${analysis.validRows.length} validated attendance rows into SQLite.${overwriteWarning}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Import Now',
          onPress: async () => {
            setBusy(true);
            try {
              const summary = await ImportExportService.commitAttendanceImport({
                rows: analysis.validRows,
                resolutions,
                duplicatePolicy,
              });
              setCommitSummary(summary);
              Alert.alert(
                'Import Complete',
                `Imported: ${summary.importedCount}\nUpdated: ${summary.updatedCount}\nSkipped: ${summary.skippedCount}\nNew Students: ${summary.createdStudentsCount}\nFailed: ${summary.failedCount}`
              );
            } catch (err) {
              Alert.alert(
                'Import Failed',
                err instanceof Error
                  ? err.message
                  : 'Transaction rolled back — no database changes were saved.'
              );
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  return (
    <ScreenContainer edges={['bottom']}>
      <Card variant="cream">
        <Text style={[styles.title, { color: colors.text }]}>Excel Historical Import</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          Supports Standard format (Date, Student Name, Status) and Wide format (Student Name in
          first column, dates across columns). Nothing is saved until you review and confirm.
        </Text>
        <AppButton
          title={fileName ? `Selected: ${fileName}` : 'Choose Excel File (.xlsx / .xls)'}
          onPress={handlePickExcel}
          disabled={busy}
          style={styles.mt}
          icon={<Ionicons name="document-text-outline" size={18} color={colors.onPrimary} />}
        />
      </Card>

      {workbook && selectedSheet ? (
        <>
          {/* Worksheet & Format Selection */}
          <Card>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              1. Worksheet & Format Mapping
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
              <View style={styles.chipRow}>
                {workbook.sheetNames.map((name) => {
                  const active = name === selectedSheetName;
                  return (
                    <Pressable
                      key={name}
                      onPress={() => applySheetDefaults(workbook, name)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primary : colors.surfaceElevated,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text style={{ color: active ? colors.onPrimary : colors.text, fontWeight: '700', fontSize: 12 }}>
                        {name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            <View style={styles.formatRow}>
              {(['standard', 'wide'] as ExcelSheetFormat[]).map((fmt) => {
                const active = formatMode === fmt;
                return (
                  <Pressable
                    key={fmt}
                    onPress={() => {
                      setFormatMode(fmt);
                      if (selectedSheetName) {
                        runAnalysis(workbook, selectedSheetName, fmt, standardMapping, wideMapping);
                      }
                    }}
                    style={[
                      styles.formatBtn,
                      {
                        backgroundColor: active ? colors.primarySoft : colors.background,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? colors.primary : colors.textSecondary,
                        fontWeight: '700',
                        fontSize: 12,
                      }}
                    >
                      {fmt === 'standard' ? 'Standard (Row per entry)' : 'Wide (Date columns)'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.subLabel, { color: colors.textSecondary }]}>
              Tap any mapped column below to cycle columns if headers differ:
            </Text>

            {formatMode === 'standard' ? (
              <View style={styles.mappingList}>
                <MappingRow
                  label="Date Column"
                  value={selectedSheet.headers[standardMapping.dateCol] ?? 'Col 1'}
                  onPress={() => cycleColumn('dateCol')}
                />
                <MappingRow
                  label="Student Name Column"
                  value={selectedSheet.headers[standardMapping.studentNameCol] ?? 'Col 2'}
                  onPress={() => cycleColumn('studentNameCol')}
                />
                <MappingRow
                  label="Status Column"
                  value={selectedSheet.headers[standardMapping.statusCol] ?? 'Col 3'}
                  onPress={() => cycleColumn('statusCol')}
                />
                <MappingRow
                  label="Note Column"
                  value={
                    standardMapping.noteCol !== null
                      ? selectedSheet.headers[standardMapping.noteCol] ?? 'None'
                      : 'None (Optional)'
                  }
                  onPress={() => cycleColumn('noteCol')}
                />
              </View>
            ) : (
              <View style={styles.mappingList}>
                <MappingRow
                  label="Student Name Column"
                  value={selectedSheet.headers[wideMapping.studentNameCol] ?? 'Col 1'}
                  onPress={cycleWideNameCol}
                />
              </View>
            )}
          </Card>

          {/* Analysis Preview */}
          {analysis ? (
            <>
              <Card>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  2. Validation & Duplicate Summary
                </Text>
                <View style={styles.summaryGrid}>
                  <StatusBadge label={`Valid Rows: ${analysis.validRows.length}`} tone="present" />
                  <StatusBadge
                    label={`Invalid Rows: ${analysis.invalidIssues.length}`}
                    tone={analysis.invalidIssues.length > 0 ? 'absent' : 'notRecorded'}
                  />
                  <StatusBadge
                    label={`Existing Duplicates: ${analysis.existingDuplicateCount}`}
                    tone="accent"
                  />
                  <StatusBadge
                    label={`Unknown/Ambiguous: ${analysis.unknownStudentNames.length}`}
                    tone="primary"
                  />
                </View>

                <Text style={[styles.subLabel, { color: colors.textSecondary, marginTop: Spacing.md }]}>
                  Duplicate Record Policy:
                </Text>
                <View style={styles.formatRow}>
                  <Pressable
                    onPress={() => setDuplicatePolicy('skip')}
                    style={[
                      styles.formatBtn,
                      {
                        backgroundColor:
                          duplicatePolicy === 'skip' ? colors.primarySoft : colors.background,
                        borderColor: duplicatePolicy === 'skip' ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>
                      Skip Existing (Default)
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setDuplicatePolicy('overwrite')}
                    style={[
                      styles.formatBtn,
                      {
                        backgroundColor:
                          duplicatePolicy === 'overwrite' ? colors.absentSoft : colors.background,
                        borderColor: duplicatePolicy === 'overwrite' ? colors.absent : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: colors.absentText, fontWeight: '700', fontSize: 12 }}>
                      Overwrite Existing
                    </Text>
                  </Pressable>
                </View>
              </Card>

              {/* Unknown Student Mapping */}
              {analysis.unknownStudentNames.length > 0 ? (
                <Card>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>
                    3. Resolve Unknown / Ambiguous Students ({analysis.unknownStudentNames.length})
                  </Text>
                  <View style={styles.unknownList}>
                    {analysis.unknownStudentNames.map((unk) => {
                      const current = resolutions[unk.normalizedName];
                      return (
                        <View
                          key={unk.normalizedName}
                          style={[styles.unknownCard, { borderColor: colors.border }]}
                        >
                          <Text style={[styles.unkName, { color: colors.text }]}>
                            {unk.displayName} ({unk.rowCount} rows)
                          </Text>
                          <Text style={[styles.unkReason, { color: colors.textMuted }]}>
                            {unk.reason === 'ambiguous'
                              ? 'Multiple existing students share this name. Map or skip.'
                              : 'Not found in current student roster.'}
                          </Text>

                          <View style={styles.unkActions}>
                            {unk.reason === 'unknown' ? (
                              <Pressable
                                onPress={() =>
                                  setResolutions((prev) => ({
                                    ...prev,
                                    [unk.normalizedName]: {
                                      action: 'create',
                                      guardianName: unk.guardianName,
                                    },
                                  }))
                                }
                                style={[
                                  styles.resChip,
                                  {
                                    backgroundColor:
                                      current?.action === 'create'
                                        ? colors.primary
                                        : colors.surfaceElevated,
                                  },
                                ]}
                              >
                                <Text
                                  style={{
                                    color: current?.action === 'create' ? colors.onPrimary : colors.text,
                                    fontSize: 11,
                                    fontWeight: '700',
                                  }}
                                >
                                  Create New
                                </Text>
                              </Pressable>
                            ) : null}

                            {existingStudents.length > 0 ? (
                              <Pressable
                                onPress={() => {
                                  const pool =
                                    unk.candidateOptions.length > 0
                                      ? unk.candidateOptions
                                      : existingStudents;
                                  const currentIdx =
                                    current?.action === 'map'
                                      ? pool.findIndex((s) => s.id === current.studentId)
                                      : -1;
                                  const nextStudent = pool[(currentIdx + 1) % pool.length];
                                  setResolutions((prev) => ({
                                    ...prev,
                                    [unk.normalizedName]: {
                                      action: 'map',
                                      studentId: nextStudent.id,
                                    },
                                  }));
                                }}
                                style={[
                                  styles.resChip,
                                  {
                                    backgroundColor:
                                      current?.action === 'map'
                                        ? colors.accentSoft
                                        : colors.surfaceElevated,
                                  },
                                ]}
                              >
                                <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>
                                  {current?.action === 'map'
                                    ? `Mapped: ${existingStudents.find((s) => s.id === current.studentId)?.fullName ?? 'Student'}`
                                    : 'Map Existing'}
                                </Text>
                              </Pressable>
                            ) : null}

                            <Pressable
                              onPress={() =>
                                setResolutions((prev) => ({
                                  ...prev,
                                  [unk.normalizedName]: { action: 'skip' },
                                }))
                              }
                              style={[
                                styles.resChip,
                                {
                                  backgroundColor:
                                    current?.action === 'skip'
                                      ? colors.absentSoft
                                      : colors.surfaceElevated,
                                },
                              ]}
                            >
                              <Text style={{ color: colors.text, fontSize: 11, fontWeight: '700' }}>
                                Skip
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </Card>
              ) : null}

              {/* Invalid Rows */}
              {analysis.invalidIssues.length > 0 ? (
                <Card>
                  <Text style={[styles.sectionTitle, { color: colors.absentText }]}>
                    Invalid Rows ({analysis.invalidIssues.length})
                  </Text>
                  {analysis.invalidIssues.slice(0, 15).map((iss, idx) => (
                    <Text key={`${iss.rowNumber}-${idx}`} style={[styles.issueLine, { color: colors.textSecondary }]}>
                      • {iss.sourceLabel}: {iss.reason}
                    </Text>
                  ))}
                </Card>
              ) : null}

              {/* Preview Sample Rows */}
              {analysis.validRows.length > 0 ? (
                <Card>
                  <Text style={[styles.sectionTitle, { color: colors.text }]}>
                    Preview Sample ({Math.min(10, analysis.validRows.length)} of{' '}
                    {analysis.validRows.length} rows)
                  </Text>
                  {analysis.validRows.slice(0, 10).map((r, i) => (
                    <View key={`${r.sourceLabel}-${i}`} style={[styles.previewRow, { borderBottomColor: colors.border }]}>
                      <Text style={{ color: colors.text, fontSize: 13, flex: 1 }}>
                        {r.attendanceDate} — {r.studentName}
                      </Text>
                      <StatusBadge
                        label={r.status === 'present' ? 'Present' : 'Absent'}
                        tone={r.status === 'present' ? 'present' : 'absent'}
                      />
                    </View>
                  ))}

                  <AppButton
                    title={busy ? 'Importing...' : `Confirm & Import ${analysis.validRows.length} Records`}
                    onPress={handleConfirmImport}
                    disabled={busy}
                    style={styles.mt}
                  />
                </Card>
              ) : null}

              {commitSummary ? (
                <Card variant="emeraldSoft">
                  <Text style={[styles.sectionTitle, { color: colors.primary }]}>
                    Last Import Summary
                  </Text>
                  <Text style={{ color: colors.text, fontSize: 13 }}>
                    Imported: {commitSummary.importedCount} • Updated: {commitSummary.updatedCount}{' '}
                    • Skipped: {commitSummary.skippedCount} • Created Students:{' '}
                    {commitSummary.createdStudentsCount} • Failed: {commitSummary.failedCount}
                  </Text>
                </Card>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
    </ScreenContainer>
  );
}

function MappingRow({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.mappingRow,
        { backgroundColor: colors.background, borderColor: colors.border },
      ]}
    >
      <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>{label}</Text>
      <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '700' }}>{value} ↻</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 16, fontWeight: '800', marginBottom: 4 },
  body: { fontSize: 13, lineHeight: 19 },
  mt: { marginTop: Spacing.md },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: Spacing.sm },
  chipScroll: { marginBottom: Spacing.sm },
  chipRow: { flexDirection: 'row', gap: 6 },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radii.full,
    borderWidth: 1,
  },
  formatRow: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.xs },
  formatBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radii.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  subLabel: { fontSize: 12, marginTop: Spacing.sm, marginBottom: 4 },
  mappingList: { gap: 6 },
  mappingRow: {
    borderWidth: 1,
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  unknownList: { gap: Spacing.sm },
  unknownCard: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.sm,
    gap: 4,
  },
  unkName: { fontSize: 14, fontWeight: '700' },
  unkReason: { fontSize: 12 },
  unkActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  resChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.sm,
  },
  issueLine: { fontSize: 12, marginBottom: 3 },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
