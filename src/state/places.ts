import type { Place } from '../types';
import { readJson, writeJson } from '../lib/storage';

const SAVED = 'places:saved';
const RECENT = 'places:recent';
const LAST = 'places:last';
export const MAX_SAVED = 12;
export const MAX_RECENT = 6;

const isPlace = (v: unknown): v is Place => {
  if (typeof v !== 'object' || v === null) return false;
  const p = v as Place;
  return (
    typeof p.id === 'string' &&
    typeof p.name === 'string' &&
    typeof p.latitude === 'number' &&
    typeof p.longitude === 'number' &&
    Math.abs(p.latitude) <= 90 &&
    Math.abs(p.longitude) <= 180
  );
};
const isPlaceList = (v: unknown): v is Place[] => Array.isArray(v) && v.every(isPlace);

/** Strip to the persisted shape (no surprises from extra fields). */
const clean = (p: Place): Place => ({
  id: p.id,
  name: p.name,
  detail: p.detail ?? '',
  latitude: p.latitude,
  longitude: p.longitude,
  ...(p.countryCode ? { countryCode: p.countryCode } : {}),
  ...(p.timezone ? { timezone: p.timezone } : {}),
});

export class PlacesStore {
  saved: Place[];
  recent: Place[];
  private listeners = new Set<() => void>();

  constructor() {
    this.saved = readJson(SAVED, [], isPlaceList);
    this.recent = readJson(RECENT, [], isPlaceList);
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    writeJson(SAVED, this.saved);
    writeJson(RECENT, this.recent);
    this.listeners.forEach((fn) => fn());
  }

  isSaved(id: string): boolean {
    return this.saved.some((p) => p.id === id);
  }

  /** Returns false if the saved list is full. */
  save(place: Place): boolean {
    if (this.isSaved(place.id)) return true;
    if (this.saved.length >= MAX_SAVED) return false;
    this.saved = [...this.saved, clean(place)];
    this.emit();
    return true;
  }

  unsave(id: string): void {
    this.saved = this.saved.filter((p) => p.id !== id);
    this.emit();
  }

  move(id: string, delta: -1 | 1): void {
    const i = this.saved.findIndex((p) => p.id === id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= this.saved.length) return;
    const next = [...this.saved];
    [next[i], next[j]] = [next[j]!, next[i]!];
    this.saved = next;
    this.emit();
  }

  addRecent(place: Place): void {
    this.recent = [clean(place), ...this.recent.filter((p) => p.id !== place.id)].slice(0, MAX_RECENT);
    writeJson(LAST, clean(place));
    this.emit();
  }

  /** Update stored name/detail if a better label becomes available (e.g. after reverse geocoding). */
  rename(place: Place): void {
    const swap = (list: Place[]) => list.map((p) => (p.id === place.id ? clean(place) : p));
    this.saved = swap(this.saved);
    this.recent = swap(this.recent);
    this.emit();
  }

  clearRecent(): void {
    this.recent = [];
    this.emit();
  }

  last(): Place | null {
    return readJson<Place | null>(LAST, null, (v): v is Place => isPlace(v));
  }
}
