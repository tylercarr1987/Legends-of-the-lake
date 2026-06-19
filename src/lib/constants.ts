// =============================================================================
// Single source of truth for species (§3). Add an entry here and it flows
// through the picker, map pins, leaderboards, badges, and insights.
//
// NOTE: "Speckled Trout" is the Ontario name for Brook Trout — we store the key
// `brook_trout` but label it "Speckled Trout" everywhere.
// =============================================================================

export type SpeciesKey =
  | 'northern_pike'
  | 'walleye'
  | 'lake_trout'
  | 'black_crappie'
  | 'smallmouth_bass'
  | 'largemouth_bass'
  | 'brook_trout'
  | 'other';

export interface Species {
  key: SpeciesKey;
  label: string;
  /** trophy threshold in inches (§3) */
  trophyIn: number;
  /** distinct accent color, mirrored as --color-sp-* in globals.css */
  color: string;
}

export const SPECIES: Species[] = [
  { key: 'northern_pike', label: 'Pike', trophyIn: 38, color: '#6fae3f' },
  { key: 'walleye', label: 'Walleye', trophyIn: 27, color: '#d8a534' },
  { key: 'lake_trout', label: 'Lake Trout', trophyIn: 34, color: '#4f7cc6' },
  { key: 'black_crappie', label: 'Crappie', trophyIn: 14, color: '#8a6fc4' },
  { key: 'smallmouth_bass', label: 'Smallmouth Bass', trophyIn: 19, color: '#b5762e' },
  { key: 'largemouth_bass', label: 'Largemouth Bass', trophyIn: 20, color: '#3fae6b' },
  { key: 'brook_trout', label: 'Speckled Trout', trophyIn: 15, color: '#d6663f' },
  { key: 'other', label: 'Other', trophyIn: Infinity, color: '#7a93a3' },
];

const SPECIES_BY_KEY: Record<string, Species> = Object.fromEntries(
  SPECIES.map((s) => [s.key, s]),
);

const FALLBACK: Species = SPECIES[SPECIES.length - 1]; // "Other"

export function speciesMeta(key: string | null | undefined): Species {
  if (!key) return FALLBACK;
  return SPECIES_BY_KEY[key] ?? FALLBACK;
}

export function isTrophy(key: string, lengthIn: number): boolean {
  const meta = speciesMeta(key);
  return Number.isFinite(meta.trophyIn) && lengthIn >= meta.trophyIn;
}

export const SOLUNAR_PERIODS = ['major', 'minor', 'off'] as const;
export type SolunarPeriod = (typeof SOLUNAR_PERIODS)[number];

export const PRESSURE_TRENDS = ['rising', 'falling', 'steady'] as const;
export type PressureTrend = (typeof PRESSURE_TRENDS)[number];

// Length slider bounds (§7).
export const LENGTH_MIN_IN = 2;
export const LENGTH_MAX_IN = 50;

// Day-rating labels (§4).
export function ratingLabel(rating: number): string {
  if (rating >= 88) return 'Excellent';
  if (rating >= 75) return 'Very Good';
  if (rating >= 62) return 'Good';
  if (rating >= 50) return 'Fair';
  return 'Slow';
}
