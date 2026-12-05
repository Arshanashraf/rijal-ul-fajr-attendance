import { Ionicons } from '@expo/vector-icons';
import { addMonths, format, parse, subMonths } from 'date-fns';
import * as Print from 'expo-print';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AppButton } from '@/components/AppButton';
import { Card } from '@/components/Card';
import { DatePickerModal } from '@/components/DatePickerModal';
import { MosqueHeader } from '@/components/MosqueHeader';
import { ScreenContainer } from '@/components/ScreenContainer';
import { StatCard } from '@/components/StatCard';
import { StatusBadge } from '@/components/StatusBadge';
import { Radii, Spacing } from '@/constants/theme';
import { buildReportHtml } from '@/features/reports/exportTemplates';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ImportExportService } from '@/services/ImportExportService';
import { AttendanceReport, ReportService } from '@/services/ReportService';
import { StudentListItem, StudentService } from '@/services/StudentService';
import {
  currentYearMonth,
  formatDisplayDate,
  formatMonthLabel,
  todayIsoDate,
} from '@/utils/date';
import { formatPercentage } from '@/utils/stats';

type ReportKind = 'daily' | 'monthly' | 'student' | 'range' | 'overall';

const REPORT_TYPES: { key: ReportKind; label: string }[] = [
  { key: 'daily', label: 'Daily' },
  { key: 'monthly', label: 'Monthly' },
  { key: 'student', label: 'Student' },
  { key: 'range', label: 'Range' },
  { key: 'overall', label: 'Overall' },
];

