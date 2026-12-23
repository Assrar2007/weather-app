/** A place the user can view weather for. Coordinates are WGS84 decimal degrees. */
export interface Place {
  id: string;
  name: string;
  /** Region / country line, e.g. "Île-de-France, France". */
  detail: string;
  latitude: number;
  longitude: number;
  countryCode?: string;
  /** IANA zone if known up front (geocoding provides it); forecast responses always do. */
  timezone?: string;
}

export interface CurrentConditions {
  time: number; // unix seconds
  temperature: number; // °C
  apparentTemperature: number; // °C
  humidity: number; // %
  dewPoint: number | null; // °C
  isDay: boolean;
  precipitation: number; // mm
  weatherCode: number;
  cloudCover: number; // %
  pressure: number; // hPa (MSL)
  windSpeed: number; // km/h
  windDirection: number; // degrees
  windGusts: number | null; // km/h
  visibility: number | null; // m
  uvIndex: number | null;
}

export interface HourlyPoint {
  time: number;
  temperature: number;
  apparentTemperature: number;
  precipitationProbability: number | null;
  precipitation: number;
  weatherCode: number;
  isDay: boolean;
  windSpeed: number;
  uvIndex: number | null;
}

export interface DailyPoint {
  /** Unix seconds at local midnight of the day. */
  time: number;
  weatherCode: number;
  temperatureMax: number;
  temperatureMin: number;
  sunrise: number | null;
  sunset: number | null;
  daylightDuration: number | null; // seconds
  precipitationSum: number;
  precipitationProbabilityMax: number | null;
  uvIndexMax: number | null;
  windSpeedMax: number;
  windGustsMax: number | null;
  windDirectionDominant: number | null;
}

export interface Forecast {
  latitude: number;
  longitude: number;
  timezone: string;
  timezoneAbbreviation: string;
  utcOffsetSeconds: number;
  current: CurrentConditions;
  hourly: HourlyPoint[];
  daily: DailyPoint[];
}

export interface AirQuality {
  time: number;
  usAqi: number | null;
  europeanAqi: number | null;
  pm25: number | null;
  pm10: number | null;
  ozone: number | null;
  nitrogenDioxide: number | null;
}

export type AlertSeverity = 'Extreme' | 'Severe' | 'Moderate' | 'Minor' | 'Unknown';

export interface WeatherAlert {
  id: string;
  event: string;
  headline: string;
  severity: AlertSeverity;
  urgency: string;
  description: string;
  instruction: string;
  sender: string;
  areaDesc: string;
  onset: number | null;
  ends: number | null;
  url: string;
}

/** Everything shown for one place, with per-part freshness. */
export interface WeatherBundle {
  place: Place;
  forecast: Forecast;
  airQuality: AirQuality | null;
  alerts: WeatherAlert[] | null; // null = not supported for this region / unavailable
  fetchedAt: number; // ms epoch of the forecast fetch
}

export type TemperatureUnit = 'c' | 'f';
export type WindUnit = 'kmh' | 'mph' | 'ms' | 'kn';
export type PrecipUnit = 'mm' | 'in';
export type ClockPref = 'auto' | '12' | '24';

export interface Settings {
  temperature: TemperatureUnit;
  wind: WindUnit;
  precipitation: PrecipUnit;
  clock: ClockPref;
}
