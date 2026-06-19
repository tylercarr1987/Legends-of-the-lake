'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  getGroup,
  groupMembers,
  leaveGroup,
  type GroupSummary,
  type Member,
} from '@/lib/groups';
import {
  listTournaments,
  createTournament,
  statusOf,
  FORMAT_LABELS,
  type Tournament,
  type TournamentFormat,
} from '@/lib/tournaments';

const STATUS_STYLE: Record<string, string> = {
  live: 'bg-teal/20 text-teal',
  upcoming: 'bg-gold/15 text-gold',
  ended: 'bg-surface-2 text-ink-faint',
};

function toLocalInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export default function GroupDetailPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const gid = params.id;

  const [group, setGroup] = useState<GroupSummary | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // start-tournament form
  const [showForm, setShowForm] = useState(false);
  const [tName, setTName] = useState('');
  const [tFormat, setTFormat] = useState<TournamentFormat>('biggest_single');
  const [tStart, setTStart] = useState(() => toLocalInput(new Date()));
  const [tEnd, setTEnd] = useState(() => toLocalInput(new Date(Date.now() + 86400000)));
  const [busy, setBusy] = useState(false);

  async function refresh() {
    try {
      const [g, m, t] = await Promise.all([getGroup(gid), groupMembers(gid), listTournaments(gid)]);
      setGroup(g);
      setMembers(m);
      setTournaments(t);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load group.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gid]);

  async function share() {
    if (!group) return;
    const text = `Join my fishing group "${group.name}" on Legends of the Lake — code: ${group.invite_code}`;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(group.invite_code);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }
    } catch {
      /* user cancelled */
    }
  }

  async function leave() {
    if (!confirm('Leave this group?')) return;
    try {
      await leaveGroup(gid);
      router.replace('/groups');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not leave.');
    }
  }

  async function startTournament() {
    if (!tName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const start = new Date(tStart);
      const end = new Date(tEnd);
      if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
        throw new Error('End must be after start.');
      }
      await createTournament({ groupId: gid, name: tName, format: tFormat, startsAt: start, endsAt: end });
      setShowForm(false);
      setTName('');
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start tournament.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <main className="flex min-h-dvh items-center justify-center text-ink-faint">Loading…</main>;
  }
  if (!group) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center px-8 text-center">
        <p className="text-ink-dim">{error ?? 'Group not found.'}</p>
        <Link href="/groups" className="mt-4 rounded-lg border border-line px-4 py-2 text-sm text-ink-dim">
          Back to groups
        </Link>
      </main>
    );
  }

  return (
    <div className="reveal px-4 pb-8 pt-6" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1.5rem)' }}>
      <Link href="/groups" className="text-sm text-ink-dim">
        ← Groups
      </Link>
      <h1 className="mt-2 text-2xl font-bold">
        {group.name} {group.isOwner && <span className="text-xs text-gold">★ owner</span>}
      </h1>

      {/* invite */}
      <div className="card mt-3 flex items-center justify-between p-3">
        <div>
          <p className="text-xs uppercase tracking-wider text-ink-faint">Invite code</p>
          <p className="readout text-xl font-bold tracking-widest text-teal">{group.invite_code}</p>
        </div>
        <button onClick={share} className="rounded-lg border border-teal/40 px-3 py-2 text-sm font-medium text-teal">
          {copied ? 'Copied ✓' : 'Share'}
        </button>
      </div>

      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

      {/* members */}
      <section className="mt-5">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-ink-faint">
          Members ({members.length})
        </h2>
        <div className="flex flex-wrap gap-2">
          {members.map((m) => (
            <span key={m.user_id} className="rounded-full border border-line bg-deep/40 px-3 py-1 text-sm">
              {m.display_name || 'Angler'}
              {m.user_id === group.created_by && <span className="ml-1 text-[10px] text-gold">★</span>}
            </span>
          ))}
        </div>
      </section>

      {/* tournaments */}
      <section className="mt-6">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-faint">Tournaments</h2>
          {group.isOwner && (
            <button onClick={() => setShowForm((s) => !s)} className="text-sm font-medium text-teal">
              {showForm ? 'Cancel' : '+ Start'}
            </button>
          )}
        </div>

        {showForm && group.isOwner && (
          <div className="card mb-3 space-y-3 p-4 text-sm">
            <input
              value={tName}
              onChange={(e) => setTName(e.target.value)}
              placeholder="Tournament name"
              className="w-full rounded-lg border border-line bg-abyss/60 px-3 py-2 outline-none focus:border-teal"
            />
            <label className="block">
              <span className="text-ink-dim">Format</span>
              <select
                value={tFormat}
                onChange={(e) => setTFormat(e.target.value as TournamentFormat)}
                className="mt-1 w-full rounded-lg border border-line bg-abyss/60 px-3 py-2 outline-none focus:border-teal"
              >
                {Object.entries(FORMAT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-ink-dim">Starts</span>
                <input
                  type="datetime-local"
                  value={tStart}
                  onChange={(e) => setTStart(e.target.value)}
                  className="readout mt-1 w-full rounded-lg border border-line bg-abyss/60 px-2 py-2 outline-none focus:border-teal"
                />
              </label>
              <label className="block">
                <span className="text-ink-dim">Ends</span>
                <input
                  type="datetime-local"
                  value={tEnd}
                  onChange={(e) => setTEnd(e.target.value)}
                  className="readout mt-1 w-full rounded-lg border border-line bg-abyss/60 px-2 py-2 outline-none focus:border-teal"
                />
              </label>
            </div>
            <button
              onClick={startTournament}
              disabled={busy || !tName.trim()}
              className="w-full rounded-lg bg-gradient-to-b from-teal to-teal-deep py-2.5 font-semibold text-abyss disabled:opacity-50"
            >
              {busy ? 'Starting…' : 'Start tournament'}
            </button>
          </div>
        )}

        {tournaments.length === 0 ? (
          <p className="text-sm text-ink-dim">
            No tournaments yet.{' '}
            {group.isOwner ? 'Start one above.' : 'The owner can start one.'}
          </p>
        ) : (
          <div className="space-y-2">
            {tournaments.map((t) => {
              const st = statusOf(t);
              return (
                <Link key={t.id} href={`/tournaments/${t.id}`} className="card flex items-center gap-3 p-3 transition active:scale-[0.99]">
                  <span className="text-xl">🏆</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{t.name}</p>
                    <p className="text-xs text-ink-faint">{FORMAT_LABELS[t.format]}</p>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${STATUS_STYLE[st]}`}>
                    {st}
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <button
        onClick={leave}
        className="mt-8 w-full rounded-lg border border-red-500/40 py-2.5 text-sm font-medium text-red-400 transition hover:bg-red-500/10"
      >
        Leave group
      </button>
    </div>
  );
}
