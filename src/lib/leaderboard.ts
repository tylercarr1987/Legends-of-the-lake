import { getSupabaseBrowser } from './supabase/client';
import { SPECIES } from './constants';
import { memberIds } from './groups';

// =============================================================================
// Leaderboard engine (§11). Aggregates catches into:
//   • per-species ranking by total cumulative length (+ count + biggest single)
//   • an overall board (total length across species)
//   • a records view (biggest single per species, with photo)
// Scope = a group's members or the opt-in universal pool. Reads catches/profiles
// directly (no coordinates selected → no spot leakage, §13).
// =============================================================================

export type TimeFilter = 'all' | 'season' | 'month';
export type Scope = { type: 'group'; groupId: string } | { type: 'universal' };

export interface AnglerStat {
  userId: string;
  name: string;
  totalIn: number;
  count: number;
  biggestIn: number;
}

export interface SpeciesRecord {
  userId: string;
  name: string;
  lengthIn: number;
  photoUrl: string | null;
  caughtAt: string;
}

export interface BoardData {
  overall: AnglerStat[];
  bySpecies: Record<string, AnglerStat[]>;
  records: Record<string, SpeciesRecord | null>;
  anglerCount: number;
}

interface CatchLite {
  user_id: string;
  species: string;
  length_in: number;
  caught_at: string;
  photo_url: string | null;
}

function startFor(filter: TimeFilter, now: Date): string | null {
  if (filter === 'season') return new Date(now.getFullYear(), 0, 1).toISOString();
  if (filter === 'month') return new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  return null;
}

async function scopeUserIds(scope: Scope): Promise<{ ids: string[]; names: Map<string, string> }> {
  const supabase = getSupabaseBrowser();
  let ids: string[];
  if (scope.type === 'group') {
    ids = await memberIds(scope.groupId);
  } else {
    const { data, error } = await supabase
      .from('profiles')
      .select('id')
      .eq('show_on_universal', true);
    if (error) throw new Error(error.message);
    ids = (data ?? []).map((r) => (r as { id: string }).id);
  }
  const names = new Map<string, string>();
  if (ids.length) {
    const { data } = await supabase.from('profiles').select('id, display_name').in('id', ids);
    (data ?? []).forEach((r) => {
      const row = r as { id: string; display_name: string | null };
      names.set(row.id, row.display_name || 'Angler');
    });
  }
  return { ids, names };
}

export async function fetchBoard(
  scope: Scope,
  filter: TimeFilter,
  now = new Date(),
): Promise<BoardData> {
  const supabase = getSupabaseBrowser();
  const { ids, names } = await scopeUserIds(scope);
  if (ids.length === 0) {
    return { overall: [], bySpecies: {}, records: {}, anglerCount: 0 };
  }

  let q = supabase
    .from('catches')
    .select('user_id,species,length_in,caught_at,photo_url')
    .in('user_id', ids);
  const start = startFor(filter, now);
  if (start) q = q.gte('caught_at', start);
  const { data, error } = await q.limit(5000);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as CatchLite[];

  const name = (id: string) => names.get(id) || 'Angler';

  // overall: total length + count per angler
  const overallMap = new Map<string, AnglerStat>();
  // per species: total + count + biggest per angler
  const speciesMap = new Map<string, Map<string, AnglerStat>>();
  // records: biggest single per species
  const records: Record<string, SpeciesRecord | null> = {};

  for (const c of rows) {
    const len = Number(c.length_in) || 0;

    const o = overallMap.get(c.user_id) ?? {
      userId: c.user_id,
      name: name(c.user_id),
      totalIn: 0,
      count: 0,
      biggestIn: 0,
    };
    o.totalIn += len;
    o.count += 1;
    o.biggestIn = Math.max(o.biggestIn, len);
    overallMap.set(c.user_id, o);

    if (!speciesMap.has(c.species)) speciesMap.set(c.species, new Map());
    const sm = speciesMap.get(c.species)!;
    const s = sm.get(c.user_id) ?? {
      userId: c.user_id,
      name: name(c.user_id),
      totalIn: 0,
      count: 0,
      biggestIn: 0,
    };
    s.totalIn += len;
    s.count += 1;
    s.biggestIn = Math.max(s.biggestIn, len);
    sm.set(c.user_id, s);

    const rec = records[c.species];
    if (!rec || len > rec.lengthIn) {
      records[c.species] = {
        userId: c.user_id,
        name: name(c.user_id),
        lengthIn: len,
        photoUrl: c.photo_url,
        caughtAt: c.caught_at,
      };
    }
  }

  const round = (s: AnglerStat): AnglerStat => ({
    ...s,
    totalIn: Math.round(s.totalIn * 10) / 10,
    biggestIn: Math.round(s.biggestIn * 10) / 10,
  });
  const byTotal = (a: AnglerStat, b: AnglerStat) => b.totalIn - a.totalIn || b.biggestIn - a.biggestIn;

  const bySpecies: Record<string, AnglerStat[]> = {};
  for (const sp of SPECIES) {
    const sm = speciesMap.get(sp.key);
    bySpecies[sp.key] = sm ? [...sm.values()].map(round).sort(byTotal) : [];
  }

  return {
    overall: [...overallMap.values()].map(round).sort(byTotal),
    bySpecies,
    records,
    anglerCount: ids.length,
  };
}
