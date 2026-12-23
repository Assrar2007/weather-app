/** WMO weather interpretation codes as used by Open-Meteo. */

export type IconKind =
  | 'clear'
  | 'partly'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'heavy-rain'
  | 'sleet'
  | 'snow'
  | 'thunder';

export type Theme = 'clear-day' | 'clear-night' | 'cloudy-day' | 'cloudy-night' | 'rain' | 'snow' | 'storm' | 'fog';

interface CodeInfo {
  label: string;
  icon: IconKind;
}

const CODES: Record<number, CodeInfo> = {
  0: { label: 'Clear sky', icon: 'clear' },
  1: { label: 'Mainly clear', icon: 'clear' },
  2: { label: 'Partly cloudy', icon: 'partly' },
  3: { label: 'Overcast', icon: 'cloudy' },
  45: { label: 'Fog', icon: 'fog' },
  48: { label: 'Freezing fog', icon: 'fog' },
  51: { label: 'Light drizzle', icon: 'drizzle' },
  53: { label: 'Drizzle', icon: 'drizzle' },
  55: { label: 'Heavy drizzle', icon: 'drizzle' },
  56: { label: 'Light freezing drizzle', icon: 'sleet' },
  57: { label: 'Freezing drizzle', icon: 'sleet' },
  61: { label: 'Light rain', icon: 'rain' },
  63: { label: 'Rain', icon: 'rain' },
  65: { label: 'Heavy rain', icon: 'heavy-rain' },
  66: { label: 'Light freezing rain', icon: 'sleet' },
  67: { label: 'Freezing rain', icon: 'sleet' },
  71: { label: 'Light snow', icon: 'snow' },
  73: { label: 'Snow', icon: 'snow' },
  75: { label: 'Heavy snow', icon: 'snow' },
  77: { label: 'Snow grains', icon: 'snow' },
  80: { label: 'Light showers', icon: 'rain' },
  81: { label: 'Showers', icon: 'rain' },
  82: { label: 'Violent showers', icon: 'heavy-rain' },
  85: { label: 'Snow showers', icon: 'snow' },
  86: { label: 'Heavy snow showers', icon: 'snow' },
  95: { label: 'Thunderstorm', icon: 'thunder' },
  96: { label: 'Thunderstorm with hail', icon: 'thunder' },
  99: { label: 'Severe thunderstorm with hail', icon: 'thunder' },
};

export function describeCode(code: number): CodeInfo {
  return CODES[code] ?? { label: 'Unknown conditions', icon: 'cloudy' };
}

/** "Clear sky" reads oddly at night; use "Clear" instead. */
export function conditionLabel(code: number, isDay: boolean): string {
  if (!isDay && code === 0) return 'Clear';
  return describeCode(code).label;
}

export function themeFor(code: number, isDay: boolean): Theme {
  const icon = describeCode(code).icon;
  switch (icon) {
    case 'clear':
      return isDay ? 'clear-day' : 'clear-night';
    case 'partly':
    case 'cloudy':
      return isDay ? 'cloudy-day' : 'cloudy-night';
    case 'fog':
      return 'fog';
    case 'snow':
    case 'sleet':
      return 'snow';
    case 'thunder':
      return 'storm';
    default:
      return 'rain';
  }
}

export const isPrecipCode = (code: number) => code >= 51 && code !== 45 && code !== 48;
export const isSnowCode = (code: number) => [71, 73, 75, 77, 85, 86].includes(code);
