import { Ionicons } from '@expo/vector-icons';
import { addDays, format, parseISO, subDays } from 'date-fns';
import { useFocusEffect, useNavigation, usePreventRemove, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AppButton } from '@/components/AppButton';
import { Card } from '@/components/Card';
import { DatePickerModal } from '@/components/DatePickerModal';
import { MosqueHeader } from '@/components/MosqueHeader';
import { ScreenContainer } from '@/components/ScreenContainer';
import { StatusBadge } from '@/components/StatusBadge';
import { Radii, Spacing } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';
import { AttendanceService, AttendanceSheet } from '@/services/AttendanceService';
import { AttendanceStatus } from '@/types/domain';
import { formatDisplayDate, todayIsoDate } from '@/utils/date';
import { buildAttendanceCounts, formatPercentage } from '@/utils/stats';

interface AttendanceSessionEditorProps {
  initialDate: string;
  allowDateSwitch?: boolean;
  showMosqueHeader?: boolean;
}

export function AttendanceSessionEditor({
  initialDate,
  allowDateSwitch = true,
  showMosqueHeader = true,
}: AttendanceSessionEditorProps) {
  const { colors } = useAppTheme();
  const navigation = useNavigation();
  const router = useRouter();

  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [sheet, setSheet] = useState<AttendanceSheet | null>(null);
  const [draftStatuses, setDraftStatuses] = useState<Record<string, AttendanceStatus | null>>({});
  const [sessionNotes, setSessionNotes] = useState('');
  const [initialSnapshot, setInitialSnapshot] = useState<string>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pickerVisible, setPickerVisible] = useState(false);

  const loadSheet = useCallback(async (dateToLoad: string) => {
    setLoading(true);
    try {
      const loaded = await AttendanceService.getAttendanceSheetForDate(dateToLoad);
      setSheet(loaded);
      const map: Record<string, AttendanceStatus | null> = {};
      for (const row of loaded.rows) {
        map[row.student.id] = row.status;
      }
      const notes = loaded.session?.notes ?? '';
      setDraftStatuses(map);
      setSessionNotes(notes);
      setInitialSnapshot(JSON.stringify({ map, notes }));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSheet(selectedDate);
    }, [loadSheet, selectedDate])
  );

  const isDirty = useMemo(() => {
    if (!initialSnapshot) return false;
    return JSON.stringify({ map: draftStatuses, notes: sessionNotes }) !== initialSnapshot;
  }, [draftStatuses, sessionNotes, initialSnapshot]);

  // Warn before leaving screen with unsaved changes
  usePreventRemove(isDirty, ({ data }) => {
    Alert.alert(
      'Unsaved Attendance Changes',
      'You have unsaved attendance marks. Discard changes and leave?',
      [
        { text: 'Stay', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => navigation.dispatch(data.action),
        },
      ]
    );
  });

  const confirmDateChange = (nextDate: string) => {
    if (nextDate === selectedDate) return;
    if (!isDirty) {
      setSelectedDate(nextDate);
      return;
    }
    Alert.alert(
      'Unsaved Changes',
      'Switching dates will discard your unsaved attendance marks for this date.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Discard & Switch',
          style: 'destructive',
          onPress: () => setSelectedDate(nextDate),
        },
      ]
    );
  };

  const toggleStudentStatus = (studentId: string, target: AttendanceStatus) => {
    setDraftStatuses((prev) => ({
      ...prev,
      [studentId]: prev[studentId] === target ? null : target,
    }));
  };

  const applyBulkStatus = (target: AttendanceStatus | null) => {
    if (!sheet) return;
    const actionLabel =
      target === 'present'
        ? 'Mark All Present'
        : target === 'absent'
          ? 'Mark All Absent'
          : 'Clear All Selections';

    const hasExistingMarks = Object.values(draftStatuses).some((v) => v !== null);
    const apply = () => {
      const next: Record<string, AttendanceStatus | null> = {};
      for (const row of sheet.rows) {
        next[row.student.id] = target;
      }
      setDraftStatuses(next);
    };

    if (hasExistingMarks) {
      Alert.alert(
        `${actionLabel}?`,
        `This will update all ${sheet.rows.length} listed students for ${formatDisplayDate(selectedDate)}.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Confirm', onPress: apply },
        ]
      );
    } else {
      apply();
    }
  };

  const liveCounts = useMemo(() => {
    const rows = sheet?.rows ?? [];
    let present = 0;
    let absent = 0;
    for (const row of rows) {
      const st = draftStatuses[row.student.id];
      if (st === 'present') present += 1;
      else if (st === 'absent') absent += 1;
    }
    return buildAttendanceCounts(rows.length, present, absent);
  }, [sheet, draftStatuses]);

  const filteredRows = useMemo(() => {
    const rows = sheet?.rows ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.student.fullName.toLowerCase().includes(q) ||
        (r.student.guardianName?.toLowerCase().includes(q) ?? false)
    );
  }, [sheet, search]);

  const handleSave = async () => {
    if (!sheet) return;
    setSaving(true);
    try {
      const entries = sheet.rows.map((row) => ({
        studentId: row.student.id,
        status: draftStatuses[row.student.id] ?? null,
      }));
      const updated = await AttendanceService.saveAttendanceSession({
        attendanceDate: selectedDate,
        entries,
        notes: sessionNotes,
      });
      setSheet(updated);
      const map: Record<string, AttendanceStatus | null> = {};
      for (const row of updated.rows) {
        map[row.student.id] = row.status;
      }
      const notes = updated.session?.notes ?? '';
      setDraftStatuses(map);
      setSessionNotes(notes);
      setInitialSnapshot(JSON.stringify({ map, notes }));

      Alert.alert(
        'Attendance Saved',
        `Saved ${updated.counts.presentCount} Present, ${updated.counts.absentCount} Absent (${updated.counts.notRecordedCount} Not Recorded) for ${formatDisplayDate(selectedDate)}.`
      );
    } catch (err) {
      Alert.alert('Save Failed', err instanceof Error ? err.message : 'Unable to save attendance.');
    } finally {
      setSaving(false);
    }
  };

  const today = todayIsoDate();

  return (
    <ScreenContainer
      scroll={false}
      edges={showMosqueHeader ? ['top'] : ['bottom']}
      contentContainerStyle={styles.container}
    >
      {showMosqueHeader ? <MosqueHeader compact subtitle="Daily Fajr Attendance" /> : null}

      {/* Date Control Bar */}
      <View
        style={[
          styles.dateBar,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        {allowDateSwitch ? (
          <Pressable
            onPress={() =>
              confirmDateChange(format(subDays(parseISO(selectedDate), 1), 'yyyy-MM-dd'))
            }
            accessibilityLabel="Previous day"
            style={[styles.dateArrow, { backgroundColor: colors.surfaceElevated }]}
          >
            <Ionicons name="chevron-back" size={20} color={colors.text} />
          </Pressable>
        ) : null}

        <Pressable
          onPress={() => allowDateSwitch && setPickerVisible(true)}
          style={styles.dateCenter}
        >
          <View style={styles.dateTitleRow}>
            <Ionicons name="calendar-outline" size={16} color={colors.primary} />
            <Text style={[styles.dateText, { color: colors.text }]}>
              {formatDisplayDate(selectedDate)}
            </Text>
          </View>
          <View style={styles.badgeRow}>
            {selectedDate === today ? <StatusBadge label="Today" tone="primary" /> : null}
            {sheet?.session ? (
              <StatusBadge
                label={sheet.isModified ? 'Saved • Edited' : 'Saved'}
                tone={sheet.isModified ? 'accent' : 'present'}
              />
            ) : (
              <StatusBadge label="New Session" tone="notRecorded" />
            )}
            {isDirty ? <StatusBadge label="Unsaved" tone="absent" /> : null}
          </View>
        </Pressable>

        {allowDateSwitch ? (
          <Pressable
            onPress={() =>
              confirmDateChange(format(addDays(parseISO(selectedDate), 1), 'yyyy-MM-dd'))
            }
            accessibilityLabel="Next day"
            style={[styles.dateArrow, { backgroundColor: colors.surfaceElevated }]}
          >
            <Ionicons name="chevron-forward" size={20} color={colors.text} />
          </Pressable>
        ) : null}
      </View>

      {/* Counts Summary Strip */}
      <View
        style={[
          styles.countsStrip,
          { backgroundColor: colors.secondary, borderColor: colors.secondaryBorder },
        ]}
      >
        <View style={styles.countCell}>
          <Text style={[styles.countValue, { color: colors.presentText }]}>
            {liveCounts.presentCount}
          </Text>
          <Text style={[styles.countLabel, { color: colors.textSecondary }]}>Present</Text>
        </View>
        <View style={styles.countCell}>
          <Text style={[styles.countValue, { color: colors.absentText }]}>
            {liveCounts.absentCount}
          </Text>
          <Text style={[styles.countLabel, { color: colors.textSecondary }]}>Absent</Text>
        </View>
        <View style={styles.countCell}>
          <Text style={[styles.countValue, { color: colors.notRecorded }]}>
            {liveCounts.notRecordedCount}
          </Text>
          <Text style={[styles.countLabel, { color: colors.textSecondary }]}>Not Recorded</Text>
        </View>
        <View style={styles.countCell}>
          <Text style={[styles.countValue, { color: colors.primary }]}>
            {formatPercentage(liveCounts.attendancePercentage)}
          </Text>
          <Text style={[styles.countLabel, { color: colors.textSecondary }]}>Rate</Text>
        </View>
      </View>

      {/* Search + Bulk Actions */}
      <View style={styles.searchAndBulk}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Ionicons name="search" size={16} color={colors.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Filter students..."
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
          />
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={16} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.bulkRow}>
          <Pressable
            onPress={() => applyBulkStatus('present')}
            style={[styles.bulkBtn, { backgroundColor: colors.presentSoft }]}
          >
            <Text style={[styles.bulkText, { color: colors.presentText }]}>All Present</Text>
          </Pressable>
          <Pressable
            onPress={() => applyBulkStatus('absent')}
            style={[styles.bulkBtn, { backgroundColor: colors.absentSoft }]}
          >
            <Text style={[styles.bulkText, { color: colors.absentText }]}>All Absent</Text>
          </Pressable>
          <Pressable
            onPress={() => applyBulkStatus(null)}
            style={[styles.bulkBtn, { backgroundColor: colors.notRecordedSoft }]}
          >
            <Text style={[styles.bulkText, { color: colors.notRecorded }]}>Clear</Text>
          </Pressable>
        </View>
      </View>

      {/* Student Roster */}
      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : (
        <FlatList
          data={filteredRows}
          keyExtractor={(item) => item.student.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <Card>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                {sheet?.rows.length === 0 ? 'No active students yet' : 'No matching students'}
              </Text>
              <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
                {sheet?.rows.length === 0
                  ? 'Add students in the Students tab before recording Fajr attendance.'
                  : 'Clear the search filter to see all students.'}
              </Text>
              {sheet?.rows.length === 0 ? (
                <AppButton
                  title="Add Student"
                  onPress={() => router.push('/students/add')}
                  style={{ marginTop: Spacing.md }}
                />
              ) : null}
            </Card>
          }
          renderItem={({ item }) => {
            const current = draftStatuses[item.student.id] ?? null;
            const isPresent = current === 'present';
            const isAbsent = current === 'absent';

            return (
              <View
                style={[
                  styles.studentRow,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={styles.studentInfo}>
                  <Text style={[styles.studentName, { color: colors.text }]} numberOfLines={1}>
                    {item.student.fullName}
                  </Text>
                  <Text style={[styles.studentSub, { color: colors.textMuted }]} numberOfLines={1}>
                    {item.student.guardianName
                      ? `Guardian: ${item.student.guardianName}`
                      : item.student.isActive
                        ? 'Not recorded'
                        : 'Archived (historical record)'}
                  </Text>
                </View>

                <View style={styles.markButtons}>
                  <Pressable
                    onPress={() => toggleStudentStatus(item.student.id, 'present')}
                    accessibilityRole="button"
                    accessibilityLabel={`Mark ${item.student.fullName} Present`}
                    style={[
                      styles.statusBtn,
                      {
                        backgroundColor: isPresent ? colors.present : colors.presentSoft,
                        borderColor: isPresent ? colors.present : colors.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name={isPresent ? 'checkmark-circle' : 'checkmark-circle-outline'}
                      size={18}
                      color={isPresent ? colors.onPrimary : colors.presentText}
                    />
                    <Text
                      style={[
                        styles.statusBtnText,
                        { color: isPresent ? colors.onPrimary : colors.presentText },
                      ]}
                    >
                      Present
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => toggleStudentStatus(item.student.id, 'absent')}
                    accessibilityRole="button"
                    accessibilityLabel={`Mark ${item.student.fullName} Absent`}
                    style={[
                      styles.statusBtn,
                      {
                        backgroundColor: isAbsent ? colors.absent : colors.absentSoft,
                        borderColor: isAbsent ? colors.absent : colors.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name={isAbsent ? 'close-circle' : 'close-circle-outline'}
                      size={18}
                      color={isAbsent ? colors.onPrimary : colors.absentText}
                    />
                    <Text
                      style={[
                        styles.statusBtnText,
                        { color: isAbsent ? colors.onPrimary : colors.absentText },
                      ]}
                    >
                      Absent
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          }}
        />
      )}

      {/* Save Bar */}
      {sheet && sheet.rows.length > 0 ? (
        <View style={[styles.saveFooter, { borderTopColor: colors.border }]}>
          <TextInput
            value={sessionNotes}
            onChangeText={setSessionNotes}
            placeholder="Optional session note (e.g., Weather / Imam note)..."
            placeholderTextColor={colors.textMuted}
            style={[
              styles.noteInput,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                color: colors.text,
              },
            ]}
          />
          <AppButton
            title={
              saving
                ? 'Saving Attendance...'
                : sheet.session
                  ? 'Update Attendance'
                  : 'Save Attendance'
            }
            onPress={handleSave}
            disabled={saving}
            icon={<Ionicons name="save-outline" size={18} color={colors.onPrimary} />}
          />
        </View>
      ) : null}

      <DatePickerModal
        visible={pickerVisible}
        selectedDate={selectedDate}
        onSelectDate={confirmDateChange}
        onClose={() => setPickerVisible(false)}
        title="Select Attendance Date"
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.sm,
  },
  dateBar: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  dateArrow: {
    width: 38,
    height: 38,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateCenter: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  dateTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateText: {
    fontSize: 15,
    fontWeight: '700',
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  countsStrip: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    flexDirection: 'row',
  },
  countCell: {
    flex: 1,
    alignItems: 'center',
  },
  countValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  countLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  searchAndBulk: {
    gap: Spacing.xs,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    height: 40,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
  },
  bulkRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  bulkBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radii.sm,
    alignItems: 'center',
  },
  bulkText: {
    fontSize: 12,
    fontWeight: '700',
  },
  loader: {
    marginTop: Spacing.xl,
  },
  listContent: {
    gap: Spacing.xs,
    paddingBottom: Spacing.sm,
  },
  studentRow: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  studentInfo: {
    gap: 2,
  },
  studentName: {
    fontSize: 16,
    fontWeight: '700',
  },
  studentSub: {
    fontSize: 12,
  },
  markButtons: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  statusBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radii.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  statusBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  saveFooter: {
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    gap: Spacing.xs,
  },
  noteInput: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    fontSize: 13,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  emptySub: {
    fontSize: 13,
    lineHeight: 19,
  },
});
