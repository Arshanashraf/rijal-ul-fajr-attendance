/**
 * Centralized mosque and program identity configuration.
 * Keep all branding text here so spelling or formatting can be updated in one place.
 */
export const BRANDING = {
  mosqueNameUrdu: 'محمدی جامع مسجد',
  mosqueNameEnglish: 'Mohammadi Jamia Masjid',
  programNameEnglish: 'Rijal-ul-Fajr',
  programNameUrdu: 'رجال الفجر',
  appName: 'Mohammadi Jamia Masjid — Rijal-ul-Fajr Attendance',
  shortAppName: 'Rijal-ul-Fajr',
  tagline: "Children's Fajr Prayer Attendance",
  taglineUrdu: 'فجر کی نماز میں بچوں کی حاضری',
  version: '1.0.0',
} as const;

export function getFullMosqueTitle(): string {
  return `${BRANDING.mosqueNameEnglish} (${BRANDING.mosqueNameUrdu})`;
}

export function getFullProgramTitle(): string {
  return `${BRANDING.programNameEnglish} (${BRANDING.programNameUrdu})`;
}
