import { getSupabaseBrowser } from './supabase/client';
import { computeSolunar, classifyTime } from './solunar';
import { snapshotWeather } from './weather';
import { resolveRegulations, regForSpecies, legalToKeep } from './regulations';
import type { SolunarPeriod } from './constants';

// =============================================================================
// Catch save service (§7). Uploads the photo to Storage, stamps the solunar
// period / moon phase / day rating, auto-captures conditions from Open-Meteo,
// and inserts the row. Returns the saved catch plus the window it hit so the UI
// can confirm ("Logged — caught during a Major window 🎣").
//
// Offline queueing + background sync land in build-order step 4; for now a save
// requires connectivity and surfaces errors to the caller.
// =============================================================================

export interface CatchDetails {
  bait?: string;
  baitColor?: string;
  depthFt?: number | null;
  presentation?: string;
  structure?: string;
  released?: boolean;
}

export interface CatchInput {
  species: string;
  speciesOther?: string | null;
  aiSpeciesGuess?: string | null;
  aiConfidence?: number | null;
  lengthIn: number;
  caughtAt: Date;
  lat: number;
  lng: number;
  locationLabel?: string | null;
  isPrivate?: boolean;
  /** 'live' = shot in the field (tournament-eligible); 'upload' = past photo from
   *  the library (NOT tournament-eligible, §11). Defaults to 'live'. */
  source?: 'live' | 'upload';
  details?: CatchDetails;
}

export interface CatchRow {
  id: string;
  user_id: string;
  species: string;
  length_in: number;
  caught_at: string;
  lat: number | null;
  lng: number | null;
  location_label: string | null;
  photo_url: string | null;
  solunar_period: string | null;
  moon_phase: string | null;
  day_rating: number | null;
  released: boolean | null;
  is_private: boolean;
}

function extFor(file: File): string {
  const fromType = file.type.split('/')[1];
  if (fromType) return fromType.replace('jpeg', 'jpg');
  const fromName = file.name.split('.').pop();
  return fromName ? fromName.toLowerCase() : 'jpg';
}

export interface SaveResult {
  row: CatchRow;
  period: SolunarPeriod;
}

export async function saveCatch(input: CatchInput, photo: File): Promise<SaveResult> {
  const supabase = getSupabaseBrowser();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error('You must be signed in to log a catch.');

  // 1. Upload the photo under the user's prefix.
  const path = `${user.id}/${crypto.randomUUID()}.${extFor(photo)}`;
  const { error: upErr } = await supabase.storage
    .from('catch-photos')
    .upload(path, photo, { contentType: photo.type || 'image/jpeg', upsert: false });
  if (upErr) throw new Error(`Photo upload failed: ${upErr.message}`);
  const {
    data: { publicUrl },
  } = supabase.storage.from('catch-photos').getPublicUrl(path);

  // 2. Solunar stamp (local, always available).
  const day = computeSolunar(input.caughtAt, input.lat, input.lng);
  const period = classifyTime(input.caughtAt, input.lat, input.lng);

  // 3. Auto-capture conditions (fails soft — null fields if offline/timeout).
  const wx = await snapshotWeather(input.lat, input.lng);

  // 3b. Regulations stamp (§9) — best-effort; null if offline / no zone data.
  let fmzId: string | null = null;
  let waterbodyId: string | null = null;
  let wasLegal: boolean | null = null;
  try {
    const regs = await resolveRegulations(input.lat, input.lng);
    fmzId = regs.fmz?.zone_id ?? null;
    waterbodyId = regs.waterbody?.waterbody_id ?? null;
    const r = regForSpecies(regs, input.species);
    if (r) wasLegal = legalToKeep(r, input.lengthIn, input.caughtAt).legal;
  } catch {
    /* offline / unresolved — leave null */
  }

  // 4. Insert.
  const d = input.details ?? {};
  const { data, error } = await supabase
    .from('catches')
    .insert({
      user_id: user.id,
      species: input.species,
      species_other: input.speciesOther ?? null,
      ai_species_guess: input.aiSpeciesGuess ?? null,
      ai_confidence: input.aiConfidence ?? null,
      length_in: input.lengthIn,
      caught_at: input.caughtAt.toISOString(),
      lat: input.lat,
      lng: input.lng,
      location_label: input.locationLabel ?? null,
      photo_url: publicUrl,
      solunar_period: period,
      moon_phase: day.moon.label,
      day_rating: day.rating,
      bait: d.bait ?? null,
      bait_color: d.baitColor ?? null,
      depth_ft: d.depthFt ?? null,
      presentation: d.presentation ?? null,
      structure: d.structure ?? null,
      released: d.released ?? null,
      pressure_hpa: wx?.pressureHpa ?? null,
      pressure_trend: wx?.pressureTrend ?? null,
      wind_kmh: wx?.windKmh ?? null,
      wind_dir: wx?.windDir ?? null,
      cloud_pct: wx?.cloudPct ?? null,
      air_temp_c: wx?.airTempC ?? null,
      is_private: input.isPrivate ?? false,
      source: input.source ?? 'live',
      fmz_id: fmzId,
      waterbody_id: waterbodyId,
      was_legal: wasLegal,
    })
    .select(
      'id,user_id,species,length_in,caught_at,lat,lng,location_label,photo_url,solunar_period,moon_phase,day_rating,released,is_private',
    )
    .single();

  if (error) throw new Error(`Could not save catch: ${error.message}`);
  return { row: data as CatchRow, period };
}

