import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';

import { AppThemeColors, Colors } from '@/constants/theme';
import { SettingsRepository } from '@/database/repositories/SettingsRepository';
import { ThemePreference } from '@/types/domain';

interface AppThemeContextValue {
  preference: ThemePreference;
  resolvedScheme: 'light' | 'dark';
  colors: AppThemeColors;
  setPreference: (pref: ThemePreference) => void;
}

const THEME_SETTING_KEY = 'theme_preference';
const AppThemeContext = createContext<AppThemeContextValue | null>(null);

export function AppThemeProvider({
  children,
  dbReady = false,
}: {
  children: React.ReactNode;
  dbReady?: boolean;
}) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');

  useEffect(() => {
    if (!dbReady) return;
    let active = true;
    SettingsRepository.get(THEME_SETTING_KEY)
      .then((saved) => {
        if (!active) return;
        if (saved === 'light' || saved === 'dark' || saved === 'system') {
          setPreferenceState(saved);
        }
      })
      .catch(() => {
        // Fallback to system theme
      });
    return () => {
      active = false;
    };
  }, [dbReady]);

  const setPreference = useCallback((pref: ThemePreference) => {
    setPreferenceState(pref);
    SettingsRepository.set(THEME_SETTING_KEY, pref).catch(() => {
      // Ignore persistence errors before DB ready
    });
  }, []);

  const resolvedScheme: 'light' | 'dark' =
    preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;

  const value = useMemo<AppThemeContextValue>(
    () => ({
      preference,
      resolvedScheme,
      colors: Colors[resolvedScheme],
      setPreference,
    }),
    [preference, resolvedScheme, setPreference]
  );

  return <AppThemeContext.Provider value={value}>{children}</AppThemeContext.Provider>;
}

export function useAppTheme(): AppThemeContextValue {
  const ctx = useContext(AppThemeContext);
  if (!ctx) {
    throw new Error('useAppTheme must be used inside AppThemeProvider');
  }
  return ctx;
}
