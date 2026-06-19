'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useProfile } from '@/components/ProfileProvider';
import { getSupabaseBrowser } from '@/lib/supabase/client';
import { myGroups, type GroupSummary } from '@/lib/groups';
import { fetchBoard, type BoardData, type TimeFilter, type Scope, type AnglerStat } from '@/lib/leaderboard';
import { SPECIES, speciesMeta } from '@/lib/constants';
import { fmtLength } from '@/lib/format';
import FishIcon from '@/components/FishIcon';

type BoardTab = 'overall' | 'species' | 'records';

const TIME_LABELS: Record<TimeFilter, string> = { all: 'All-time', season: 'Season', month: 'Month' };

function medal(rank: number): string {
  return rank === 0 ? '🥇' : rank === 1 ? '🥈' : rank === 2 ? '🥉' : `#${rank + 1}`;
}

export default function LeaderboardPage() {
  const { profile, setProfile } = useProfile();
  const meId = profile.id;

  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [scope, setScope] = useState<Scope>({ type: 'universal' });
  const [filter, setFilter] = useState<TimeFilter>('all');
  const [tab, setTab] = useState<BoardTab>('overall');
  const [speciesKey, setSpeciesKey] = useState(SPECIES[0].key);

  const [board, setBoard] = useState<BoardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    myGroups()
      .then((g) => {
        setGroups(g);
        if (g.length) setScope({ type: 'group', groupId: g[0].id });
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    fetchBoard(scope, filter)
      .then((b) => alive && setBoard(b))
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [scope, filter]);

  const scopeLabel = useMemo(() => {
    if (scope.type === 'universal') return 'Universal';
    return groups.find((g) => g.id === scope.groupId)?.name ?? 'Group';
  }, [scope, groups]);

  async function optInUniversal() {
    const supabase = getSupabaseBrowser();
    const { error } = await supabase
      .from('profiles')
      .update({ show_on_universal: true })
      .eq('id', meId);
    if (!error) {
      setProfile({ ...profile, show_on_universal: true });
      // refresh board to include self
      fetchBoard(scope, filter).then(setBoard).catch(() => {});
    }
  }

  return (
    <div className="reveal px-4 pb-8 pt-6" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1.5rem)' }}>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Leaderboards</h1>
        <Link href="/groups" className="text-sm text-teal">
          Groups →
        </Link>
      </div>

      {/* scope */}
      <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
        <ScopeChip active={scope.type === 'universal'} onClick={() => setScope({ type: 'universal' })}>
          🌎 Universal
        </ScopeChip>
        {groups.map((g) => (
          <ScopeChip
            key={g.id}
            active={scope.type === 'group' && scope.groupId === g.id}
            onClick={() => setScope({ type: 'group', groupId: g.id })}
          >
            {g.name}
          </ScopeChip>
        ))}
        {groups.length === 0 && (
          <Link href="/groups" className="shrink-0 rounded-full border border-teal/40 px-3 py-1 text-xs text-teal">
            + Join a group
          </Link>
        )}
      </div>

      {/* time filter */}
      <div className="mt-3 flex gap-2">
        {(['all', 'season', 'month'] as TimeFilter[]).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              filter === f ? 'bg-teal/20 text-teal' : 'text-ink-faint'
            }`}
          >
            {TIME_LABELS[f]}
          </button>
        ))}
      </div>

      {/* universal opt-in nudge */}
      {scope.type === 'universal' && !profile.show_on_universal && (
        <div className="card mt-3 flex items-center justify-between p-3 text-sm">
          <span className="text-ink-dim">You&apos;re not on the universal board yet.</span>
          <button onClick={optInUniversal} className="rounded-lg bg-teal/20 px-3 py-1 font-medium text-teal">
            Opt in
          </button>
        </div>
      )}

      {/* board tabs */}
      <div className="mt-4 flex gap-1 rounded-lg border border-line bg-deep/40 p-1 text-sm">
        {(['overall', 'species', 'records'] as BoardTab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 rounded-md py-1.5 capitalize ${tab === t ? 'bg-surface-2 text-ink' : 'text-ink-faint'}`}
          >
            {t === 'species' ? 'By species' : t}
          </button>
        ))}
      </div>

      {loading && <p className="mt-6 text-sm text-ink-faint">Loading {scopeLabel}…</p>}
      {error && <p className="mt-6 text-sm text-red-400">{error}</p>}

      {!loading && board && board.anglerCount === 0 && (
        <p className="mt-6 text-sm text-ink-dim">
          No anglers in this board yet.{' '}
          {scope.type === 'universal' ? 'Opt in above to appear here.' : 'Invite your crew to join.'}
        </p>
      )}

      {!loading && board && board.anglerCount > 0 && (
        <div className="mt-4">
          {tab === 'overall' && <Ranking rows={board.overall} meId={meId} metric="total" />}

          {tab === 'species' && (
            <>
              <div className="no-scrollbar mb-3 flex gap-1.5 overflow-x-auto">
                {SPECIES.filter((s) => s.key !== 'other').map((s) => (
                  <button
                    key={s.key}
                    onClick={() => setSpeciesKey(s.key)}
                    className="flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-xs"
                    style={{
                      borderColor: speciesKey === s.key ? s.color : 'var(--color-line)',
                      color: speciesKey === s.key ? s.color : 'var(--color-ink-faint)',
                      background: speciesKey === s.key ? `${s.color}22` : 'transparent',
                    }}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <Ranking rows={board.bySpecies[speciesKey] ?? []} meId={meId} metric="species" />
            </>
          )}

          {tab === 'records' && (
            <div className="space-y-2">
              {SPECIES.filter((s) => s.key !== 'other').map((s) => {
                const rec = board.records[s.key];
                return (
                  <div key={s.key} className="card flex items-center gap-3 p-2">
                    {rec?.photoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={rec.photoUrl} alt={s.label} className="h-12 w-12 rounded-lg object-cover" />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-lg" style={{ background: `${s.color}22` }}>
                        <FishIcon species={s.key} size={28} />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold" style={{ color: s.color }}>
                        {s.label}
                      </p>
                      <p className="text-xs text-ink-dim">{rec ? rec.name : 'No catches yet'}</p>
                    </div>
                    {rec && <span className="readout text-lg font-bold text-gold">{fmtLength(rec.lengthIn)}</span>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ScopeChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium ${
        active ? 'border-teal bg-teal/15 text-teal' : 'border-line text-ink-faint'
      }`}
    >
      {children}
    </button>
  );
}

function Ranking({
  rows,
  meId,
  metric,
}: {
  rows: AnglerStat[];
  meId: string;
  metric: 'total' | 'species';
}) {
  if (rows.length === 0) return <p className="text-sm text-ink-faint">No catches logged here yet.</p>;
  return (
    <ol className="space-y-1.5">
      {rows.map((r, i) => {
        const me = r.userId === meId;
        return (
          <li
            key={r.userId}
            className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${
              me ? 'border-teal/50 bg-teal/10' : 'border-line bg-deep/40'
            }`}
          >
            <span className="w-7 text-center text-sm font-bold">{medal(i)}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">
                {r.name} {me && <span className="text-teal">(you)</span>}
              </p>
              <p className="readout text-[11px] text-ink-faint">
                {r.count} fish · biggest {fmtLength(r.biggestIn)}
              </p>
            </div>
            <span className="readout text-lg font-bold text-gold">{fmtLength(r.totalIn)}</span>
          </li>
        );
      })}
    </ol>
  );
}