// Full catch row for the detail / edit screen.
export interface CatchDetailRow {
  id: string;
  user_id: string;
  species: string;
  species_other: string | null;
  length_in: number;
  caught_at: string;
  lat: number | null;
  lng: number | null;
  location_label: string | null;
  photo_url: string | null;
  solunar_period: string | null;
  moon_phase: string | null;
  day_rating: number | null;
  bait: string | null;
  bait_color: string | null;
  depth_ft: number | null;
  presentation: string | null;
  structure: string | null;
  released: boolean | null;
  is_private: boolean;
  source: string | null;
}

const DETAIL_COLS =
  'id,user_id,species,species_other,length_in,caught_at,lat,lng,location_label,photo_url,solunar_period,moon_phase,day_rating,bait,bait_color,depth_ft,presentation,structure,released,is_private,source';

export async function getCatch(id: string): Promise<CatchDetailRow> {
  const supabase = getSupabaseBrowser();
  const { data, error } = await supabase.from('catches').select(DETAIL_COLS).eq('id', id).single();
  if (error) throw new Error(error.message);
  return data as CatchDetailRow;
}

// Fields a user can correct after logging (§ "what it hit on" + species/length).
// Photo, location, and time are not editable here. RLS limits updates to the
// owner; changing species/length/details doesn't affect the solunar stamp
// (that's derived from time + location, which aren't edited).
export interface CatchPatch {
  species?: string;
  species_other?: string | null;
  length_in?: number;
  bait?: string | null;
  bait_color?: string | null;
  depth_ft?: number | null;
  presentation?: string | null;
  structure?: string | null;
  released?: boolean | null;
  is_private?: boolean;
}

export async function updateCatch(id: string, patch: CatchPatch): Promise<void> {
  const supabase = getSupabaseBrowser();
  const { error } = await supabase.from('catches').update(patch).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteCatch(id: string): Promise<void> {
  const supabase = getSupabaseBrowser();
  const { error } = await supabase.from('catches').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

const CATCHES_CACHE_KEY = 'lol:catches-cache';

// Fetch catches for the map / lists. Uses the privacy-safe public_catches view
// so private spots are coarsened, never exposed at full precision (§13). Caches
// the last good result so the map still shows your catches with no signal (§10).
export async function fetchCatches(limit = 500): Promise<CatchRow[]> {
  const supabase = getSupabaseBrowser();
  try {
    const { data, error } = await supabase
      .from('public_catches')
      .select('id,user_id,species,length_in,caught_at,lat,lng,photo_url,solunar_period,moon_phase,day_rating,is_private')
      .not('lat', 'is', null)
      .order('caught_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as CatchRow[];
    try {
      localStorage.setItem(CATCHES_CACHE_KEY, JSON.stringify(rows));
    } catch {
      /* quota — ignore */
    }
    return rows;
  } catch (err) {
    // Offline / fetch failure: serve the last cached set if we have one.
    try {
      const cached = localStorage.getItem(CATCHES_CACHE_KEY);
      if (cached) return JSON.parse(cached) as CatchRow[];
    } catch {
      /* ignore */
    }
    throw err;
  }
}
