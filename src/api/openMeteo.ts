import type { AirQuality, CurrentConditions, DailyPoint, Forecast, HourlyPoint } from '../types';
import { HttpError, fetchJson } from './http';

/**
 * Open-Meteo (https://open-meteo.com) — free for non-commercial use, no API key,
 * data licensed CC BY 4.0. We always request metric units and convert on the
 * client so that switching units never triggers another network request.
 */
export const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
export const AIR_QUALITY_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';

const CURRENT_VARS = [
  'temperature_2m',
  'apparent_temperature',
  'relative_humidity_2m',
  'dew_point_2m',
  'is_day',
  'precipitation',
  'weather_code',
  'cloud_cover',
  'pressure_msl',
  'wind_speed_10m',
  'wind_direction_10m',
  'wind_gusts_10m',
  'visibility',
  'uv_index',
] as const;

const HOURLY_VARS = [
  'temperature_2m',
  'apparent_temperature',
  'precipitation_probability',
  'precipitation',
  'weather_code',
  'is_day',
  'wind_speed_10m',
  'uv_index',
] as const;

const DAILY_VARS = [
  'weather_code',
  'temperature_2m_max',
  'temperature_2m_min',
  'sunrise',
  'sunset',
  'daylight_duration',
  'precipitation_sum',
  'precipitation_probability_max',
  'uv_index_max',
  'wind_speed_10m_max',
  'wind_gusts_10m_max',
  'wind_direction_10m_dominant',
] as const;

export const FORECAST_DAYS = 10;
export const FORECAST_HOURS = 48;

/** ~110 m precision: plenty for weather, and improves cache hit rate. */
export const roundCoord = (n: number) => Math.round(n * 1000) / 1000;

export function forecastUrl(lat: number, lon: number): string {
  const p = new URLSearchParams({
    latitude: String(roundCoord(lat)),
    longitude: String(roundCoord(lon)),
    current: CURRENT_VARS.join(','),
    hourly: HOURLY_VARS.join(','),
    daily: DAILY_VARS.join(','),
    timezone: 'auto',
    timeformat: 'unixtime',
    forecast_days: String(FORECAST_DAYS),
    forecast_hours: String(FORECAST_HOURS),
  });
  return `${FORECAST_URL}?${p}`;
}

export function airQualityUrl(lat: number, lon: number): string {
  const p = new URLSearchParams({
    latitude: String(roundCoord(lat)),
    longitude: String(roundCoord(lon)),
    current: 'us_aqi,european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide',
    timezone: 'auto',
    timeformat: 'unixtime',
  });
  return `${AIR_QUALITY_URL}?${p}`;
}

type Num = number | null | undefined;
type Series = Record<string, Num[] | undefined> & { time?: number[] };

interface RawForecast {
  latitude: number;
  longitude: number;
  timezone: string;
  timezone_abbreviation: string;
  utc_offset_seconds: number;
  current?: Record<string, Num>;
  hourly?: Series;
  daily?: Series;
}

const num = (v: Num, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const opt = (v: Num): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const at = (s: Series, key: string, i: number): Num => s[key]?.[i];

export function parseForecast(raw: RawForecast): Forecast {
  const c = raw.current;
  const h = raw.hourly;
  const d = raw.daily;
  if (!c || !h?.time || !d?.time || typeof raw.timezone !== 'string') {
    throw new HttpError('parse', 'Forecast response is missing required sections.');
  }

  const current: CurrentConditions = {
    time: num(c.time),
    temperature: num(c.temperature_2m),
    apparentTemperature: num(c.apparent_temperature, num(c.temperature_2m)),
    humidity: num(c.relative_humidity_2m),
    dewPoint: opt(c.dew_point_2m),
    isDay: c.is_day === 1,
    precipitation: num(c.precipitation),
    weatherCode: num(c.weather_code),
    cloudCover: num(c.cloud_cover),
    pressure: num(c.pressure_msl),
    windSpeed: num(c.wind_speed_10m),
    windDirection: num(c.wind_direction_10m),
    windGusts: opt(c.wind_gusts_10m),
    visibility: opt(c.visibility),
    uvIndex: opt(c.uv_index),
  };

  const hourly: HourlyPoint[] = h.time.map((time, i) => ({
    time,
    temperature: num(at(h, 'temperature_2m', i)),
    apparentTemperature: num(at(h, 'apparent_temperature', i)),
    precipitationProbability: opt(at(h, 'precipitation_probability', i)),
    precipitation: num(at(h, 'precipitation', i)),
    weatherCode: num(at(h, 'weather_code', i)),
    isDay: at(h, 'is_day', i) === 1,
    windSpeed: num(at(h, 'wind_speed_10m', i)),
    uvIndex: opt(at(h, 'uv_index', i)),
  }));

  const daily: DailyPoint[] = d.time.map((time, i) => ({
    time,
    weatherCode: num(at(d, 'weather_code', i)),
    temperatureMax: num(at(d, 'temperature_2m_max', i)),
    temperatureMin: num(at(d, 'temperature_2m_min', i)),
    sunrise: opt(at(d, 'sunrise', i)),
    sunset: opt(at(d, 'sunset', i)),
    daylightDuration: opt(at(d, 'daylight_duration', i)),
    precipitationSum: num(at(d, 'precipitation_sum', i)),
    precipitationProbabilityMax: opt(at(d, 'precipitation_probability_max', i)),
    uvIndexMax: opt(at(d, 'uv_index_max', i)),
    windSpeedMax: num(at(d, 'wind_speed_10m_max', i)),
    windGustsMax: opt(at(d, 'wind_gusts_10m_max', i)),
    windDirectionDominant: opt(at(d, 'wind_direction_10m_dominant', i)),
  }));

  return {
    latitude: raw.latitude,
    longitude: raw.longitude,
    timezone: raw.timezone,
    timezoneAbbreviation: raw.timezone_abbreviation,
    utcOffsetSeconds: raw.utc_offset_seconds,
    current,
    hourly,
    daily,
  };
}

export async function getForecast(lat: number, lon: number, signal?: AbortSignal): Promise<Forecast> {
  const raw = await fetchJson<RawForecast>(forecastUrl(lat, lon), { signal });
  return parseForecast(raw);
}

interface RawAirQuality {
  current?: Record<string, Num>;
}

export function parseAirQuality(raw: RawAirQuality): AirQuality | null {
  const c = raw.current;
  if (!c) return null;
  const aq: AirQuality = {
    time: num(c.time),
    usAqi: opt(c.us_aqi),
    europeanAqi: opt(c.european_aqi),
    pm25: opt(c.pm2_5),
    pm10: opt(c.pm10),
    ozone: opt(c.ozone),
    nitrogenDioxide: opt(c.nitrogen_dioxide),
  };
  return aq.usAqi == null && aq.europeanAqi == null ? null : aq;
}

export async function getAirQuality(lat: number, lon: number, signal?: AbortSignal): Promise<AirQuality | null> {
  const raw = await fetchJson<RawAirQuality>(airQualityUrl(lat, lon), { signal });
  return parseAirQuality(raw);
}
