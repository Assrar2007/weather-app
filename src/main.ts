import './styles/main.css';
import type { Place, Settings, WeatherBundle } from './types';
import { describeError, HttpError } from './api/http';
import { placeId, reverseGeocodeDevice } from './api/geocoding';
import { FRESH_MS, freshness } from './lib/cache';
import { formatTime, timeAgo } from './lib/time';
import { conditionLabel, themeFor } from './lib/weatherCodes';
import { formatTemp } from './lib/units';
import { PlacesStore } from './state/places';
import { loadSettings, saveSettings } from './state/settings';
import { WeatherLoader } from './state/weather';
import type { LoadResult } from './state/weather';
import { renderAlerts } from './ui/alerts';
import { makeCtx } from './ui/context';
import { renderCurrent } from './ui/current';
import { renderDaily } from './ui/daily';
import { renderDetails } from './ui/details';
import { byId, h } from './ui/dom';
import { renderHourly } from './ui/hourly';
import { uiIcon } from './ui/icons';
import { renderPlaces } from './ui/places';
import { createSearch } from './ui/search';

// ---------------------------------------------------------------- state
let settings: Settings = loadSettings();
const places = new PlacesStore();
let place: Place | null = null;
let result: LoadResult | null = null;
let loading = false;
let lastError: unknown = null;
let lastAttempt = 0;

// ---------------------------------------------------------------- elements
const el = {
  main: byId('main'),
  welcome: byId('welcome'),
  loading: byId('loading'),
  error: byId('error'),
  errorMsg: byId('error-msg'),
  weather: byId('weather'),
  placeName: byId('place-name'),
  placeDetail: byId('place-detail'),
  heroBody: byId('hero-body'),
  alerts: byId('alerts-slot'),
  hourly: byId('hourly-slot'),
  daily: byId('daily-slot'),
  details: byId('details-slot'),
  banner: byId('banner'),
  freshness: byId('freshness'),
  refresh: byId<HTMLButtonElement>('refresh-btn'),
  save: byId<HTMLButtonElement>('save-btn'),
  share: byId<HTMLButtonElement>('share-btn'),
  locate: byId<HTMLButtonElement>('locate-btn'),
  welcomeLocate: byId<HTMLButtonElement>('welcome-locate'),
  settingsBtn: byId<HTMLButtonElement>('settings-btn'),
  dialog: byId<HTMLDialogElement>('settings-dialog'),
  settingsForm: byId<HTMLFormElement>('settings-form'),
  placesNav: byId('places'),
  toast: byId('toast'),
  themeMeta: document.querySelector<HTMLMetaElement>('meta[name="theme-color"]'),
};

byId('search-icon').append(uiIcon('search', 18));
el.locate.append(uiIcon('locate'));
el.welcomeLocate.prepend(uiIcon('locate', 18));
el.settingsBtn.append(uiIcon('settings'));
el.share.append(uiIcon('share'));
byId('settings-close').append(uiIcon('close'));

// ---------------------------------------------------------------- views
type View = 'welcome' | 'loading' | 'error' | 'weather';
function showView(view: View) {
  el.welcome.hidden = view !== 'welcome';
  el.loading.hidden = view !== 'loading';
  el.error.hidden = view !== 'error';
  el.weather.hidden = view !== 'weather';
  el.main.setAttribute('aria-busy', String(view === 'loading'));
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
function toast(msg: string) {
  el.toast.textContent = msg;
  el.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.toast.hidden = true), 3500);
}

/** One banner, most important message wins: offline > refresh error > outdated data. */
function updateBanner() {
  const parts: Array<Node | string> = [];
  let tone = 'info';
  if (!navigator.onLine) {
    tone = 'warn';
    parts.push(uiIcon('offline', 18), h('span', null, result ? `You’re offline. Showing the forecast from ${timeAgo(result.savedAt)}.` : 'You’re offline. Connect to load a forecast.'));
  } else if (lastError && result) {
    tone = 'warn';
    const retry = h('button', { type: 'button', class: 'link-btn', onclick: () => refresh(true) }, 'Retry');
    parts.push(uiIcon('alert', 18), h('span', null, `${describeError(lastError)} Showing data from ${timeAgo(result.savedAt)}.`), retry);
  } else if (result && result.freshness === 'outdated' && !loading) {
    tone = 'warn';
    parts.push(uiIcon('clock', 18), h('span', null, `This forecast is from ${timeAgo(result.savedAt)}.`));
  }
  el.banner.hidden = parts.length === 0;
  el.banner.dataset.tone = tone;
  el.banner.replaceChildren(...parts);
}

