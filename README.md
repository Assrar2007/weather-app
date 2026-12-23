# weather-app

Fast, accessible weather for any place on Earth, with current conditions, a 48-hour chart, a 10-day forecast, air quality and (in the US) official weather alerts.

**Live:** https://assrar2007.github.io/weather-app/

It's a static site with no backend and no API keys, hosted on GitHub Pages.

## Features

- **Current conditions:** temperature, feels-like, condition, today's high/low, and a plain-language precipitation outlook (e.g. "Rain likely around 3 PM (60% chance)").
- **Next 48 hours:** an SVG chart of temperature and chance of precipitation with condition icons and day separators. It scrolls by keyboard and has a full text equivalent for screen readers.
- **10-day forecast:** temperature range bars on a shared scale, a marker for the current temperature, and precipitation chance. Expand any day for rain totals, wind and gusts, UV, sunrise/sunset and daylight.
- **Details:** air quality (US AQI, or European AQI as a fallback) with PM2.5, UV index with advice, wind with direction arrow and gusts, humidity with dew-point comfort, precipitation, visibility, pressure, cloud cover, and sunrise/sunset with the sun's position.
- **Weather alerts:** active National Weather Service alerts for US locations, sorted by severity with full text and "what to do" instructions. Outside the US the section is hidden rather than implying "no alerts".
- **Search:**
  - An accessible combobox with debounced suggestions and full keyboard support.
  - Direct `lat, lon` input.
  - A "no matches" state that screen readers announce.
- **Current location:** a single tap. Location is requested only when you ask. Denied, unavailable and timed-out cases each get a clear message.
- **Saved and recent places:** star up to 12 places and switch between them with chips, which show cached temperatures without extra requests. Recent places appear when you focus the search box.
- **Units:** °C/°F, km/h, mph, m/s or knots, mm & hPa or in & inHg, and a 12/24-hour or automatic clock. Defaults follow your browser locale. Switching units never refetches.
- **Local time everywhere:** every time is shown in the *location's* time zone, along with how far ahead of or behind you it is.
- **Shareable links:** the URL always reflects the place (`?lat=…&lon=…&name=…`). Back/forward work, and the share button uses the Web Share API or copies the link.
- **Weather-aware look:** the background shifts for clear day or night, clouds, rain, storm, snow and fog. Subtle rain and snow effects switch off under `prefers-reduced-motion`.
- **Resilient states:**
  - A loading skeleton.
  - Stale-while-revalidate data with an "Updated 5 min ago" label.
  - A warning when data is more than an hour old.
  - An offline banner.
  - Rate-limit messages that honour `Retry-After`.
  - Provider outages keep the last good forecast on screen with a Retry button.
- **Installable PWA:** a web manifest and a small service worker that caches the app shell for offline use.

## Architecture

```
index.html             static shell (semantic landmarks, settings <dialog>)
src/
  main.ts              app controller: views, URL state, refresh policy, geolocation
  types.ts             normalised data model (provider-independent)
  api/                 provider adapters → normalised types
    http.ts            fetch wrapper: timeout, 1 retry w/ backoff, 429/Retry-After, in-flight de-dupe
    openMeteo.ts       forecast + air quality
    geocoding.ts       place search (Open-Meteo) + device reverse geocoding (BigDataCloud)
    alerts.ts          NWS alerts (US only)
  lib/                 pure logic: cache, units, time zones, WMO codes, indices, outlook text
  state/               settings, saved/recent places, WeatherLoader (SWR + cancellation)
  ui/                  DOM rendering with a tiny h() helper; hand-built SVG icons and chart
  styles/main.css      design tokens + weather themes
public/                icon, manifest, service worker (copied as-is)
tests/                 Vitest + jsdom
```

