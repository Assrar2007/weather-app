import { upcomingHours } from '../lib/summary';
import { dayKey, formatHour, formatWeekday } from '../lib/time';
import { convertTemp, formatPrecip, formatTemp, formatWind } from '../lib/units';
import { conditionLabel } from '../lib/weatherCodes';
import type { RenderCtx } from './context';
import { h, s } from './dom';
import { iconForCode } from './icons';

const COL = 58;
const HEIGHT = 196;
const TEMP_TOP = 86;
const TEMP_BOTTOM = 128;
const BAR_TOP = 150;
const BAR_BOTTOM = 176;

/** Catmull-Rom → cubic Bézier for a smooth temperature line through every point. */
export function smoothPath(points: Array<[number, number]>): string {
  if (points.length === 0) return '';
  const [first] = points;
  let d = `M${first![0]},${first![1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

export function renderHourly(ctx: RenderCtx, hoursCount = 48): HTMLElement {
  const hours = upcomingHours(ctx.bundle.forecast, ctx.now, hoursCount);
  const { settings: st, time } = ctx;
  if (hours.length === 0) return h('p', { class: 'muted' }, 'Hourly forecast unavailable.');

  const temps = hours.map((p) => convertTemp(p.temperature, st.temperature));
  const min = Math.min(...temps);
  const max = Math.max(...temps);
  const span = Math.max(max - min, 1);
  const y = (t: number) => TEMP_BOTTOM - ((t - min) / span) * (TEMP_BOTTOM - TEMP_TOP);
  const x = (i: number) => i * COL + COL / 2;
  const width = hours.length * COL;
  const pts = temps.map((t, i) => [x(i), y(t)] as [number, number]);
  const line = smoothPath(pts);
  const area = `${line} L${x(hours.length - 1)},${BAR_TOP - 8} L${x(0)},${BAR_TOP - 8} Z`;

  const nowDay = dayKey(ctx.now, time.timeZone);
  const cols = hours.map((p, i) => {
    const isFirst = i === 0;
    const newDay = i > 0 && dayKey(p.time, time.timeZone) !== dayKey(hours[i - 1]!.time, time.timeZone);
    const label = isFirst ? 'Now' : newDay ? formatWeekday(p.time, time) : formatHour(p.time, time);
    const prob = p.precipitationProbability ?? 0;
    const barH = (prob / 100) * (BAR_BOTTOM - BAR_TOP);
    const icon = iconForCode(p.weatherCode, p.isDay, 30);
    icon.setAttribute('x', String(x(i) - 15));
    icon.setAttribute('y', '26');
    return s(
      'g',
      { class: `hcol${newDay ? ' hcol-day' : ''}${isFirst ? ' hcol-now' : ''}` },
      newDay ? s('line', { class: 'day-rule', x1: i * COL, x2: i * COL, y1: 4, y2: HEIGHT - 4 }) : null,
      s('text', { class: 'h-time', x: x(i), y: 16 }, label),
      icon,
      s('text', { class: 'h-temp', x: x(i), y: pts[i]![1] - 10 }, `${Math.round(temps[i]!)}°`),
      s('circle', { class: 'h-dot', cx: x(i), cy: pts[i]![1], r: isFirst ? 4 : 2.5 }),
      s('rect', {
        class: `h-bar${prob >= 50 ? ' h-bar-likely' : ''}`,
        x: x(i) - 9,
        y: BAR_BOTTOM - barH,
        width: 18,
        height: Math.max(barH, 1.5),
        rx: 3,
      }),
      s('text', { class: `h-prob${prob < 10 ? ' h-prob-low' : ''}`, x: x(i), y: HEIGHT - 6 }, `${prob}%`),
    );
  });

  const svg = s(
    'svg',
    {
      class: 'hourly-chart',
      width,
      height: HEIGHT,
      viewBox: `0 0 ${width} ${HEIGHT}`,
      'aria-hidden': 'true',
      focusable: 'false',
    },
    s(
      'defs',
      null,
      s(
        'linearGradient',
        { id: 'tempFill', x1: 0, y1: 0, x2: 0, y2: 1 },
        s('stop', { offset: '0%', class: 'fill-stop-top' }),
        s('stop', { offset: '100%', class: 'fill-stop-bottom' }),
      ),
    ),
    s('path', { class: 'h-area', d: area }),
    s('path', { class: 'h-line', d: line }),
    cols,
  );

  // Screen-reader equivalent of the chart.
  const list = h(
    'ol',
    { class: 'sr-only' },
    hours.slice(0, 24).map((p, i) => {
      const when = i === 0 ? 'Now' : `${dayKey(p.time, time.timeZone) !== nowDay ? formatWeekday(p.time, time, 'long') + ' ' : ''}${formatHour(p.time, time)}`;
      const prob = p.precipitationProbability;
      return h(
        'li',
        null,
        `${when}: ${formatTemp(p.temperature, st)}, ${conditionLabel(p.weatherCode, p.isDay)}`,
        prob != null ? `, ${prob}% chance of precipitation` : '',
        p.precipitation > 0 ? ` (${formatPrecip(p.precipitation, st)})` : '',
        `, wind ${formatWind(p.windSpeed, st)}.`,
      );
    }),
  );

  const scroller = h(
    'div',
    {
      class: 'hourly-scroll',
      tabindex: 0,
      role: 'region',
      'aria-label': 'Hourly forecast chart, scroll horizontally',
    },
    svg,
  );

  return h(
    'div',
    { class: 'hourly' },
    scroller,
    h('p', { class: 'chart-legend', 'aria-hidden': 'true' }, h('span', { class: 'legend-line' }), 'Temperature', h('span', { class: 'legend-bar' }), 'Chance of precipitation'),
    list,
  );
}
