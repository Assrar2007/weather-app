import type { Place, WeatherBundle } from '../types';
import { getAlerts } from '../api/alerts';
import { HttpError } from '../api/http';
import { getAirQuality, getForecast } from '../api/openMeteo';
import { freshness, getCached, setCached } from '../lib/cache';
import type { Freshness } from '../lib/cache';

export interface LoadResult {
  bundle: WeatherBundle;
  savedAt: number;
  freshness: Freshness;
  /** True when this is cached data shown while a refresh runs or after it failed. */
  fromCache: boolean;
}

export async function fetchBundle(place: Place, signal?: AbortSignal): Promise<WeatherBundle> {
  // Forecast is required; air quality and alerts are best-effort and run in parallel.
  const [forecast, airQuality, alerts] = await Promise.all([
    getForecast(place.latitude, place.longitude, signal),
    getAirQuality(place.latitude, place.longitude, signal).catch((err: unknown) => {
      if (err instanceof HttpError && err.kind === 'aborted') throw err;
      return null;
    }),
    getAlerts(place, signal),
  ]);
  return {
    place: { ...place, timezone: forecast.timezone },
    forecast,
    airQuality,
    alerts,
    fetchedAt: Date.now(),
  };
}

export interface LoaderCallbacks {
  /** Called with cached data (if any) and again with fresh data. */
  onData(result: LoadResult): void;
  onLoading(loading: boolean): void;
  onError(err: unknown, hadCache: boolean): void;
}

/**
 * Loads weather for one place at a time. Starting a new load cancels the
 * previous one so a slow response can never overwrite a newer selection.
 */
export class WeatherLoader {
  private controller: AbortController | null = null;
  private cb: LoaderCallbacks;

  constructor(cb: LoaderCallbacks) {
    this.cb = cb;
  }

  cancel(): void {
    this.controller?.abort();
    this.controller = null;
  }

  async load(place: Place, { force = false } = {}): Promise<void> {
    this.cancel();
    const controller = new AbortController();
    this.controller = controller;

    const cached = getCached<WeatherBundle>(place.id);
    if (cached) {
      const f = freshness(cached.savedAt);
      this.cb.onData({ bundle: cached.value, savedAt: cached.savedAt, freshness: f, fromCache: f !== 'fresh' });
      if (f === 'fresh' && !force) {
        this.cb.onLoading(false);
        return;
      }
    }

    this.cb.onLoading(true);
    try {
      const bundle = await fetchBundle(place, controller.signal);
      if (controller.signal.aborted) return;
      setCached(place.id, bundle, bundle.fetchedAt);
      this.cb.onData({ bundle, savedAt: bundle.fetchedAt, freshness: 'fresh', fromCache: false });
    } catch (err) {
      if (controller.signal.aborted || (err instanceof HttpError && err.kind === 'aborted')) return;
      this.cb.onError(err, cached != null);
    } finally {
      if (this.controller === controller) {
        this.cb.onLoading(false);
        this.controller = null;
      }
    }
  }
}