function updateFreshness() {
  if (!result) {
    el.freshness.textContent = '';
    el.refresh.hidden = true;
    return;
  }
  el.freshness.textContent = loading ? 'Updating…' : `Updated ${timeAgo(result.savedAt)}`;
  el.freshness.title = new Date(result.savedAt).toLocaleString();
  el.refresh.hidden = loading;
  const clock = el.heroBody.querySelector('[data-clock]');
  if (clock) clock.textContent = formatTime(Math.floor(Date.now() / 1000), { timeZone: result.bundle.forecast.timezone, clock: settings.clock });
}

function updateSaveButton() {
  if (!place) return;
  const saved = places.isSaved(place.id);
  el.save.setAttribute('aria-pressed', String(saved));
  el.save.setAttribute('aria-label', saved ? `Remove ${place.name} from saved places` : `Save ${place.name}`);
  el.save.title = saved ? 'Saved' : 'Save place';
  el.save.replaceChildren(uiIcon('star', 20, saved));
}

function renderPlacesBar() {
  renderPlaces(el.placesNav, places.saved, place?.id ?? null, settings, {
    select: (p) => selectPlace(p),
    remove: (p) => {
      places.unsave(p.id);
      toast(`Removed ${p.name}`);
    },
  });
}

function render() {
  if (!result || !place) return;
  const bundle: WeatherBundle = result.bundle;
  const ctx = makeCtx(bundle, settings);
  const c = bundle.forecast.current;

  el.placeName.textContent = place.name;
  el.placeDetail.textContent = place.detail;
  el.heroBody.replaceChildren(renderCurrent(ctx));
  const alerts = renderAlerts(bundle.alerts, ctx.time);
  el.alerts.replaceChildren(...(alerts ? [alerts] : []));
  // Keep the hourly scroll position when re-rendering (e.g. unit change).
  const prevScroll = el.hourly.querySelector('.hourly-scroll')?.scrollLeft ?? 0;
  el.hourly.replaceChildren(renderHourly(ctx));
  const scroller = el.hourly.querySelector('.hourly-scroll');
  if (scroller) scroller.scrollLeft = prevScroll;
  el.daily.replaceChildren(renderDaily(ctx));
  el.details.replaceChildren(renderDetails(ctx));

  const theme = themeFor(c.weatherCode, c.isDay);
  document.body.dataset.theme = theme;
  el.themeMeta?.setAttribute('content', getComputedStyle(document.body).getPropertyValue('--theme-color').trim() || '#1d2440');
  document.title = `${formatTemp(c.temperature, settings)} ${conditionLabel(c.weatherCode, c.isDay)} · ${place.name} — Weather`;

  updateSaveButton();
  updateFreshness();
  updateBanner();
  renderPlacesBar();
  showView('weather');
}

// ---------------------------------------------------------------- data
const loader = new WeatherLoader({
  onData(r) {
    // Name from the cache may be more precise (e.g. reverse geocoded) — keep the one we selected.
    result = r;
    if (!r.fromCache) lastError = null;
    render();
  },
  onLoading(isLoading) {
    loading = isLoading;
    if (isLoading && !result) showView('loading');
    el.refresh.disabled = isLoading;
    updateFreshness();
    updateBanner();
  },
  onError(err, hadCache) {
    lastError = err;
    if (!hadCache) {
      el.errorMsg.textContent = describeError(err);
      showView('error');
    }
    updateBanner();
  },
});

function placeToUrl(p: Place) {
  const url = new URL(location.href);
  url.search = '';
  url.searchParams.set('lat', p.latitude.toFixed(4));
  url.searchParams.set('lon', p.longitude.toFixed(4));
  url.searchParams.set('name', p.name);
  if (p.detail) url.searchParams.set('detail', p.detail);
  return url;
}

