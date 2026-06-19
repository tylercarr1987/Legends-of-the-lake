'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  ResponsiveContainer,
} from 'recharts';
import {
  fetchInsightCatches,
  computeInsights,
  type InsightCatch,
  type InsightScope,
  type Bucket,
} from '@/lib/insights';
import { myGroups, type GroupSummary } from '@/lib/groups';
import { SPECIES, speciesMeta } from '@/lib/constants';
import { fmtLength } from '@/lib/format';

type ScopeKind = 'me' | 'group' | 'community';

export default function InsightsPage() {
  const [scopeKind, setScopeKind] = useState<ScopeKind>('me');
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [speciesFilter, setSpeciesFilter] = useState<string | null>(null);

  const [rows, setRows] = useState<InsightCatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    myGroups()
      .then((g) => {
        setGroups(g);
        if (g.length) setGroupId(g[0].id);
      })
      .catch(() => {});
  }, []);

  const scope: InsightScope = useMemo(() => {
    if (scopeKind === 'group' && groupId) return { type: 'group', groupId };
    if (scopeKind === 'community') return { type: 'community' };
    return { type: 'me' };
  }, [scopeKind, groupId]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    fetchInsightCatches(scope)
      .then((r) => alive && setRows(r))
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [scope]);

  const data = useMemo(() => computeInsights(rows, speciesFilter), [rows, speciesFilter]);

  return (
    <div className="reveal px-4 pb-8 pt-6" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1.5rem)' }}>
      <h1 className="text-2xl font-bold">Insights</h1>
      <p className="text-sm text-ink-dim">When the fish are biting — from your verified conditions.</p>

      {/* scope */}
      <div className="mt-3 flex gap-1 rounded-lg border border-line bg-deep/40 p-1 text-sm">
        {(['me', 'group', 'community'] as ScopeKind[]).map((k) => (
          <button
            key={k}
            onClick={() => setScopeKind(k)}
            className={`flex-1 rounded-md py-1.5 ${scopeKind === k ? 'bg-surface-2 text-ink' : 'text-ink-faint'}`}
          >
            {k === 'me' ? 'My data' : k === 'group' ? 'My group' : 'Community'}
          </button>
        ))}
      </div>

      {scopeKind === 'group' && (
        <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto">
          {groups.length === 0 ? (
            <Link href="/groups" className="rounded-full border border-teal/40 px-3 py-1 text-xs text-teal">
              + Join a group
            </Link>
          ) : (
            groups.map((g) => (
              <button
                key={g.id}
                onClick={() => setGroupId(g.id)}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs ${
                  groupId === g.id ? 'border-teal bg-teal/15 text-teal' : 'border-line text-ink-faint'
                }`}
              >
                {g.name}
              </button>
            ))
          )}
        </div>
      )}

      {/* species filter */}
      <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto">
        <FilterChip active={speciesFilter === null} onClick={() => setSpeciesFilter(null)}>
          All species
        </FilterChip>
        {SPECIES.filter((s) => s.key !== 'other').map((s) => (
          <FilterChip
            key={s.key}
            active={speciesFilter === s.key}
            color={s.color}
            onClick={() => setSpeciesFilter(s.key)}
          >
            {s.label}
          </FilterChip>
        ))}
      </div>

      {loading && <p className="mt-6 text-sm text-ink-faint">Crunching the numbers…</p>}
      {error && <p className="mt-6 text-sm text-red-400">{error}</p>}

      {!loading && data.total === 0 && (
        <div className="mt-10 text-center">
          <div className="mb-3 text-5xl">📊</div>
          <p className="text-ink-dim">No catches to analyze here yet.</p>
          <p className="text-sm text-ink-faint">Log a few and patterns appear automatically.</p>
        </div>
      )}

      {!loading && data.total > 0 && (
        <div className="mt-4 space-y-4">
          {/* headline */}
          <section className="card p-5 text-center">
            <p className="readout text-5xl font-bold text-gold">{data.trophy.pct}%</p>
            <p className="mt-1 text-sm text-ink-dim">
              of {data.trophy.trophies > 0 ? `${data.trophy.trophies} trophy ${data.trophy.trophies === 1 ? 'catch' : 'catches'}` : 'trophy catches'} hit a{' '}
              <span className="text-gold">Major</span> or <span className="text-teal">Minor</span> window
            </p>
            {data.trophy.trophies === 0 && (
              <p className="mt-1 text-xs text-ink-faint">No trophies logged yet (≥ species threshold).</p>
            )}
          </section>

          <ChartCard title="By solunar period" subtitle="count · with avg length">
            <BarStat data={data.byPeriod} />
            <BucketTable data={data.byPeriod} />
          </ChartCard>

          <ChartCard title="Best time of day">
            <BarStat data={data.byTimeOfDay} color="#2fd9c8" />
          </ChartCard>

          <ChartCard title="By barometric trend" subtitle="falling pressure often turns fish on">
            <BarStat data={data.byPressure} color="#4f7cc6" />
            <BucketTable data={data.byPressure} />
          </ChartCard>

          <ChartCard title="By moon phase">
            <BarStat data={data.byMoon} color="#8a6fc4" />
          </ChartCard>

          {data.byWind.length > 0 && (
            <ChartCard title="By wind">
              <BarStat data={data.byWind} color="#6fae3f" />
            </ChartCard>
          )}

          {/* species profiles */}
          {data.profiles.length > 0 && (
            <section>
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-ink-faint">
                Species activity
              </h2>
              <div className="space-y-2">
                {data.profiles.map((p) => (
                  <div key={p.key} className="card p-3">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold" style={{ color: p.color }}>
                        {p.label}
                      </p>
                      <span className="readout text-xs text-ink-faint">{p.count} logged</span>
                    </div>
                    <p className="mt-1 text-sm text-ink-dim">{p.sentence}</p>
                    {p.bestMoon && (
                      <p className="text-[11px] text-ink-faint">Best moon: {p.bestMoon}</p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function FilterChip({
  active,
  color,
  onClick,
  children,
}: {
  active: boolean;
  color?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className="shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium"
      style={{
        borderColor: active ? color ?? 'var(--color-teal)' : 'var(--color-line)',
        color: active ? color ?? 'var(--color-teal)' : 'var(--color-ink-faint)',
        background: active ? `${color ?? '#2fd9c8'}22` : 'transparent',
      }}
    >
      {children}
    </button>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="card p-4">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-faint">{title}</h2>
      {subtitle && <p className="mb-1 text-[11px] text-ink-faint">{subtitle}</p>}
      <div className="mt-2">{children}</div>
    </section>
  );
}

function ChartTooltip({ active, payload }: { active?: boolean; payload?: { payload: Bucket }[] }) {
  if (!active || !payload?.length) return null;
  const b = payload[0].payload;
  return (
    <div className="rounded-lg border border-line bg-deep px-2.5 py-1.5 text-xs shadow-lg">
      <p className="font-semibold text-ink">{b.label}</p>
      <p className="text-ink-dim">{b.count} fish</p>
      {b.avg > 0 && <p className="text-ink-faint">avg {fmtLength(b.avg)} · max {fmtLength(b.max)}</p>}
    </div>
  );
}

function BarStat({ data, color = '#2fd9c8' }: { data: Bucket[]; color?: string }) {
  if (data.length === 0) return <p className="py-4 text-center text-xs text-ink-faint">Not enough data.</p>;
  return (
    <ResponsiveContainer width="100%" height={150}>
      <BarChart data={data} margin={{ top: 6, right: 6, left: -22, bottom: 0 }}>
        <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#9fc1d2' }} axisLine={false} tickLine={false} interval={0} />
        <YAxis tick={{ fontSize: 10, fill: '#5d8499' }} axisLine={false} tickLine={false} allowDecimals={false} width={30} />
        <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
        <Bar dataKey="count" radius={[4, 4, 0, 0]}>
          {data.map((d, i) => (
            <Cell key={i} fill={d.color || color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function BucketTable({ data }: { data: Bucket[] }) {
  const withLen = data.filter((d) => d.avg > 0);
  if (withLen.length === 0) return null;
  return (
    <div className="readout mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-ink-faint">
      {withLen.map((d) => (
        <span key={d.label}>
          <span className="text-ink-dim">{d.label}</span> avg {fmtLength(d.avg)} · max {fmtLength(d.max)}
        </span>
      ))}
    </div>
  );
}
