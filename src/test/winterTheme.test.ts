import { describe, it, expect } from 'vitest';
import { getSeasonalTheme } from '@/contexts/SiteConfigContext';

describe('EconNotes winter calendar in Europe/Istanbul', () => {
  it.each([
    ['2026-12-19T20:59:59Z', null],
    ['2026-12-19T21:00:00Z', 'newYear'],
    ['2026-12-31T21:00:00Z', 'newYear'],
    ['2027-01-07T20:59:59Z', 'newYear'],
    ['2027-01-07T21:00:00Z', null],
  ])('standard theme at %s', (iso, expected) => {
    expect(getSeasonalTheme('default', new Date(iso))?.id ?? null).toBe(expected);
  });

  it('honors disabled, manual and full calendar modes', () => {
    const date = new Date('2026-12-25T12:00:00Z');
    expect(getSeasonalTheme('off', date)).toBeNull();
    expect(getSeasonalTheme('november10', date)?.id).toBe('november10');
    expect(getSeasonalTheme('auto', date)?.id).toBe('newYear');
    expect(getSeasonalTheme('newYear', new Date('2027-07-01'))?.id).toBe('newYear');
    expect(getSeasonalTheme('default', new Date('2027-10-29'))).toBeNull();
    expect(getSeasonalTheme('auto', new Date('2027-10-29'))?.id).toBe('october29');
  });
});

