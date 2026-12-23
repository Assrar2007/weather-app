import type { Forecast, HourlyPoint } from '../types';
import type { TimeCtx } from './time';
import { formatHour } from './time';
import { isPrecipCode, isSnowCode } from './weatherCodes';

const LIKELY = 50;
const WINDOW = 12;

const wet = (h: HourlyPoint) =>
  (h.precipitationProbability ?? 0) >= LIKELY || h.precipitation >= 0.2 || (isPrecipCode(h.weatherCode) && h.precipitation > 0);

const kind = (h: HourlyPoint | undefined) => (h && isSnowCode(h.weatherCode) ? 'Snow' : 'Rain');

/** Upcoming hourly points starting with the hour containing `now`. */
export function upcomingHours(forecast: Forecast, now: number, count = 24): HourlyPoint[] {
  const start = forecast.hourly.findIndex((h) => h.time + 3600 > now);
  return start < 0 ? [] : forecast.hourly.slice(start, start + count);
}

/** One-sentence precipitation outlook for the next 12 hours. */
export function precipitationOutlook(forecast: Forecast, ctx: TimeCtx, now = forecast.current.time): string {
  const hours = upcomingHours(forecast, now, WINDOW);
  if (hours.length === 0) return '';
  const c = forecast.current;
  const nowWet = c.precipitation > 0 || isPrecipCode(c.weatherCode);

  if (nowWet) {
    const dryIdx = hours.findIndex((h, i) => i > 0 && !wet(h));
    const what = isSnowCode(c.weatherCode) ? 'Snow' : 'Rain';
    if (dryIdx < 0) return `${what} continuing for the next ${WINDOW} hours.`;
    return `${what} should ease around ${formatHour(hours[dryIdx]!.time, ctx)}.`;
  }

  const wetIdx = hours.findIndex(wet);
  if (wetIdx < 0) return `No precipitation expected in the next ${WINDOW} hours.`;
  const h = hours[wetIdx]!;
  const chance = h.precipitationProbability != null ? ` (${h.precipitationProbability}% chance)` : '';
  if (wetIdx === 0) return `${kind(h)} likely within the hour${chance}.`;
  return `${kind(h)} likely around ${formatHour(h.time, ctx)}${chance}.`;
}
