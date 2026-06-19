'use client';

import { useEffect, useMemo, useState } from 'react';
import { useProfile } from '@/components/ProfileProvider';
import { getWeekForecast, type WeekForecast } from '@/lib/weather';
import { buildWeekOutlook, bestDay, type DayOutlook } from '@/lib/forecast';
import { fmtTime, fmtDayLabel, cToF } from '@/lib/format';
import StarMeter from '@/components/StarMeter';

const TREND_ICON = { rising: '↑', falling: '↓', steady: '→' } as const;

export default function ForecastPage() {
  const { profile } = useProfile();
  const lat = profile.home_lat!;
  const lng = profile.home_lng!;
  const now = useMemo(() => new Date(), []);

  const [week, setWeek] = useState<WeekForecast | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    getWeekForecast(lat, lng).then((w) => {
      if (!alive) return;
      setWeek(w);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [lat, lng]);

  const outlook = useMemo(() => buildWeekOutlook(lat, lng, week, now), [lat, lng, week, now]);
  const best = bestDay(outlook);

  return (
    <div className="reveal px-4 pt-6" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1.5rem)' }}>
      <h1 className="text-2xl font-bold">7-Day Forecast</h1>
      <p className="text-sm text-ink-dim">{profile.home_label || 'Home water'}</p>

      {best && (
        <div className="card mt-4 flex items-center justify-between border-gold/40 p-4">
          <div>
            <p className="text-xs uppercase tracking-wider text-gold">Best day to fish</p>
            <p className="mt-0.5 text-lg font-semibold">{fmtDayLabel(best.date, now)}</p>
            <p className="text-xs text-ink-dim">
              {best.bite.factors.join(' · ') || best.solunar.label}
            </p>
          </div>
          <span className="readout text-3xl font-bold text-gold">{best.bite.score}</span>
        </div>
      )}

      {loading && !week && (
        <p className="mt-6 text-sm text-ink-faint">Loading weather… (solunar shown regardless)</p>
      )}

      <div className="mt-4 space-y-3 pb-4">
        {outlook.map((d) => (
          <DayCard key={d.iso} d={d} isBest={best?.iso === d.iso} now={now} />
        ))}
      </div>

      {week && (
        <p className="pb-2 text-center text-[11px] text-ink-faint">
          Weather as of {new Date(week.fetchedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} ·
          solunar computed on-device
        </p>
      )}
    </div>
  );
}

function DayCard({ d, isBest, now }: { d: DayOutlook; isBest: boolean; now: Date }) {
  const major = d.solunar.majors[0];
  const w = d.weather;
  return (
    <div className={`card p-4 ${isBest ? 'border-gold/50' : ''}`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-14">
            <p className="font-semibold">{fmtDayLabel(d.date, now)}</p>
            <p className="readout text-[11px] text-ink-faint">
              {d.date.toLocaleDateString([], { month: 'short', day: 'numeric' })}
            </p>
          </div>
          <div>
            <StarMeter rating={d.solunar.rating} size={14} />
            <p className="text-xs text-ink-dim">{d.solunar.label}</p>
          </div>
        </div>
        <div className="text-right">
          <span className="readout text-2xl font-bold text-gold">{d.bite.score}</span>
          <p className="text-[10px] uppercase tracking-wider text-ink-faint">bite</p>
        </div>
      </div>

      {/* weather row */}
      {w && (
        <div className="readout mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-dim">
          <span className="text-ink">
            {cToF(w.highC)}° / {cToF(w.lowC)}°F
          </span>
          <span>{w.conditions}</span>
          <span>
            💨 {w.windKmh}km/h {w.windDir ?? ''}
          </span>
          <span>☁ {w.cloudPct}%</span>
          <span title={`${w.pressureTrend} barometer`}>
            🔵 {w.pressureHpa}hPa {TREND_ICON[w.pressureTrend]}
          </span>
          {w.precipChance > 0 && <span>🌧 {w.precipChance}%</span>}
        </div>
      )}

      {/* windows */}
      <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
        {d.solunar.majors.map((win, i) => (
          <span
            key={`maj${i}`}
            className="rounded-md border border-gold/40 bg-gold/10 px-2 py-0.5 text-gold"
          >
            Major {fmtTime(win.start)}–{fmtTime(win.end)}
          </span>
        ))}
        {d.solunar.minors.map((win, i) => (
          <span
            key={`min${i}`}
            className="rounded-md border border-teal/40 bg-teal/10 px-2 py-0.5 text-teal"
          >
            Minor {fmtTime(win.start)}–{fmtTime(win.end)}
          </span>
        ))}
      </div>

      {isBest && major && (
        <p className="mt-2 text-[11px] text-gold">
          ★ Strongest window: {fmtTime(major.start)}–{fmtTime(major.end)}
        </p>
      )}
    </div>
  );
}
