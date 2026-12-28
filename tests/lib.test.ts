import { describe, expect, it } from 'vitest';
import { parseCoords } from '../src/lib/coords';
import { euAqiCategory, usAqiCategory, uvCategory } from '../src/lib/indices';
import { precipitationOutlook, upcomingHours } from '../src/lib/summary';
import { dayKey, formatHour, formatTime, offsetFromViewer, relativeDayLabel, timeAgo } from '../src/lib/time';
import {
  compass,
  convertTemp,
  convertWind,
  defaultSettingsForLocale,
  formatPrecip,
  formatPressure,
  formatTemp,
  formatVisibility,
  DEFAULT_SETTINGS,
} from '../src/lib/units';
import { conditionLabel, describeCode, themeFor } from '../src/lib/weatherCodes';
import { T0, hour, makeForecast } from './fixtures';

const metric = DEFAULT_SETTINGS;
const imperial = { temperature: 'f', wind: 'mph', precipitation: 'in', clock: 'auto' } as const;

describe('units', () => {
  it('converts temperature and wind', () => {
    expect(convertTemp(100, 'f')).toBe(212);
    expect(convertTemp(-40, 'f')).toBe(-40);
    expect(convertWind(36, 'ms')).toBe(10);
    expect(convertWind(1.852, 'kn')).toBeCloseTo(1);
    expect(convertWind(1.609344, 'mph')).toBeCloseTo(1);
  });

  it('formats without negative zero', () => {
    expect(formatTemp(-0.3, metric)).toBe('0°');
    expect(formatTemp(21.6, { ...metric, temperature: 'f' }, true)).toBe('71°F');
  });

  it('formats small precipitation amounts honestly', () => {
    expect(formatPrecip(0.04, metric)).toBe('<0.1 mm');
    expect(formatPrecip(0, metric)).toBe('0 mm');
    expect(formatPrecip(25.4, imperial)).toBe('1 in');
    expect(formatPrecip(0.1, imperial)).toBe('<0.01 in');
  });

  it('formats visibility and pressure per unit system', () => {
    expect(formatVisibility(24_000, metric)).toBe('24 km');
    expect(formatVisibility(1609.344 * 3.5, imperial)).toBe('3.5 mi');
    expect(formatPressure(1013.25, metric)).toBe('1013 hPa');
    expect(formatPressure(1013.25, imperial)).toBe('29.92 inHg');
  });

  it('maps bearings to compass points', () => {
    expect(compass(0)).toBe('N');
    expect(compass(359)).toBe('N');
    expect(compass(225)).toBe('SW');
    expect(compass(-90)).toBe('W');
  });

  it('picks locale-appropriate defaults', () => {
    expect(defaultSettingsForLocale('en-US').temperature).toBe('f');
    expect(defaultSettingsForLocale('en-GB')).toMatchObject({ temperature: 'c', wind: 'mph' });
    expect(defaultSettingsForLocale('de-DE').temperature).toBe('c');
    expect(defaultSettingsForLocale('not a locale').temperature).toBe('c');
  });
});

describe('time (always in the location time zone)', () => {
  const tokyo = { timeZone: 'Asia/Tokyo', clock: '24' as const, locale: 'en-GB' };
  const ny = { timeZone: 'America/New_York', clock: '12' as const, locale: 'en-US' };

  it('formats the same instant differently per zone', () => {
    expect(formatTime(T0, tokyo)).toBe('19:00'); // 10:00Z → 19:00 JST
    expect(formatTime(T0, ny)).toBe('5:00 AM');
    expect(formatHour(T0, ny)).toBe('5 AM');
  });

  it('labels today and tomorrow by calendar day in the zone', () => {
    expect(relativeDayLabel(T0, T0, tokyo)).toBe('Today');
    expect(relativeDayLabel(T0 + 86400, T0, tokyo)).toBe('Tomorrow');
    expect(relativeDayLabel(T0 + 2 * 86400, T0, { ...tokyo, locale: 'en-US' })).toBe('Thursday');
    expect(dayKey(T0, 'Asia/Tokyo')).toBe('2025-12-23');
  });

  it('describes ages', () => {
    const now = 1_000_000_000;
    expect(timeAgo(now - 20_000, now)).toBe('just now');
    expect(timeAgo(now - 5 * 60_000, now)).toBe('5 min ago');
    expect(timeAgo(now - 3 * 3_600_000, now)).toBe('3 h ago');
  });

  it('describes offset from the viewer', () => {
    const d = new Date();
    const viewer = -d.getTimezoneOffset() * 60;
    expect(offsetFromViewer(viewer, d)).toBeNull();
    expect(offsetFromViewer(viewer + 5.5 * 3600, d)).toBe('5 h 30 min ahead of you');
    expect(offsetFromViewer(viewer - 3600, d)).toBe('1 h behind you');
  });
});

