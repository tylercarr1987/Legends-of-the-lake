import { getSupabaseBrowser } from './supabase/client';
import { isTrophy, speciesMeta, SPECIES } from './constants';
import { memberIds } from './groups';

// =============================================================================
// Insights engine (§8). Aggregates catches + their auto-captured conditions
// into the "when do fish bite" views: by solunar period, time of day, barometric
// trend, moon phase, and wind — plus the trophy-in-window headline and
// per-species activity profiles (the community data flywheel, §7). Reads no
// coordinates (privacy-safe).
// =============================================================================

export type InsightScope =
  | { type: 'me' }
  | { type: 'group'; groupId: string }
  | { type: 'community' };

export interface InsightCatch {
  species: string;
  length_in: number;
  caught_at: string;
  solunar_period: string | null;
  moon_phase: string | null;
  pressure_trend: string | null;
  wind_kmh: number | null;
  cloud_pct: number | null;
}

export interface Bucket {
  label: string;
  count: number;
  avg: number; // avg length (in)
  max: number; // max length (in)
  color?: string;
}

export interface SpeciesProfile {
  key: string;
  label: string;
  color: string;
  count: number;
  bestPeriod: string | null;
  bestMoon: string | null;
  bestTrend: string | null;
  bestTime: string | null;
  sentence: string;
}

export interface Insights {
  total: number;
  byPeriod: Bucket[];
  byTimeOfDay: Bucket[];
  byPressure: Bucket[];
  byMoon: Bucket[];
  byWind: Bucket[];
  trophy: { trophies: number; inWindow: number; pct: number };
  profiles: SpeciesProfile[];
}

const MOON_ORDER = [
  'New Moon',
  'Waxing Crescent',
  'First Quarter',
  'Waxing Gibbous',
  'Full Moon',
  'Waning Gibbous',
  'Last Quarter',
  'Waning Crescent',
];

const PERIOD_LABEL: Record<string, string> = { major: 'Major', minor: 'Minor', off: 'Off' };

function timeOfDay(hour: number): string {
  if (hour < 5) return 'Night';
  if (hour < 8) return 'Dawn';
  if (hour < 12) return 'Morning';
  if (hour < 16) return 'Midday';
  if (hour < 20) return 'Evening';
  return 'Night';
}
const TIME_ORDER = ['Dawn', 'Morning', 'Midday', 'Evening', 'Night'];

function windBucket(kmh: number): string {
  if (kmh < 8) return 'Calm';
  if (kmh < 19) return 'Light';
  if (kmh < 30) return 'Moderate';
  return 'Strong';
}
const WIND_ORDER = ['Calm', 'Light', 'Moderate', 'Strong'];

export async function fetchInsightCatches(scope: InsightScope): Promise<InsightCatch[]> {
  const supabase = getSupabaseBrowser();
  let q = supabase
    .from('catches')
    .select('species,length_in,caught_at,solunar_period,moon_phase,pressure_trend,wind_kmh,cloud_pct')
    .limit(5000);

  if (scope.type === 'me') {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return [];
    q = q.eq('user_id', user.id);
  } else if (scope.type === 'group') {
    const ids = await memberIds(scope.groupId);
    if (!ids.length) return [];
    q = q.in('user_id', ids);
  }
  // community → no user filter (all catches)

  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as InsightCatch[];
}

// Generic grouping → buckets with count / avg / max length, in a fixed order.
function bucketize(
  rows: InsightCatch[],
  keyer: (c: InsightCatch) => string | null,
  order: string[],
  colorFor?: (label: string) => string | undefined,
): Bucket[] {
  const map = new Map<string, { sum: number; count: number; max: number }>();
  for (const c of rows) {
    const k = keyer(c);
    if (!k) continue;
    const len = Number(c.length_in) || 0;
    const b = map.get(k) ?? { sum: 0, count: 0, max: 0 };
    b.sum += len;
    b.count += 1;
    b.max = Math.max(b.max, len);
    map.set(k, b);
  }
  const labels = order.length ? order : [...map.keys()];
  return labels
    .filter((l) => map.has(l))
    .map((l) => {
      const b = map.get(l)!;
      return {
        label: l,
        count: b.count,
        avg: Math.round((b.sum / b.count) * 10) / 10,
        max: Math.round(b.max * 10) / 10,
        color: colorFor?.(l),
      };
    });
}

