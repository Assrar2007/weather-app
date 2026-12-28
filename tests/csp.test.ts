import { describe, expect, it } from 'vitest';
import { CONNECT, CSP } from '../csp';
import { NWS_ALERTS_URL } from '../src/api/alerts';
import { GEOCODING_URL, REVERSE_URL } from '../src/api/geocoding';
import { AIR_QUALITY_URL, FORECAST_URL } from '../src/api/openMeteo';

describe('content security policy', () => {
  it('allows every provider the app calls', () => {
    for (const url of [FORECAST_URL, AIR_QUALITY_URL, GEOCODING_URL, REVERSE_URL, NWS_ALERTS_URL]) {
      expect(CONNECT).toContain(new URL(url).origin);
    }
  });

  it('allows the hosts BigDataCloud redirects browsers to', () => {
    expect(CONNECT).toEqual(expect.arrayContaining(['https://api-bdc.io', 'https://api-bdc.net']));
  });

  it('keeps scripts and styles same-origin only', () => {
    expect(CSP).toContain("script-src 'self';");
    expect(CSP).toContain("style-src 'self';");
    expect(CSP).not.toContain('unsafe-inline');
  });
});
