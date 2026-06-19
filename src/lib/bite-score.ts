import type { ForecastDay } from './weather';

// =============================================================================
// Combined bite score (§5): blends the solunar day-rating with favorable
// weather. A falling or steady barometer scores higher than a sharp spike;
// punishing wind, heavy cloud, and high precip chance all shave points.
// Returns 0..100. Solunar always available (local); weather is optional.
// =============================================================================

export interface BiteScore {
  score: number;
  /** human-readable drivers, best first */
  factors: string[];
}

function pressureScore(trend: ForecastDay['pressureTrend']): { pts: number; note: string } {
  switch (trend) {
    case 'falling':
      return { pts: 12, note: 'Falling barometer' };
    case 'steady':
      return { pts: 8, note: 'Steady barometer' };
    case 'rising':
      return { pts: 2, note: 'Rising barometer' };
    default:
      return { pts: 6, note: '' };
  }
}

export function combinedBiteScore(
  solunarRating: number,
  weather: ForecastDay | null,
): BiteScore {
  const factors: string[] = [];
  // Solunar is the backbone — scale its 0..100 to a 0..70 base.
  let score = (solunarRating / 100) * 70;

  if (!weather) {
    return { score: Math.round(score), factors: ['Solunar only (no weather)'] };
  }

  const p = pressureScore(weather.pressureTrend);
  score += p.pts;
  if (p.note) factors.unshift(p.note);

  // Wind: a light chop helps; a gale hurts. Peak help ~10–20 km/h.
  if (weather.windKmh <= 25) {
    score += weather.windKmh >= 8 ? 8 : 5;
    if (weather.windKmh >= 8) factors.push('Light chop');
  } else if (weather.windKmh <= 40) {
    score += 2;
  } else {
    score -= 4;
    factors.push('Strong wind');
  }

  // Cloud: overcast often turns fish on; bluebird skies are tougher.
  if (weather.cloudPct >= 40 && weather.cloudPct <= 90) {
    score += 6;
    factors.push('Good cloud cover');
  } else if (weather.cloudPct > 90) {
    score += 3;
  } else {
    score += 1;
  }

  // Precip chance: a little is fine; a washout is not.
  if (weather.precipChance > 70) {
    score -= 5;
    factors.push('Likely rain');
  }

  return { score: Math.max(0, Math.min(100, Math.round(score))), factors: factors.slice(0, 3) };
}