describe('weather codes & indices', () => {
  it('describes codes, with night wording', () => {
    expect(describeCode(95).icon).toBe('thunder');
    expect(describeCode(1234).label).toBe('Unknown conditions');
    expect(conditionLabel(0, false)).toBe('Clear');
    expect(themeFor(0, false)).toBe('clear-night');
    expect(themeFor(73, true)).toBe('snow');
    expect(themeFor(65, true)).toBe('rain');
  });

  it('categorises UV and AQI at the boundaries', () => {
    expect(uvCategory(2.9).label).toBe('Low');
    expect(uvCategory(3).label).toBe('Moderate');
    expect(uvCategory(11).label).toBe('Extreme');
    expect(usAqiCategory(50).label).toBe('Good');
    expect(usAqiCategory(101).label).toBe('Unhealthy for sensitive groups');
    expect(euAqiCategory(65).label).toBe('Poor');
  });
});

describe('precipitation outlook', () => {
  const ctx = { timeZone: 'UTC', clock: '24' as const, locale: 'en-GB' };

  it('reports a dry outlook', () => {
    expect(precipitationOutlook(makeForecast(), ctx, T0)).toBe('No precipitation expected in the next 12 hours.');
  });

  it('finds when rain is likely to start', () => {
    const hours = Array.from({ length: 24 }, (_, i) => hour(i, i >= 3 ? { precipitationProbability: 80, weatherCode: 61 } : {}));
    expect(precipitationOutlook(makeForecast({}, hours), ctx, T0)).toBe('Rain likely around 13:00 (80% chance).');
  });

  it('says "possible" when an amount is forecast but the chance is low', () => {
    const hours = Array.from({ length: 24 }, (_, i) => hour(i, i === 5 ? { precipitationProbability: 29, precipitation: 0.3, weatherCode: 61 } : {}));
    expect(precipitationOutlook(makeForecast({}, hours), ctx, T0)).toBe('Rain possible around 15:00 (29% chance).');
  });

  it('says when ongoing snow should ease', () => {
    const f = makeForecast();
    f.current = { ...f.current, weatherCode: 73, precipitation: 0.6 };
    f.hourly = Array.from({ length: 24 }, (_, i) => hour(i, i < 4 ? { precipitationProbability: 90, precipitation: 1, weatherCode: 73 } : {}));
    expect(precipitationOutlook(f, ctx, T0)).toBe('Snow should ease around 14:00.');
  });

  it('starts from the hour containing now', () => {
    const f = makeForecast();
    expect(upcomingHours(f, T0 + 1800, 3).map((h) => h.time)).toEqual([T0, T0 + 3600, T0 + 7200]);
  });
});

describe('coordinate input', () => {
  it('parses common formats and rejects others', () => {
    expect(parseCoords('48.85, 2.35')).toEqual({ latitude: 48.85, longitude: 2.35 });
    expect(parseCoords('-33.9 151.2')).toEqual({ latitude: -33.9, longitude: 151.2 });
    expect(parseCoords('95, 10')).toBeNull();
    expect(parseCoords('Paris')).toBeNull();
    expect(parseCoords('12')).toBeNull();
  });
});
