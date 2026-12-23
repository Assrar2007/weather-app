import type { Settings } from '../types';
import { readJson, writeJson } from '../lib/storage';
import { defaultSettingsForLocale } from '../lib/units';

const KEY = 'settings';

const isSettings = (v: unknown): v is Settings => {
  if (typeof v !== 'object' || v === null) return false;
  const s = v as Settings;
  return (
    ['c', 'f'].includes(s.temperature) &&
    ['kmh', 'mph', 'ms', 'kn'].includes(s.wind) &&
    ['mm', 'in'].includes(s.precipitation) &&
    ['auto', '12', '24'].includes(s.clock)
  );
};

export function loadSettings(locale = typeof navigator !== 'undefined' ? navigator.language : 'en-US'): Settings {
  return readJson<Settings>(KEY, defaultSettingsForLocale(locale), isSettings);
}

export function saveSettings(s: Settings): void {
  writeJson(KEY, s);
}
