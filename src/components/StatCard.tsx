import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Radii, Spacing } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';

interface StatCardProps {
  label: string;
  value: string | number;
  tone?: 'default' | 'present' | 'absent' | 'notRecorded' | 'accent';
}

export function StatCard({ label, value, tone = 'default' }: StatCardProps) {
  const { colors } = useAppTheme();

  const backgroundColor =
    tone === 'present'
      ? colors.presentSoft
      : tone === 'absent'
        ? colors.absentSoft
        : tone === 'notRecorded'
          ? colors.notRecordedSoft
          : tone === 'accent'
            ? colors.accentSoft
            : colors.surface;

  const valueColor =
    tone === 'present'
      ? colors.presentText
      : tone === 'absent'
        ? colors.absentText
        : tone === 'notRecorded'
          ? colors.notRecorded
          : tone === 'accent'
            ? colors.accent
            : colors.text;

  return (
    <View style={[styles.card, { backgroundColor, borderColor: colors.border }]}>
      <Text style={[styles.value, { color: valueColor }]}>{value}</Text>
      <Text style={[styles.label, { color: colors.textSecondary }]} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: '46%',
    borderRadius: Radii.md,
    borderWidth: 1,
    padding: Spacing.md,
    gap: 4,
  },
  value: {
    fontSize: 24,
    fontWeight: '800',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
});
