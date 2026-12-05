import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MosqueHeader } from '@/components/MosqueHeader';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Radii, Spacing } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';
import { SecurityService } from '@/services/SecurityService';

interface PinLockGateProps {
  onUnlocked: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'];

export function PinLockGate({ onUnlocked }: PinLockGateProps) {
  const { colors } = useAppTheme();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const handlePressKey = async (key: string) => {
    if (verifying) return;
    setError(null);

    if (key === 'C') {
      setPin('');
      return;
    }
    if (key === '⌫') {
      setPin((prev) => prev.slice(0, -1));
      return;
    }

    if (pin.length >= 6) return;
    const nextPin = pin + key;
    setPin(nextPin);

    if (nextPin.length >= 4) {
      setVerifying(true);
      try {
        const valid = await SecurityService.verifyPin(nextPin);
        if (valid) {
          onUnlocked();
          return;
        }
        if (nextPin.length === 6) {
          setError('Incorrect PIN. Please try again.');
          setPin('');
        }
      } finally {
        setVerifying(false);
      }
    }
  };

  const handleSubmit = async () => {
    if (pin.length < 4 || verifying) return;
    setVerifying(true);
    try {
      const valid = await SecurityService.verifyPin(pin);
      if (valid) {
        onUnlocked();
      } else {
        setError('Incorrect PIN. Please try again.');
        setPin('');
      }
    } finally {
      setVerifying(false);
    }
  };

  return (
    <ScreenContainer scroll={false}>
      <View style={styles.container}>
        <MosqueHeader compact subtitle="Volunteer App Lock" />

        <View style={styles.lockCenter}>
          <View style={[styles.lockCircle, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="lock-closed" size={28} color={colors.primary} />
          </View>
          <Text style={[styles.title, { color: colors.text }]}>Enter App PIN</Text>
          <Text style={[styles.sub, { color: colors.textSecondary }]}>
            Enter your 4 to 6 digit volunteer PIN to open attendance records.
          </Text>

          <View style={styles.dotsRow}>
            {Array.from({ length: 6 }).map((_, idx) => {
              const filled = idx < pin.length;
              return (
                <View
                  key={idx}
                  style={[
                    styles.dot,
                    {
                      backgroundColor: filled ? colors.primary : 'transparent',
                      borderColor: filled ? colors.primary : colors.border,
                    },
                  ]}
                />
              );
            })}
          </View>

          {error ? <Text style={[styles.error, { color: colors.absent }]}>{error}</Text> : null}

          <View style={styles.keypad}>
            {KEYS.map((key) => (
              <Pressable
                key={key}
                onPress={() => handlePressKey(key)}
                style={({ pressed }) => [
                  styles.keyButton,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                <Text style={[styles.keyText, { color: colors.text }]}>{key}</Text>
              </Pressable>
            ))}
          </View>

          {pin.length >= 4 && pin.length < 6 ? (
            <Pressable
              onPress={handleSubmit}
              style={[styles.unlockBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={[styles.unlockText, { color: colors.onPrimary }]}>Unlock</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: Spacing.lg,
  },
  lockCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.md,
  },
  lockCircle: {
    width: 60,
    height: 60,
    borderRadius: Radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
  },
  sub: {
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: Spacing.xl,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginVertical: Spacing.sm,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: Radii.full,
    borderWidth: 2,
  },
  error: {
    fontSize: 13,
    fontWeight: '600',
  },
  keypad: {
    width: 260,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    justifyContent: 'center',
  },
  keyButton: {
    width: 78,
    height: 54,
    borderRadius: Radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: {
    fontSize: 20,
    fontWeight: '700',
  },
  unlockBtn: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: Radii.md,
    marginTop: Spacing.xs,
  },
  unlockText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
