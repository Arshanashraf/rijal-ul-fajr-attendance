import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { Card } from '@/components/Card';
import { ScreenContainer } from '@/components/ScreenContainer';
import { StatusBadge } from '@/components/StatusBadge';
import { Radii, Spacing } from '@/constants/theme';
import { ImportCandidateRow } from '@/features/import-export/excelParser';
import {
  extractAttendanceFromPdfBytes,
  PdfExtractionResult,
} from '@/features/import-export/pdfParser';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  DuplicatePolicy,
  ImportCommitSummary,
  ImportExportService,
  UnknownStudentResolution,
} from '@/services/ImportExportService';
import { isValidIsoDate, todayIsoDate } from '@/utils/date';
import { normalizeName } from '@/utils/normalize';

export default function PdfImportScreen() {
  const { colors } = useAppTheme();

  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fallbackDate, setFallbackDate] = useState(todayIsoDate());
  const [extraction, setExtraction] = useState<PdfExtractionResult | null>(null);
  const [editableRows, setEditableRows] = useState<ImportCandidateRow[]>([]);
  const [duplicatePolicy, setDuplicatePolicy] = useState<DuplicatePolicy>('skip');
  const [summary, setSummary] = useState<ImportCommitSummary | null>(null);

  const handlePickPdf = async () => {
    setBusy(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) {
        return;
      }

      const asset = result.assets[0];
      const file = new File(asset.uri);
      const bytes = await file.bytes();
      const extracted = extractAttendanceFromPdfBytes(
        bytes,
        isValidIsoDate(fallbackDate) ? fallbackDate : undefined
      );

      setFileName(asset.name);
      setExtraction(extracted);
      setEditableRows(extracted.candidates);
      setSummary(null);
    } catch (err) {
      Alert.alert(
        'PDF Extraction Error',
        err instanceof Error ? err.message : 'Unable to read the selected PDF.'
      );
    } finally {
      setBusy(false);
    }
  };

  const toggleRowStatus = (index: number) => {
    setEditableRows((prev) =>
      prev.map((row, i) =>
        i === index ? { ...row, status: row.status === 'present' ? 'absent' : 'present' } : row
      )
    );
  };

  const removeRow = (index: number) => {
    setEditableRows((prev) => prev.filter((_, i) => i !== index));
  };

  const updateRowField = (index: number, field: 'studentName' | 'attendanceDate', val: string) => {
    setEditableRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: val } : row))
    );
  };

  const handleReviewAndImport = async () => {
    if (editableRows.length === 0) return;
    setBusy(true);
    try {
      const analysis = await ImportExportService.analyzeImportCandidates(editableRows, []);
      if (analysis.invalidIssues.length > 0) {
        Alert.alert(
          'Fix Invalid Rows First',
          `${analysis.invalidIssues[0].sourceLabel}: ${analysis.invalidIssues[0].reason}`
        );
        return;
      }

      const resolutions: Record<string, UnknownStudentResolution> = {};
      for (const unk of analysis.unknownStudentNames) {
        resolutions[normalizeName(unk.displayName)] = {
          action: unk.reason === 'unknown' ? 'create' : 'skip',
        };
      }

      Alert.alert(
        'Confirm Reviewed PDF Import',
        `Import ${analysis.validRows.length} reviewed rows?\nUnknown students to create: ${analysis.unknownStudentNames.filter((u) => u.reason === 'unknown').length}\nExisting DB duplicates: ${analysis.existingDuplicateCount} (${duplicatePolicy === 'skip' ? 'will skip' : 'will overwrite'})`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Import Now',
            onPress: async () => {
              const result = await ImportExportService.commitAttendanceImport({
                rows: analysis.validRows,
                resolutions,
                duplicatePolicy,
              });
              setSummary(result);
              Alert.alert(
                'PDF Import Complete',
                `Imported: ${result.importedCount}\nUpdated: ${result.updatedCount}\nSkipped: ${result.skippedCount}\nNew Students: ${result.createdStudentsCount}`
              );
            },
          },
        ]
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenContainer edges={['bottom']}>
      <Card variant="cream">
        <Text style={[styles.title, { color: colors.text }]}>
          Text-Based PDF Import (Beta)
        </Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          Excel (.xlsx) is the recommended historical import format. Text-based PDFs can be
          extracted for manual review below; scanned image PDFs require OCR and are not
          automatically imported.
        </Text>

        <Text style={[styles.label, { color: colors.text, marginTop: Spacing.md }]}>
          Fallback Date (if PDF omits date per row)
        </Text>
        <TextInput
          value={fallbackDate}
          onChangeText={setFallbackDate}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
          ]}
        />

        <AppButton
          title={fileName ? `Picked: ${fileName}` : 'Select Text-Based PDF'}
          onPress={handlePickPdf}
          disabled={busy}
          style={{ marginTop: Spacing.md }}
          icon={<Ionicons name="document-outline" size={18} color={colors.onPrimary} />}
        />
      </Card>

      {extraction?.warning ? (
        <Card>
          <StatusBadge
            label={extraction.isLikelyScanned ? 'Scanned / Non-Text PDF' : 'Review Required'}
            tone="absent"
          />
          <Text style={[styles.body, { color: colors.textSecondary, marginTop: Spacing.xs }]}>
            {extraction.warning}
          </Text>
        </Card>
      ) : null}

      {editableRows.length > 0 ? (
        <Card>
          <Text style={[styles.title, { color: colors.text }]}>
            Review & Correct Extracted Rows ({editableRows.length})
          </Text>
          <View style={styles.policyRow}>
            <Pressable
              onPress={() => setDuplicatePolicy('skip')}
              style={[
                styles.policyBtn,
                {
                  backgroundColor:
                    duplicatePolicy === 'skip' ? colors.primarySoft : colors.background,
                  borderColor: duplicatePolicy === 'skip' ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>
                Skip Duplicates
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setDuplicatePolicy('overwrite')}
              style={[
                styles.policyBtn,
                {
                  backgroundColor:
                    duplicatePolicy === 'overwrite' ? colors.absentSoft : colors.background,
                  borderColor: duplicatePolicy === 'overwrite' ? colors.absent : colors.border,
                },
              ]}
            >
              <Text style={{ color: colors.absentText, fontSize: 12, fontWeight: '700' }}>
                Overwrite Duplicates
              </Text>
            </Pressable>
          </View>

          <View style={styles.rowsList}>
            {editableRows.map((row, idx) => (
              <View key={`${row.rowNumber}-${idx}`} style={[styles.rowCard, { borderColor: colors.border }]}>
                <TextInput
                  value={row.studentName}
                  onChangeText={(val) => updateRowField(idx, 'studentName', val)}
                  style={[styles.rowInput, { color: colors.text, borderColor: colors.border }]}
                />
                <View style={styles.rowBottom}>
                  <TextInput
                    value={row.attendanceDate}
                    onChangeText={(val) => updateRowField(idx, 'attendanceDate', val)}
                    style={[styles.dateInput, { color: colors.text, borderColor: colors.border }]}
                  />
                  <Pressable
                    onPress={() => toggleRowStatus(idx)}
                    style={[
                      styles.statusToggle,
                      {
                        backgroundColor:
                          row.status === 'present' ? colors.presentSoft : colors.absentSoft,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: row.status === 'present' ? colors.presentText : colors.absentText,
                        fontWeight: '700',
                        fontSize: 12,
                      }}
                    >
                      {row.status === 'present' ? 'Present' : 'Absent'}
                    </Text>
                  </Pressable>
                  <Pressable onPress={() => removeRow(idx)} style={styles.trashBtn}>
                    <Ionicons name="trash-outline" size={18} color={colors.absent} />
                  </Pressable>
                </View>
              </View>
            ))}
          </View>

          <AppButton
            title="Validate & Import Reviewed Rows"
            onPress={handleReviewAndImport}
            disabled={busy}
            style={{ marginTop: Spacing.md }}
          />
        </Card>
      ) : null}

      {extraction && extraction.extractedLines.length > 0 ? (
        <Card>
          <Text style={[styles.title, { color: colors.text }]}>
            Raw Extracted Lines ({extraction.extractedLines.length})
          </Text>
          {extraction.extractedLines.slice(0, 25).map((line, idx) => (
            <Text key={idx} style={[styles.rawLine, { color: colors.textSecondary }]}>
              {idx + 1}. {line}
            </Text>
          ))}
        </Card>
      ) : null}

      {summary ? (
        <Card variant="emeraldSoft">
          <Text style={[styles.title, { color: colors.primary }]}>PDF Import Summary</Text>
          <Text style={{ color: colors.text, fontSize: 13 }}>
            Imported: {summary.importedCount} • Updated: {summary.updatedCount} • Skipped:{' '}
            {summary.skippedCount} • New Students: {summary.createdStudentsCount}
          </Text>
        </Card>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 16, fontWeight: '800', marginBottom: 4 },
  body: { fontSize: 13, lineHeight: 19 },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontSize: 14,
  },
  policyRow: { flexDirection: 'row', gap: Spacing.sm, marginVertical: Spacing.sm },
  policyBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radii.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  rowsList: { gap: Spacing.sm },
  rowCard: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.sm,
    gap: 6,
  },
  rowInput: {
    borderWidth: 1,
    borderRadius: Radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 14,
    fontWeight: '600',
  },
  rowBottom: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  dateInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radii.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 13,
  },
  statusToggle: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radii.sm,
  },
  trashBtn: { padding: 6 },
  rawLine: { fontSize: 12, marginBottom: 3 },
});
