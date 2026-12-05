import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AppButton } from '@/components/AppButton';
import { Card } from '@/components/Card';
import { MosqueHeader } from '@/components/MosqueHeader';
import { ScreenContainer } from '@/components/ScreenContainer';
import { StatusBadge } from '@/components/StatusBadge';
import { Radii, Spacing } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';
import { StudentListItem, StudentService } from '@/services/StudentService';
import { formatPercentage } from '@/utils/stats';

export default function StudentsTabScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [students, setStudents] = useState<StudentListItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadStudents = useCallback(async () => {
    try {
      const list = await StudentService.listStudents({
        search,
        includeArchived,
      });
      setStudents(list);
    } finally {
      setLoading(false);
    }
  }, [search, includeArchived]);

  useFocusEffect(
    useCallback(() => {
      loadStudents();
    }, [loadStudents])
  );

  return (
    <ScreenContainer scroll={false} contentContainerStyle={styles.container}>
      <MosqueHeader compact subtitle="Students Roster" />

      <View style={styles.controlsRow}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search student or guardian..."
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
            accessibilityLabel="Search students"
          />
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch('')} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <Pressable
          onPress={() => router.push('/students/add')}
          accessibilityLabel="Add new student"
          style={[styles.addFab, { backgroundColor: colors.primary }]}
        >
          <Ionicons name="person-add" size={20} color={colors.onPrimary} />
        </Pressable>
      </View>

      <View style={styles.filterRow}>
        <Pressable
          onPress={() => setIncludeArchived(false)}
          style={[
            styles.filterChip,
            {
              backgroundColor: !includeArchived ? colors.primarySoft : colors.surface,
              borderColor: !includeArchived ? colors.primary : colors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.filterText,
              { color: !includeArchived ? colors.primary : colors.textSecondary },
            ]}
          >
            Active Only
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setIncludeArchived(true)}
          style={[
            styles.filterChip,
            {
              backgroundColor: includeArchived ? colors.primarySoft : colors.surface,
              borderColor: includeArchived ? colors.primary : colors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.filterText,
              { color: includeArchived ? colors.primary : colors.textSecondary },
            ]}
          >
            Include Archived
          </Text>
        </Pressable>
        <Text style={[styles.countLabel, { color: colors.textMuted }]}>
          {students.length} {students.length === 1 ? 'student' : 'students'}
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : (
        <FlatList
          data={students}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => router.push(`/students/${item.id}`)}
              style={({ pressed }) => [
                styles.studentCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <View style={styles.cardMain}>
                <View style={styles.nameRow}>
                  <Text style={[styles.studentName, { color: colors.text }]} numberOfLines={1}>
                    {item.fullName}
                  </Text>
                  {!item.isActive ? <StatusBadge label="Archived" tone="notRecorded" /> : null}
                </View>
                {item.guardianName ? (
                  <Text style={[styles.guardianText, { color: colors.textSecondary }]}>
                    Guardian: {item.guardianName}
                  </Text>
                ) : null}
                <Text style={[styles.statsLine, { color: colors.textMuted }]}>
                  Present: {item.presentCount} • Absent: {item.absentCount}
                </Text>
              </View>

              <View style={styles.cardRight}>
                <Text style={[styles.pctText, { color: colors.primary }]}>
                  {formatPercentage(item.attendancePercentage)}
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </View>
            </Pressable>
          )}
          ListEmptyComponent={
            <Card>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>No students found</Text>
              <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
                {search
                  ? 'Try adjusting your search or toggle Include Archived.'
                  : 'Register children attending Rijal-ul-Fajr to start taking daily attendance.'}
              </Text>
              {!search ? (
                <AppButton
                  title="Add First Student"
                  onPress={() => router.push('/students/add')}
                  style={styles.emptyBtn}
                />
              ) : null}
            </Card>
          }
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.md,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    alignItems: 'center',
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    height: 46,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
  },
  addFab: {
    width: 46,
    height: 46,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  filterChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radii.full,
    borderWidth: 1,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '700',
  },
  countLabel: {
    marginLeft: 'auto',
    fontSize: 12,
    fontWeight: '600',
  },
  loader: {
    marginTop: Spacing.xl,
  },
  listContent: {
    gap: Spacing.sm,
    paddingBottom: Spacing.xxl,
  },
  studentCard: {
    borderRadius: Radii.md,
    borderWidth: 1,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  cardMain: {
    flex: 1,
    gap: 3,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  studentName: {
    fontSize: 16,
    fontWeight: '700',
    flexShrink: 1,
  },
  guardianText: {
    fontSize: 13,
  },
  statsLine: {
    fontSize: 12,
  },
  cardRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pctText: {
    fontSize: 15,
    fontWeight: '800',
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
  emptyBtn: {
    marginTop: Spacing.md,
  },
});
