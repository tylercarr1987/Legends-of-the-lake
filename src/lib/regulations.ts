import { getSupabaseBrowser } from './supabase/client';
import { getMeta, setMeta } from './offline-db';

// =============================================================================
// Regulations module client (§9). Resolves the FMZ + rules + sanctuaries for a
// coordinate via the regulations_at RPC, computes a "legal to keep?" verdict
// (season window + min/max size + protected slot), and supports a downloadable
// offline region pack. ALWAYS defers to the official summary (linked in the UI)
// and stamps data freshness. Demo data is flagged via source_note.
// =============================================================================

export const OFFICIAL_SUMMARY_URL = 'https://www.ontario.ca/page/fishing-regulations-summary';

export interface RegRow {
  species: string;
  fmz_id: string | null;
  waterbody_id: string | null;
  season_open: string | null;
  season_close: string | null;
  min_size_in: number | null;
  max_size_in: number | null;
  slot_low_in: number | null;
  slot_high_in: number | null;
  sport_limit: number | null;
  conservation_limit: number | null;
  bait_restriction: string | null;
  source_note: string | null;
  data_as_of: string | null;
}

export interface Sanctuary {
  description: string | null;
  close_start: string | null;
  close_end: string | null;
}

export interface Resolution {
  fmz: { zone_id: string; name: string } | null;
  waterbody: { waterbody_id: string; name: string } | null;
  regulations: RegRow[];
  sanctuaries: Sanctuary[];
  fetchedAt: string;
  lat: number;
  lng: number;
  fromCache?: boolean;
}

const PACK_KEY = 'regpack';
const LAST_KEY = 'reg:last';

// Month/day comparison so seasons work regardless of the stored reference year.
function toMD(dateStr: string): number {
  const [, m, d] = dateStr.split('-').map(Number);
  return m * 100 + d;
}

export function inSeason(reg: RegRow, now = new Date()): boolean {
  if (!reg.season_open || !reg.season_close) return true; // open all year / unspecified
  const open = toMD(reg.season_open);
  const close = toMD(reg.season_close);
  const today = (now.getMonth() + 1) * 100 + now.getDate();
  return open <= close ? today >= open && today <= close : today >= open || today <= close;
}

export interface KeepVerdict {
  legal: boolean;
  reasons: string[]; // why not (empty if legal)
}

export function legalToKeep(reg: RegRow, lengthIn: number, now = new Date()): KeepVerdict {
  const reasons: string[] = [];
  if (!inSeason(reg, now)) reasons.push('Closed season here right now');
  if (reg.min_size_in != null && lengthIn < reg.min_size_in)
    reasons.push(`Under the ${reg.min_size_in}" minimum`);
  if (reg.max_size_in != null && lengthIn > reg.max_size_in)
    reasons.push(`Over the ${reg.max_size_in}" maximum`);
  if (
    reg.slot_low_in != null &&
    reg.slot_high_in != null &&
    lengthIn >= reg.slot_low_in &&
    lengthIn <= reg.slot_high_in
  )
    reasons.push(`Inside the protected slot (${reg.slot_low_in}"–${reg.slot_high_in}")`);
  return { legal: reasons.length === 0, reasons };
}

export function regForSpecies(res: Resolution, species: string): RegRow | null {
  const matches = res.regulations.filter((r) => r.species === species);
  if (matches.length === 0) return null;
  // Prefer a waterbody-specific row over the zone-wide default.
  return matches.find((r) => r.waterbody_id) ?? matches[0];
}

export function isDemoData(res: Resolution): boolean {
  return res.regulations.some((r) => r.source_note?.startsWith('DEMO'));
}

interface RpcResult {
  fmz: { zone_id: string; name: string } | null;
  waterbody: { waterbody_id: string; name: string } | null;
  regulations: RegRow[];
  sanctuaries: Sanctuary[];
}

// Resolve rules for a coordinate. Online → RPC (and cache as "last"); offline →
// fall back to the downloaded region pack, then the last online result.
export async function resolveRegulations(lat: number, lng: number): Promise<Resolution> {
  const supabase = getSupabaseBrowser();
  try {
    const { data, error } = await supabase.rpc('regulations_at', { p_lat: lat, p_lng: lng });
    if (error) throw new Error(error.message);
    const r = data as RpcResult;
    const res: Resolution = {
      fmz: r.fmz,
      waterbody: r.waterbody,
      regulations: r.regulations ?? [],
      sanctuaries: r.sanctuaries ?? [],
      fetchedAt: new Date().toISOString(),
      lat,
      lng,
    };
    await setMeta(LAST_KEY, res);
    return res;
  } catch (err) {
    const pack = await getMeta<Resolution | null>(PACK_KEY, null);
    if (pack) return { ...pack, fromCache: true };
    const last = await getMeta<Resolution | null>(LAST_KEY, null);
    if (last) return { ...last, fromCache: true };
    throw err;
  }
}

// ---- offline region pack ---------------------------------------------------

export interface RegPackInfo {
  has: boolean;
  zone: string | null;
  fetchedAt: string | null;
}

export async function downloadRegPack(lat: number, lng: number): Promise<Resolution> {
  const supabase = getSupabaseBrowser();
  const { data, error } = await supabase.rpc('regulations_at', { p_lat: lat, p_lng: lng });
  if (error) throw new Error(error.message);
  const r = data as RpcResult;
  const res: Resolution = {
    fmz: r.fmz,
    waterbody: r.waterbody,
    regulations: r.regulations ?? [],
    sanctuaries: r.sanctuaries ?? [],
    fetchedAt: new Date().toISOString(),
    lat,
    lng,
  };
  await setMeta(PACK_KEY, res);
  return res;
}

export async function getRegPackInfo(): Promise<RegPackInfo> {
  const pack = await getMeta<Resolution | null>(PACK_KEY, null);
  return {
    has: !!pack,
    zone: pack?.fmz?.name ?? null,
    fetchedAt: pack?.fetchedAt ?? null,
  };
}

export async function clearRegPack(): Promise<void> {
  await setMeta(PACK_KEY, null);
}
