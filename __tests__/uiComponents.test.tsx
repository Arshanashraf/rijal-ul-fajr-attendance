import { render, screen } from '@testing-library/react-native';
import React from 'react';

import { AppButton } from '@/components/AppButton';
import { MosqueHeader } from '@/components/MosqueHeader';
import { StatCard } from '@/components/StatCard';
import { BRANDING } from '@/constants/branding';
import { AppThemeProvider } from '@/hooks/use-app-theme';

describe('UI Components Rendering', () => {
  it('renders MosqueHeader with Urdu and English mosque and program titles', async () => {
    await render(
      <AppThemeProvider>
        <MosqueHeader subtitle="Saturday, 05 Dec 2026" />
        <StatCard label="Present Today" value={42} tone="present" />
        <AppButton title="Save Attendance" onPress={() => {}} />
      </AppThemeProvider>
    );

    expect(screen.getByText(BRANDING.mosqueNameUrdu)).toBeTruthy();
    expect(screen.getByText(BRANDING.mosqueNameEnglish)).toBeTruthy();
    expect(
      screen.getByText(`${BRANDING.programNameEnglish} • ${BRANDING.programNameUrdu}`)
    ).toBeTruthy();
    expect(screen.getByText('42')).toBeTruthy();
    expect(screen.getByText('Present Today')).toBeTruthy();
    expect(screen.getByText('Save Attendance')).toBeTruthy();
  });
});
