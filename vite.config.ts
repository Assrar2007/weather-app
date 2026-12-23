/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

// GitHub Pages serves this project from /weather-app/. Override with BASE_PATH
// (e.g. BASE_PATH=/ for a custom domain or other static hosting).
const base = process.env.BASE_PATH ?? '/weather-app/';

/** Every third-party origin the app talks to. Keep in sync with src/api/*. */
const CONNECT = [
  'https://api.open-meteo.com',
  'https://air-quality-api.open-meteo.com',
  'https://geocoding-api.open-meteo.com',
  'https://api.weather.gov',
  'https://api.bigdatacloud.net',
];

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  `connect-src 'self' ${CONNECT.join(' ')}`,
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

/**
 * Production-only Content Security Policy (GitHub Pages can't set headers, so
 * it goes in a meta tag). Not applied in dev because Vite injects inline styles.
 */
function csp(): Plugin {
  return {
    name: 'inject-csp',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      // Insert right after <meta charset> (which must stay first) and before any script.
      handler: (html) => {
        const tags =
          `\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />` +
          '\n    <meta name="referrer" content="strict-origin-when-cross-origin" />';
        const charset = /<meta charset="utf-8" \/>/i;
        if (!charset.test(html)) throw new Error('index.html must start <head> with <meta charset="utf-8" />');
        return html.replace(charset, (m) => m + tags);
      },
    },
  };
}

export default defineConfig({
  base,
  plugins: [csp()],
  build: {
    target: 'es2022',
    sourcemap: true,
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
    restoreMocks: true,
  },
});
