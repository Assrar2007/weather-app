import type { Settings, WeatherBundle } from '../types';
import type { TimeCtx } from '../lib/time';

export interface RenderCtx {
  bundle: WeatherBundle;
  settings: Settings;
  time: TimeCtx;
  /** Unix seconds "now" (wall clock), for relative labels. */
  now: number;
}

export function makeCtx(bundle: WeatherBundle, settings: Settings, nowMs = Date.now()): RenderCtx {
  return {
    bundle,
    settings,
    time: { timeZone: bundle.forecast.timezone, clock: settings.clock },
    now: Math.floor(nowMs / 1000),
  };
}
