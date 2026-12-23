import { afterEach, describe, expect, it, vi } from 'vitest';
import { describeError, fetchJson, HttpError } from '../src/api/http';
import { forecastUrl, parseAirQuality, parseForecast, roundCoord } from '../src/api/openMeteo';
import { searchPlaces, toPlace } from '../src/api/geocoding';
import { getAlerts, isAlertRegion, parseAlerts } from '../src/api/alerts';
import { LONDON, jsonResponse, rawForecast } from './fixtures';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('fetchJson', () => {
  it('returns parsed JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ok: 1 })));
    await expect(fetchJson('https://x.test/a')).resolves.toEqual({ ok: 1 });
  });

  it('retries once on a 5xx then succeeds', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('oops', { status: 503 }))
      .mockResolvedValueOnce(jsonResponse({ ok: 2 }));
    vi.stubGlobal('fetch', fetch);
    await expect(fetchJson('https://x.test/b')).resolves.toEqual({ ok: 2 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('does not retry 4xx and surfaces the provider reason', async () => {
    const fetch = vi.fn().mockResolvedValue(jsonResponse({ error: true, reason: 'Latitude must be in range' }, { status: 400 }));
    vi.stubGlobal('fetch', fetch);
    const err = await fetchJson('https://x.test/c').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(HttpError);
    expect((err as HttpError).kind).toBe('client');
    expect((err as HttpError).message).toContain('Latitude must be in range');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('maps 429 to a rate-limit error with Retry-After', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 429, headers: { 'Retry-After': '120' } })));
    const err = (await fetchJson('https://x.test/d').catch((e: unknown) => e)) as HttpError;
    expect(err.kind).toBe('rate-limit');
    expect(err.retryAfter).toBe(120);
    expect(describeError(err)).toMatch(/about 2 min/);
  });

  it('shares identical in-flight requests', async () => {
    const fetch = vi.fn().mockImplementation(async () => jsonResponse({ n: 1 }));
    vi.stubGlobal('fetch', fetch);
    const [a, b] = await Promise.all([fetchJson('https://x.test/e'), fetchJson('https://x.test/e')]);
    expect(a).toEqual(b);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('reports aborted requests as aborted, not as failures', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((_url: string, init: RequestInit) =>
        new Promise((_res, rej) => init.signal?.addEventListener('abort', () => rej(new DOMException('a', 'AbortError')))),
      ),
    );
    const c = new AbortController();
    const p = fetchJson('https://x.test/f', { signal: c.signal });
    c.abort();
    await expect(p).rejects.toMatchObject({ kind: 'aborted' });
  });
});

describe('Open-Meteo', () => {
  it('builds a metric, unixtime, auto-timezone URL with rounded coordinates', () => {
    const url = new URL(forecastUrl(51.507351, -0.127758));
    expect(url.searchParams.get('latitude')).toBe('51.507');
    expect(url.searchParams.get('longitude')).toBe('-0.128');
    expect(url.searchParams.get('timezone')).toBe('auto');
    expect(url.searchParams.get('timeformat')).toBe('unixtime');
    expect(url.searchParams.get('temperature_unit')).toBeNull(); // conversions happen client-side
    expect(url.searchParams.get('current')).toContain('apparent_temperature');
    expect(url.searchParams.get('daily')).toContain('sunrise');
    expect(roundCoord(-0.0004)).toBe(-0);
  });

  it('parses a forecast and tolerates nulls', () => {
    const f = parseForecast(rawForecast());
    expect(f.timezone).toBe('Europe/London');
    expect(f.current.isDay).toBe(true);
    expect(f.current.uvIndex).toBeNull();
    expect(f.hourly).toHaveLength(2);
    expect(f.hourly[1]).toMatchObject({ precipitationProbability: null, isDay: false, weatherCode: 61 });
    expect(f.daily[0]).toMatchObject({ temperatureMax: 14, precipitationProbabilityMax: 70 });
  });

  it('rejects responses missing required sections', () => {
    const raw = rawForecast() as Record<string, unknown>;
    delete raw.hourly;
    expect(() => parseForecast(raw as never)).toThrow(HttpError);
  });

  it('returns null air quality when no index is available', () => {
    expect(parseAirQuality({})).toBeNull();
    expect(parseAirQuality({ current: { time: 1, us_aqi: null, european_aqi: null } })).toBeNull();
    expect(parseAirQuality({ current: { time: 1, us_aqi: 55 } })?.usAqi).toBe(55);
  });
});

describe('geocoding', () => {
  it('formats region detail without repeating the name', () => {
    const p = toPlace({ id: 1, name: 'Paris', latitude: 48.85, longitude: 2.35, admin1: 'Île-de-France', country: 'France', country_code: 'fr' });
    expect(p.detail).toBe('Île-de-France, France');
    expect(p.countryCode).toBe('FR');
    const sg = toPlace({ id: 2, name: 'Singapore', latitude: 1.29, longitude: 103.85, admin1: 'Singapore', country: 'Singapore' });
    expect(sg.detail).toBe('Singapore');
  });

  it('caches searches and skips very short queries', async () => {
    const fetch = vi.fn().mockResolvedValue(
      jsonResponse({ results: [{ id: 1, name: 'Oslo', latitude: 59.91, longitude: 10.75, country: 'Norway' }] }),
    );
    vi.stubGlobal('fetch', fetch);
    expect(await searchPlaces('o')).toEqual([]);
    const a = await searchPlaces('Oslo');
    const b = await searchPlaces('oslo ');
    expect(a[0]?.name).toBe('Oslo');
    expect(b).toBe(a);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('returns an empty list when the provider has no results', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ generationtime_ms: 0.1 })));
    expect(await searchPlaces('zzzzqqq')).toEqual([]);
  });
});

describe('NWS alerts', () => {
  it('detects US regions by country code or coordinates', () => {
    expect(isAlertRegion({ countryCode: 'US', latitude: 0, longitude: 0 })).toBe(true);
    expect(isAlertRegion({ countryCode: 'GB', latitude: 40, longitude: -74 })).toBe(false);
    expect(isAlertRegion({ latitude: 40.7, longitude: -74 })).toBe(true); // NYC
    expect(isAlertRegion({ latitude: 21.3, longitude: -157.8 })).toBe(true); // Honolulu
    expect(isAlertRegion({ latitude: 51.5, longitude: -0.12 })).toBe(false); // London
  });

  it('drops test/cancel messages and sorts by severity', () => {
    const f = (id: string, severity: string, extra = {}) => ({
      id,
      properties: { event: id, severity, status: 'Actual', messageType: 'Alert', ends: '2026-12-24T17:00:00-05:00', ...extra },
    });
    const out = parseAlerts([f('a', 'Minor'), f('b', 'Extreme'), f('c', 'Severe', { status: 'Test' }), f('d', 'Bogus')]);
    expect(out.map((a) => a.id)).toEqual(['b', 'a', 'd']);
    expect(out[2]?.severity).toBe('Unknown');
    expect(out[0]?.ends).toBe(Date.parse('2026-12-24T22:00:00Z') / 1000);
  });

  it('never calls the API outside the US and swallows failures', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('', { status: 500 }));
    vi.stubGlobal('fetch', fetch);
    expect(await getAlerts(LONDON)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    vi.useFakeTimers();
    const p = getAlerts({ ...LONDON, countryCode: 'US', latitude: 40.7, longitude: -74 });
    await vi.runAllTimersAsync();
    expect(await p).toBeNull();
  });
});
