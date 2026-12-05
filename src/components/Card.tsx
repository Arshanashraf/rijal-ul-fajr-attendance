import React from 'react';
import { StyleSheet, View, ViewStyle } from 'react-native';

import { Radii, Spacing } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';

interface CardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  variant?: 'default' | 'cream' | 'emeraldSoft';
}

export function Card({ children, style, variant = 'default' }: CardProps) {
  const { colors } = useAppTheme();

  const backgroundColor =
    variant === 'cream'
      ? colors.secondary
      : variant === 'emeraldSoft'
        ? colors.primarySoft
        : colors.surface;

  const borderColor = variant === 'cream' ? colors.secondaryBorder : colors.border;

  return (
    <View style={[styles.card, { backgroundColor, borderColor }, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.lg,
  },
});
