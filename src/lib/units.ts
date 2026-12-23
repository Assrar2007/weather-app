import type { PrecipUnit, Settings, TemperatureUnit, WindUnit } from '../types';

export const DEFAULT_SETTINGS: Settings = { temperature: 'c', wind: 'kmh', precipitation: 'mm', clock: 'auto' };

/** Sensible defaults from the browser locale: imperial for US/Liberia/Myanmar. */
export function defaultSettingsForLocale(locale: string): Settings {
  const region = (() => {
    try {
      return new Intl.Locale(locale).maximize().region ?? '';
    } catch {
      return '';
    }
  })();
  if (['US', 'LR', 'MM'].includes(region)) {
    return { temperature: 'f', wind: 'mph', precipitation: 'in', clock: 'auto' };
  }
  if (region === 'GB') return { ...DEFAULT_SETTINGS, wind: 'mph' };
  return { ...DEFAULT_SETTINGS };
}

export const convertTemp = (c: number, unit: TemperatureUnit) => (unit === 'f' ? (c * 9) / 5 + 32 : c);

export function convertWind(kmh: number, unit: WindUnit): number {
  switch (unit) {
    case 'mph':
      return kmh / 1.609344;
    case 'ms':
      return kmh / 3.6;
    case 'kn':
      return kmh / 1.852;
    default:
      return kmh;
  }
}

export const convertPrecip = (mm: number, unit: PrecipUnit) => (unit === 'in' ? mm / 25.4 : mm);

export const WIND_LABEL: Record<WindUnit, string> = { kmh: 'km/h', mph: 'mph', ms: 'm/s', kn: 'kn' };

/** Rounds and avoids "-0". */
export function round(n: number, digits = 0): number {
  const f = 10 ** digits;
  const r = Math.round(n * f) / f;
  return Object.is(r, -0) ? 0 : r;
}

export function formatTemp(c: number, s: Settings, withUnit = false): string {
  const v = round(convertTemp(c, s.temperature));
  return `${v}°${withUnit ? s.temperature.toUpperCase() : ''}`;
}

export function formatWind(kmh: number, s: Settings): string {
  return `${round(convertWind(kmh, s.wind))} ${WIND_LABEL[s.wind]}`;
}

export function formatPrecip(mm: number, s: Settings): string {
  if (s.precipitation === 'in') {
    const v = convertPrecip(mm, 'in');
    return `${v > 0 && v < 0.01 ? '<0.01' : round(v, 2)} in`;
  }
  return `${mm > 0 && mm < 0.1 ? '<0.1' : round(mm, 1)} mm`;
}

export function formatVisibility(m: number, s: Settings): string {
  // Distances follow the wind unit: mph users get miles, everyone else kilometres.
  if (s.wind === 'mph') {
    const mi = m / 1609.344;
    return `${mi >= 10 ? round(mi) : round(mi, 1)} mi`;
  }
  const km = m / 1000;
  return `${km >= 10 ? round(km) : round(km, 1)} km`;
}

export function formatPressure(hpa: number, s: Settings): string {
  return s.precipitation === 'in' ? `${round(hpa * 0.02953, 2)} inHg` : `${round(hpa)} hPa`;
}

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const COMPASS_WORDS: Record<string, string> = {
  N: 'north', NNE: 'north-northeast', NE: 'northeast', ENE: 'east-northeast', E: 'east',
  ESE: 'east-southeast', SE: 'southeast', SSE: 'south-southeast', S: 'south', SSW: 'south-southwest',
  SW: 'southwest', WSW: 'west-southwest', W: 'west', WNW: 'west-northwest', NW: 'northwest', NNW: 'north-northwest',
};

export function compass(deg: number): string {
  const i = Math.round((((deg % 360) + 360) % 360) / 22.5) % 16;
  return COMPASS[i] ?? 'N';
}

export const compassWords = (deg: number) => COMPASS_WORDS[compass(deg)] ?? 'north';

/** Beaufort-style plain-language description, from km/h. */
export function windDescription(kmh: number): string {
  if (kmh < 2) return 'Calm';
  if (kmh < 12) return 'Light breeze';
  if (kmh < 29) return 'Moderate breeze';
  if (kmh < 39) return 'Fresh breeze';
  if (kmh < 62) return 'Strong wind';
  if (kmh < 89) return 'Gale';
  return 'Storm-force wind';
}
