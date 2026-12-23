import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearMemoryCache } from '../src/lib/cache';
import { DEFAULT_SETTINGS } from '../src/lib/units';
import { renderAlerts } from '../src/ui/alerts';
import { makeCtx } from '../src/ui/context';
import { renderCurrent } from '../src/ui/current';
import { renderDaily, tempColor } from '../src/ui/daily';
import { renderDetails } from '../src/ui/details';
import { h } from '../src/ui/dom';
import { renderHourly, smoothPath } from '../src/ui/hourly';
import { createSearch } from '../src/ui/search';
import type { Place, WeatherAlert } from '../src/types';
import { T0, jsonResponse, makeBundle } from './fixtures';

const NOW_MS = (T0 + 1200) * 1000;
const ctx = () => {
  const c = makeCtx(makeBundle(), { ...DEFAULT_SETTINGS, clock: '24' }, NOW_MS);
  c.time.locale = 'en-GB';
  return c;
};

describe('render', () => {
  it('hero shows temperature, condition, feels-like and hi/lo', () => {
    const el = renderCurrent(ctx());
    expect(el.querySelector('.hero-temp')?.textContent).toBe('Temperature 11°');
    expect(el.querySelector('.hero-cond')?.textContent).toBe('Partly cloudy');
    expect(el.textContent).toContain('Feels like 8°');
    expect(el.textContent).toContain('No precipitation expected');
  });

  it('switching units re-renders without new data', () => {
    const c = ctx();
    c.settings = { ...c.settings, temperature: 'f' };
    expect(renderCurrent(c).querySelector('.hero-temp')?.textContent).toBe('Temperature 53°');
  });

  it('hourly chart is hidden from AT and has a text equivalent', () => {
    const el = renderHourly(ctx());
    expect(el.querySelector('svg.hourly-chart')?.getAttribute('aria-hidden')).toBe('true');
    const items = el.querySelectorAll('ol.sr-only li');
    expect(items).toHaveLength(24);
    expect(items[0]?.textContent).toMatch(/^Now: 10°, Mainly clear/);
    expect(el.querySelector('.hourly-scroll')?.getAttribute('tabindex')).toBe('0');
  });

  it('smoothPath passes through every point', () => {
    const d = smoothPath([[0, 0], [10, 10], [20, 0]]);
    expect(d.startsWith('M0,0')).toBe(true);
    expect(d).toContain('10.0,10.0');
    expect(d.endsWith('20.0,0.0')).toBe(true);
  });

  it('daily list uses native disclosure and relative day names', () => {
    const el = renderDaily(ctx());
    const days = el.querySelectorAll('details.day');
    expect(days).toHaveLength(10);
    expect(days[0]?.querySelector('.day-name')?.textContent).toContain('Today');
    expect(days[1]?.querySelector('.day-name')?.textContent).toContain('Tomorrow');
    expect(days[1]?.querySelector('.day-prob')?.textContent).toBe('70%');
    expect(days[0]?.querySelector('.range-now')).not.toBeNull();
    expect(tempColor(-50)).toBe(tempColor(-20));
  });

  it('detail tiles include AQI, UV, wind and sun', () => {
    const el = renderDetails(ctx());
    const titles = [...el.querySelectorAll('.tile-title')].map((t) => t.textContent);
    expect(titles).toEqual(expect.arrayContaining(['Air quality (US AQI)', 'UV index', 'Wind', 'Humidity', 'Sun', 'Pressure']));
    expect(el.textContent).toContain('from the southwest (SW)');
    expect(el.querySelector('[role="meter"]')).not.toBeNull();
  });

  it('omits tiles for missing data instead of showing junk', () => {
    const b = makeBundle({ airQuality: null });
    b.forecast.current.uvIndex = null;
    b.forecast.current.visibility = null;
    const el = renderDetails(makeCtx(b, DEFAULT_SETTINGS, NOW_MS));
    const titles = [...el.querySelectorAll('.tile-title')].map((t) => t.textContent);
    expect(titles).not.toContain('UV index');
    expect(titles).not.toContain('Visibility');
    expect(titles.some((t) => t?.startsWith('Air quality'))).toBe(false);
  });

  it('alerts: hidden when unsupported, quiet note when none, details when active', () => {
    const t = { timeZone: 'America/New_York', clock: '12' as const, locale: 'en-US' };
    expect(renderAlerts(null, t)).toBeNull();
    expect(renderAlerts([], t)?.textContent).toContain('No active weather alerts');
    const alert: WeatherAlert = {
      id: '1', event: 'Wind Advisory', headline: 'Wind Advisory until 5 PM', severity: 'Moderate', urgency: 'Expected',
      description: 'Gusts to 50 mph.', instruction: 'Secure objects.', sender: 'NWS Upton NY', areaDesc: '', onset: null,
      ends: T0, url: '',
    };
    const el = renderAlerts([alert], t)!;
    expect(el.querySelector('details.alert.sev-moderate summary')?.textContent).toContain('Wind Advisory');
    expect(el.textContent).toContain('What to do: Secure objects.');
  });

  it('never interprets provider text as markup', () => {
    const b = makeBundle();
    const evil = '<img src=x onerror="alert(1)">';
    const el = renderAlerts(
      [{ id: 'x', event: evil, headline: evil, severity: 'Severe', urgency: '', description: evil, instruction: '', sender: evil, areaDesc: '', onset: null, ends: null, url: '' }],
      makeCtx(b, DEFAULT_SETTINGS).time,
    )!;
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toContain(evil);
  });
});

