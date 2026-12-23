import type { Place, Settings, WeatherBundle } from '../types';
import { getCached } from '../lib/cache';
import { formatTemp } from '../lib/units';
import { h } from './dom';
import { iconForCode, uiIcon } from './icons';

/**
 * Saved-place chips. Temperatures come from the local cache only, so the bar
 * never triggers extra network requests.
 */
export function renderPlaces(
  nav: HTMLElement,
  saved: Place[],
  activeId: string | null,
  settings: Settings,
  handlers: { select(p: Place): void; remove(p: Place): void },
): void {
  nav.hidden = saved.length === 0;
  if (!saved.length) {
    nav.replaceChildren();
    return;
  }
  const items = saved.map((p) => {
    const cached = getCached<WeatherBundle>(p.id)?.value;
    const cur = cached?.forecast.current;
    const isActive = p.id === activeId;
    return h(
      'li',
      { class: `chip${isActive ? ' is-active' : ''}` },
      h(
        'button',
        {
          type: 'button',
          class: 'chip-main',
          'aria-current': isActive ? 'location' : null,
          onclick: () => handlers.select(p),
        },
        cur ? iconForCode(cur.weatherCode, cur.isDay, 22) : null,
        h('span', { class: 'chip-name' }, p.name),
        cur ? h('span', { class: 'chip-temp' }, formatTemp(cur.temperature, settings)) : null,
      ),
      h(
        'button',
        {
          type: 'button',
          class: 'chip-remove',
          'aria-label': `Remove ${p.name} from saved places`,
          title: 'Remove',
          onclick: () => handlers.remove(p),
        },
        uiIcon('close', 14),
      ),
    );
  });
  nav.replaceChildren(h('ul', { class: 'chip-list' }, items));
}
