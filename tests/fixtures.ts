import type { Forecast, HourlyPoint, Place, WeatherBundle } from '../src/types';

export const T0 = 1_766_484_000; // 2025-12-23T10:00:00Z, on the hour

export function hour(i: number, over: Partial<HourlyPoint> = {}): HourlyPoint {
  return {
    time: T0 + i * 3600,
    temperature: 10 + i * 0.5,
    apparentTemperature: 9 + i * 0.5,
    precipitationProbability: 0,
    precipitation: 0,
    weatherCode: 1,
    isDay: true,
    windSpeed: 10,
    uvIndex: 1,
    ...over,
  };
}

export function makeForecast(over: Partial<Forecast> = {}, hours?: HourlyPoint[]): Forecast {
  return {
    latitude: 51.5,
    longitude: -0.12,
    timezone: 'Europe/London',
    timezoneAbbreviation: 'GMT',
    utcOffsetSeconds: 0,
    current: {
      time: T0 + 900,
      temperature: 11.4,
      apparentTemperature: 8.2,
      humidity: 80,
      dewPoint: 8,
      isDay: true,
      precipitation: 0,
      weatherCode: 2,
      cloudCover: 50,
      pressure: 1012,
      windSpeed: 20,
      windDirection: 225,
      windGusts: 40,
      visibility: 20000,
      uvIndex: 1.4,
    },
    hourly: hours ?? Array.from({ length: 48 }, (_, i) => hour(i)),
    daily: Array.from({ length: 10 }, (_, i) => ({
      time: T0 - 10 * 3600 + i * 86400,
      weatherCode: i % 2 ? 61 : 2,
      temperatureMax: 14 + i,
      temperatureMin: 6 + i,
      sunrise: T0 - 10 * 3600 + i * 86400 + 8 * 3600,
      sunset: T0 - 10 * 3600 + i * 86400 + 16 * 3600,
      daylightDuration: 8 * 3600,
      precipitationSum: i % 2 ? 3.2 : 0,
      precipitationProbabilityMax: i % 2 ? 70 : 5,
      uvIndexMax: 2,
      windSpeedMax: 25,
      windGustsMax: 50,
      windDirectionDominant: 200,
    })),
    ...over,
  };
}

export const LONDON: Place = {
  id: '51.500,-0.120',
  name: 'London',
  detail: 'England, United Kingdom',
  latitude: 51.5,
  longitude: -0.12,
  countryCode: 'GB',
};

export function makeBundle(over: Partial<WeatherBundle> = {}): WeatherBundle {
  return {
    place: LONDON,
    forecast: makeForecast(),
    airQuality: { time: T0, usAqi: 42, europeanAqi: 30, pm25: 7, pm10: 12, ozone: 50, nitrogenDioxide: 20 },
    alerts: null,
    fetchedAt: Date.now(),
    ...over,
  };
}

/** Raw Open-Meteo JSON in the shape the API returns with timeformat=unixtime. */
export function rawForecast() {
  return {
    latitude: 51.5,
    longitude: -0.12,
    timezone: 'Europe/London',
    timezone_abbreviation: 'GMT',
    utc_offset_seconds: 0,
    current: {
      time: T0,
      temperature_2m: 11.4,
      apparent_temperature: 8.2,
      relative_humidity_2m: 80,
      dew_point_2m: 8,
      is_day: 1,
      precipitation: 0,
      weather_code: 3,
      cloud_cover: 97,
      pressure_msl: 1012.3,
      wind_speed_10m: 20,
      wind_direction_10m: 225,
      wind_gusts_10m: 40,
      visibility: 24000,
      uv_index: null,
    },
    hourly: {
      time: [T0, T0 + 3600],
      temperature_2m: [11, 12],
      apparent_temperature: [9, 10],
      precipitation_probability: [10, null],
      precipitation: [0, 0.4],
      weather_code: [3, 61],
      is_day: [1, 0],
      wind_speed_10m: [20, 22],
      uv_index: [1, 0],
    },
    daily: {
      time: [T0 - 36000],
      weather_code: [61],
      temperature_2m_max: [14],
      temperature_2m_min: [6],
      sunrise: [T0 - 7200],
      sunset: [T0 + 21600],
      daylight_duration: [28800],
      precipitation_sum: [3.2],
      precipitation_probability_max: [70],
      uv_index_max: [2],
      wind_speed_10m_max: [25],
      wind_gusts_10m_max: [50],
      wind_direction_10m_dominant: [200],
    },
  };
}

export function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
}
