import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { UrduText } from '@/components/UrduText';
import { BRANDING } from '@/constants/branding';
import { Radii, Spacing } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';

interface MosqueHeaderProps {
  subtitle?: string;
  compact?: boolean;
}

export function MosqueHeader({ subtitle, compact = false }: MosqueHeaderProps) {
  const { colors } = useAppTheme();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.primary,
          borderColor: colors.accent,
        },
        compact && styles.compactContainer,
      ]}
    >
      <View style={styles.topRow}>
        <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
          <Text style={[styles.badgeText, { color: colors.accent }]}>
            {BRANDING.programNameEnglish} • {BRANDING.programNameUrdu}
          </Text>
        </View>
      </View>

      <UrduText
        size={compact ? 20 : 25}
        weight="700"
        color={colors.onPrimary}
        style={styles.urduTitle}
      >
        {BRANDING.mosqueNameUrdu}
      </UrduText>

      <Text style={[styles.englishTitle, { color: colors.onPrimary }]}>
        {BRANDING.mosqueNameEnglish}
      </Text>

      {subtitle ? (
        <Text style={[styles.subtitle, { color: colors.secondary }]}>{subtitle}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: Radii.xl,
    padding: Spacing.lg,
    borderBottomWidth: 3,
    gap: Spacing.xs,
  },
  compactContainer: {
    paddingVertical: Spacing.md,
    borderRadius: Radii.lg,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  badge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radii.full,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  urduTitle: {
    textAlign: 'right',
    alignSelf: 'flex-end',
  },
  englishTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '500',
    opacity: 0.92,
    marginTop: 2,
  },
});
