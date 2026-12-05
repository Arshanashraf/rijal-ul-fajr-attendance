import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { Card } from '@/components/Card';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Radii, Spacing } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';
import { StudentFormValues, studentFormSchema } from '@/schemas/student.schema';
import { StudentService } from '@/services/StudentService';

export default function AddStudentScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<StudentFormValues>({
    resolver: zodResolver(studentFormSchema),
    defaultValues: {
      fullName: '',
      guardianName: '',
      notes: '',
    },
  });

  const onSubmit = async (values: StudentFormValues) => {
    setSubmitting(true);
    try {
      await StudentService.createStudent(values);
      Alert.alert('Student Added', `${values.fullName.trim()} has been added to Rijal-ul-Fajr.`, [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to save student.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenContainer edges={['bottom']}>
      <Card variant="cream">
        <Text style={[styles.privacyTitle, { color: colors.text }]}>Child Privacy Notice</Text>
        <Text style={[styles.privacyBody, { color: colors.textSecondary }]}>
          Record only the child&apos;s name and optional guardian name. Do not enter sensitive
          details such as phone numbers, home addresses, or birthdates.
        </Text>
      </Card>

      <Card>
        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.text }]}>Full Name *</Text>
          <Controller
            control={control}
            name="fullName"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                placeholder="e.g., Abdullah Tariq"
                placeholderTextColor={colors.textMuted}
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
            <Text style={[styles.errorText, { color: colors.absent }]}>
              {errors.fullName.message}
            </Text>
          ) : null}
        </View>

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.text }]}>Guardian Name (Optional)</Text>
          <Controller
            control={control}
            name="guardianName"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                value={value ?? ''}
                onChangeText={onChange}
                onBlur={onBlur}
                placeholder="e.g., Tariq Mahmood"
                placeholderTextColor={colors.textMuted}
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
        </View>

        <View style={styles.fieldGroup}>
          <Text style={[styles.label, { color: colors.text }]}>Notes (Optional)</Text>
          <Controller
            control={control}
            name="notes"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                value={value ?? ''}
                onChangeText={onChange}
                onBlur={onBlur}
                multiline
                numberOfLines={3}
                placeholder="Non-sensitive volunteer notes (e.g., age group or row)"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  styles.multiline,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
            )}
          />
        </View>

        <View style={styles.actions}>
          <AppButton
            title={submitting ? 'Saving...' : 'Save Student'}
            onPress={handleSubmit(onSubmit)}
            disabled={submitting}
          />
          <AppButton title="Cancel" variant="outline" onPress={() => router.back()} />
        </View>
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  privacyTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  privacyBody: {
    fontSize: 12,
    lineHeight: 18,
  },
  fieldGroup: {
    marginBottom: Spacing.md,
    gap: 6,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
  },
  input: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 11,
    fontSize: 15,
  },
  multiline: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
  },
  actions: {
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
});
