import { Platform } from 'react-native';

export interface AppThemeColors {
  primary: string;
  primaryDark: string;
  primarySoft: string;
  secondary: string;
  secondaryBorder: string;
  accent: string;
  accentSoft: string;
  background: string;
  surface: string;
  surfaceElevated: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  present: string;
  presentSoft: string;
  presentText: string;
  absent: string;
  absentSoft: string;
  absentText: string;
  notRecorded: string;
  notRecordedSoft: string;
  warning: string;
  warningSoft: string;
  onPrimary: string;
}

export const Colors: Record<'light' | 'dark', AppThemeColors> = {
  light: {
    primary: '#0F5132', // Deep Emerald Green
    primaryDark: '#0A3622',
    primarySoft: '#E6F2EC',
    secondary: '#FAF5E8', // Warm Cream
    secondaryBorder: '#E9DFC4',
    accent: '#B8860B', // Muted Gold
    accentSoft: '#F9F1D8',
    background: '#F7F8F5', // Off-white
    surface: '#FFFFFF',
    surfaceElevated: '#F1F4F0',
    text: '#132019',
    textSecondary: '#4E5F55',
    textMuted: '#7A8980',
    border: '#DCE3DD',
    present: '#157347',
    presentSoft: '#E6F4EC',
    presentText: '#0F5132',
    absent: '#C0392B',
    absentSoft: '#FDECEC',
    absentText: '#922B21',
    notRecorded: '#6C757D',
    notRecordedSoft: '#EEF1EF',
    warning: '#B7791F',
    warningSoft: '#FEF7E6',
    onPrimary: '#FFFFFF',
  },
  dark: {
    primary: '#2EA36B', // Emerald Accent on dark charcoal
    primaryDark: '#1F7A4F',
    primarySoft: '#163526',
    secondary: '#242017', // Deep Warm Charcoal-Cream
    secondaryBorder: '#3D3523',
    accent: '#D4AF37', // Muted Gold
    accentSoft: '#302914',
    background: '#0E1311', // Deep Charcoal
    surface: '#161E1A',
    surfaceElevated: '#1F2A24',
    text: '#F1F5F2',
    textSecondary: '#A8B7AE',
    textMuted: '#77877E',
    border: '#28362F',
    present: '#34B879',
    presentSoft: '#153827',
    presentText: '#6FE0A8',
    absent: '#E05A4D',
    absentSoft: '#3B1B18',
    absentText: '#F59B92',
    notRecorded: '#9AA59F',
    notRecordedSoft: '#222A26',
    warning: '#E5A93C',
    warningSoft: '#352A14',
    onPrimary: '#FFFFFF',
  },
};

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    mono: 'ui-monospace',
    urdu: 'GeezaPro',
  },
  android: {
    sans: 'sans-serif',
    serif: 'serif',
    mono: 'monospace',
    urdu: 'sans-serif',
  },
  default: {
    sans: 'sans-serif',
    serif: 'serif',
    mono: 'monospace',
    urdu: 'sans-serif',
  },
});

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const Radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 999,
} as const;
