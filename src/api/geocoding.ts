import type { Place } from '../types';
import { fetchJson } from './http';
import { roundCoord } from './openMeteo';

/** Open-Meteo geocoding (GeoNames data, CC BY 4.0). */
export const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';

/**
 * BigDataCloud's free client-side reverse geocoder. Its terms allow it only for
 * the device's own coordinates from the browser Geolocation API, which is the
 * only way this app calls it.
 */
export const REVERSE_URL = 'https://api.bigdatacloud.net/data/reverse-geocode-client';

interface RawGeoResult {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  country_code?: string;
  admin1?: string;
  admin2?: string;
  timezone?: string;
  population?: number;
}

export function placeId(lat: number, lon: number): string {
  return `${roundCoord(lat).toFixed(3)},${roundCoord(lon).toFixed(3)}`;
}

export function toPlace(r: RawGeoResult): Place {
  const detail = [r.admin1 && r.admin1 !== r.name ? r.admin1 : null, r.country].filter(Boolean).join(', ');
  return {
    id: placeId(r.latitude, r.longitude),
    name: r.name,
    detail,
    latitude: r.latitude,
    longitude: r.longitude,
    countryCode: r.country_code?.toUpperCase(),
    timezone: r.timezone,
  };
}

const searchCache = new Map<string, Place[]>();

export async function searchPlaces(query: string, signal?: AbortSignal, language = 'en'): Promise<Place[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const key = `${language}:${q.toLowerCase()}`;
  const cached = searchCache.get(key);
  if (cached) return cached;

  const p = new URLSearchParams({ name: q, count: '8', language, format: 'json' });
  const raw = await fetchJson<{ results?: RawGeoResult[] }>(`${GEOCODING_URL}?${p}`, { signal, retries: 0 });
  const places = (raw.results ?? []).map(toPlace);
  // De-duplicate entries that resolve to the same rounded coordinates.
  const seen = new Set<string>();
  const unique = places.filter((pl) => (seen.has(pl.id) ? false : (seen.add(pl.id), true)));
  if (searchCache.size > 100) searchCache.clear();
  searchCache.set(key, unique);
  return unique;
}

interface RawReverse {
  city?: string;
  locality?: string;
  principalSubdivision?: string;
  countryName?: string;
  countryCode?: string;
}

/** Name for the device's current coordinates. Never throws: falls back to a generic label. */
export async function reverseGeocodeDevice(lat: number, lon: number, language = 'en'): Promise<Place> {
  const base: Place = {
    id: placeId(lat, lon),
    name: 'Current location',
    detail: `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
    latitude: lat,
    longitude: lon,
  };
  try {
    const p = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lon),
      localityLanguage: language,
    });
    const raw = await fetchJson<RawReverse>(`${REVERSE_URL}?${p}`, { retries: 0, timeoutMs: 5000 });
    const name = raw.city || raw.locality;
    if (!name) return base;
    return {
      ...base,
      name,
      detail: [raw.principalSubdivision !== name ? raw.principalSubdivision : null, raw.countryName]
        .filter(Boolean)
        .join(', '),
      countryCode: raw.countryCode?.toUpperCase(),
    };
  } catch {
    return base;
  }
}
