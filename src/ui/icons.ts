import type { IconKind } from '../lib/weatherCodes';
import { describeCode } from '../lib/weatherCodes';
import { s } from './dom';

/** Hand-drawn SVG weather icons (no icon font / image requests). */

const CLOUD = 'M19 48h27a11 11 0 0 0 1.6-21.9A15 15 0 0 0 19.2 24.6 11.8 11.8 0 0 0 19 48z';
const SMALL_CLOUD = 'M22 50h24a9 9 0 0 0 1.3-17.9A12.5 12.5 0 0 0 23.6 30.4 9.8 9.8 0 0 0 22 50z';

function sun(cx: number, cy: number, r: number) {
  const rays = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    const r1 = r + 4;
    const r2 = r + 8;
    return s('line', {
      x1: (cx + Math.cos(a) * r1).toFixed(1),
      y1: (cy + Math.sin(a) * r1).toFixed(1),
      x2: (cx + Math.cos(a) * r2).toFixed(1),
      y2: (cy + Math.sin(a) * r2).toFixed(1),
    });
  });
  return s('g', { class: 'i-sun' }, s('circle', { cx, cy, r }), s('g', { class: 'i-rays' }, rays));
}

const moon = (dx = 0, dy = 0, scale = 1) =>
  s('path', {
    class: 'i-moon',
    d: 'M38 12a20 20 0 1 0 16 30A16 16 0 0 1 38 12z',
    transform: `translate(${dx} ${dy}) scale(${scale})`,
  });

const drops = (count: number, cls = 'i-rain') =>
  s(
    'g',
    { class: cls },
    Array.from({ length: count }, (_, i) => {
      const x = 24 + i * (16 / Math.max(1, count - 1));
      return s('line', { x1: x, y1: 52, x2: x - 3, y2: 60 });
    }),
  );

const flakes = () =>
  s(
    'g',
    { class: 'i-snow' },
    [22, 32, 42].map((x, i) => s('circle', { cx: x, cy: 55 + (i % 2) * 4, r: 2.6 })),
  );

export function weatherIcon(kind: IconKind, isDay: boolean, size = 48, label?: string): SVGElement {
  const parts: SVGElement[] = [];
  switch (kind) {
    case 'clear':
      parts.push(isDay ? sun(32, 32, 12) : moon(-6, 0, 1));
      break;
    case 'partly':
      parts.push(isDay ? sun(24, 22, 9) : moon(-14, -8, 0.8));
      parts.push(s('path', { class: 'i-cloud', d: SMALL_CLOUD }));
      break;
    case 'cloudy':
      parts.push(s('path', { class: 'i-cloud i-cloud-back', d: CLOUD, transform: 'translate(8 -8) scale(.8)' }));
      parts.push(s('path', { class: 'i-cloud', d: CLOUD }));
      break;
    case 'fog':
      parts.push(s('path', { class: 'i-cloud', d: CLOUD, transform: 'translate(0 -6)' }));
      parts.push(
        s('g', { class: 'i-fog' }, s('line', { x1: 14, y1: 50, x2: 50, y2: 50 }), s('line', { x1: 20, y1: 57, x2: 46, y2: 57 })),
      );
      break;
    case 'drizzle':
      parts.push(s('path', { class: 'i-cloud', d: CLOUD, transform: 'translate(0 -6)' }), drops(2));
      break;
    case 'rain':
      parts.push(s('path', { class: 'i-cloud', d: CLOUD, transform: 'translate(0 -6)' }), drops(3));
      break;
    case 'heavy-rain':
      parts.push(s('path', { class: 'i-cloud i-cloud-dark', d: CLOUD, transform: 'translate(0 -6)' }), drops(4, 'i-rain i-heavy'));
      break;
    case 'sleet':
      parts.push(s('path', { class: 'i-cloud', d: CLOUD, transform: 'translate(0 -6)' }), drops(2), flakes());
      break;
    case 'snow':
      parts.push(s('path', { class: 'i-cloud', d: CLOUD, transform: 'translate(0 -6)' }), flakes());
      break;
    case 'thunder':
      parts.push(
        s('path', { class: 'i-cloud i-cloud-dark', d: CLOUD, transform: 'translate(0 -8)' }),
        s('path', { class: 'i-bolt', d: 'M34 38l-8 13h6l-3 11 11-15h-6l4-9z' }),
      );
      break;
  }
  return s(
    'svg',
    {
      class: `wx-icon wx-${kind}`,
      viewBox: '0 0 64 64',
      width: size,
      height: size,
      ...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true', focusable: 'false' }),
    },
    parts,
  );
}

export const iconForCode = (code: number, isDay: boolean, size?: number, label?: string) =>
  weatherIcon(describeCode(code).icon, isDay, size, label);

/** 24×24 stroke UI icons. */
const UI: Record<string, string[]> = {
  search: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M20 20l-4-4'],
  locate: ['M12 3v3', 'M12 18v3', 'M3 12h3', 'M18 12h3', 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z'],
  star: ['M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z'],
  settings: [
    'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    'M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  ],
  refresh: ['M20 11a8 8 0 1 0-2.3 5.7', 'M20 4v7h-7'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  chevron: ['M9 6l6 6-6 6'],
  up: ['M6 15l6-6 6 6'],
  down: ['M6 9l6 6 6-6'],
  trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13'],
  clock: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 7v5l3 2'],
  alert: ['M12 3l10 18H2z', 'M12 10v5', 'M12 18v.01'],
  offline: ['M2 8.8a15 15 0 0 1 20 0', 'M5 12.5a10 10 0 0 1 14 0', 'M8.5 16a5 5 0 0 1 7 0', 'M12 20h.01', 'M3 3l18 18'],
  share: ['M12 3v12', 'M7 8l5-5 5 5', 'M5 13v7h14v-7'],
};

export function uiIcon(name: keyof typeof UI | string, size = 20, filled = false): SVGElement {
  return s(
    'svg',
    {
      class: `ui-icon${filled ? ' filled' : ''}`,
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      'aria-hidden': 'true',
      focusable: 'false',
    },
    (UI[name] ?? []).map((d) => s('path', { d })),
  );
}

/** Arrow pointing where the wind blows *to*, given the meteorological "from" direction. */
export function windArrow(fromDeg: number, size = 20): SVGElement {
  return s(
    'svg',
    { class: 'wind-arrow', viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', focusable: 'false' },
    // Base arrow points down (south), i.e. wind *from* the north; rotate by the "from" bearing.
    s('path', { d: 'M12 3v16M6 13l6 6 6-6', transform: `rotate(${Math.round(fromDeg)} 12 12)` }),
  );
}
