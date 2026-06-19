import { computeSolunar, type SolunarDay } from './solunar';
import { combinedBiteScore, type BiteScore } from './bite-score';
import type { ForecastDay, WeekForecast } from './weather';

// Joins local solunar (always available) with cached weather into a 7-day
// outlook + combined bite score. Used by the Today teaser and Forecast screen.

export interface DayOutlook {
  date: Date;
  iso: string; // local YYYY-MM-DD
  solunar: SolunarDay;
  weather: ForecastDay | null;
  bite: BiteScore;
}

export function localISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildWeekOutlook(
  lat: number,
  lng: number,
  week: WeekForecast | null,
  from = new Date(),
): DayOutlook[] {
  const out: DayOutlook[] = [];
  for (let i = 0; i < 7; i++) {
    const date = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i);
    const iso = localISODate(date);
    const solunar = computeSolunar(date, lat, lng);
    const weather = week?.days.find((d) => d.date === iso) ?? null;
    out.push({ date, iso, solunar, weather, bite: combinedBiteScore(solunar.rating, weather) });
  }
  return out;
}

export function bestDay(outlooks: DayOutlook[]): DayOutlook | null {
  if (!outlooks.length) return null;
  return outlooks.reduce((best, d) => (d.bite.score > best.bite.score ? d : best));
}
