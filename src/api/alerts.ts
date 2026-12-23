import type { AlertSeverity, Place, WeatherAlert } from '../types';
import { HttpError, fetchJson } from './http';

/**
 * US National Weather Service active alerts (public domain). Only US points are
 * supported (the API answers 400 "out of bounds" elsewhere), so we skip the
 * request for places we know are outside the US.
 */
export const NWS_ALERTS_URL = 'https://api.weather.gov/alerts/active';

const US_CODES = new Set(['US', 'PR', 'GU', 'VI', 'AS', 'MP', 'UM']);

/** Rough bounding boxes for US states & territories, used when the country is unknown. */
const US_BOXES: Array<[number, number, number, number]> = [
  [24.4, -125.0, 49.5, -66.9], // contiguous US
  [51.0, -180.0, 71.6, -129.9], // Alaska
  [51.0, 172.0, 53.1, 180.0], // Aleutians west of the antimeridian
  [18.8, -160.3, 22.3, -154.7], // Hawaii
  [17.8, -67.3, 18.6, -64.5], // Puerto Rico & USVI
  [13.2, 144.6, 20.6, 146.1], // Guam & N. Mariana Is.
  [-14.6, -171.1, -14.1, -168.1], // American Samoa
];

export function isAlertRegion(place: Pick<Place, 'countryCode' | 'latitude' | 'longitude'>): boolean {
  if (place.countryCode) return US_CODES.has(place.countryCode);
  return US_BOXES.some(
    ([s, w, n, e]) => place.latitude >= s && place.latitude <= n && place.longitude >= w && place.longitude <= e,
  );
}

interface RawAlertFeature {
  id: string;
  properties: {
    id?: string;
    event?: string;
    headline?: string | null;
    severity?: string;
    urgency?: string;
    description?: string | null;
    instruction?: string | null;
    senderName?: string;
    areaDesc?: string;
    onset?: string | null;
    effective?: string | null;
    ends?: string | null;
    expires?: string | null;
    status?: string;
    messageType?: string;
  };
}

const SEVERITIES: AlertSeverity[] = ['Extreme', 'Severe', 'Moderate', 'Minor', 'Unknown'];
const toSeverity = (s?: string): AlertSeverity =>
  SEVERITIES.includes(s as AlertSeverity) ? (s as AlertSeverity) : 'Unknown';
const toEpoch = (s?: string | null): number | null => {
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : Math.round(t / 1000);
};

export function parseAlerts(features: RawAlertFeature[]): WeatherAlert[] {
  return features
    .filter((f) => f.properties.status !== 'Test' && f.properties.messageType !== 'Cancel')
    .map((f) => {
      const p = f.properties;
      return {
        id: p.id ?? f.id,
        event: p.event ?? 'Weather alert',
        headline: p.headline ?? p.event ?? '',
        severity: toSeverity(p.severity),
        urgency: p.urgency ?? 'Unknown',
        description: (p.description ?? '').trim(),
        instruction: (p.instruction ?? '').trim(),
        sender: p.senderName ?? 'National Weather Service',
        areaDesc: p.areaDesc ?? '',
        onset: toEpoch(p.onset ?? p.effective),
        ends: toEpoch(p.ends ?? p.expires),
        url: f.id,
      };
    })
    .sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));
}

/** Returns null when alerts are not available for this place (non-US or service failure). */
export async function getAlerts(place: Place, signal?: AbortSignal): Promise<WeatherAlert[] | null> {
  if (!isAlertRegion(place)) return null;
  const point = `${place.latitude.toFixed(4)},${place.longitude.toFixed(4)}`;
  try {
    const raw = await fetchJson<{ features?: RawAlertFeature[] }>(
      `${NWS_ALERTS_URL}?point=${point}`,
      { signal, headers: { Accept: 'application/geo+json' }, timeoutMs: 8000 },
    );
    return parseAlerts(raw.features ?? []);
  } catch (err) {
    if (err instanceof HttpError && err.kind === 'aborted') throw err;
    return null; // Alerts are supplementary: never block the forecast on them.
  }
}
