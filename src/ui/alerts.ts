import type { WeatherAlert } from '../types';
import { formatShortDate, formatTime } from '../lib/time';
import type { TimeCtx } from '../lib/time';
import { h } from './dom';
import { uiIcon } from './icons';

function until(a: WeatherAlert, ctx: TimeCtx): string {
  if (!a.ends) return '';
  return `until ${formatShortDate(a.ends, ctx)}, ${formatTime(a.ends, ctx)}`;
}

/**
 * Active alerts (US NWS). Returns null when the region is unsupported so
 * nothing is shown; shows a quiet "no alerts" line for supported regions.
 */
export function renderAlerts(alerts: WeatherAlert[] | null, ctx: TimeCtx): HTMLElement | null {
  if (alerts == null) return null;
  if (alerts.length === 0) {
    return h('p', { class: 'alerts-none' }, 'No active weather alerts from the National Weather Service.');
  }
  return h(
    'div',
    { class: 'alerts' },
    h('h2', { class: 'sr-only' }, `${alerts.length} active weather alert${alerts.length === 1 ? '' : 's'}`),
    alerts.map((a) =>
      h(
        'details',
        { class: `alert sev-${a.severity.toLowerCase()}` },
        h(
          'summary',
          null,
          uiIcon('alert', 20),
          h('span', { class: 'alert-title' }, a.event),
          h('span', { class: 'alert-until' }, until(a, ctx)),
        ),
        h(
          'div',
          { class: 'alert-body' },
          a.headline ? h('p', { class: 'alert-headline' }, a.headline) : null,
          a.description ? h('p', { class: 'alert-text' }, a.description) : null,
          a.instruction ? h('p', { class: 'alert-text alert-instruction' }, h('strong', null, 'What to do: '), a.instruction) : null,
          h('p', { class: 'alert-meta' }, `Severity: ${a.severity} · Issued by ${a.sender}`),
        ),
      ),
    ),
  );
}
