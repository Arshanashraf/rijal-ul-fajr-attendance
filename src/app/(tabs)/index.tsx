import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { Card } from '@/components/Card';
import { MosqueHeader } from '@/components/MosqueHeader';
import { ScreenContainer } from '@/components/ScreenContainer';
import { StatCard } from '@/components/StatCard';
import { StatusBadge } from '@/components/StatusBadge';
import { BRANDING } from '@/constants/branding';
import { Radii, Spacing } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';
import { DashboardSummary, ReportService } from '@/services/ReportService';
import { formatDisplayDate, todayIsoDate } from '@/utils/date';
import { formatPercentage } from '@/utils/stats';

export default function DashboardScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const data = await ReportService.getDashboardSummary(todayIsoDate());
      setSummary(data);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadDashboard();
    }, [loadDashboard])
  );

  const todayDisplay = formatDisplayDate(todayIsoDate());

  return (
    <ScreenContainer>
      <RefreshControl refreshing={refreshing} onRefresh={() => loadDashboard(true)} />
      <MosqueHeader subtitle={todayDisplay} />

      <AppButton
        title={summary?.hasTodaySession ? "Update Today's Fajr Attendance" : "Take Today's Fajr Attendance"}
        onPress={() => router.push('/(tabs)/attendance')}
        icon={<Ionicons name="checkmark-circle" size={20} color={colors.onPrimary} />}
      />

      {loading && !summary ? (
        <Card>
          <ActivityIndicator size="small" color={colors.primary} />
        </Card>
      ) : (
        <>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Today&apos;s Overview</Text>
            <Text style={[styles.sectionHint, { color: colors.textMuted }]}>
              {BRANDING.programNameEnglish}
            </Text>
          </View>

          <View style={styles.statsGrid}>
            <StatCard label="Active Students" value={summary?.activeStudentsCount ?? 0} />
            <StatCard
              label="Present Today"
              value={summary?.todayCounts.presentCount ?? 0}
              tone="present"
            />
            <StatCard
              label="Absent Today"
              value={summary?.todayCounts.absentCount ?? 0}
              tone="absent"
            />
            <StatCard
              label="Not Recorded"
              value={summary?.todayCounts.notRecordedCount ?? 0}
              tone="notRecorded"
            />
          </View>

          <Card variant="cream">
            <View style={styles.percentageRow}>
              <View>
                <Text style={[styles.cardLabel, { color: colors.textSecondary }]}>
                  Today&apos;s Attendance Rate
                </Text>
                <Text style={[styles.percentageValue, { color: colors.primary }]}>
                  {formatPercentage(summary?.todayCounts.attendancePercentage ?? null)}
                </Text>
              </View>
              <StatusBadge
                label={
                  summary?.hasTodaySession
                    ? summary.todaySessionModified
                      ? 'Session Edited'
                      : 'Session Saved'
                    : 'Not Started'
                }
                tone={summary?.hasTodaySession ? 'present' : 'notRecorded'}
              />
            </View>
            <Text style={[styles.helperText, { color: colors.textSecondary }]}>
              Formula: Present ÷ (Present + Absent) × 100. Unrecorded entries are never silently
              marked absent.
            </Text>
          </Card>

          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Quick Actions</Text>
          </View>

          <View style={styles.shortcutGrid}>
            <ShortcutTile
              title="Students"
              subtitle="Add or search"
              icon="people-outline"
              onPress={() => router.push('/(tabs)/students')}
            />
            <ShortcutTile
              title="History"
              subtitle="Past sessions"
              icon="calendar-outline"
              onPress={() => router.push('/(tabs)/history')}
            />
            <ShortcutTile
              title="Reports"
              subtitle="Excel & PDF"
              icon="document-text-outline"
              onPress={() => router.push('/(tabs)/reports')}
            />
            <ShortcutTile
              title="Import Excel"
              subtitle="Historical sheets"
              icon="cloud-upload-outline"
              onPress={() => router.push('/import-export/excel-import')}
            />
          </View>

          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Recent Attendance Sessions
            </Text>
            <Pressable onPress={() => router.push('/(tabs)/history')}>
              <Text style={[styles.linkText, { color: colors.primary }]}>View All</Text>
            </Pressable>
          </View>

          {summary && summary.recentSessions.length > 0 ? (
            <View style={styles.recentList}>
              {summary.recentSessions.map((item) => (
                <Pressable
                  key={item.session.id}
                  onPress={() => router.push(`/attendance/${item.session.attendanceDate}`)}
                  style={({ pressed }) => [
                    styles.recentRow,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <View style={styles.recentLeft}>
                    <Text style={[styles.recentDate, { color: colors.text }]}>
                      {formatDisplayDate(item.session.attendanceDate)}
                    </Text>
                    <Text style={[styles.recentMeta, { color: colors.textSecondary }]}>
                      P: {item.presentCount} • A: {item.absentCount} • Unrecorded:{' '}
                      {item.notRecordedCount}
                    </Text>
                  </View>
                  <View style={styles.recentRight}>
                    <Text style={[styles.recentPct, { color: colors.primary }]}>
                      {formatPercentage(item.attendancePercentage)}
                    </Text>
                    {item.isModified ? <StatusBadge label="Edited" tone="accent" /> : null}
                  </View>
                </Pressable>
              ))}
            </View>
          ) : (
            <Card>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                No attendance sessions recorded yet
              </Text>
              <Text style={[styles.helperText, { color: colors.textSecondary }]}>
                Add students first or import an existing Excel sheet, then tap &ldquo;Take Today&apos;s
                Fajr Attendance&rdquo;.
              </Text>
            </Card>
          )}
        </>
      )}
    </ScreenContainer>
  );
}

function ShortcutTile({
  title,
  subtitle,
  icon,
  onPress,
}: {
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.shortcutTile,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={[styles.iconBox, { backgroundColor: colors.primarySoft }]}>
        <Ionicons name={icon} size={20} color={colors.primary} />
      </View>
      <Text style={[styles.shortcutTitle, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.shortcutSub, { color: colors.textMuted }]}>{subtitle}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: Spacing.xs,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  sectionHint: {
    fontSize: 12,
    fontWeight: '600',
  },
  linkText: {
    fontSize: 13,
    fontWeight: '700',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  percentageRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  cardLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  percentageValue: {
    fontSize: 28,
    fontWeight: '800',
    marginTop: 2,
  },
  helperText: {
    fontSize: 12,
    lineHeight: 18,
  },
  shortcutGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  shortcutTile: {
    width: '48.5%',
    borderRadius: Radii.md,
    borderWidth: 1,
    padding: Spacing.md,
    gap: 4,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  shortcutTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  shortcutSub: {
    fontSize: 12,
  },
  recentList: {
    gap: Spacing.sm,
  },
  recentRow: {
    borderRadius: Radii.md,
    borderWidth: 1,
    padding: Spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  recentLeft: {
    flex: 1,
    gap: 2,
  },
  recentDate: {
    fontSize: 14,
    fontWeight: '700',
  },
  recentMeta: {
    fontSize: 12,
  },
  recentRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  recentPct: {
    fontSize: 16,
    fontWeight: '800',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
});
