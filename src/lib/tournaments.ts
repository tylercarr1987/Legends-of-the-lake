import { getSupabaseBrowser } from './supabase/client';
import { memberIds } from './groups';

// =============================================================================
// Tournaments (§11). A group owner runs a tournament over a time window with one
// of three formats. Standings are computed live from members' catches inside the
// window — and uploaded (past-photo) catches are excluded as basic anti-cheat.
// =============================================================================

export type TournamentFormat = 'biggest_single' | 'total_length' | 'most_species';

export interface Tournament {
  id: string;
  group_id: string;
  name: string;
  format: TournamentFormat;
  starts_at: string;
  ends_at: string;
  created_by: string;
}

export const FORMAT_LABELS: Record<TournamentFormat, string> = {
  biggest_single: 'Biggest single fish',
  total_length: 'Total length',
  most_species: 'Most species (slam)',
};

export type TournamentStatus = 'upcoming' | 'live' | 'ended';

export function statusOf(t: Tournament, now = new Date()): TournamentStatus {
  const s = new Date(t.starts_at).getTime();
  const e = new Date(t.ends_at).getTime();
  const n = now.getTime();
  if (n < s) return 'upcoming';
  if (n > e) return 'ended';
  return 'live';
}

export async function listTournaments(groupId: string): Promise<Tournament[]> {
  const supabase = getSupabaseBrowser();
  const { data, error } = await supabase
    .from('tournaments')
    .select('id,group_id,name,format,starts_at,ends_at,created_by')
    .eq('group_id', groupId)
    .order('starts_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as Tournament[];
}

export async function getTournament(id: string): Promise<Tournament> {
  const supabase = getSupabaseBrowser();
  const { data, error } = await supabase
    .from('tournaments')
    .select('id,group_id,name,format,starts_at,ends_at,created_by')
    .eq('id', id)
    .single();
  if (error) throw new Error(error.message);
  return data as Tournament;
}

export async function createTournament(input: {
  groupId: string;
  name: string;
  format: TournamentFormat;
  startsAt: Date;
  endsAt: Date;
}): Promise<Tournament> {
  const supabase = getSupabaseBrowser();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('Not signed in.');
  const { data, error } = await supabase
    .from('tournaments')
    .insert({
      group_id: input.groupId,
      name: input.name.trim(),
      format: input.format,
      starts_at: input.startsAt.toISOString(),
      ends_at: input.endsAt.toISOString(),
      created_by: user.id,
    })
    .select('id,group_id,name,format,starts_at,ends_at,created_by')
    .single();
  if (error) throw new Error(error.message);
  return data as Tournament;
}

export interface Standing {
  userId: string;
  name: string;
  value: number; // inches, or species count for 'most_species'
  detail: string; // human label, e.g. "12 fish · 84"" or "4 species"
}

interface StandingCatch {
  user_id: string;
  species: string;
  length_in: number;
}

export async function tournamentStandings(t: Tournament): Promise<Standing[]> {
  const supabase = getSupabaseBrowser();
  const ids = await memberIds(t.group_id);
  if (!ids.length) return [];

  const names = new Map<string, string>();
  const { data: profs } = await supabase.from('profiles').select('id, display_name').in('id', ids);
  (profs ?? []).forEach((r) => {
    const row = r as { id: string; display_name: string | null };
    names.set(row.id, row.display_name || 'Angler');
  });
  const name = (id: string) => names.get(id) || 'Angler';

  // Window + live-only (uploaded past photos don't count, §11).
  const { data, error } = await supabase
    .from('catches')
    .select('user_id,species,length_in')
    .in('user_id', ids)
    .eq('source', 'live')
    .gte('caught_at', t.starts_at)
    .lte('caught_at', t.ends_at)
    .limit(5000);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as StandingCatch[];

  const agg = new Map<
    string,
    { total: number; count: number; biggest: number; species: Set<string> }
  >();
  for (const c of rows) {
    const len = Number(c.length_in) || 0;
    const a = agg.get(c.user_id) ?? { total: 0, count: 0, biggest: 0, species: new Set<string>() };
    a.total += len;
    a.count += 1;
    a.biggest = Math.max(a.biggest, len);
    a.species.add(c.species);
    agg.set(c.user_id, a);
  }

  const r1 = (n: number) => Math.round(n * 10) / 10;
  const standings: Standing[] = [...agg.entries()].map(([userId, a]) => {
    if (t.format === 'biggest_single') {
      return { userId, name: name(userId), value: r1(a.biggest), detail: `biggest ${r1(a.biggest)}"` };
    }
    if (t.format === 'most_species') {
      return {
        userId,
        name: name(userId),
        value: a.species.size,
        detail: `${a.species.size} species · ${r1(a.total)}"`,
      };
    }
    return {
      userId,
      name: name(userId),
      value: r1(a.total),
      detail: `${a.count} fish · ${r1(a.total)}"`,
    };
  });

  // Sort by value desc; tie-break total length for the species "slam".
  return standings.sort((x, y) => {
    if (y.value !== x.value) return y.value - x.value;
    return 0;
  });
}