describe('search combobox', () => {
  let input: HTMLInputElement;
  let list: HTMLUListElement;
  let status: HTMLElement;
  let form: HTMLFormElement;
  let selected: Place[];

  beforeEach(() => {
    clearMemoryCache();
    vi.useFakeTimers();
    input = h('input', { id: 'q' });
    list = h('ul', { id: 'q-list', hidden: true });
    status = h('p');
    form = h('form', null, input, list, status);
    document.body.replaceChildren(form);
    selected = [];
    createSearch({
      input,
      list,
      status,
      form,
      onSelect: (p) => selected.push(p),
      recent: () => [{ id: 'r', name: 'Recent Town', detail: '', latitude: 1, longitude: 1 }],
      language: () => 'en',
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const type = async (text: string) => {
    input.value = text;
    input.dispatchEvent(new Event('input'));
    await vi.advanceTimersByTimeAsync(300);
  };
  const key = (k: string) => input.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));

  it('wires ARIA combobox attributes and shows recents on focus', () => {
    expect(input.getAttribute('role')).toBe('combobox');
    expect(input.getAttribute('aria-controls')).toBe('q-list');
    input.dispatchEvent(new Event('focus'));
    expect(list.hidden).toBe(false);
    expect(list.textContent).toContain('Recent Town');
  });

  it('debounces, lists results, supports arrows + Enter', async () => {
    const fetch = vi.fn().mockResolvedValue(
      jsonResponse({
        results: [
          { id: 1, name: 'Lima', latitude: -12.04, longitude: -77.03, country: 'Peru' },
          { id: 2, name: 'Lima', latitude: 40.74, longitude: -84.1, admin1: 'Ohio', country: 'United States' },
        ],
      }),
    );
    vi.stubGlobal('fetch', fetch);
    input.value = 'Li';
    input.dispatchEvent(new Event('input'));
    await type('Lima');
    expect(fetch).toHaveBeenCalledTimes(1); // the 'Li' keystroke was debounced away
    expect(list.querySelectorAll('[role="option"]')).toHaveLength(2);
    expect(status.textContent).toContain('2 places found');
    key('ArrowDown');
    key('ArrowDown');
    expect(input.getAttribute('aria-activedescendant')).toBe('q-list-opt-1');
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.advanceTimersByTimeAsync(0);
    expect(selected[0]?.detail).toBe('Ohio, United States');
  });

  it('accepts coordinates without a network request', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await type('48.85, 2.35');
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.advanceTimersByTimeAsync(0);
    expect(fetch).not.toHaveBeenCalled();
    expect(selected[0]).toMatchObject({ latitude: 48.85, longitude: 2.35 });
  });

  it('announces when nothing matches', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({})));
    await type('Qwxyzzz');
    expect(status.textContent).toContain('No places match');
    expect(list.textContent).toContain('No places match');
  });

  it('Escape closes the list', async () => {
    input.dispatchEvent(new Event('focus'));
    key('Escape');
    expect(list.hidden).toBe(true);
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });
});
