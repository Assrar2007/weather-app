/**
 * Content Security Policy for the production build. tests/csp.test.ts checks
 * that every provider URL in src/api/* is allowed here.
 */

/** Every third-party origin the app talks to. */
export const CONNECT = [
  'https://api.open-meteo.com',
  'https://air-quality-api.open-meteo.com',
  'https://geocoding-api.open-meteo.com',
  'https://api.weather.gov',
  // BigDataCloud may redirect browsers to its api-bdc.* hosts; CSP checks every redirect hop.
  'https://api.bigdatacloud.net',
  'https://api-bdc.io',
  'https://api-bdc.net',
];

export const CSP = [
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
