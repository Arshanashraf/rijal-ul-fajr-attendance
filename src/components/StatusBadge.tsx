import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Radii, Spacing } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';

interface StatusBadgeProps {
  label: string;
  tone: 'present' | 'absent' | 'notRecorded' | 'accent' | 'primary';
}

export function StatusBadge({ label, tone }: StatusBadgeProps) {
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
            : colors.primarySoft;

  const color =
    tone === 'present'
      ? colors.presentText
      : tone === 'absent'
        ? colors.absentText
        : tone === 'notRecorded'
          ? colors.notRecorded
          : tone === 'accent'
            ? colors.accent
            : colors.primary;

  return (
    <View style={[styles.badge, { backgroundColor }]}>
      <Text style={[styles.text, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radii.full,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
  },
});