function placeFromUrl(): Place | null {
  const q = new URLSearchParams(location.search);
  const lat = Number(q.get('lat'));
  const lon = Number(q.get('lon'));
  if (!q.has('lat') || !q.has('lon') || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return {
    id: placeId(lat, lon),
    name: (q.get('name') ?? '').slice(0, 80) || `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
    detail: (q.get('detail') ?? '').slice(0, 120),
    latitude: lat,
    longitude: lon,
  };
}

function selectPlace(p: Place, { push = true, force = false } = {}) {
  const changed = place?.id !== p.id;
  place = p;
  if (changed) {
    result = null;
    lastError = null;
  }
  places.addRecent(p);
  const url = placeToUrl(p);
  if (url.href !== location.href) {
    history[push && changed ? 'pushState' : 'replaceState']({ id: p.id }, '', url);
  }
  lastAttempt = Date.now();
  void loader.load(p, { force });
  if (changed) el.main.focus({ preventScroll: true });
}

/** Back to the start screen (search, location, recent & popular places). */
function goHome({ push = true } = {}) {
  loader.cancel();
  place = null;
  result = null;
  lastError = null;
  loading = false;
  const url = new URL(location.href);
  url.search = '';
  if (url.href !== location.href) history[push ? 'pushState' : 'replaceState']({ home: true }, '', url);
  document.title = 'Weather Forecasts';
  document.body.dataset.theme = 'default';
  el.themeMeta?.setAttribute('content', '#1d2440');
  renderWelcomeRecent();
  showView('welcome');
  updateFreshness();
  updateBanner();
  renderPlacesBar();
  el.main.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

function refresh(force = false) {
  if (!place) return;
  lastAttempt = Date.now();
  void loader.load(place, { force });
}

/** Background refresh: only when visible, online, data stale, and not hammering after errors. */
function maybeAutoRefresh() {
  if (!place || loading || document.hidden || !navigator.onLine) return;
  const age = result ? Date.now() - result.savedAt : Infinity;
  if (age < FRESH_MS) return;
  const backoff = lastError instanceof HttpError && lastError.retryAfter ? lastError.retryAfter * 1000 : 5 * 60 * 1000;
  if (lastError && Date.now() - lastAttempt < backoff) return;
  refresh(true);
}

// ---------------------------------------------------------------- geolocation
function geoErrorMessage(err: GeolocationPositionError): string {
  switch (err.code) {
    case err.PERMISSION_DENIED:
      return 'Location access is blocked. Search for a city instead, or allow location for this site in your browser settings.';
    case err.TIMEOUT:
      return 'Finding your location took too long. Try again or search for a city.';
    default:
      return 'Your location isn’t available right now. Search for a city instead.';
  }
}

function locate() {
  if (!('geolocation' in navigator)) {
    toast('Location isn’t supported in this browser. Search for a city instead.');
    return;
  }
  el.locate.disabled = true;
  el.welcomeLocate.disabled = true;
  el.locate.classList.add('is-busy');
  toast('Finding your location…');
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const { latitude, longitude } = pos.coords;
      const base: Place = {
        id: placeId(latitude, longitude),
        name: 'Current location',
        detail: `${latitude.toFixed(2)}, ${longitude.toFixed(2)}`,
        latitude,
        longitude,
      };
      selectPlace(base);
      const named = await reverseGeocodeDevice(latitude, longitude, navigator.language.split('-')[0]);
      if (place?.id === named.id && named.name !== base.name) {
        place = named;
        places.rename(named);
        history.replaceState({ id: named.id }, '', placeToUrl(named));
        render();
      }
      finishLocate();
    },
    (err) => {
      toast(geoErrorMessage(err));
      finishLocate();
    },
    { enableHighAccuracy: false, timeout: 12_000, maximumAge: 5 * 60 * 1000 },
  );
}

function finishLocate() {
  el.locate.disabled = false;
  el.welcomeLocate.disabled = false;
  el.locate.classList.remove('is-busy');
}

// ---------------------------------------------------------------- settings
function syncSettingsForm() {
  for (const [name, value] of Object.entries(settings)) {
    const input = el.settingsForm.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`);
    if (input) input.checked = true;
  }
}

el.settingsForm.addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.type !== 'radio') return;
  settings = { ...settings, [t.name]: t.value } as Settings;
  saveSettings(settings);
  render(); // unit changes never hit the network
});

el.settingsBtn.addEventListener('click', () => {
  syncSettingsForm();
  el.dialog.showModal();
});

byId('clear-recent').addEventListener('click', () => {
  places.clearRecent();
  toast('Recent places cleared');
});

