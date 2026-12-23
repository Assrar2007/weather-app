import type { DailyPoint } from '../types';
import { uvCategory } from '../lib/indices';
import { formatDuration, formatShortDate, formatTime, relativeDayLabel } from '../lib/time';
import { compass, convertTemp, formatPrecip, formatTemp, formatWind } from '../lib/units';
import { conditionLabel } from '../lib/weatherCodes';
import type { RenderCtx } from './context';
import { h, sr } from './dom';
import { iconForCode, windArrow } from './icons';

/** Map a temperature (°C) to a colour from cold blue to hot red. */
export function tempColor(c: number): string {
  const t = Math.max(-20, Math.min(40, c));
  const hue = 220 - ((t + 20) / 60) * 210; // 220 (blue) → 10 (red)
  return `hsl(${hue.toFixed(0)} 85% 62%)`;
}

function detailRow(label: string, value: string | Node) {
  return h('div', { class: 'dd-item' }, h('dt', null, label), h('dd', null, value));
}

function dayDetails(d: DailyPoint, ctx: RenderCtx): HTMLElement {
  const st = ctx.settings;
  const items: HTMLElement[] = [
    detailRow('Conditions', conditionLabel(d.weatherCode, true)),
    detailRow(
      'Precipitation',
      `${formatPrecip(d.precipitationSum, st)}${d.precipitationProbabilityMax != null ? ` · ${d.precipitationProbabilityMax}% chance` : ''}`,
    ),
    detailRow(
      'Wind',
      h(
        'span',
        { class: 'inline-icon' },
        d.windDirectionDominant != null ? windArrow(d.windDirectionDominant, 16) : null,
        `${formatWind(d.windSpeedMax, st)}${d.windDirectionDominant != null ? ` ${compass(d.windDirectionDominant)}` : ''}${
          d.windGustsMax != null ? ` · gusts ${formatWind(d.windGustsMax, st)}` : ''
        }`,
      ),
    ),
  ];
  if (d.uvIndexMax != null) {
    items.push(detailRow('UV index', `${Math.round(d.uvIndexMax)} · ${uvCategory(d.uvIndexMax).label}`));
  }
  if (d.sunrise != null && d.sunset != null) {
    items.push(detailRow('Sunrise / sunset', `${formatTime(d.sunrise, ctx.time)} / ${formatTime(d.sunset, ctx.time)}`));
  }
  if (d.daylightDuration != null) items.push(detailRow('Daylight', formatDuration(d.daylightDuration)));
  return h('dl', { class: 'day-details' }, items);
}

export function renderDaily(ctx: RenderCtx): HTMLElement {
  const days = ctx.bundle.forecast.daily;
  const st = ctx.settings;
  if (days.length === 0) return h('p', { class: 'muted' }, 'Daily forecast unavailable.');

  const lo = Math.min(...days.map((d) => d.temperatureMin));
  const hi = Math.max(...days.map((d) => d.temperatureMax));
  const span = Math.max(hi - lo, 1);
  const pct = (t: number) => ((t - lo) / span) * 100;
  const currentTemp = ctx.bundle.forecast.current.temperature;

  const rows = days.map((d, i) => {
    const dayLabel = relativeDayLabel(d.time, ctx.now, ctx.time);
    const cond = conditionLabel(d.weatherCode, true);
    const prob = d.precipitationProbabilityMax;

    const bar = h('span', { class: 'range-fill' });
    bar.style.setProperty('--from', `${pct(d.temperatureMin).toFixed(1)}%`);
    bar.style.setProperty('--to', `${pct(d.temperatureMax).toFixed(1)}%`);
    bar.style.setProperty('--c1', tempColor(d.temperatureMin));
    bar.style.setProperty('--c2', tempColor(d.temperatureMax));
    const track = h('span', { class: 'range-track', 'aria-hidden': 'true' }, bar);
    if (i === 0 && currentTemp >= d.temperatureMin - 0.5 && currentTemp <= d.temperatureMax + 0.5) {
      const dot = h('span', { class: 'range-now' });
      dot.style.setProperty('--at', `${Math.min(100, Math.max(0, pct(currentTemp))).toFixed(1)}%`);
      track.append(dot);
    }

    return h(
      'li',
      null,
      h(
        'details',
        { class: 'day' },
        h(
          'summary',
          null,
          h(
            'span',
            { class: 'day-name' },
            h('span', null, i > 1 ? dayLabel.slice(0, 3) : dayLabel),
            h('span', { class: 'day-date' }, formatShortDate(d.time, ctx.time)),
          ),
          h('span', { class: 'day-icon' }, iconForCode(d.weatherCode, true, 34)),
          h(
            'span',
            { class: `day-prob${prob != null && prob >= 20 ? '' : ' is-empty'}` },
            prob != null && prob >= 20 ? `${prob}%` : '',
          ),
          h('span', { class: 'day-lo' }, sr('Low '), formatTemp(d.temperatureMin, st)),
          track,
          h('span', { class: 'day-hi' }, sr('High '), formatTemp(d.temperatureMax, st)),
          sr(`. ${dayLabel}: ${cond}${prob != null ? `, ${prob}% chance of precipitation` : ''}.`),
        ),
        dayDetails(d, ctx),
      ),
    );
  });

  return h(
    'ol',
    {
      class: 'daily-list',
      'aria-label': `${days.length}-day forecast, temperatures ${Math.round(convertTemp(lo, st.temperature))}° to ${Math.round(convertTemp(hi, st.temperature))}°`,
    },
    rows,
  );
}