- **Stack:** Vite 8, TypeScript 6.0 (strict), with no UI framework. The shipped bundle is about 18 kB of JS and 5 kB of CSS (gzipped), with no fonts, images or chart libraries.
- **Rendering:** all provider text is inserted with `textContent` through `h()`. ESLint forbids `innerHTML`, `outerHTML` and `insertAdjacentHTML`.
- **Requests:**
  - Each place load makes up to 3 parallel requests: forecast (required), plus air quality and alerts (best effort; alerts only for US locations).
  - Responses are cached in `localStorage` for 10 minutes. Requests are de-duplicated, and a new selection aborts any in-flight load.
  - Auto-refresh runs only while the tab is visible and online, at most every 10 minutes, and backs off after errors.

## Data providers & attribution

| Data | Provider | Key? | Terms |
| --- | --- | --- | --- |
| Forecast, current conditions, air quality | [Open-Meteo](https://open-meteo.com/) | No | Free for **non-commercial** use (< 10,000 calls/day); data under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), so attribution is required (shown in the footer). Commercial use requires a paid API key. |
| Place search | Open-Meteo Geocoding ([GeoNames](https://www.geonames.org/) data) | No | CC BY 4.0 |
| Weather alerts (US) | [NOAA National Weather Service](https://www.weather.gov/documentation/services-web-api) | No | Public domain. Only US points are supported. |
| Name for "current location" | [BigDataCloud](https://www.bigdatacloud.com/free-api/free-reverse-geocode-to-city-api) client-side reverse geocoding | No | Free only when called from the browser with the device's own geolocation, which is the only way this app uses it. Falls back to "Current location" if unavailable. |

**Not included, on purpose:**
- **Precipitation radar:** it needs a map library (a large bundle) plus a tile provider with its own terms and limits.
- **Home-screen widgets:** not possible for a web app.

### About API keys

v1 called WeatherAPI.com with a key embedded in `index.html`. The key is still in this repository's git history. **Revoke or regenerate it in your WeatherAPI.com dashboard**; v2 no longer uses it.

Any key shipped to a static site is public. If you ever switch to a provider that needs a key, keep it server-side:
- Deploy a tiny proxy (e.g. a Cloudflare Worker or Vercel/Netlify function) that adds the key and caches responses.
- Restrict the proxy's CORS to your Pages origin and rate-limit it.
- Point `src/api/*` at the proxy.

This moves hosting beyond GitHub Pages alone, and the CSP `connect-src` in `vite.config.ts` must list the proxy's origin.

## Development

Requires Node 22.12+ (CI uses Node 24).

```sh
npm install
npm run dev          # http://localhost:5173/weather-app/
npm test             # unit + DOM tests (Vitest, jsdom)
npm run lint         # ESLint (typescript-eslint)
npm run typecheck    # tsc --noEmit
npm run build        # type-check + production build to dist/
npm run preview      # serve dist/ locally
npm run check        # everything CI runs
```

TypeScript is pinned to 6.0.x because typescript-eslint 8 supports TypeScript only up to 6.0.

### Configuration

- `BASE_PATH`: the public base path (default `/weather-app/`). Use `BASE_PATH=/ npm run build` for a custom domain or root hosting.
- No environment secrets are needed.

### Security

The production build injects a Content Security Policy meta tag (GitHub Pages can't set headers):
- `script-src` and `style-src` are restricted to `'self'`.
- `connect-src` is restricted to the provider origins listed in `vite.config.ts`.

If you add a provider, add its origin there.

## Deployment (GitHub Pages)

`.github/workflows/deploy.yml` runs on every push and PR. Each run does type-check, lint, tests and build. Pushes to `main` then deploy `dist/` to Pages.

One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions** (instead of "Deploy from a branch"). The old branch mode would serve the unbuilt source `index.html`, which doesn't work.

## Accessibility

- Semantic landmarks, a skip link, and one `h1` per view.
- The search combobox follows the WAI-ARIA list-autocomplete pattern.
- Native `<details>` and `<dialog>` handle keyboard and focus.
- Status, banners and toasts are announced through live regions.
- Charts are `aria-hidden` and have text equivalents; meters use `role="meter"`.
- Every control has a visible focus ring and is at least 44 px tall.
- Supports `prefers-reduced-motion` and forced-colors mode.