export default function ReportsTabScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();

  const [reportType, setReportType] = useState<ReportKind>('daily');
  const [dailyDate, setDailyDate] = useState(todayIsoDate());
  const [yearMonth, setYearMonth] = useState(currentYearMonth());
  const [startDate, setStartDate] = useState(todayIsoDate());
  const [endDate, setEndDate] = useState(todayIsoDate());
  const [students, setStudents] = useState<StudentListItem[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

  const [report, setReport] = useState<AttendanceReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<'daily' | 'start' | 'end' | null>(null);

  const loadStudentsAndReport = useCallback(async () => {
    setLoading(true);
    try {
      const list = await StudentService.listStudents({ includeArchived: true });
      setStudents(list);
      const activeId =
        selectedStudentId && list.some((s) => s.id === selectedStudentId)
          ? selectedStudentId
          : list[0]?.id ?? null;
      if (activeId !== selectedStudentId) {
        setSelectedStudentId(activeId);
      }

      let generated: AttendanceReport;
      if (reportType === 'daily') {
        generated = await ReportService.generateDailyReport(dailyDate);
      } else if (reportType === 'monthly') {
        generated = await ReportService.generateMonthlyReport(yearMonth);
      } else if (reportType === 'range') {
        const [from, to] = startDate <= endDate ? [startDate, endDate] : [endDate, startDate];
        generated = await ReportService.generateDateRangeReport(from, to);
      } else if (reportType === 'student' && activeId) {
        generated = await ReportService.generateStudentReport(activeId);
      } else {
        generated = await ReportService.generateOverallSummary();
      }
      setReport(generated);
    } finally {
      setLoading(false);
    }
  }, [reportType, dailyDate, yearMonth, startDate, endDate, selectedStudentId]);

  useFocusEffect(
    useCallback(() => {
      loadStudentsAndReport();
    }, [loadStudentsAndReport])
  );

  const handleExportExcel = async () => {
    if (!report) return;
    setExporting(true);
    try {
      const { filename } = await ImportExportService.exportReportToExcel(report);
      Alert.alert('Excel Exported', `Generated ${filename}`);
    } catch (err) {
      Alert.alert('Export Error', err instanceof Error ? err.message : 'Unable to export Excel.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportPdf = async () => {
    if (!report) return;
    setExporting(true);
    try {
      await ImportExportService.exportReportToPdf(report, {
        landscape: report.reportType === 'monthly',
      });
    } catch (err) {
      Alert.alert('PDF Error', err instanceof Error ? err.message : 'Unable to generate PDF.');
    } finally {
      setExporting(false);
    }
  };

  const handlePrintPreview = async () => {
    if (!report) return;
    try {
      const html = buildReportHtml(report, {
        landscape: report.reportType === 'monthly',
      });
      await Print.printAsync({ html });
    } catch (err) {
      Alert.alert('Print Preview', err instanceof Error ? err.message : 'Unable to open print preview.');
    }
  };

  const shiftMonth = (delta: number) => {
    const parsed = parse(`${yearMonth}-01`, 'yyyy-MM-dd', new Date());
    const next = delta < 0 ? subMonths(parsed, 1) : addMonths(parsed, 1);
    setYearMonth(format(next, 'yyyy-MM'));
  };

  return (
    <ScreenContainer>
      <MosqueHeader compact subtitle="Reports & Import / Export" />

      <View style={styles.typeRow}>
        {REPORT_TYPES.map((t) => {
          const active = reportType === t.key;
          return (
            <Pressable
              key={t.key}
              onPress={() => setReportType(t.key)}
              style={[
                styles.typeChip,
                {
                  backgroundColor: active ? colors.primary : colors.surface,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={[styles.typeText, { color: active ? colors.onPrimary : colors.text }]}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Parameter Controls */}
      {reportType === 'daily' ? (
        <Card>
          <Text style={[styles.paramLabel, { color: colors.textSecondary }]}>Report Date</Text>
          <Pressable
            onPress={() => setPickerTarget('daily')}
            style={[styles.dateSelector, { borderColor: colors.border, backgroundColor: colors.background }]}
          >
            <Ionicons name="calendar-outline" size={18} color={colors.primary} />
            <Text style={[styles.dateSelectorText, { color: colors.text }]}>
              {formatDisplayDate(dailyDate)}
            </Text>
          </Pressable>
        </Card>
      ) : null}

      {reportType === 'monthly' ? (
        <Card>
          <View style={styles.monthBar}>
            <Pressable
              onPress={() => shiftMonth(-1)}
              style={[styles.arrowBtn, { backgroundColor: colors.surfaceElevated }]}
            >
              <Ionicons name="chevron-back" size={18} color={colors.text} />
            </Pressable>
            <Text style={[styles.monthLabel, { color: colors.text }]}>
              {formatMonthLabel(yearMonth)}
            </Text>
            <Pressable
              onPress={() => shiftMonth(1)}
              style={[styles.arrowBtn, { backgroundColor: colors.surfaceElevated }]}
            >
              <Ionicons name="chevron-forward" size={18} color={colors.text} />
            </Pressable>
          </View>
        </Card>
      ) : null}

      {reportType === 'range' ? (
        <Card>
          <View style={styles.rangeRow}>
            <Pressable
              onPress={() => setPickerTarget('start')}
              style={[styles.rangeBox, { borderColor: colors.border, backgroundColor: colors.background }]}
            >
              <Text style={[styles.rangeSub, { color: colors.textMuted }]}>From</Text>
              <Text style={[styles.rangeVal, { color: colors.text }]}>{startDate}</Text>
            </Pressable>
            <Pressable
              onPress={() => setPickerTarget('end')}
              style={[styles.rangeBox, { borderColor: colors.border, backgroundColor: colors.background }]}
            >
              <Text style={[styles.rangeSub, { color: colors.textMuted }]}>To</Text>
              <Text style={[styles.rangeVal, { color: colors.text }]}>{endDate}</Text>
            </Pressable>
          </View>
        </Card>
      ) : null}

      {reportType === 'student' ? (
        <Card>
          <Text style={[styles.paramLabel, { color: colors.textSecondary }]}>Select Student</Text>
          {students.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              No students registered yet.
            </Text>
          ) : (
            <View style={styles.studentChips}>
              {students.map((st) => {
                const active = st.id === selectedStudentId;
                return (
                  <Pressable
                    key={st.id}
                    onPress={() => setSelectedStudentId(st.id)}
                    style={[
                      styles.studentChip,
                      {
                        backgroundColor: active ? colors.primarySoft : colors.background,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.studentChipText,
                        { color: active ? colors.primary : colors.text },
                      ]}
                    >
                      {st.fullName}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </Card>
      ) : null}

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} />
      ) : report ? (
        <>
          <View style={styles.statsGrid}>
            <StatCard label="Total Present" value={report.presentCount} tone="present" />
            <StatCard label="Total Absent" value={report.absentCount} tone="absent" />
            <StatCard label="Not Recorded" value={report.notRecordedCount} tone="notRecorded" />
            <StatCard
              label="Attendance %"
              value={formatPercentage(report.attendancePercentage)}
              tone="accent"
            />
          </View>

          <Card>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Export Report</Text>
            <Text style={[styles.cardSub, { color: colors.textSecondary }]}>
              Includes Mohammadi Jamia Masjid (محمدی جامع مسجد) and Rijal-ul-Fajr (رجال الفجر)
              headers.
            </Text>
            <View style={styles.exportRow}>
              <AppButton
                title="Excel (.xlsx)"
                style={styles.flexBtn}
                onPress={handleExportExcel}
                disabled={exporting}
                icon={<Ionicons name="grid-outline" size={18} color={colors.onPrimary} />}
              />
              <AppButton
                title="Share PDF"
                variant="secondary"
                style={styles.flexBtn}
                onPress={handleExportPdf}
                disabled={exporting}
                icon={<Ionicons name="document-outline" size={18} color={colors.text} />}
              />
            </View>
            <AppButton
              title="Preview / Print PDF"
              variant="outline"
              style={{ marginTop: Spacing.sm }}
              onPress={handlePrintPreview}
              disabled={exporting}
              icon={<Ionicons name="print-outline" size={18} color={colors.text} />}
            />
          </Card>

          <Card>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Preview ({report.studentSummaries.length} students • {report.records.length} records)
            </Text>
            {report.studentSummaries.length === 0 ? (
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                No recorded attendance entries in this report period.
              </Text>
            ) : (
              <View style={styles.previewList}>
                {report.studentSummaries.slice(0, 20).map((item) => (
                  <View
                    key={item.studentId}
                    style={[styles.previewRow, { borderBottomColor: colors.border }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.previewName, { color: colors.text }]}>
                        {item.studentName}
                      </Text>
                      <Text style={[styles.previewSub, { color: colors.textMuted }]}>
                        P: {item.presentCount} • A: {item.absentCount} • Total: {item.totalRecorded}
                      </Text>
                    </View>
                    <StatusBadge
                      label={formatPercentage(item.attendancePercentage)}
                      tone="primary"
                    />
                  </View>
                ))}
                {report.studentSummaries.length > 20 ? (
                  <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                    Showing first 20 students. Export Excel or PDF for the complete list.
                  </Text>
                ) : null}
              </View>
            )}
          </Card>
        </>
      ) : null}

      {/* Historical Import & Backup Tools */}
      <Card variant="cream">
        <Text style={[styles.cardTitle, { color: colors.text }]}>
          Historical Import & Backup
        </Text>
        <View style={styles.toolsList}>
          <AppButton
            title="Import Historical Excel (.xlsx)"
            onPress={() => router.push('/import-export/excel-import')}
            icon={<Ionicons name="cloud-upload-outline" size={18} color={colors.onPrimary} />}
          />
          <AppButton
            title="Import Text-Based PDF (Experimental)"
            variant="secondary"
            onPress={() => router.push('/import-export/pdf-import')}
            icon={<Ionicons name="document-attach-outline" size={18} color={colors.text} />}
          />
          <AppButton
            title="Backup & Restore (JSON)"
            variant="outline"
            onPress={() => router.push('/import-export/backup')}
            icon={<Ionicons name="archive-outline" size={18} color={colors.text} />}
          />
        </View>
      </Card>

      <DatePickerModal
        visible={pickerTarget !== null}
        selectedDate={
          pickerTarget === 'start'
            ? startDate
            : pickerTarget === 'end'
              ? endDate
              : dailyDate
        }
        onSelectDate={(iso) => {
          if (pickerTarget === 'daily') setDailyDate(iso);
          else if (pickerTarget === 'start') setStartDate(iso);
          else if (pickerTarget === 'end') setEndDate(iso);
        }}
        onClose={() => setPickerTarget(null)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  typeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  typeChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radii.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  typeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  paramLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  dateSelector: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  dateSelectorText: {
    fontSize: 15,
    fontWeight: '700',
  },
  monthBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  arrowBtn: {
    width: 36,
    height: 36,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: {
    fontSize: 16,
    fontWeight: '700',
  },
  rangeRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  rangeBox: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
  },
  rangeSub: {
    fontSize: 11,
    fontWeight: '700',
  },
  rangeVal: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 2,
  },
  studentChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  studentChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radii.full,
    borderWidth: 1,
  },
  studentChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  cardSub: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: Spacing.md,
  },
  exportRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  flexBtn: {
    flex: 1,
  },
  previewList: {
    marginTop: Spacing.sm,
  },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  previewName: {
    fontSize: 14,
    fontWeight: '700',
  },
  previewSub: {
    fontSize: 12,
    marginTop: 2,
  },
  emptyText: {
    fontSize: 13,
    marginTop: 6,
  },
  toolsList: {
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
});
