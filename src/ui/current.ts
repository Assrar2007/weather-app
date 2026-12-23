import { precipitationOutlook } from '../lib/summary';
import { formatDate, formatTime, offsetFromViewer } from '../lib/time';
import { formatTemp } from '../lib/units';
import { conditionLabel } from '../lib/weatherCodes';
import type { RenderCtx } from './context';
import { h, sr } from './dom';
import { iconForCode } from './icons';

/** Hero block: the one-glance answer. */
export function renderCurrent(ctx: RenderCtx): HTMLElement {
  const { forecast } = ctx.bundle;
  const c = forecast.current;
  const today = forecast.daily[0];
  const cond = conditionLabel(c.weatherCode, c.isDay);
  const outlook = precipitationOutlook(forecast, ctx.time, ctx.now);
  const offset = offsetFromViewer(forecast.utcOffsetSeconds);

  return h(
    'div',
    { class: 'hero-body' },
    h(
      'p',
      { class: 'hero-time' },
      h('span', { 'data-clock': '' }, formatTime(ctx.now, ctx.time)),
      ' · ',
      formatDate(ctx.now, ctx.time),
      offset ? h('span', { class: 'hero-offset' }, ` · ${offset}`) : null,
    ),
    h(
      'div',
      { class: 'hero-main' },
      h('div', { class: 'hero-icon' }, iconForCode(c.weatherCode, c.isDay, 112)),
      h(
        'div',
        { class: 'hero-reading' },
        h(
          'p',
          { class: 'hero-temp' },
          sr('Temperature '),
          formatTemp(c.temperature, ctx.settings),
        ),
        h('p', { class: 'hero-cond' }, cond),
        h(
          'p',
          { class: 'hero-sub' },
          `Feels like ${formatTemp(c.apparentTemperature, ctx.settings)}`,
          today
            ? h(
                'span',
                null,
                ' · ',
                h('abbr', { title: 'High' }, 'H'),
                ` ${formatTemp(today.temperatureMax, ctx.settings)} `,
                h('abbr', { title: 'Low' }, 'L'),
                ` ${formatTemp(today.temperatureMin, ctx.settings)}`,
              )
            : null,
        ),
      ),
    ),
    outlook ? h('p', { class: 'hero-outlook' }, outlook) : null,
  );
}
