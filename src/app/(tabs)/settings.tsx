import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { Card } from '@/components/Card';
import { MosqueHeader } from '@/components/MosqueHeader';
import { ScreenContainer } from '@/components/ScreenContainer';
import { StatusBadge } from '@/components/StatusBadge';
import { UrduText } from '@/components/UrduText';
import { BRANDING } from '@/constants/branding';
import { Radii, Spacing } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';
import { SecurityService } from '@/services/SecurityService';
import { ThemePreference } from '@/types/domain';

const THEME_OPTIONS: { label: string; value: ThemePreference }[] = [
  { label: 'System', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
];

export default function SettingsTabScreen() {
  const { colors, preference, setPreference } = useAppTheme();
  const router = useRouter();

  const [pinEnabled, setPinEnabled] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [showPinForm, setShowPinForm] = useState(false);

  const loadSecurityState = useCallback(async () => {
    const enabled = await SecurityService.isPinEnabled();
    setPinEnabled(enabled);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSecurityState();
    }, [loadSecurityState])
  );

  const handleSavePin = async () => {
    if (!/^\d{4,6}$/.test(pinInput)) {
      Alert.alert('Invalid PIN', 'Please enter a 4 to 6 digit numeric PIN.');
      return;
    }
    if (pinInput !== confirmPinInput) {
      Alert.alert('Mismatch', 'PIN and confirmation PIN do not match.');
      return;
    }
    try {
      if (pinEnabled) {
        const ok = await SecurityService.verifyPin(currentPinInput);
        if (!ok) {
          Alert.alert('Incorrect Current PIN', 'Enter your existing PIN before changing it.');
          return;
        }
      }
      await SecurityService.setPin(pinInput);
      setPinInput('');
      setConfirmPinInput('');
      setCurrentPinInput('');
      setShowPinForm(false);
      await loadSecurityState();
      Alert.alert('App Lock Saved', 'Volunteer PIN lock has been configured locally.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to save PIN.');
    }
  };

  const handleDisablePin = async () => {
    if (!currentPinInput) {
      Alert.alert('Enter Current PIN', 'Enter your current PIN above to disable the app lock.');
      return;
    }
    try {
      await SecurityService.disablePin(currentPinInput);
      setCurrentPinInput('');
      setShowPinForm(false);
      await loadSecurityState();
      Alert.alert('App Lock Disabled', 'PIN lock has been turned off.');
    } catch (err) {
      Alert.alert('Incorrect PIN', err instanceof Error ? err.message : 'Unable to disable PIN.');
    }
  };

  return (
    <ScreenContainer>
      <MosqueHeader compact subtitle="Settings, Backup & About" />

      <Card>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Appearance</Text>
        <Text style={[styles.helper, { color: colors.textSecondary }]}>
          Saved locally to SQLite preferences.
        </Text>
        <View style={styles.themeRow}>
          {THEME_OPTIONS.map((option) => {
            const active = preference === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => setPreference(option.value)}
                style={[
                  styles.themeChip,
                  {
                    backgroundColor: active ? colors.primary : colors.surfaceElevated,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.themeChipText,
                    { color: active ? colors.onPrimary : colors.text },
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card>
        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Data Backup & Import</Text>
          <StatusBadge label="Offline SQLite" tone="primary" />
        </View>
        <Text style={[styles.helper, { color: colors.textSecondary }]}>
          Export a full JSON backup regularly so attendance history is safe if this device is reset
          or replaced.
        </Text>
        <View style={styles.btnStack}>
          <AppButton
            title="Backup & Restore (JSON)"
            onPress={() => router.push('/import-export/backup')}
            icon={<Ionicons name="archive-outline" size={18} color={colors.onPrimary} />}
          />
          <AppButton
            title="Import Historical Excel"
            variant="secondary"
            onPress={() => router.push('/import-export/excel-import')}
            icon={<Ionicons name="cloud-upload-outline" size={18} color={colors.text} />}
          />
          <AppButton
            title="Import Text-Based PDF"
            variant="outline"
            onPress={() => router.push('/import-export/pdf-import')}
            icon={<Ionicons name="document-attach-outline" size={18} color={colors.text} />}
          />
        </View>
      </Card>

      <Card>
        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Optional App Lock (PIN)</Text>
          <StatusBadge
            label={pinEnabled ? 'Enabled' : 'Disabled'}
            tone={pinEnabled ? 'present' : 'notRecorded'}
          />
        </View>
        <Text style={[styles.helper, { color: colors.textSecondary }]}>
          Protects children&apos;s attendance data with a salted SHA-256 hashed local PIN. Never
          stored in plaintext and excluded from backups.
        </Text>

        {!showPinForm ? (
          <AppButton
            title={pinEnabled ? 'Change or Disable PIN' : 'Enable 4–6 Digit PIN Lock'}
            variant="secondary"
            onPress={() => setShowPinForm(true)}
            style={{ marginTop: Spacing.md }}
          />
        ) : (
          <View style={styles.pinForm}>
            {pinEnabled ? (
              <TextInput
                value={currentPinInput}
                onChangeText={setCurrentPinInput}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                placeholder="Current PIN"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  { backgroundColor: colors.background, borderColor: colors.border, color: colors.text },
                ]}
              />
            ) : null}
            <TextInput
              value={pinInput}
              onChangeText={setPinInput}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={6}
              placeholder="New PIN (4–6 digits)"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { backgroundColor: colors.background, borderColor: colors.border, color: colors.text },
              ]}
            />
            <TextInput
              value={confirmPinInput}
              onChangeText={setConfirmPinInput}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={6}
              placeholder="Confirm New PIN"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { backgroundColor: colors.background, borderColor: colors.border, color: colors.text },
              ]}
            />
            <View style={styles.pinActions}>
              <AppButton title="Save PIN" onPress={handleSavePin} style={styles.flexBtn} />
              <AppButton
                title="Cancel"
                variant="outline"
                onPress={() => {
                  setShowPinForm(false);
                  setPinInput('');
                  setConfirmPinInput('');
                  setCurrentPinInput('');
                }}
                style={styles.flexBtn}
              />
            </View>
            {pinEnabled ? (
              <AppButton
                title="Disable PIN Lock"
                variant="danger"
                onPress={handleDisablePin}
              />
            ) : null}
          </View>
        )}
      </Card>

      <Card variant="cream">
        <Text style={[styles.sectionTitle, { color: colors.text }]}>About</Text>
        <UrduText size={21} weight="700" color={colors.primary} style={styles.urduAbout}>
          {BRANDING.mosqueNameUrdu}
        </UrduText>
        <Text style={[styles.aboutLine, { color: colors.text }]}>{BRANDING.mosqueNameEnglish}</Text>
        <Text style={[styles.aboutSub, { color: colors.textSecondary }]}>
          {BRANDING.programNameEnglish} — {BRANDING.programNameUrdu}
        </Text>
        <Text style={[styles.helper, { color: colors.textSecondary, marginTop: Spacing.sm }]}>
          {BRANDING.appName} is a 100% offline, zero-recurring-cost application using local SQLite
          storage. No analytics, advertisements, tracking, or cloud accounts are used.
        </Text>
        <Text style={[styles.versionText, { color: colors.textMuted }]}>
          Version {BRANDING.version}
        </Text>
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  helper: {
    fontSize: 13,
    lineHeight: 19,
  },
  themeRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  themeChip: {
    flex: 1,
    paddingVertical: Spacing.sm,
    borderRadius: Radii.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  themeChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  btnStack: {
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  pinForm: {
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  input: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontSize: 15,
  },
  pinActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  flexBtn: {
    flex: 1,
  },
  urduAbout: {
    marginTop: Spacing.xs,
  },
  aboutLine: {
    fontSize: 16,
    fontWeight: '700',
    marginTop: 2,
  },
  aboutSub: {
    fontSize: 14,
    fontWeight: '600',
  },
  versionText: {
    fontSize: 12,
    marginTop: Spacing.sm,
  },
});
