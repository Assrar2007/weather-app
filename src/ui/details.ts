import { dewPointComfort, euAqiCategory, pressureLabel, usAqiCategory, uvCategory, visibilityLabel } from '../lib/indices';
import type { Category } from '../lib/indices';
import { formatDuration, formatTime } from '../lib/time';
import {
  compass,
  compassWords,
  formatPrecip,
  formatPressure,
  formatTemp,
  formatVisibility,
  formatWind,
  windDescription,
} from '../lib/units';
import type { RenderCtx } from './context';
import { h, s } from './dom';
import { windArrow } from './icons';

function card(title: string, value: string | Node, foot?: string | Node | null, extra?: Node | null, cls = ''): HTMLElement {
  return h(
    'article',
    { class: `tile ${cls}`.trim() },
    h('h3', { class: 'tile-title' }, title),
    h('p', { class: 'tile-value' }, value),
    extra ?? null,
    foot ? h('p', { class: 'tile-foot' }, foot) : null,
  );
}

/** Horizontal meter with a marker; `pos` is 0..1. */
function meter(pos: number, kind: 'uv' | 'aqi', label: string): HTMLElement {
  const m = h('div', { class: `meter meter-${kind}`, role: 'meter', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(pos * 100) }, h('span', { class: 'meter-mark' }));
  m.style.setProperty('--pos', `${(Math.min(1, Math.max(0, pos)) * 100).toFixed(1)}%`);
  return m;
}

function levelBadge(c: Category): HTMLElement {
  return h('span', { class: `badge level-${c.level}` }, c.label);
}

function feelsLikeNote(temp: number, feels: number): string {
  if (feels < temp - 2) return 'Wind makes it feel colder.';
  if (feels > temp + 2) return 'Humidity makes it feel warmer.';
  return 'Similar to the actual temperature.';
}

/** Sun path arc showing where the sun is between sunrise and sunset. */
function sunArc(sunrise: number, sunset: number, now: number): SVGElement {
  const t = Math.min(1, Math.max(0, (now - sunrise) / (sunset - sunrise)));
  const up = now >= sunrise && now <= sunset;
  const angle = Math.PI * (1 - t);
  const cx = 60 + Math.cos(angle) * 50;
  const cy = 56 - Math.sin(angle) * 44;
  return s(
    'svg',
    { class: 'sun-arc', viewBox: '0 0 120 62', 'aria-hidden': 'true', focusable: 'false' },
    s('path', { class: 'arc-track', d: 'M10 56 A50 44 0 0 1 110 56' }),
    s('line', { class: 'arc-horizon', x1: 2, y1: 56, x2: 118, y2: 56 }),
    up ? s('circle', { class: 'arc-sun', cx: cx.toFixed(1), cy: cy.toFixed(1), r: 5 }) : null,
  );
}

export function renderDetails(ctx: RenderCtx): HTMLElement {
  const { forecast, airQuality } = ctx.bundle;
  const c = forecast.current;
  const today = forecast.daily[0];
  const st = ctx.settings;
  const tiles: HTMLElement[] = [];

  // Air quality
  if (airQuality && (airQuality.usAqi != null || airQuality.europeanAqi != null)) {
    const useUs = airQuality.usAqi != null;
    const value = (useUs ? airQuality.usAqi : airQuality.europeanAqi)!;
    const cat = useUs ? usAqiCategory(value) : euAqiCategory(value);
    const scaleMax = useUs ? 300 : 100;
    tiles.push(
      card(
        useUs ? 'Air quality (US AQI)' : 'Air quality (EAQI)',
        h('span', null, String(Math.round(value)), ' ', levelBadge(cat)),
        `${cat.advice}${airQuality.pm25 != null ? ` PM2.5 ${Math.round(airQuality.pm25)} µg/m³.` : ''}`,
        meter(value / scaleMax, 'aqi', `Air quality index ${Math.round(value)}, ${cat.label}`),
        'tile-wide',
      ),
    );
  }

  // UV
  if (c.uvIndex != null) {
    const cat = uvCategory(c.uvIndex);
    const maxNote = today?.uvIndexMax != null ? ` Today’s max ${Math.round(today.uvIndexMax)}.` : '';
    tiles.push(
      card(
        'UV index',
        h('span', null, String(Math.round(c.uvIndex)), ' ', levelBadge(cat)),
        `${c.isDay ? cat.advice : 'No UV at night.'}${maxNote}`,
        meter(c.uvIndex / 11, 'uv', `UV index ${Math.round(c.uvIndex)}, ${cat.label}`),
      ),
    );
  }

  tiles.push(
    card(
      'Feels like',
      formatTemp(c.apparentTemperature, st),
      feelsLikeNote(c.temperature, c.apparentTemperature),
    ),
  );

  tiles.push(
    card(
      'Wind',
      h('span', { class: 'inline-icon' }, windArrow(c.windDirection, 22), formatWind(c.windSpeed, st)),
      `${windDescription(c.windSpeed)} from the ${compassWords(c.windDirection)} (${compass(c.windDirection)})${
        c.windGusts != null ? `, gusts ${formatWind(c.windGusts, st)}` : ''
      }.`,
    ),
  );

  tiles.push(
    card(
      'Humidity',
      `${Math.round(c.humidity)}%`,
      c.dewPoint != null ? `Dew point ${formatTemp(c.dewPoint, st)}. ${dewPointComfort(c.dewPoint)}.` : null,
    ),
  );

  if (today) {
    tiles.push(
      card(
        'Precipitation',
        formatPrecip(today.precipitationSum, st),
        `Expected today${today.precipitationProbabilityMax != null ? ` · ${today.precipitationProbabilityMax}% chance` : ''}.${
          c.precipitation > 0 ? ` ${formatPrecip(c.precipitation, st)} fell in the last 15 min.` : ''
        }`,
      ),
    );
  }

  if (c.visibility != null) {
    tiles.push(card('Visibility', formatVisibility(c.visibility, st), `${visibilityLabel(c.visibility)}.`));
  }

  tiles.push(card('Pressure', formatPressure(c.pressure, st), `${pressureLabel(c.pressure)} · sea level.`));
  tiles.push(card('Cloud cover', `${Math.round(c.cloudCover)}%`, c.cloudCover < 20 ? 'Mostly clear skies.' : c.cloudCover > 80 ? 'Mostly overcast.' : 'Some clouds.'));

  if (today?.sunrise != null && today.sunset != null) {
    const tomorrow = forecast.daily[1];
    const afterSunset = ctx.now > today.sunset;
    const nextRise = afterSunset && tomorrow?.sunrise != null ? tomorrow.sunrise : today.sunrise;
    tiles.push(
      card(
        'Sun',
        h(
          'span',
          { class: 'sun-times' },
          h('span', null, h('small', null, afterSunset ? 'Next sunrise' : 'Sunrise'), formatTime(nextRise, ctx.time)),
          h('span', null, h('small', null, 'Sunset'), formatTime(today.sunset, ctx.time)),
        ),
        today.daylightDuration != null ? `${formatDuration(today.daylightDuration)} of daylight today.` : null,
        sunArc(today.sunrise, today.sunset, ctx.now),
        'tile-wide',
      ),
    );
  }

  return h('div', { class: 'tiles' }, tiles);
}
