import { zodResolver } from '@hookform/resolvers/zod';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { Card } from '@/components/Card';
import { ScreenContainer } from '@/components/ScreenContainer';
import { StatCard } from '@/components/StatCard';
import { StatusBadge } from '@/components/StatusBadge';
import { Radii, Spacing } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';
import { StudentFormValues, studentFormSchema } from '@/schemas/student.schema';
import { StudentService, StudentWithSummary } from '@/services/StudentService';
import { formatDisplayDate } from '@/utils/date';
import { formatPercentage } from '@/utils/stats';

export default function StudentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useAppTheme();
  const router = useRouter();
  const [detail, setDetail] = useState<StudentWithSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<StudentFormValues>({
    resolver: zodResolver(studentFormSchema),
    defaultValues: { fullName: '', guardianName: '', notes: '' },
  });

  const loadDetail = useCallback(async () => {
    if (!id) return;
    try {
      const data = await StudentService.getStudentDetail(id);
      setDetail(data);
      if (data) {
        reset({
          fullName: data.student.fullName,
          guardianName: data.student.guardianName ?? '',
          notes: data.student.notes ?? '',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [id, reset]);

  useFocusEffect(
    useCallback(() => {
      loadDetail();
    }, [loadDetail])
  );

  const onSaveEdit = async (values: StudentFormValues) => {
    if (!id) return;
    setSaving(true);
    try {
      await StudentService.updateStudent(id, values);
      setEditing(false);
      await loadDetail();
      Alert.alert('Updated', 'Student information has been updated.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not update student.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArchive = () => {
    if (!detail) return;
    const isArchiving = detail.student.isActive;
    Alert.alert(
      isArchiving ? 'Archive Student?' : 'Reactivate Student?',
      isArchiving
        ? `${detail.student.fullName} will be hidden from new daily attendance sheets, while all historical attendance records remain preserved.`
        : `${detail.student.fullName} will appear on active attendance sheets again.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: isArchiving ? 'Archive' : 'Reactivate',
          style: isArchiving ? 'destructive' : 'default',
          onPress: async () => {
            if (isArchiving) {
              await StudentService.archiveStudent(detail.student.id);
            } else {
              await StudentService.reactivateStudent(detail.student.id);
            }
            await loadDetail();
          },
        },
      ]
    );
  };

  const handleDeleteUnused = () => {
    if (!detail) return;
    Alert.alert(
      'Delete Student?',
      `Permanently delete ${detail.student.fullName}? This is only possible because this student has no attendance history.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await StudentService.deleteStudentWithoutHistory(detail.student.id);
              router.back();
            } catch (err) {
              Alert.alert('Cannot Delete', err instanceof Error ? err.message : 'Delete failed.');
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <ScreenContainer edges={['bottom']}>
        <ActivityIndicator size="large" color={colors.primary} />
      </ScreenContainer>
    );
  }

  if (!detail) {
    return (
      <ScreenContainer edges={['bottom']}>
        <Card>
          <Text style={[styles.nameTitle, { color: colors.text }]}>Student not found</Text>
          <AppButton title="Go Back" onPress={() => router.back()} style={styles.mt} />
        </Card>
      </ScreenContainer>
    );
  }

  const { student, history } = detail;

  return (
    <ScreenContainer edges={['bottom']}>
      <Card>
        {!editing ? (
          <>
            <View style={styles.headerRow}>
              <Text style={[styles.nameTitle, { color: colors.text }]}>{student.fullName}</Text>
              <StatusBadge
                label={student.isActive ? 'Active' : 'Archived'}
                tone={student.isActive ? 'present' : 'notRecorded'}
              />
            </View>

            {student.guardianName ? (
              <Text style={[styles.metaLine, { color: colors.textSecondary }]}>
                Guardian: {student.guardianName}
              </Text>
            ) : null}
            {student.notes ? (
              <Text style={[styles.metaLine, { color: colors.textSecondary }]}>
                Notes: {student.notes}
              </Text>
            ) : null}

            <View style={styles.btnRow}>
              <AppButton
                title="Edit Details"
                variant="secondary"
                style={styles.flexBtn}
                onPress={() => setEditing(true)}
              />
              <AppButton
                title={student.isActive ? 'Archive' : 'Reactivate'}
                variant={student.isActive ? 'outline' : 'primary'}
                style={styles.flexBtn}
                onPress={handleToggleArchive}
              />
            </View>

            {history.length === 0 ? (
              <AppButton
                title="Delete Student (No History)"
                variant="danger"
                style={styles.mt}
                onPress={handleDeleteUnused}
              />
            ) : null}
          </>
        ) : (
          <View style={styles.formGap}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Edit Student</Text>
            <Text style={[styles.label, { color: colors.text }]}>Full Name *</Text>
            <Controller
              control={control}
              name="fullName"
              render={({ field: { onChange, value } }) => (
                <TextInput
                  value={value}
                  onChangeText={onChange}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.background,
                      borderColor: errors.fullName ? colors.absent : colors.border,
                      color: colors.text,
                    },
                  ]}
                />
              )}
            />
            {errors.fullName ? (
              <Text style={[styles.err, { color: colors.absent }]}>{errors.fullName.message}</Text>
            ) : null}

            <Text style={[styles.label, { color: colors.text }]}>Guardian Name</Text>
            <Controller
              control={control}
              name="guardianName"
              render={({ field: { onChange, value } }) => (
                <TextInput
                  value={value ?? ''}
                  onChangeText={onChange}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
              )}
            />

            <Text style={[styles.label, { color: colors.text }]}>Notes</Text>
            <Controller
              control={control}
              name="notes"
              render={({ field: { onChange, value } }) => (
                <TextInput
                  value={value ?? ''}
                  onChangeText={onChange}
                  multiline
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                />
              )}
            />

            <View style={styles.btnRow}>
              <AppButton
                title={saving ? 'Saving...' : 'Save'}
                style={styles.flexBtn}
                onPress={handleSubmit(onSaveEdit)}
                disabled={saving}
              />
              <AppButton
                title="Cancel"
                variant="outline"
                style={styles.flexBtn}
                onPress={() => setEditing(false)}
              />
            </View>
          </View>
        )}
      </Card>

      <View style={styles.statsGrid}>
        <StatCard label="Present" value={detail.presentCount} tone="present" />
        <StatCard label="Absent" value={detail.absentCount} tone="absent" />
        <StatCard label="Recorded Days" value={detail.totalRecorded} />
        <StatCard
          label="Attendance %"
          value={formatPercentage(detail.attendancePercentage)}
          tone="accent"
        />
      </View>

      <Text style={[styles.sectionTitle, { color: colors.text }]}>
        Attendance History ({history.length})
      </Text>

      {history.length === 0 ? (
        <Card>
          <Text style={[styles.metaLine, { color: colors.textSecondary }]}>
            No Fajr attendance records recorded for this student yet.
          </Text>
        </Card>
      ) : (
        <View style={styles.historyList}>
          {history.map((item) => (
            <Pressable
              key={item.recordId}
              onPress={() => router.push(`/attendance/${item.attendanceDate}`)}
              style={[
                styles.historyRow,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View>
                <Text style={[styles.historyDate, { color: colors.text }]}>
                  {formatDisplayDate(item.attendanceDate)}
                </Text>
                {item.note ? (
                  <Text style={[styles.metaLine, { color: colors.textMuted }]}>{item.note}</Text>
                ) : null}
              </View>
              <StatusBadge
                label={item.status === 'present' ? 'Present' : 'Absent'}
                tone={item.status === 'present' ? 'present' : 'absent'}
              />
            </Pressable>
          ))}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: 6,
  },
  nameTitle: {
    fontSize: 20,
    fontWeight: '800',
    flex: 1,
  },
  metaLine: {
    fontSize: 13,
    marginBottom: 4,
  },
  btnRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  flexBtn: {
    flex: 1,
  },
  mt: {
    marginTop: Spacing.sm,
  },
  formGap: {
    gap: Spacing.sm,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontSize: 15,
  },
  err: {
    fontSize: 12,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  historyList: {
    gap: Spacing.xs,
  },
  historyRow: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyDate: {
    fontSize: 14,
    fontWeight: '700',
  },
});