// ---------------------------------------------------------------- actions
el.save.addEventListener('click', () => {
  if (!place) return;
  if (places.isSaved(place.id)) {
    places.unsave(place.id);
    toast(`Removed ${place.name} from saved places`);
  } else if (places.save(place)) {
    toast(`Saved ${place.name}`);
  } else {
    toast('You can save up to 12 places. Remove one first.');
  }
});

el.share.addEventListener('click', async () => {
  if (!place) return;
  const url = placeToUrl(place).href;
  try {
    if (navigator.share) {
      await navigator.share({ title: `Weather for ${place.name}`, url });
    } else {
      await navigator.clipboard.writeText(url);
      toast('Link copied');
    }
  } catch (err) {
    if ((err as DOMException)?.name !== 'AbortError') toast('Couldn’t share this link.');
  }
});

el.refresh.addEventListener('click', () => refresh(true));
byId('error-retry').addEventListener('click', () => refresh(true));
el.locate.addEventListener('click', locate);
el.welcomeLocate.addEventListener('click', locate);

places.subscribe(() => {
  updateSaveButton();
  renderPlacesBar();
});

createSearch({
  input: byId<HTMLInputElement>('search-input'),
  list: byId<HTMLUListElement>('search-list'),
  status: byId('search-status'),
  form: byId<HTMLFormElement>('search-form'),
  onSelect: (p) => selectPlace(p),
  recent: () => places.recent.filter((p) => p.id !== place?.id),
  language: () => navigator.language.split('-')[0] ?? 'en',
});

/** Recently viewed places on the start screen, so going "home" never strands you. */
function renderWelcomeRecent() {
  const box = byId('welcome-recent');
  const recent = places.recent.slice(0, 4);
  box.hidden = recent.length === 0;
  box.replaceChildren(
    ...(recent.length
      ? [
          h('h2', { class: 'welcome-label' }, 'Recent'),
          h(
            'div',
            { class: 'suggest' },
            recent.map((p) =>
              h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => selectPlace(p) }, p.name),
            ),
          ),
        ]
      : []),
  );
}

// Popular cities on the welcome screen (no requests until clicked).
const SUGGESTED: Array<[string, string, number, number]> = [
  ['London', 'England, United Kingdom', 51.5085, -0.1257],
  ['New York', 'New York, United States', 40.7143, -74.006],
  ['Tokyo', 'Japan', 35.6895, 139.6917],
  ['Mumbai', 'Maharashtra, India', 19.0728, 72.8826],
  ['Sydney', 'New South Wales, Australia', -33.8678, 151.2073],
];
byId('welcome-suggest').replaceChildren(
  ...SUGGESTED.map(([name, detail, latitude, longitude]) =>
    h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => selectPlace({ id: placeId(latitude, longitude), name, detail, latitude, longitude }) }, name),
  ),
);

// ---------------------------------------------------------------- lifecycle
window.addEventListener('popstate', () => {
  const p = placeFromUrl();
  if (p) selectPlace(p, { push: false });
  else goHome({ push: false });
});
byId<HTMLAnchorElement>('brand').addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // let "open in new tab" work
  e.preventDefault();
  goHome();
});
window.addEventListener('online', () => {
  updateBanner();
  maybeAutoRefresh();
});
window.addEventListener('offline', updateBanner);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    if (result) result = { ...result, freshness: freshness(result.savedAt) };
    updateFreshness();
    maybeAutoRefresh();
  }
});
setInterval(() => {
  if (document.hidden) return;
  if (result) result = { ...result, freshness: freshness(result.savedAt) };
  updateFreshness();
  updateBanner();
  maybeAutoRefresh();
}, 60_000);

// ---------------------------------------------------------------- start
const fromUrl = placeFromUrl();
const initial = fromUrl ?? places.last();
if (initial) {
  // Prefer the richer stored record (e.g. country code for alerts) when it matches.
  const known = [...places.saved, ...places.recent].find((p) => p.id === initial.id);
  const start = known ? { ...known, ...(fromUrl ? { name: initial.name, detail: initial.detail || known.detail } : {}) } : initial;
  if (fromUrl) {
    selectPlace(start, { push: false });
  } else {
    // Returning visitor on the bare URL: keep that entry as "home" so Back returns to it.
    history.replaceState({ home: true }, '', location.href);
    selectPlace(start, { push: true });
  }
} else {
  renderWelcomeRecent();
  showView('welcome');
  updateBanner();
}
renderPlacesBar();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      /* offline support is a progressive enhancement */
    });
  });
}
