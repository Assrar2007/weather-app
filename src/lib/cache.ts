import { keysWithPrefix, readJson, removeKey, writeJson } from './storage';

/**
 * Persistent stale-while-revalidate cache for weather bundles.
 *
 * - `fresh` entries are served without a network request.
 * - `stale` entries are shown immediately while a refresh runs.
 * - Entries older than `maxAge` are still kept as an offline fallback but
 *   flagged so the UI can say how old they are.
 */
export const FRESH_MS = 10 * 60 * 1000; // Open-Meteo models update at most every 15 min
export const STALE_MS = 60 * 60 * 1000; // beyond this, flag data as outdated
const MAX_ENTRIES = 12;
const KEY = 'cache:';

export interface CacheEntry<T> {
  savedAt: number;
  value: T;
}

export type Freshness = 'fresh' | 'stale' | 'outdated';

export function freshness(savedAt: number, now = Date.now()): Freshness {
  const age = now - savedAt;
  if (age < FRESH_MS) return 'fresh';
  if (age < STALE_MS) return 'stale';
  return 'outdated';
}

const memory = new Map<string, CacheEntry<unknown>>();

const isEntry = (v: unknown): v is CacheEntry<unknown> =>
  typeof v === 'object' && v !== null && typeof (v as CacheEntry<unknown>).savedAt === 'number' && 'value' in v;

export function getCached<T>(id: string): CacheEntry<T> | null {
  const mem = memory.get(id);
  if (mem) return mem as CacheEntry<T>;
  const stored = readJson<CacheEntry<unknown> | null>(KEY + id, null, (v): v is CacheEntry<unknown> => isEntry(v));
  if (stored) memory.set(id, stored);
  return stored as CacheEntry<T> | null;
}

export function setCached<T>(id: string, value: T, savedAt = Date.now()): void {
  const entry: CacheEntry<T> = { savedAt, value };
  memory.set(id, entry);
  if (!writeJson(KEY + id, entry)) {
    // Probably quota: evict everything else and try once more.
    prune(0, id);
    writeJson(KEY + id, entry);
  }
  prune(MAX_ENTRIES);
}

/** Keep the `keep` most recent persisted entries. */
export function prune(keep: number, except?: string): void {
  const entries = keysWithPrefix(KEY)
    .filter((k) => k !== KEY + except)
    .map((k) => ({ k, savedAt: readJson<CacheEntry<unknown> | null>(k, null)?.savedAt ?? 0 }))
    .sort((a, b) => b.savedAt - a.savedAt);
  for (const { k } of entries.slice(keep)) {
    removeKey(k);
    memory.delete(k.slice(KEY.length));
  }
}

export function clearMemoryCache(): void {
  memory.clear();
}
