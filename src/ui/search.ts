import type { Place } from '../types';
import { describeError, HttpError } from '../api/http';
import { placeId, searchPlaces } from '../api/geocoding';
import { parseCoords } from '../lib/coords';
import { h } from './dom';

/**
 * Accessible combobox (WAI-ARIA APG "list autocomplete" pattern) for place
 * search: debounced, cancels stale requests, keyboard navigable, and shows
 * recent places when the box is empty.
 */
export interface SearchOptions {
  input: HTMLInputElement;
  list: HTMLUListElement;
  status: HTMLElement;
  form: HTMLFormElement;
  onSelect(place: Place): void;
  recent(): Place[];
  language(): string;
}

interface Option {
  place: Place;
  hint?: string;
}

const DEBOUNCE_MS = 250;

export function createSearch(o: SearchOptions) {
  let options: Option[] = [];
  let active = -1;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | null = null;
  let pending: Promise<Option[]> | null = null;
  let lastQuery = '';

  o.input.setAttribute('role', 'combobox');
  o.input.setAttribute('aria-autocomplete', 'list');
  o.input.setAttribute('aria-expanded', 'false');
  o.input.setAttribute('aria-controls', o.list.id);
  o.list.setAttribute('role', 'listbox');

  const setStatus = (text: string) => {
    o.status.textContent = text;
  };

  function open(next: Option[], header?: string) {
    options = next;
    active = -1;
    o.list.replaceChildren();
    if (header && next.length) {
      o.list.append(h('li', { class: 'combo-header', role: 'presentation' }, header));
    }
    next.forEach((opt, i) => {
      o.list.append(
        h(
          'li',
          {
            id: `${o.list.id}-opt-${i}`,
            role: 'option',
            'aria-selected': 'false',
            class: 'combo-option',
            onmousedown: (e: Event) => e.preventDefault(), // keep focus in the input
            onclick: () => choose(i),
          },
          h('span', { class: 'combo-name' }, opt.place.name),
          opt.place.detail ? h('span', { class: 'combo-detail' }, opt.place.detail) : null,
          opt.hint ? h('span', { class: 'combo-hint' }, opt.hint) : null,
        ),
      );
    });
    const expanded = next.length > 0;
    o.list.hidden = !expanded;
    o.input.setAttribute('aria-expanded', String(expanded));
    o.input.removeAttribute('aria-activedescendant');
  }

  function close() {
    open([]);
  }

  function highlight(i: number) {
    const items = o.list.querySelectorAll<HTMLElement>('[role="option"]');
    items.forEach((el, j) => el.setAttribute('aria-selected', String(j === i)));
    active = i;
    const el = items[i];
    if (el) {
      o.input.setAttribute('aria-activedescendant', el.id);
      el.scrollIntoView?.({ block: 'nearest' });
    } else {
      o.input.removeAttribute('aria-activedescendant');
    }
  }

  function choose(i: number) {
    const opt = options[i];
    if (!opt) return;
    close();
    o.input.value = '';
    lastQuery = '';
    setStatus(`Showing weather for ${opt.place.name}`);
    o.onSelect(opt.place);
    o.input.blur();
  }

  function showRecent() {
    const recent = o.recent().map((place) => ({ place }));
    open(recent, 'Recent');
  }

  function query(q: string): Promise<Option[]> {
    const coords = parseCoords(q);
    if (coords) {
      const place: Place = {
        id: placeId(coords.latitude, coords.longitude),
        name: `${coords.latitude.toFixed(3)}, ${coords.longitude.toFixed(3)}`,
        detail: 'Coordinates',
        ...coords,
      };
      return Promise.resolve([{ place, hint: 'Go to coordinates' }]);
    }
    controller?.abort();
    controller = new AbortController();
    return searchPlaces(q, controller.signal, o.language()).then((places) => places.map((place) => ({ place })));
  }

  function run(q: string) {
    lastQuery = q;
    if (q.length < 2 && !parseCoords(q)) {
      pending = null;
      if (!q) showRecent();
      else close();
      setStatus('');
      return;
    }
    o.form.setAttribute('aria-busy', 'true');
    const p = query(q);
    pending = p;
    p.then(
      (results) => {
        if (pending !== p) return;
        open(results);
        setStatus(
          results.length
            ? `${results.length} place${results.length === 1 ? '' : 's'} found. Use arrow keys to choose.`
            : `No places match “${q}”. Check the spelling or try a nearby city.`,
        );
        if (!results.length) {
          o.list.replaceChildren(h('li', { class: 'combo-empty', role: 'presentation' }, `No places match “${q}”.`));
          o.list.hidden = false;
        }
      },
      (err: unknown) => {
        if (pending !== p || (err instanceof HttpError && err.kind === 'aborted')) return;
        close();
        const msg = describeError(err);
        setStatus(msg);
        o.list.replaceChildren(h('li', { class: 'combo-empty', role: 'presentation' }, msg));
        o.list.hidden = false;
      },
    ).finally(() => {
      if (pending === p) o.form.removeAttribute('aria-busy');
    });
  }

  o.input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = o.input.value.trim();
    timer = setTimeout(() => run(q), parseCoords(q) ? 0 : DEBOUNCE_MS);
  });

  o.input.addEventListener('focus', () => {
    if (!o.input.value.trim()) showRecent();
  });

  o.input.addEventListener('blur', () => {
    // Delay so a click on an option registers first.
    setTimeout(close, 120);
  });

  o.input.addEventListener('keydown', (e) => {
    const count = options.length;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (o.list.hidden) {
          if (o.input.value.trim()) run(o.input.value.trim());
          else showRecent();
        } else if (count) highlight((active + 1) % count);
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (count) highlight(active <= 0 ? count - 1 : active - 1);
        break;
      case 'Escape':
        if (!o.list.hidden) {
          e.preventDefault();
          close();
        } else if (o.input.value) {
          e.preventDefault();
          o.input.value = '';
        }
        break;
      case 'Tab':
        close();
        break;
    }
  });

  o.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearTimeout(timer);
    if (active >= 0) return choose(active);
    const q = o.input.value.trim();
    if (!q) return;
    if (q !== lastQuery || !pending) run(q);
    try {
      const results = await pending;
      if (results?.length) {
        options = results;
        choose(0);
      }
    } catch {
      /* status already shows the error */
    }
  });

  return {
    focus: () => o.input.focus(),
    close,
  };
}
