import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearMemoryCache, FRESH_MS, freshness, getCached, setCached, STALE_MS } from '../src/lib/cache';
import { PlacesStore, MAX_RECENT } from '../src/state/places';
import { loadSettings, saveSettings } from '../src/state/settings';
import { WeatherLoader } from '../src/state/weather';
import type { LoadResult } from '../src/state/weather';
import type { Place, WeatherBundle } from '../src/types';
import { LONDON, jsonResponse, makeBundle, rawForecast } from './fixtures';

beforeEach(() => {
  localStorage.clear();
  clearMemoryCache();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const place = (n: number): Place => ({ id: `p${n}`, name: `Place ${n}`, detail: '', latitude: n, longitude: n });

describe('cache', () => {
  it('classifies freshness', () => {
    const now = 10 * STALE_MS;
    expect(freshness(now - 1000, now)).toBe('fresh');
    expect(freshness(now - FRESH_MS - 1, now)).toBe('stale');
    expect(freshness(now - STALE_MS - 1, now)).toBe('outdated');
  });

  it('persists across memory resets (simulated reload) and prunes old entries', () => {
    for (let i = 0; i < 15; i++) setCached(`k${i}`, { i }, 1000 + i);
    clearMemoryCache();
    expect(getCached<{ i: number }>('k14')?.value.i).toBe(14);
    expect(getCached('k0')).toBeNull(); // pruned (max 12)
  });

  it('ignores corrupt storage', () => {
    localStorage.setItem('wx:cache:bad', '{not json');
    expect(getCached('bad')).toBeNull();
  });
});

describe('settings', () => {
  it('falls back to locale defaults and validates stored values', () => {
    expect(loadSettings('en-US').temperature).toBe('f');
    saveSettings({ temperature: 'c', wind: 'kn', precipitation: 'mm', clock: '24' });
    expect(loadSettings('en-US')).toEqual({ temperature: 'c', wind: 'kn', precipitation: 'mm', clock: '24' });
    localStorage.setItem('wx:settings', JSON.stringify({ temperature: 'kelvin' }));
    expect(loadSettings('de-DE').temperature).toBe('c');
  });
});

describe('places', () => {
  it('saves, reorders, removes and persists', () => {
    const s = new PlacesStore();
    const fn = vi.fn();
    s.subscribe(fn);
    s.save(place(1));
    s.save(place(2));
    s.save(place(1)); // no duplicate
    s.move('p2', -1);
    expect(s.saved.map((p) => p.id)).toEqual(['p2', 'p1']);
    s.unsave('p2');
    expect(new PlacesStore().saved.map((p) => p.id)).toEqual(['p1']);
    expect(fn).toHaveBeenCalled();
  });

  it('keeps a bounded, de-duplicated recent list and remembers the last place', () => {
    const s = new PlacesStore();
    for (let i = 0; i < 10; i++) s.addRecent(place(i));
    s.addRecent(place(5));
    expect(s.recent).toHaveLength(MAX_RECENT);
    expect(s.recent[0]?.id).toBe('p5');
    expect(s.recent.filter((p) => p.id === 'p5')).toHaveLength(1);
    expect(s.last()?.id).toBe('p5');
  });

  it('rejects malformed stored places', () => {
    localStorage.setItem('wx:places:saved', JSON.stringify([{ id: 'x', name: 'Bad', latitude: 999, longitude: 0 }]));
    expect(new PlacesStore().saved).toEqual([]);
  });
});

describe('WeatherLoader', () => {
  function setup() {
    const data: LoadResult[] = [];
    const errors: Array<{ err: unknown; hadCache: boolean }> = [];
    const loader = new WeatherLoader({
      onData: (r) => data.push(r),
      onLoading: () => {},
      onError: (err, hadCache) => errors.push({ err, hadCache }),
    });
    return { loader, data, errors };
  }

  const okFetch = () =>
    vi.fn().mockImplementation(async (url: string) =>
      url.includes('air-quality') ? jsonResponse({ current: { time: 1, us_aqi: 20 } }) : jsonResponse(rawForecast()),
    );

  it('serves fresh cache without any network request', async () => {
    const fetch = okFetch();
    vi.stubGlobal('fetch', fetch);
    setCached(LONDON.id, makeBundle());
    const { loader, data } = setup();
    await loader.load(LONDON);
    expect(fetch).not.toHaveBeenCalled();
    expect(data).toHaveLength(1);
    expect(data[0]?.freshness).toBe('fresh');
  });

  it('shows stale cache immediately, then fresh data, and caches it', async () => {
    vi.stubGlobal('fetch', okFetch());
    setCached(LONDON.id, makeBundle(), Date.now() - FRESH_MS - 5000);
    const { loader, data } = setup();
    await loader.load(LONDON);
    expect(data.map((d) => d.fromCache)).toEqual([true, false]);
    expect(data[1]?.bundle.airQuality?.usAqi).toBe(20);
    expect(data[1]?.bundle.alerts).toBeNull(); // London: no alert provider
    expect(getCached<WeatherBundle>(LONDON.id)?.value.forecast.current.weatherCode).toBe(3);
  });

  it('keeps cached data and reports an error when refresh fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ error: true, reason: 'nope' }, { status: 400 })));
    setCached(LONDON.id, makeBundle(), Date.now() - STALE_MS - 1);
    const { loader, data, errors } = setup();
    await loader.load(LONDON);
    expect(data).toHaveLength(1);
    expect(data[0]?.freshness).toBe('outdated');
    expect(errors[0]?.hadCache).toBe(true);
  });

  it('still shows the forecast when air quality fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) =>
        url.includes('air-quality') ? new Response('', { status: 400 }) : jsonResponse(rawForecast()),
      ),
    );
    const { loader, data, errors } = setup();
    await loader.load(LONDON);
    expect(errors).toEqual([]);
    expect(data[0]?.bundle.airQuality).toBeNull();
  });

  it('a newer selection cancels the older one', async () => {
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string, init: RequestInit) => {
        calls++;
        if (url.includes('latitude=1&')) {
          await new Promise((_r, rej) => init.signal?.addEventListener('abort', () => rej(new DOMException('a', 'AbortError'))));
        }
        return url.includes('air-quality') ? jsonResponse({}) : jsonResponse(rawForecast());
      }),
    );
    const { loader, data, errors } = setup();
    const first = loader.load(place(1));
    const second = loader.load(place(2));
    await Promise.all([first, second]);
    expect(calls).toBeGreaterThan(0);
    expect(errors).toEqual([]);
    expect(data).toHaveLength(1);
    expect(data[0]?.bundle.place.id).toBe('p2');
  });
});
