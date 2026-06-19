'use client';

import type { SolunarDay } from '@/lib/solunar';
import { fmtTime } from '@/lib/format';

// Polished 24h bite-window band (§17 signature element): glowing gold (major)
// and teal (minor) windows over a deep-water track, with sun markers and a live
// "now" marker. Times are positioned as a fraction of the local day.
export default function BiteTimeline({ day, now }: { day: SolunarDay; now: Date }) {
  const dayStart = new Date(day.date).getTime();
  const DAY_MS = 86_400_000;
  const frac = (t: number) => Math.max(0, Math.min(1, (t - dayStart) / DAY_MS));
  const pct = (t: number) => `${frac(t) * 100}%`;

  const showNow =
    now.getTime() >= dayStart && now.getTime() <= dayStart + DAY_MS; // only on today

  return (
    <div className="select-none">
      <div className="relative h-16 w-full overflow-hidden rounded-xl border border-line bg-gradient-to-b from-deep to-abyss">
        {/* hour grid */}
        {[6, 12, 18].map((h) => (
          <div
            key={h}
            className="absolute top-0 bottom-0 w-px bg-white/5"
            style={{ left: `${(h / 24) * 100}%` }}
          />
        ))}

        {/* windows */}
        {day.windows.map((w, i) => {
          const left = frac(w.start.getTime());
          const width = Math.max(0.012, frac(w.end.getTime()) - left);
          const major = w.type === 'major';
          return (
            <div
              key={i}
              className="absolute top-2 bottom-2 rounded-md"
              style={{
                left: `${left * 100}%`,
                width: `${width * 100}%`,
                background: major
                  ? 'linear-gradient(180deg, rgba(245,183,61,0.95), rgba(201,135,26,0.85))'
                  : 'linear-gradient(180deg, rgba(47,217,200,0.9), rgba(17,156,146,0.8))',
                boxShadow: major
                  ? '0 0 14px 1px rgba(245,183,61,0.5)'
                  : '0 0 12px 1px rgba(47,217,200,0.45)',
              }}
              title={`${major ? 'Major' : 'Minor'} ${fmtTime(w.start)}–${fmtTime(w.end)}`}
            />
          );
        })}

        {/* sunrise / sunset markers */}
        {[day.sun.sunrise, day.sun.sunset].map((t, i) =>
          t && !isNaN(t.getTime()) ? (
            <div
              key={i}
              className="absolute top-0 bottom-0 flex flex-col justify-start"
              style={{ left: pct(t.getTime()) }}
            >
              <span className="-ml-1.5 mt-0.5 text-[9px]">{i === 0 ? '🌅' : '🌇'}</span>
            </div>
          ) : null,
        )}

        {/* now marker */}
        {showNow && (
          <div
            className="absolute top-0 bottom-0 z-10 w-0.5 bg-ink"
            style={{ left: pct(now.getTime()) }}
          >
            <span className="absolute -top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 h-2 w-2 rounded-full bg-ink shadow" />
          </div>
        )}
      </div>

      {/* hour labels */}
      <div className="readout mt-1 flex justify-between px-0.5 text-[10px] text-ink-faint">
        <span>12a</span>
        <span>6a</span>
        <span>12p</span>
        <span>6p</span>
        <span>12a</span>
      </div>

      {/* legend */}
      <div className="mt-2 flex items-center gap-4 text-[11px] text-ink-dim">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-gold" /> Major
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-teal" /> Minor
        </span>
      </div>
    </div>
  );
}
