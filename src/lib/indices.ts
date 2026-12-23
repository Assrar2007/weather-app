/** Categories for UV index (WHO) and air quality (US EPA AQI, EU EAQI). */

export type Level = 'good' | 'moderate' | 'high' | 'very-high' | 'extreme';

export interface Category {
  label: string;
  level: Level;
  advice: string;
}

export function uvCategory(uv: number): Category {
  if (uv < 3) return { label: 'Low', level: 'good', advice: 'No protection needed for most people.' };
  if (uv < 6) return { label: 'Moderate', level: 'moderate', advice: 'Seek shade around midday; use sunscreen.' };
  if (uv < 8) return { label: 'High', level: 'high', advice: 'Reduce sun exposure between 10 am and 4 pm.' };
  if (uv < 11) return { label: 'Very high', level: 'very-high', advice: 'Extra protection needed; avoid midday sun.' };
  return { label: 'Extreme', level: 'extreme', advice: 'Avoid being outside during midday hours.' };
}

export function usAqiCategory(aqi: number): Category {
  if (aqi <= 50) return { label: 'Good', level: 'good', advice: 'Air quality is satisfactory.' };
  if (aqi <= 100)
    return { label: 'Moderate', level: 'moderate', advice: 'Unusually sensitive people should limit long outdoor exertion.' };
  if (aqi <= 150)
    return { label: 'Unhealthy for sensitive groups', level: 'high', advice: 'Sensitive groups should reduce outdoor exertion.' };
  if (aqi <= 200) return { label: 'Unhealthy', level: 'very-high', advice: 'Everyone should reduce prolonged outdoor exertion.' };
  if (aqi <= 300) return { label: 'Very unhealthy', level: 'extreme', advice: 'Avoid prolonged outdoor exertion.' };
  return { label: 'Hazardous', level: 'extreme', advice: 'Everyone should avoid outdoor activity.' };
}

export function euAqiCategory(aqi: number): Category {
  if (aqi <= 20) return { label: 'Good', level: 'good', advice: 'Enjoy your usual outdoor activities.' };
  if (aqi <= 40) return { label: 'Fair', level: 'good', advice: 'Enjoy your usual outdoor activities.' };
  if (aqi <= 60) return { label: 'Moderate', level: 'moderate', advice: 'Sensitive people may consider reducing intense activity.' };
  if (aqi <= 80) return { label: 'Poor', level: 'high', advice: 'Consider reducing intense outdoor activity.' };
  if (aqi <= 100) return { label: 'Very poor', level: 'very-high', advice: 'Reduce physical activity outdoors.' };
  return { label: 'Extremely poor', level: 'extreme', advice: 'Avoid outdoor physical activity.' };
}

/** Plain-language humidity comfort from dew point (°C). */
export function dewPointComfort(dewC: number): string {
  if (dewC < 10) return 'Dry and comfortable';
  if (dewC < 16) return 'Comfortable';
  if (dewC < 19) return 'Slightly humid';
  if (dewC < 22) return 'Humid';
  return 'Very humid and muggy';
}

export function visibilityLabel(m: number): string {
  if (m >= 10_000) return 'Clear view';
  if (m >= 4_000) return 'Slightly hazy';
  if (m >= 1_000) return 'Haze or mist';
  return 'Poor — fog likely';
}

export function pressureLabel(hpa: number): string {
  if (hpa < 1000) return 'Low — unsettled';
  if (hpa > 1025) return 'High — settled';
  return 'Normal';
}