function topLabel(rows: InsightCatch[], keyer: (c: InsightCatch) => string | null): string | null {
  const counts = new Map<string, number>();
  for (const c of rows) {
    const k = keyer(c);
    if (!k) continue;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestN = 0;
  for (const [k, n] of counts) if (n > bestN) ((best = k), (bestN = n));
  return best;
}

export function computeInsights(all: InsightCatch[], speciesFilter: string | null): Insights {
  const rows = speciesFilter ? all.filter((c) => c.species === speciesFilter) : all;

  const byPeriod = bucketize(
    rows,
    (c) => (c.solunar_period ? PERIOD_LABEL[c.solunar_period] ?? c.solunar_period : null),
    ['Major', 'Minor', 'Off'],
    (l) => (l === 'Major' ? '#f5b73d' : l === 'Minor' ? '#2fd9c8' : '#5d8499'),
  );
  const byTimeOfDay = bucketize(rows, (c) => timeOfDay(new Date(c.caught_at).getHours()), TIME_ORDER);
  const byPressure = bucketize(
    rows,
    (c) => (c.pressure_trend ? c.pressure_trend[0].toUpperCase() + c.pressure_trend.slice(1) : null),
    ['Falling', 'Steady', 'Rising'],
  );
  const byMoon = bucketize(rows, (c) => c.moon_phase, MOON_ORDER);
  const byWind = bucketize(
    rows,
    (c) => (c.wind_kmh != null ? windBucket(Number(c.wind_kmh)) : null),
    WIND_ORDER,
  );

  // Headline: % of trophy catches that hit a Major/Minor window.
  const trophies = rows.filter((c) => isTrophy(c.species, Number(c.length_in)));
  const inWindow = trophies.filter((c) => c.solunar_period === 'major' || c.solunar_period === 'minor');
  const trophy = {
    trophies: trophies.length,
    inWindow: inWindow.length,
    pct: trophies.length ? Math.round((inWindow.length / trophies.length) * 100) : 0,
  };

  // Per-species activity profiles (need a few catches to be meaningful).
  const profiles: SpeciesProfile[] = [];
  const speciesList = speciesFilter ? [speciesFilter] : SPECIES.map((s) => s.key);
  for (const key of speciesList) {
    const sp = all.filter((c) => c.species === key);
    if (sp.length < 3) continue;
    const meta = speciesMeta(key);
    const bestPeriod = topLabel(sp, (c) =>
      c.solunar_period ? PERIOD_LABEL[c.solunar_period] ?? c.solunar_period : null,
    );
    const bestMoon = topLabel(sp, (c) => c.moon_phase);
    const bestTrend = topLabel(sp, (c) =>
      c.pressure_trend ? c.pressure_trend[0].toUpperCase() + c.pressure_trend.slice(1) : null,
    );
    const bestTime = topLabel(sp, (c) => timeOfDay(new Date(c.caught_at).getHours()));
    const bits: string[] = [];
    if (bestTrend) bits.push(`a ${bestTrend.toLowerCase()} barometer`);
    if (bestTime) bits.push(`in the ${bestTime.toLowerCase()}`);
    if (bestPeriod && bestPeriod !== 'Off') bits.push(`during a ${bestPeriod} window`);
    const sentence =
      bits.length > 0
        ? `Most active on ${bits.join(', ')}.`
        : `Logged ${sp.length} times — keep logging for a pattern.`;
    profiles.push({
      key,
      label: meta.label,
      color: meta.color,
      count: sp.length,
      bestPeriod,
      bestMoon,
      bestTrend,
      bestTime,
      sentence,
    });
  }
  profiles.sort((a, b) => b.count - a.count);

  return { total: rows.length, byPeriod, byTimeOfDay, byPressure, byMoon, byWind, trophy, profiles };
}
