import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import React, { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { AppButton } from '@/components/AppButton';
import { Card } from '@/components/Card';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Spacing } from '@/constants/theme';
import { useAppTheme } from '@/hooks/use-app-theme';
import { BackupPreview, BackupService } from '@/services/BackupService';

export default function BackupRestoreScreen() {
  const { colors } = useAppTheme();
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [selectedFilename, setSelectedFilename] = useState<string | null>(null);

  const handleExportBackup = async () => {
    setBusy(true);
    try {
      const { payload } = await BackupService.exportBackupToFile();
      Alert.alert(
        'Backup Created',
        `Exported ${payload.data.students.length} students, ${payload.data.attendanceSessions.length} sessions, and ${payload.data.attendance.length} attendance records. Save this JSON file in a secure place.`
      );
    } catch (err) {
      Alert.alert('Backup Error', err instanceof Error ? err.message : 'Unable to export backup.');
    } finally {
      setBusy(false);
    }
  };

  const handlePickBackup = async () => {
    setBusy(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) {
        return;
      }

      const asset = result.assets[0];
      const file = new File(asset.uri);
      const jsonText = await file.text();
      const validated = BackupService.parseAndValidateBackup(jsonText);
      setPreview(validated);
      setSelectedFilename(asset.name);
    } catch (err) {
      setPreview(null);
      Alert.alert(
        'Invalid Backup File',
        err instanceof Error ? err.message : 'The selected file is not a valid backup.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRestore = () => {
    if (!preview) return;
    Alert.alert(
      'Replace Current Database?',
      `Restoring "${selectedFilename ?? 'backup'}" will replace all current students, sessions, and attendance records on this device with:\n• ${preview.studentCount} students\n• ${preview.sessionCount} sessions\n• ${preview.attendanceCount} attendance records\n\nConsider exporting a backup of current data first.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore Now',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await BackupService.restoreFromBackup(preview.payload);
              setPreview(null);
              Alert.alert(
                'Restore Complete',
                'All application data was restored atomically into SQLite.'
              );
            } catch (err) {
              Alert.alert(
                'Restore Failed',
                err instanceof Error ? err.message : 'Unable to restore backup.'
              );
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  return (
    <ScreenContainer edges={['bottom']}>
      <Card variant="cream">
        <Text style={[styles.warningTitle, { color: colors.warning }]}>
          Important Local Storage Notice
        </Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          All attendance data is stored offline on this device. Uninstalling the app, clearing app
          storage, or losing the device will permanently erase local data unless you have exported
          a backup file. PIN lock credentials are never included in exported backups.
        </Text>
      </Card>

      <Card>
        <Text style={[styles.title, { color: colors.text }]}>1. Export Full JSON Backup</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          Exports all students, attendance sessions, attendance records, and safe app preferences
          into a portable JSON file.
        </Text>
        <AppButton
          title={busy ? 'Working...' : 'Export Backup (.json)'}
          onPress={handleExportBackup}
          disabled={busy}
          style={styles.mt}
          icon={<Ionicons name="download-outline" size={18} color={colors.onPrimary} />}
        />
      </Card>

      <Card>
        <Text style={[styles.title, { color: colors.text }]}>2. Restore from JSON Backup</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          Select a previously exported JSON backup file to validate its schema and preview record
          counts before restoring.
        </Text>
        <AppButton
          title="Select Backup File"
          variant="secondary"
          onPress={handlePickBackup}
          disabled={busy}
          style={styles.mt}
          icon={<Ionicons name="folder-open-outline" size={18} color={colors.text} />}
        />

        {preview ? (
          <View style={[styles.previewBox, { borderColor: colors.border }]}>
            <Text style={[styles.previewTitle, { color: colors.primary }]}>
              Backup Validated: {selectedFilename}
            </Text>
            <Text style={[styles.previewLine, { color: colors.text }]}>
              Exported At: {preview.exportedAt}
            </Text>
            <Text style={[styles.previewLine, { color: colors.text }]}>
              Students: {preview.studentCount} ({preview.activeStudentCount} active)
            </Text>
            <Text style={[styles.previewLine, { color: colors.text }]}>
              Attendance Sessions: {preview.sessionCount}
            </Text>
            <Text style={[styles.previewLine, { color: colors.text }]}>
              Attendance Records: {preview.attendanceCount}
            </Text>

            <View style={styles.restoreActions}>
              <AppButton
                title="Confirm & Restore"
                variant="danger"
                onPress={handleConfirmRestore}
                disabled={busy}
              />
              <AppButton
                title="Discard Preview"
                variant="outline"
                onPress={() => setPreview(null)}
                disabled={busy}
              />
            </View>
          </View>
        ) : null}
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  warningTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 4,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  body: {
    fontSize: 13,
    lineHeight: 19,
  },
  mt: {
    marginTop: Spacing.md,
  },
  previewBox: {
    marginTop: Spacing.md,
    borderTopWidth: 1,
    paddingTop: Spacing.md,
    gap: 4,
  },
  previewTitle: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 4,
  },
  previewLine: {
    fontSize: 13,
    fontWeight: '600',
  },
  restoreActions: {
    marginTop: Spacing.md,
    gap: Spacing.sm,
  },
});
