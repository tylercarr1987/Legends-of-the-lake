import { NextResponse } from 'next/server';
import { getSupabaseServer } from '@/lib/supabase/server';

// =============================================================================
// GET /api/regulations?lat=..&lng=..[&species=..&length=..]
// Server-side regulation resolution (§9). Resolves the FMZ + rules +
// sanctuaries for a point via the regulations_at RPC, and — when species+length
// are supplied — returns a "legal to keep?" verdict. Always advisory: the client
// links to and defers to the official summary.
// =============================================================================

export const runtime = 'nodejs';

interface RegRow {
  species: string;
  season_open: string | null;
  season_close: string | null;
  min_size_in: number | null;
  max_size_in: number | null;
  slot_low_in: number | null;
  slot_high_in: number | null;
}

function toMD(s: string): number {
  const [, m, d] = s.split('-').map(Number);
  return m * 100 + d;
}
function inSeason(r: RegRow, now: Date): boolean {
  if (!r.season_open || !r.season_close) return true;
  const o = toMD(r.season_open);
  const c = toMD(r.season_close);
  const t = (now.getMonth() + 1) * 100 + now.getDate();
  return o <= c ? t >= o && t <= c : t >= o || t <= c;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const lat = parseFloat(searchParams.get('lat') ?? '');
  const lng = parseFloat(searchParams.get('lng') ?? '');
  if (Number.isNaN(lat) || Number.isNaN(lng)) {
    return NextResponse.json({ error: 'lat and lng are required' }, { status: 400 });
  }

  const supabase = getSupabaseServer();
  const { data, error } = await supabase.rpc('regulations_at', { p_lat: lat, p_lng: lng });
  if (error) return NextResponse.json({ error: error.message }, { status: 502 });

  const result = data as { regulations: RegRow[] } & Record<string, unknown>;

  const species = searchParams.get('species');
  const length = parseFloat(searchParams.get('length') ?? '');
  let verdict: { legal: boolean | null; reasons: string[] } | undefined;
  if (species && !Number.isNaN(length)) {
    const reg = (result.regulations ?? []).find((r) => r.species === species);
    if (!reg) {
      verdict = { legal: null, reasons: ['No rules loaded for this species/zone — check the official summary'] };
    } else {
      const now = new Date();
      const reasons: string[] = [];
      if (!inSeason(reg, now)) reasons.push('Closed season here right now');
      if (reg.min_size_in != null && length < reg.min_size_in) reasons.push(`Under the ${reg.min_size_in}" minimum`);
      if (reg.max_size_in != null && length > reg.max_size_in) reasons.push(`Over the ${reg.max_size_in}" maximum`);
      if (reg.slot_low_in != null && reg.slot_high_in != null && length >= reg.slot_low_in && length <= reg.slot_high_in)
        reasons.push(`Inside the protected slot (${reg.slot_low_in}"–${reg.slot_high_in}")`);
      verdict = { legal: reasons.length === 0, reasons };
    }
  }

  return NextResponse.json({ ...result, verdict });
}
