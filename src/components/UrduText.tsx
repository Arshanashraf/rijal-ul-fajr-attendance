import React from 'react';
import { StyleSheet, Text, TextProps } from 'react-native';

import { Fonts } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';

interface UrduTextProps extends TextProps {
  size?: number;
  weight?: '400' | '600' | '700';
  color?: string;
}

/**
 * Renders Urdu text with explicit RTL writingDirection so Nastaliq/Naskh glyphs
 * connect and align reliably on Android and iOS.
 */
export function UrduText({
  style,
  size = 18,
  weight = '600',
  color,
  children,
  ...rest
}: UrduTextProps) {
  const { colors } = useAppTheme();

  return (
    <Text
      {...rest}
      style={[
        styles.base,
        {
          fontSize: size,
          lineHeight: Math.round(size * 1.55),
          fontWeight: weight,
          color: color ?? colors.text,
          fontFamily: Fonts?.urdu,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  base: {
    writingDirection: 'rtl',
    textAlign: 'right',
    includeFontPadding: true,
  },
});
