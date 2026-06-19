'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useProfile } from '@/components/ProfileProvider';
import { computeSolunar, nextWindow, activeWindow } from '@/lib/solunar';
import { getWeekForecast, type WeekForecast } from '@/lib/weather';
import { buildWeekOutlook, bestDay } from '@/lib/forecast';
import { fmtTime, fmtCountdown, fmtDayLabel } from '@/lib/format';
import MoonDisc from '@/components/MoonDisc';
import StarMeter from '@/components/StarMeter';
import BiteTimeline from '@/components/BiteTimeline';
import SyncIndicator from '@/components/SyncIndicator';

// Maps the local hour to a time-of-day mood for the hero (§17).
function heroMood(hour: number) {
  if (hour < 5) return { label: 'Night', grad: 'from-[#06121f] via-[#0a1c33] to-abyss' };
  if (hour < 8) return { label: 'Dawn', grad: 'from-[#3a2f4f] via-[#1d3a52] to-abyss' };
  if (hour < 17) return { label: 'Midday', grad: 'from-[#0e3a52] via-[#0c2c3f] to-abyss' };
  if (hour < 20) return { label: 'Golden hour', grad: 'from-[#5a3a1f] via-[#243a4a] to-abyss' };
  return { label: 'Dusk', grad: 'from-[#221a3a] via-[#142b40] to-abyss' };
}

export default function TodayPage() {
  const { profile } = useProfile();
  const lat = profile.home_lat!;
  const lng = profile.home_lng!;

  // Tick every minute so the "now" marker + countdown stay live.
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);

  const day = useMemo(() => computeSolunar(now, lat, lng), [lat, lng, now]);
  const active = activeWindow(day, now);
  const upcoming = nextWindow(day, now);
  const mood = heroMood(now.getHours());

  // Best-day teaser: weather loads async; solunar is immediate.
  const [week, setWeek] = useState<WeekForecast | null>(null);
  useEffect(() => {
    let alive = true;
    getWeekForecast(lat, lng).then((w) => alive && setWeek(w));
    return () => {
      alive = false;
    };
  }, [lat, lng]);
  const best = useMemo(() => bestDay(buildWeekOutlook(lat, lng, week, now)), [lat, lng, week, now]);

  return (
    <div className="reveal">
      {/* hero */}
      <header
        className={`relative bg-gradient-to-b ${mood.grad} px-5 pt-6 pb-8`}
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1.25rem)' }}
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs uppercase tracking-widest text-teal/80">{mood.label}</p>
            <h1 className="mt-0.5 text-lg font-semibold">{profile.home_label || 'Home water'}</h1>
            <p className="readout text-xs text-ink-dim">
              {now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <SyncIndicator />
            <Link
              href="/alerts"
              aria-label="Alerts"
              className="rounded-full border border-line bg-deep/60 p-2 text-ink-dim"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21a2 2 0 0 0 4 0" />
              </svg>
            </Link>
          </div>
        </div>
      </header>

      <div className="-mt-4 space-y-4 px-4">
        {/* bite forecast card */}
        <section className="card p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-ink-faint">Bite forecast</p>
              <p className="readout mt-1 text-5xl font-bold leading-none text-gold">
                {day.rating}
                <span className="ml-1 text-lg text-ink-dim">/100</span>
              </p>
              <p className="mt-1 font-semibold text-ink">{day.label}</p>
              <div className="mt-2">
                <StarMeter rating={day.rating} />
              </div>
            </div>
            <div className="text-center">
              <MoonDisc phase={day.moon.phase} fraction={day.moon.fraction} size={104} />
              <p className="mt-1 text-xs text-ink-dim">{day.moon.label}</p>
              <p className="readout text-[11px] text-ink-faint">
                {Math.round(day.moon.fraction * 100)}% lit
              </p>
            </div>
          </div>

          {/* now / next peak */}
          <div className="mt-4 rounded-xl border border-line bg-abyss/40 px-4 py-3">
            {active ? (
              <p className="text-sm">
                <span className={active.type === 'major' ? 'text-gold' : 'text-teal'}>
                  {active.type === 'major' ? '● Major' : '● Minor'} window now
                </span>{' '}
                <span className="text-ink-dim">until {fmtTime(active.end)} 🎣</span>
              </p>
            ) : upcoming ? (
              <p className="text-sm text-ink-dim">
                Next peak{' '}
                <span className={upcoming.type === 'major' ? 'text-gold' : 'text-teal'}>
                  ({upcoming.type})
                </span>{' '}
                in{' '}
                <span className="readout text-ink">{fmtCountdown(upcoming.start.getTime() - now.getTime())}</span>{' '}
                · {fmtTime(upcoming.start)}
              </p>
            ) : (
              <p className="text-sm text-ink-dim">No more peak windows today.</p>
            )}
          </div>
        </section>

        {/* 24h timeline */}
        <section className="card p-5">
          <p className="mb-3 text-xs uppercase tracking-wider text-ink-faint">Today&apos;s windows</p>
          <BiteTimeline day={day} now={now} />
        </section>

        {/* sun & moon times */}
        <section className="card grid grid-cols-2 gap-3 p-5 text-sm">
          <TimeRow icon="🌅" label="Sunrise" t={fmtTime(day.sun.sunrise)} />
          <TimeRow icon="🌇" label="Sunset" t={fmtTime(day.sun.sunset)} />
          <TimeRow icon="🌙" label="Moonrise" t={fmtTime(day.moon.rise)} />
          <TimeRow icon="🌘" label="Moonset" t={fmtTime(day.moon.set)} />
          <TimeRow icon="⬆️" label="Transit" t={fmtTime(day.transit)} />
          <TimeRow icon="⬇️" label="Underfoot" t={fmtTime(day.underfoot)} />
        </section>

        {/* best day teaser */}
        {best && (
          <Link href="/forecast" className="card flex items-center justify-between p-4 transition active:scale-[0.99]">
            <div>
              <p className="text-xs uppercase tracking-wider text-ink-faint">Best day this week</p>
              <p className="mt-0.5 font-semibold">
                {fmtDayLabel(best.date, now)} ·{' '}
                <span className="text-teal">{best.solunar.label}</span>
              </p>
              {best.bite.factors[0] && (
                <p className="text-xs text-ink-dim">{best.bite.factors[0]}</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="readout text-2xl font-bold text-gold">{best.bite.score}</span>
              <span className="text-ink-faint">→</span>
            </div>
          </Link>
        )}

        {/* rules-here chip */}
        <Link
          href="/regulations"
          className="mb-2 flex items-center gap-2 rounded-full border border-line bg-deep/50 px-4 py-2 text-sm text-ink-dim transition active:scale-[0.99]"
        >
          <span>📖</span> Rules here — seasons & limits for this spot
          <span className="ml-auto text-ink-faint">→</span>
        </Link>
      </div>
    </div>
  );
}

function TimeRow({ icon, label, t }: { icon: string; label: string; t: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-ink-dim">
        {icon} {label}
      </span>
      <span className="readout text-ink">{t}</span>
    </div>
  );
}
