'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useProfile } from '@/components/ProfileProvider';
import {
  getTournament,
  tournamentStandings,
  statusOf,
  FORMAT_LABELS,
  type Tournament,
  type Standing,
  type TournamentStatus,
} from '@/lib/tournaments';
import { fmtLength } from '@/lib/format';

const STATUS_STYLE: Record<TournamentStatus, string> = {
  live: 'bg-teal/20 text-teal',
  upcoming: 'bg-gold/15 text-gold',
  ended: 'bg-surface-2 text-ink-faint',
};

function fmtValue(t: Tournament, v: number): string {
  if (t.format === 'most_species') return `${v} sp`;
  return fmtLength(v);
}

function fmtWindow(t: Tournament): string {
  const s = new Date(t.starts_at);
  const e = new Date(t.ends_at);
  const opt: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };
  return `${s.toLocaleString([], opt)} → ${e.toLocaleString([], opt)}`;
}

export default function TournamentPage({ params }: { params: { id: string } }) {
  const { profile } = useProfile();
  const meId = profile.id;
  const id = params.id;

  const [t, setT] = useState<Tournament | null>(null);
  const [standings, setStandings] = useState<Standing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const tour = await getTournament(id);
        const s = await tournamentStandings(tour);
        if (!alive) return;
        setT(tour);
        setStandings(s);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Could not load tournament.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [id]);

  if (loading) {
    return <main className="flex min-h-dvh items-center justify-center text-ink-faint">Loading…</main>;
  }
  if (!t) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center px-8 text-center">
        <p className="text-ink-dim">{error ?? 'Tournament not found.'}</p>
        <Link href="/leaderboard" className="mt-4 rounded-lg border border-line px-4 py-2 text-sm text-ink-dim">
          Back
        </Link>
      </main>
    );
  }

  const st = statusOf(t);
  const winner = st === 'ended' && standings.length ? standings[0] : null;

  return (
    <div className="reveal px-4 pb-8 pt-6" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1.5rem)' }}>
      <Link href={`/groups/${t.group_id}`} className="text-sm text-ink-dim">
        ← Group
      </Link>

      <div className="mt-2 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t.name}</h1>
          <p className="text-sm text-ink-dim">{FORMAT_LABELS[t.format]}</p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ${STATUS_STYLE[st]}`}>
          {st === 'live' ? '● live' : st}
        </span>
      </div>
      <p className="readout mt-1 text-xs text-ink-faint">{fmtWindow(t)}</p>

      {st === 'upcoming' && (
        <p className="mt-4 rounded-lg border border-line bg-deep/40 px-3 py-2 text-sm text-ink-dim">
          Hasn&apos;t started yet — catches logged in the window will count.
        </p>
      )}

      {winner && (
        <div className="card mt-4 border-gold/50 p-4 text-center">
          <p className="text-xs uppercase tracking-wider text-gold">🏆 Winner</p>
          <p className="mt-1 text-xl font-bold">{winner.name}</p>
          <p className="readout text-sm text-ink-dim">{winner.detail}</p>
        </div>
      )}

      <div className="mt-4">
        {standings.length === 0 ? (
          <p className="text-sm text-ink-dim">No qualifying catches yet.</p>
        ) : (
          <ol className="space-y-1.5">
            {standings.map((s, i) => {
              const me = s.userId === meId;
              return (
                <li
                  key={s.userId}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${
                    me ? 'border-teal/50 bg-teal/10' : 'border-line bg-deep/40'
                  }`}
                >
                  <span className="w-7 text-center text-sm font-bold">
                    {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `#${i + 1}`}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {s.name} {me && <span className="text-teal">(you)</span>}
                    </p>
                    <p className="readout text-[11px] text-ink-faint">{s.detail}</p>
                  </div>
                  <span className="readout text-lg font-bold text-gold">{fmtValue(t, s.value)}</span>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <p className="mt-5 text-[11px] text-ink-faint">
        Standings count live-logged catches inside the window only — uploaded past photos don&apos;t
        qualify.
      </p>
    </div>
  );
}
