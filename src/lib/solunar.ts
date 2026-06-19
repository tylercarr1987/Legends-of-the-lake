import SunCalc from 'suncalc';
import { ratingLabel, type SolunarPeriod } from './constants';

// =============================================================================
// Pure solunar engine (§4). No DOM, no network — runs fully on-device/offline.
// All times are real Date objects (UTC instants); the display layer formats
// them in the user's local zone. Everything derives from the passed lat/lng.
// =============================================================================

const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

export interface MoonInfo {
  rise: Date | null;
  set: Date | null;
  alwaysUp: boolean;
  alwaysDown: boolean;
  /** 0 new … 0.5 full … 1 new (SunCalc phase) */
  phase: number;
  /** illuminated fraction 0..1 */
  fraction: number;
  label: string;
  emoji: string;
}

export interface SolunarWindow {
  type: 'major' | 'minor';
  center: Date;
  start: Date;
  end: Date;
}

export interface SolunarDay {
  date: Date;
  sun: { dawn: Date; sunrise: Date; sunset: Date; dusk: Date };
  moon: MoonInfo;
  transit: Date;
  underfoot: Date;
  windows: SolunarWindow[];
  majors: SolunarWindow[];
  minors: SolunarWindow[];
  rating: number;
  label: string;
}

const MOON_PHASES = [
  { max: 0.0625, label: 'New Moon', emoji: '🌑' },
  { max: 0.1875, label: 'Waxing Crescent', emoji: '🌒' },
  { max: 0.3125, label: 'First Quarter', emoji: '🌓' },
  { max: 0.4375, label: 'Waxing Gibbous', emoji: '🌔' },
  { max: 0.5625, label: 'Full Moon', emoji: '🌕' },
  { max: 0.6875, label: 'Waning Gibbous', emoji: '🌖' },
  { max: 0.8125, label: 'Last Quarter', emoji: '🌗' },
  { max: 0.9375, label: 'Waning Crescent', emoji: '🌘' },
];

export function moonPhaseLabel(phase: number): { label: string; emoji: string } {
  const p = ((phase % 1) + 1) % 1;
  for (const m of MOON_PHASES) if (p <= m.max) return m;
  return MOON_PHASES[0];
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

// Scan the 24h day in 10-min steps (§4): max altitude = transit (overhead),
// min altitude = underfoot. Refine each extreme to the minute for a clean center.
export function findLunarExtremes(date: Date, lat: number, lng: number) {
  const start = startOfLocalDay(date).getTime();
  const step = 10 * MINUTE;
  let maxAlt = -Infinity;
  let minAlt = Infinity;
  let transitT = start;
  let underfootT = start;

  for (let t = start; t <= start + 24 * HOUR; t += step) {
    const alt = SunCalc.getMoonPosition(new Date(t), lat, lng).altitude;
    if (alt > maxAlt) {
      maxAlt = alt;
      transitT = t;
    }
    if (alt < minAlt) {
      minAlt = alt;
      underfootT = t;
    }
  }

  const refine = (centerT: number, wantMax: boolean) => {
    let bestT = centerT;
    let bestAlt = wantMax ? -Infinity : Infinity;
    for (let t = centerT - step; t <= centerT + step; t += MINUTE) {
      const alt = SunCalc.getMoonPosition(new Date(t), lat, lng).altitude;
      if (wantMax ? alt > bestAlt : alt < bestAlt) {
        bestAlt = alt;
        bestT = t;
      }
    }
    return new Date(bestT);
  };

  return { transit: refine(transitT, true), underfoot: refine(underfootT, false) };
}

function window(
  center: Date | null,
  halfMinutes: number,
  type: 'major' | 'minor',
): SolunarWindow | null {
  if (!center || isNaN(center.getTime())) return null;
  return {
    type,
    center,
    start: new Date(center.getTime() - halfMinutes * MINUTE),
    end: new Date(center.getTime() + halfMinutes * MINUTE),
  };
}

function overlaps(w: SolunarWindow, instant: number): boolean {
  return instant >= w.start.getTime() && instant <= w.end.getTime();
}

// Full solunar breakdown for a given day + location.
export function computeSolunar(date: Date, lat: number, lng: number): SolunarDay {
  const noon = startOfLocalDay(date);
  noon.setHours(12); // local noon for a stable phase/illumination read
  const times = SunCalc.getTimes(date, lat, lng);
  const moonTimes = SunCalc.getMoonTimes(startOfLocalDay(date), lat, lng, true);
  const illum = SunCalc.getMoonIllumination(noon);
  const { transit, underfoot } = findLunarExtremes(date, lat, lng);

  // Major periods (2): ±60 min on transit & underfoot.
  const majors = [window(transit, 60, 'major'), window(underfoot, 60, 'major')].filter(
    Boolean,
  ) as SolunarWindow[];
  // Minor periods (2): ±30 min on moonrise & moonset.
  const minors = [
    window(moonTimes.rise ?? null, 30, 'minor'),
    window(moonTimes.set ?? null, 30, 'minor'),
  ].filter(Boolean) as SolunarWindow[];

  // ---- day rating (0–100), §4 ---------------------------------------------
  // Strongest at new & full moon, weakest at the quarters.
  const f = illum.fraction; // illuminated fraction 0..1
  const peakStrength = 1 - 2 * Math.min(f, 1 - f); // 1 at new/full, 0 at quarter
  let rating = Math.round(40 + 60 * peakStrength);

  // Small bonus when a major overlaps sunrise/sunset (dawn/dusk feeding edge).
  const sunEvents = [times.sunrise.getTime(), times.sunset.getTime()];
  const majorOnSunEdge = majors.some((w) => sunEvents.some((t) => overlaps(w, t)));
  if (majorOnSunEdge) rating = Math.min(100, rating + 4);

  return {
    date: startOfLocalDay(date),
    sun: { dawn: times.dawn, sunrise: times.sunrise, sunset: times.sunset, dusk: times.dusk },
    moon: {
      rise: moonTimes.rise ?? null,
      set: moonTimes.set ?? null,
      alwaysUp: !!moonTimes.alwaysUp,
      alwaysDown: !!moonTimes.alwaysDown,
      phase: illum.phase,
      fraction: illum.fraction,
      ...moonPhaseLabel(illum.phase),
    },
    transit,
    underfoot,
    windows: [...majors, ...minors].sort((a, b) => a.start.getTime() - b.start.getTime()),
    majors,
    minors,
    rating,
    label: ratingLabel(rating),
  };
}

// Tag any instant as 'major' | 'minor' | 'off' for catch records (§4).
export function classifyTime(timestamp: Date | number, lat: number, lng: number): SolunarPeriod {
  const when = timestamp instanceof Date ? timestamp : new Date(timestamp);
  const day = computeSolunar(when, lat, lng);
  const t = when.getTime();
  if (day.majors.some((w) => overlaps(w, t))) return 'major';
  if (day.minors.some((w) => overlaps(w, t))) return 'minor';
  return 'off';
}

// The next window starting after `from` (for "next peak in Xh Ym").
export function nextWindow(day: SolunarDay, from: Date): SolunarWindow | null {
  const t = from.getTime();
  const upcoming = day.windows
    .filter((w) => w.start.getTime() > t)
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  return upcoming[0] ?? null;
}

// Is `from` currently inside a window?
export function activeWindow(day: SolunarDay, from: Date): SolunarWindow | null {
  const t = from.getTime();
  return day.windows.find((w) => overlaps(w, t)) ?? null;
}
