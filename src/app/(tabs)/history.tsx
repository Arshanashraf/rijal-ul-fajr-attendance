import { Ionicons } from '@expo/vector-icons';
import { addMonths, format, parse, subMonths } from 'date-fns';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { Card } from '@/components/Card';
import { MosqueHeader } from '@/components/MosqueHeader';
import { ScreenContainer } from '@/components/ScreenContainer';
import { StatusBadge } from '@/components/StatusBadge';
import { Radii, Spacing } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';
import { ReportService, SessionSummary } from '@/services/ReportService';
import { StudentListItem, StudentService } from '@/services/StudentService';
import { currentYearMonth, formatDisplayDate, formatMonthLabel } from '@/utils/date';
import { formatPercentage } from '@/utils/stats';

export default function HistoryTabScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();

  const [mode, setMode] = useState<'sessions' | 'students'>('sessions');
  const [yearMonth, setYearMonth] = useState(currentYearMonth());
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [students, setStudents] = useState<StudentListItem[]>([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const [sessionList, studentList] = await Promise.all([
        ReportService.getSessionSummaries({ yearMonth }),
        StudentService.listStudents({ includeArchived: true, search: studentSearch }),
      ]);
      setSessions(sessionList);
      setStudents(studentList);
    } finally {
      setLoading(false);
    }
  }, [yearMonth, studentSearch]);

  useFocusEffect(
    useCallback(() => {
      loadHistory();
    }, [loadHistory])
  );

  const shiftMonth = (delta: number) => {
    const parsed = parse(`${yearMonth}-01`, 'yyyy-MM-dd', new Date());
    const next = delta < 0 ? subMonths(parsed, 1) : addMonths(parsed, 1);
    setYearMonth(format(next, 'yyyy-MM'));
  };

  const monthlyTotals = sessions.reduce(
    (acc, s) => ({
      present: acc.present + s.presentCount,
      absent: acc.absent + s.absentCount,
    }),
    { present: 0, absent: 0 }
  );
  const monthlyRate =
    monthlyTotals.present + monthlyTotals.absent > 0
      ? Math.round((monthlyTotals.present / (monthlyTotals.present + monthlyTotals.absent)) * 1000) /
        10
      : null;

  return (
    <ScreenContainer>
      <MosqueHeader compact subtitle="Attendance History" />

      <View style={styles.modeRow}>
        <Pressable
          onPress={() => setMode('sessions')}
          style={[
            styles.modeTab,
            {
              backgroundColor: mode === 'sessions' ? colors.primary : colors.surface,
              borderColor: mode === 'sessions' ? colors.primary : colors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.modeText,
              { color: mode === 'sessions' ? colors.onPrimary : colors.text },
            ]}
          >
            By Date / Month
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setMode('students')}
          style={[
            styles.modeTab,
            {
              backgroundColor: mode === 'students' ? colors.primary : colors.surface,
              borderColor: mode === 'students' ? colors.primary : colors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.modeText,
              { color: mode === 'students' ? colors.onPrimary : colors.text },
            ]}
          >
            By Student
          </Text>
        </Pressable>
      </View>

      {mode === 'sessions' ? (
        <>
          <View
            style={[
              styles.monthBar,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Pressable
              onPress={() => shiftMonth(-1)}
              style={[styles.arrowBtn, { backgroundColor: colors.surfaceElevated }]}
            >
              <Ionicons name="chevron-back" size={20} color={colors.text} />
            </Pressable>
            <Text style={[styles.monthText, { color: colors.text }]}>
              {formatMonthLabel(yearMonth)}
            </Text>
            <Pressable
              onPress={() => shiftMonth(1)}
              style={[styles.arrowBtn, { backgroundColor: colors.surfaceElevated }]}
            >
              <Ionicons name="chevron-forward" size={20} color={colors.text} />
            </Pressable>
          </View>

          <Card variant="cream">
            <View style={styles.summaryRow}>
              <View>
                <Text style={[styles.summaryTitle, { color: colors.textSecondary }]}>
                  Monthly Summary
                </Text>
                <Text style={[styles.summaryMeta, { color: colors.text }]}>
                  {sessions.length} {sessions.length === 1 ? 'session' : 'sessions'} • P:{' '}
                  {monthlyTotals.present} • A: {monthlyTotals.absent}
                </Text>
              </View>
              <Text style={[styles.summaryRate, { color: colors.primary }]}>
                {formatPercentage(monthlyRate)}
              </Text>
            </View>
          </Card>

          {loading ? (
            <ActivityIndicator size="large" color={colors.primary} />
          ) : sessions.length === 0 ? (
            <Card>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                No sessions in {formatMonthLabel(yearMonth)}
              </Text>
              <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
                No attendance session was created in this month (distinct from a session with zero
                marked students).
              </Text>
            </Card>
          ) : (
            <View style={styles.listGap}>
              {sessions.map((item) => {
                const zeroRecorded = item.presentCount + item.absentCount === 0;
                return (
                  <Pressable
                    key={item.session.id}
                    onPress={() => router.push(`/attendance/${item.session.attendanceDate}`)}
                    style={({ pressed }) => [
                      styles.sessionCard,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <View style={styles.sessionLeft}>
                      <Text style={[styles.sessionDate, { color: colors.text }]}>
                        {formatDisplayDate(item.session.attendanceDate)}
                      </Text>
                      <Text style={[styles.sessionCounts, { color: colors.textSecondary }]}>
                        {zeroRecorded
                          ? 'Session created • 0 students recorded'
                          : `Present: ${item.presentCount} • Absent: ${item.absentCount} • Unrecorded: ${item.notRecordedCount}`}
                      </Text>
                    </View>
                    <View style={styles.sessionRight}>
                      <Text style={[styles.sessionPct, { color: colors.primary }]}>
                        {formatPercentage(item.attendancePercentage)}
                      </Text>
                      {item.isModified ? <StatusBadge label="Edited" tone="accent" /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </>
      ) : (
        <>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Ionicons name="search" size={18} color={colors.textMuted} />
            <TextInput
              value={studentSearch}
              onChangeText={setStudentSearch}
              placeholder="Search student attendance history..."
              placeholderTextColor={colors.textMuted}
              style={[styles.searchInput, { color: colors.text }]}
            />
          </View>

          {loading ? (
            <ActivityIndicator size="large" color={colors.primary} />
          ) : students.length === 0 ? (
            <Card>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>No matching students</Text>
              <AppButton
                title="Go to Students"
                onPress={() => router.push('/(tabs)/students')}
                style={{ marginTop: Spacing.sm }}
              />
            </Card>
          ) : (
            <View style={styles.listGap}>
              {students.map((st) => (
                <Pressable
                  key={st.id}
                  onPress={() => router.push(`/students/${st.id}`)}
                  style={[
                    styles.sessionCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.sessionLeft}>
                    <View style={styles.nameRow}>
                      <Text style={[styles.sessionDate, { color: colors.text }]}>
                        {st.fullName}
                      </Text>
                      {!st.isActive ? <StatusBadge label="Archived" tone="notRecorded" /> : null}
                    </View>
                    <Text style={[styles.sessionCounts, { color: colors.textSecondary }]}>
                      Present: {st.presentCount} • Absent: {st.absentCount}
                    </Text>
                  </View>
                  <View style={styles.sessionRight}>
                    <Text style={[styles.sessionPct, { color: colors.primary }]}>
                      {formatPercentage(st.attendancePercentage)}
                    </Text>
                    <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                  </View>
                </Pressable>
              ))}
            </View>
          )}
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  modeRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radii.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  modeText: {
    fontSize: 13,
    fontWeight: '700',
  },
  monthBar: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  arrowBtn: {
    width: 36,
    height: 36,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthText: {
    fontSize: 16,
    fontWeight: '700',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  summaryMeta: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  summaryRate: {
    fontSize: 24,
    fontWeight: '800',
  },
  listGap: {
    gap: Spacing.sm,
  },
  sessionCard: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  sessionLeft: {
    flex: 1,
    gap: 3,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  sessionDate: {
    fontSize: 15,
    fontWeight: '700',
  },
  sessionCounts: {
    fontSize: 12,
  },
  sessionRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  sessionPct: {
    fontSize: 16,
    fontWeight: '800',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    height: 44,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  emptyBody: {
    fontSize: 13,
    lineHeight: 19,
  },
});
