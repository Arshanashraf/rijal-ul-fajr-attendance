import { BRANDING, getFullMosqueTitle, getFullProgramTitle } from '@/constants/branding';
import { Colors } from '@/constants/theme';

describe('Mosque Branding & Theme Configuration', () => {
  it('exposes the required Urdu and English mosque names and program identity', () => {
    expect(BRANDING.mosqueNameUrdu).toBe('محمدی جامع مسجد');
    expect(BRANDING.mosqueNameEnglish).toBe('Mohammadi Jamia Masjid');
    expect(BRANDING.programNameEnglish).toBe('Rijal-ul-Fajr');
    expect(BRANDING.programNameUrdu).toBe('رجال الفجر');
    expect(getFullMosqueTitle()).toContain('Mohammadi Jamia Masjid');
    expect(getFullMosqueTitle()).toContain('محمدی جامع مسجد');
    expect(getFullProgramTitle()).toContain('Rijal-ul-Fajr');
    expect(getFullProgramTitle()).toContain('رجال الفجر');
  });

  it('defines light and dark themes with Deep Emerald Green primary accents', () => {
    expect(Colors.light.primary).toBe('#0F5132');
    expect(Colors.dark.primary).toBe('#2EA36B');
    expect(Colors.light.present).not.toBe(Colors.light.absent);
  });
});
