'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createGroup, joinGroup, myGroups, type GroupSummary } from '@/lib/groups';

export default function GroupsPage() {
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    try {
      setGroups(await myGroups());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load groups.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    refresh();
  }, []);

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await createGroup(name);
      setName('');
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create group.');
    } finally {
      setBusy(false);
    }
  }

  async function join() {
    if (code.trim().length < 4) return;
    setBusy(true);
    setError(null);
    try {
      await joinGroup(code);
      setCode('');
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not join — check the code.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="reveal px-4 pb-8 pt-6" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1.5rem)' }}>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Groups</h1>
        <Link href="/leaderboard" className="text-sm text-teal">
          Leaderboards →
        </Link>
      </div>
      <p className="mt-1 text-sm text-ink-dim">Fish with your crew — shared boards and tournaments.</p>

      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}

      {/* my groups */}
      <section className="mt-5 space-y-2">
        {loading && <p className="text-sm text-ink-faint">Loading…</p>}
        {!loading && groups.length === 0 && (
          <p className="text-sm text-ink-dim">No groups yet — create one or join with a code below.</p>
        )}
        {groups.map((g) => (
          <Link key={g.id} href={`/groups/${g.id}`} className="card flex items-center gap-3 p-3 transition active:scale-[0.99]">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal/15 text-lg">🎣</div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {g.name} {g.isOwner && <span className="text-[10px] text-gold">★ owner</span>}
              </p>
              <p className="readout text-xs text-ink-faint">
                {g.memberCount} member{g.memberCount === 1 ? '' : 's'} · code {g.invite_code}
              </p>
            </div>
            <span className="text-ink-faint">→</span>
          </Link>
        ))}
      </section>

      {/* create */}
      <section className="card mt-5 p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-faint">Create a group</h2>
        <div className="mt-2 flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. The Walleye Crew"
            className="flex-1 rounded-lg border border-line bg-abyss/60 px-3 py-2.5 text-sm outline-none focus:border-teal"
          />
          <button
            onClick={create}
            disabled={busy || !name.trim()}
            className="shrink-0 rounded-lg bg-gradient-to-b from-teal to-teal-deep px-4 font-semibold text-abyss disabled:opacity-50"
          >
            Create
          </button>
        </div>
      </section>

      {/* join */}
      <section className="card mt-4 p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-faint">Join with a code</h2>
        <div className="mt-2 flex gap-2">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="ABC123"
            maxLength={8}
            className="readout flex-1 rounded-lg border border-line bg-abyss/60 px-3 py-2.5 text-sm uppercase tracking-widest outline-none focus:border-teal"
          />
          <button
            onClick={join}
            disabled={busy || code.trim().length < 4}
            className="shrink-0 rounded-lg border border-teal/40 px-4 font-medium text-teal disabled:opacity-50"
          >
            Join
          </button>
        </div>
      </section>
    </div>
  );
}
