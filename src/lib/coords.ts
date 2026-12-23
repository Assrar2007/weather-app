/** Parses "lat,lon" or "lat lon" input (e.g. "48.85, 2.35"). Returns null if not coordinates. */
export function parseCoords(input: string): { latitude: number; longitude: number } | null {
  const m = input.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const latitude = Number(m[1]);
  const longitude = Number(m[2]);
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}
