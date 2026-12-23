import type { ClockPref } from '../types';

/**
 * All forecast timestamps are unix seconds and are always formatted in the
 * *location's* IANA time zone, never the browser's — a Tokyo forecast viewed
 * from London shows Tokyo times.
 */

const fmtCache = new Map<string, Intl.DateTimeFormat>();

function fmt(locale: string | undefined, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale ?? ''}|${JSON.stringify(options)}`;
  let f = fmtCache.get(key);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat(locale, options);
    } catch {
      // Unknown time zone in an old browser: fall back to UTC rather than crash.
      f = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    }
    fmtCache.set(key, f);
  }
  return f;
}

const hour12 = (clock: ClockPref): boolean | undefined => (clock === 'auto' ? undefined : clock === '12');

export interface TimeCtx {
  timeZone: string;
  clock: ClockPref;
  locale?: string;
}

export function formatTime(unix: number, ctx: TimeCtx): string {
  return fmt(ctx.locale, {
    timeZone: ctx.timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: hour12(ctx.clock),
  }).format(unix * 1000);
}

/** Compact hour label for charts: "3 PM" / "15". */
export function formatHour(unix: number, ctx: TimeCtx): string {
  return fmt(ctx.locale, { timeZone: ctx.timeZone, hour: 'numeric', hour12: hour12(ctx.clock) }).format(unix * 1000);
}

export function formatWeekday(unix: number, ctx: TimeCtx, style: 'short' | 'long' = 'short'): string {
  return fmt(ctx.locale, { timeZone: ctx.timeZone, weekday: style }).format(unix * 1000);
}

export function formatDate(unix: number, ctx: TimeCtx): string {
  return fmt(ctx.locale, { timeZone: ctx.timeZone, weekday: 'long', month: 'long', day: 'numeric' }).format(
    unix * 1000,
  );
}

export function formatShortDate(unix: number, ctx: TimeCtx): string {
  return fmt(ctx.locale, { timeZone: ctx.timeZone, month: 'short', day: 'numeric' }).format(unix * 1000);
}

/** "YYYY-MM-DD" of the instant in the given zone — used to compare calendar days. */
export function dayKey(unix: number, timeZone: string): string {
  return fmt('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(unix * 1000);
}

/** "Today", "Tomorrow", or weekday name for a daily entry. */
export function relativeDayLabel(dayUnix: number, nowUnix: number, ctx: TimeCtx): string {
  const d = dayKey(dayUnix, ctx.timeZone);
  if (d === dayKey(nowUnix, ctx.timeZone)) return 'Today';
  if (d === dayKey(nowUnix + 86_400, ctx.timeZone)) return 'Tomorrow';
  return formatWeekday(dayUnix, ctx, 'long');
}

/** "just now", "5 min ago", "2 h ago", "3 days ago". */
export function timeAgo(ms: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

/** Duration in seconds → "10 h 32 min". */
export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

/** Local UTC offset label for the location vs the viewer, e.g. "5 h ahead of you". */
export function offsetFromViewer(locationOffsetSeconds: number, now = new Date()): string | null {
  const viewer = -now.getTimezoneOffset() * 60;
  const diff = locationOffsetSeconds - viewer;
  if (diff === 0) return null;
  const hours = Math.abs(diff) / 3600;
  const label = Number.isInteger(hours) ? `${hours} h` : `${Math.floor(hours)} h ${Math.round((hours % 1) * 60)} min`;
  return `${label} ${diff > 0 ? 'ahead of' : 'behind'} you`;
}
