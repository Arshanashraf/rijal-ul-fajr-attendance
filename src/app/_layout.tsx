import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { PinLockGate } from '@/components/PinLockGate';
import { Colors } from '@/constants/theme';
import { getDatabase } from '@/database/db';
import { AppThemeProvider, useAppTheme } from '@/hooks/use-app-theme';
import { SecurityService } from '@/services/SecurityService';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore splash screen errors in environments without native splash
});

function RootNavigator({
  dbReady,
  dbError,
  locked,
  onUnlock,
}: {
  dbReady: boolean;
  dbError: string | null;
  locked: boolean;
  onUnlock: () => void;
}) {
  const { resolvedScheme, colors } = useAppTheme();

  const navigationTheme =
    resolvedScheme === 'dark'
      ? {
          ...DarkTheme,
          colors: {
            ...DarkTheme.colors,
            primary: colors.primary,
            background: colors.background,
            card: colors.surface,
            text: colors.text,
            border: colors.border,
          },
        }
      : {
          ...DefaultTheme,
          colors: {
            ...DefaultTheme.colors,
            primary: colors.primary,
            background: colors.background,
            card: colors.surface,
            text: colors.text,
            border: colors.border,
          },
        };

  if (dbError) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorTitle, { color: colors.absent }]}>Database Initialization Error</Text>
        <Text style={[styles.errorBody, { color: colors.textSecondary }]}>{dbError}</Text>
      </View>
    );
  }

  if (!dbReady) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: colors.textSecondary }]}>
          Opening local attendance database...
        </Text>
      </View>
    );
  }

  if (locked) {
    return (
      <ThemeProvider value={navigationTheme}>
        <StatusBar style={resolvedScheme === 'dark' ? 'light' : 'dark'} />
        <PinLockGate onUnlocked={onUnlock} />
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style={resolvedScheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '700' },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="students/add" options={{ title: 'Add Student' }} />
        <Stack.Screen name="students/[id]" options={{ title: 'Student Details' }} />
        <Stack.Screen name="attendance/[date]" options={{ title: 'Session Attendance' }} />
        <Stack.Screen name="import-export/excel-import" options={{ title: 'Import from Excel' }} />
        <Stack.Screen name="import-export/pdf-import" options={{ title: 'Import from PDF' }} />
        <Stack.Screen name="import-export/backup" options={{ title: 'Backup & Restore' }} />
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await getDatabase();
        const pinEnabled = await SecurityService.isPinEnabled();
        if (!active) return;
        setLocked(pinEnabled);
        setDbReady(true);
      } catch (err) {
        if (!active) return;
        setDbError(err instanceof Error ? err.message : 'Unable to open SQLite database.');
      } finally {
        SplashScreen.hideAsync().catch(() => {});
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  return (
    <AppThemeProvider dbReady={dbReady}>
      <RootNavigator
        dbReady={dbReady}
        dbError={dbError}
        locked={locked}
        onUnlock={() => setLocked(false)}
      />
    </AppThemeProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
    backgroundColor: Colors.light.background,
  },
  loadingText: {
    fontSize: 14,
    fontWeight: '600',
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  errorBody: {
    fontSize: 14,
    textAlign: 'center',
  },
});
