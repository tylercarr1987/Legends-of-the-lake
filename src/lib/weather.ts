import type { PressureTrend } from './constants';

// =============================================================================
// Open-Meteo (free, keyless). Two jobs:
//   1. snapshotWeather()  — current conditions + pressure trend at catch save (§7).
//   2. getWeekForecast()  — 7-day daily outlook for the forecast screen (§5),
//      cached in localStorage so it still renders with no signal.
// Every call fails soft: a save (or render) never blocks on the network.
// =============================================================================

const HPA_TO_INHG = 0.02953;
const FORECAST_TTL_MS = 3 * 60 * 60 * 1000; // 3h

export interface WeatherSnapshot {
  airTempC: number;
  weatherCode: number;
  conditions: string;
  windKmh: number;
  windDir: string | null;
  cloudPct: number;
  pressureHpa: number;
  pressureTrend: PressureTrend;
  fetchedAt: string;
}

export interface ForecastDay {
  date: string; // YYYY-MM-DD (local)
  weatherCode: number;
  conditions: string;
  highC: number;
  lowC: number;
  windKmh: number;
  windDir: string | null;
  cloudPct: number;
  precipChance: number; // %
  pressureHpa: number; // midday
  pressureTrend: PressureTrend; // across the day
}

export interface WeekForecast {
  fetchedAt: string;
  timezone: string;
  days: ForecastDay[];
}

const WEATHER_CODES: Record<number, string> = {
  0: 'Clear',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Rime fog',
  51: 'Light drizzle',
  53: 'Drizzle',
  55: 'Heavy drizzle',
  56: 'Freezing drizzle',
  57: 'Freezing drizzle',
  61: 'Light rain',
  63: 'Rain',
  65: 'Heavy rain',
  66: 'Freezing rain',
  67: 'Freezing rain',
  71: 'Light snow',
  73: 'Snow',
  75: 'Heavy snow',
  77: 'Snow grains',
  80: 'Rain showers',
  81: 'Rain showers',
  82: 'Violent showers',
  85: 'Snow showers',
  86: 'Snow showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm w/ hail',
  99: 'Thunderstorm w/ hail',
};

export function weatherCodeLabel(code: number): string {
  return WEATHER_CODES[code] ?? 'Unknown';
}

function degToCompass(deg: number | null | undefined): string | null {
  if (deg == null) return null;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

export function hpaToInHg(hpa: number | null | undefined): number | null {
  return hpa == null ? null : Math.round(hpa * HPA_TO_INHG * 100) / 100;
}

function classifyTrend(deltaHpa: number | null): PressureTrend {
  if (deltaHpa == null) return 'steady';
  if (deltaHpa > 1) return 'rising';
  if (deltaHpa < -1) return 'falling';
  return 'steady';
}

function fetchWithTimeout(url: string, ms = 7000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(url, { signal: controller.signal }).finally(() => clearTimeout(timer));
}

// Current weather + 3h pressure trend for a coordinate. Null on any failure.
export async function snapshotWeather(
  lat: number,
  lng: number,
): Promise<WeatherSnapshot | null> {
  if (lat == null || lng == null) return null;
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lng.toFixed(4),
    current:
      'temperature_2m,weather_code,wind_speed_10m,wind_direction_10m,cloud_cover,surface_pressure',
    hourly: 'surface_pressure',
    past_hours: '4',
    forecast_hours: '1',
    wind_speed_unit: 'kmh',
    timezone: 'auto',
  });
  try {
    const res = await fetchWithTimeout(`https://api.open-meteo.com/v1/forecast?${params}`);
    if (!res.ok) return null;
    const data = await res.json();
    const cur = data.current;
    if (!cur) return null;

    let trend: PressureTrend = 'steady';
    const hp: number[] | undefined = data.hourly?.surface_pressure;
    if (Array.isArray(hp) && hp.length >= 4) {
      trend = classifyTrend(hp[hp.length - 1] - hp[Math.max(0, hp.length - 4)]);
    }

    return {
      airTempC: Math.round(cur.temperature_2m),
      weatherCode: cur.weather_code,
      conditions: weatherCodeLabel(cur.weather_code),
      windKmh: Math.round(cur.wind_speed_10m),
      windDir: degToCompass(cur.wind_direction_10m),
      cloudPct: cur.cloud_cover,
      pressureHpa: Math.round(cur.surface_pressure),
      pressureTrend: trend,
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    return null; // offline / timeout — caller saves without conditions or queues
  }
}

function cacheKey(lat: number, lng: number) {
  return `lol:weekforecast:${lat.toFixed(2)},${lng.toFixed(2)}`;
}

function readCache(key: string): WeekForecast | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as WeekForecast) : null;
  } catch {
    return null;
  }
}

function writeCache(key: string, value: WeekForecast) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota / private mode — ignore */
  }
}

// 7-day daily outlook (§5). Caches the last good result so the forecast still
// renders offline (solunar always computes locally; weather serves stale).
export async function getWeekForecast(
  lat: number,
  lng: number,
  { force = false }: { force?: boolean } = {},
): Promise<WeekForecast | null> {
  if (lat == null || lng == null) return null;
  const key = cacheKey(lat, lng);
  const cached = readCache(key);
  const fresh = cached && Date.now() - new Date(cached.fetchedAt).getTime() < FORECAST_TTL_MS;
  if (cached && fresh && !force) return cached;

  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lng.toFixed(4),
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,wind_speed_10m_max,wind_direction_10m_dominant,cloud_cover_mean,precipitation_probability_max',
    hourly: 'surface_pressure',
    forecast_days: '7',
    wind_speed_unit: 'kmh',
    timezone: 'auto',
  });

  try {
    const res = await fetchWithTimeout(`https://api.open-meteo.com/v1/forecast?${params}`, 9000);
    if (!res.ok) return cached; // serve stale on failure
    const data = await res.json();
    const d = data.daily;
    if (!d?.time?.length) return cached;

    // Reduce hourly pressure → midday value + day trend per date.
    const pressureByDay = new Map<string, number[]>();
    (data.hourly?.time ?? []).forEach((iso: string, i: number) => {
      const day = iso.slice(0, 10);
      const hpa = data.hourly.surface_pressure[i];
      if (hpa == null) return;
      if (!pressureByDay.has(day)) pressureByDay.set(day, []);
      pressureByDay.get(day)!.push(hpa);
    });

    const days: ForecastDay[] = d.time.map((date: string, i: number) => {
      const series = pressureByDay.get(date) ?? [];
      const midday = series.length ? series[Math.floor(series.length / 2)] : NaN;
      const delta = series.length >= 2 ? series[series.length - 1] - series[0] : null;
      return {
        date,
        weatherCode: d.weather_code[i],
        conditions: weatherCodeLabel(d.weather_code[i]),
        highC: Math.round(d.temperature_2m_max[i]),
        lowC: Math.round(d.temperature_2m_min[i]),
        windKmh: Math.round(d.wind_speed_10m_max[i]),
        windDir: degToCompass(d.wind_direction_10m_dominant[i]),
        cloudPct: Math.round(d.cloud_cover_mean?.[i] ?? 0),
        precipChance: Math.round(d.precipitation_probability_max?.[i] ?? 0),
        pressureHpa: Math.round(midday),
        pressureTrend: classifyTrend(delta),
      };
    });

    const result: WeekForecast = {
      fetchedAt: new Date().toISOString(),
      timezone: data.timezone,
      days,
    };
    writeCache(key, result);
    return result;
  } catch {
    return cached; // offline: serve last good forecast (with its "as of" stamp)
  }
}
