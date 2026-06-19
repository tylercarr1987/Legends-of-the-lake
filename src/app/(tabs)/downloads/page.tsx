'use client';

import { useEffect, useState } from 'react';
import { useProfile } from '@/components/ProfileProvider';
import { listQueued, syncQueue, removeQueued, lastSyncedAt, onQueueChange } from '@/lib/sync';
import type { QueuedCatch } from '@/lib/offline-db';
import {
  downloadRegionPack,
  getPackInfo,
  clearPack,
  estimatePackTiles,
  type PackInfo,
  type PackProgress,
} from '@/lib/tilepack';
import { downloadRegPack, getRegPackInfo, clearRegPack, type RegPackInfo } from '@/lib/regulations';
import { speciesMeta } from '@/lib/constants';
import { fmtLength } from '@/lib/format';

function ago(ts: number | null): string {
  if (!ts) return 'never';
  const mins = Math.round((Date.now() - ts) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

export default function DownloadsPage() {
  const { profile } = useProfile();
  const home = { lat: profile.home_lat!, lng: profile.home_lng! };

  const [queued, setQueued] = useState<QueuedCatch[]>([]);
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const [pack, setPack] = useState<PackInfo | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<PackProgress | null>(null);

  const [regPack, setRegPack] = useState<RegPackInfo | null>(null);
  const [regBusy, setRegBusy] = useState(false);

  const estTiles = estimatePackTiles(home, { radiusKm: 12 });

  async function refresh() {
    setQueued(await listQueued());
    setLastSync(await lastSyncedAt());
    setPack(await getPackInfo());
    setRegPack(await getRegPackInfo());
  }

  async function downloadRegs() {
    setRegBusy(true);
    try {
      await downloadRegPack(home.lat, home.lng);
    } finally {
      setRegBusy(false);
      setRegPack(await getRegPackInfo());
    }
  }
  async function removeRegs() {
    await clearRegPack();
    setRegPack(await getRegPackInfo());
  }

  useEffect(() => {
    refresh();
    const off = onQueueChange(refresh);
    const setOn = () => setOnline(navigator.onLine);
    setOn();
    window.addEventListener('online', setOn);
    window.addEventListener('offline', setOn);
    return () => {
      off();
      window.removeEventListener('online', setOn);
      window.removeEventListener('offline', setOn);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function syncNow() {
    setSyncing(true);
    await syncQueue();
    setSyncing(false);
    refresh();
  }

  async function download() {
    setDownloading(true);
    setProgress({ done: 0, total: estTiles });
    try {
      await downloadRegionPack(home, { radiusKm: 12 }, setProgress);
    } finally {
      setDownloading(false);
      setProgress(null);
      refresh();
    }
  }

  async function removePack() {
    await clearPack();
    refresh();
  }

  return (
    <div className="reveal px-4 pb-8 pt-6" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1.5rem)' }}>
      <h1 className="text-2xl font-bold">Offline &amp; Downloads</h1>
      <p
        className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs ${
          online ? 'bg-teal/15 text-teal' : 'bg-gold/15 text-gold'
        }`}
      >
        {online ? '● Online' : '✈ Offline'}
      </p>

      {/* pending sync */}
      <section className="card mt-4 p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-faint">
            Pending catches
          </h2>
          <span className="readout text-xs text-ink-faint">last sync {ago(lastSync)}</span>
        </div>

        {queued.length === 0 ? (
          <p className="mt-3 text-sm text-ink-dim">Everything&apos;s synced. 🎣</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {queued.map((q) => {
              const meta = speciesMeta(q.speciesKey);
              return (
                <li key={q.id} className="flex items-center gap-2 rounded-lg border border-line bg-abyss/40 px-3 py-2">
                  <span className="h-2 w-2 rounded-full" style={{ background: meta.color }} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm" style={{ color: meta.color }}>
                      {meta.label} · {fmtLength(q.lengthIn)}
                    </p>
                    <p className="text-[11px] text-ink-faint">
                      {q.status === 'error' ? `Failed: ${q.error ?? 'retry'}` : q.status === 'syncing' ? 'Syncing…' : 'Waiting for signal'}
                    </p>
                  </div>
                  <button
                    onClick={() => removeQueued(q.id)}
                    className="text-xs text-ink-faint hover:text-red-400"
                    aria-label="Discard"
                  >
                    ✕
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <button
          onClick={syncNow}
          disabled={!online || syncing || queued.length === 0}
          className="mt-3 w-full rounded-lg border border-teal/40 py-2 text-sm font-medium text-teal transition hover:bg-teal/10 disabled:opacity-40"
        >
          {syncing ? 'Syncing…' : 'Sync now'}
        </button>
      </section>

      {/* tile pack */}
      <section className="card mt-4 p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-faint">
          Map tiles — {profile.home_label || 'Home water'}
        </h2>
        <p className="mt-1 text-sm text-ink-dim">
          Download a ~12&nbsp;km satellite pack so the map works off-grid.
        </p>

        {pack && pack.tiles > 0 ? (
          <p className="readout mt-2 text-xs text-teal">
            ✓ {pack.tiles} tiles cached (~{pack.approxMB} MB) · {ago(pack.downloadedAt)}
          </p>
        ) : (
          <p className="readout mt-2 text-xs text-ink-faint">
            ~{estTiles} tiles (~{Math.round((estTiles * 18) / 1024)} MB)
          </p>
        )}

        {downloading && progress && (
          <div className="mt-3">
            <div className="h-2 w-full overflow-hidden rounded-full bg-abyss">
              <div
                className="h-full bg-teal transition-all"
                style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }}
              />
            </div>
            <p className="readout mt-1 text-center text-[11px] text-ink-faint">
              {progress.done} / {progress.total}
            </p>
          </div>
        )}

        <div className="mt-3 flex gap-2">
          <button
            onClick={download}
            disabled={downloading || !online}
            className="flex-1 rounded-lg bg-gradient-to-b from-teal to-teal-deep py-2 text-sm font-semibold text-abyss transition active:scale-[0.99] disabled:opacity-50"
          >
            {downloading ? 'Downloading…' : pack && pack.tiles > 0 ? 'Update pack' : 'Download pack'}
          </button>
          {pack && pack.tiles > 0 && (
            <button
              onClick={removePack}
              disabled={downloading}
              className="rounded-lg border border-line px-3 py-2 text-sm text-ink-dim"
            >
              Clear
            </button>
          )}
        </div>
        <p className="mt-2 text-[11px] text-ink-faint">
          Offline tile serving needs the installed PWA (production); the pack downloads either way.
        </p>
      </section>

      {/* regulation pack */}
      <section className="card mt-4 p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-faint">
          Regulation pack — {profile.home_label || 'Home water'}
        </h2>
        <p className="mt-1 text-sm text-ink-dim">
          Cache the rules for your home zone so the &ldquo;legal to keep?&rdquo; check works off-grid.
        </p>
        {regPack?.has ? (
          <p className="readout mt-2 text-xs text-teal">
            ✓ {regPack.zone ?? 'zone'} cached · {ago(regPack.fetchedAt ? Date.parse(regPack.fetchedAt) : null)}
          </p>
        ) : (
          <p className="readout mt-2 text-xs text-ink-faint">Not downloaded</p>
        )}
        <div className="mt-3 flex gap-2">
          <button
            onClick={downloadRegs}
            disabled={regBusy || !online}
            className="flex-1 rounded-lg bg-gradient-to-b from-teal to-teal-deep py-2 text-sm font-semibold text-abyss transition active:scale-[0.99] disabled:opacity-50"
          >
            {regBusy ? 'Downloading…' : regPack?.has ? 'Update pack' : 'Download pack'}
          </button>
          {regPack?.has && (
            <button onClick={removeRegs} disabled={regBusy} className="rounded-lg border border-line px-3 py-2 text-sm text-ink-dim">
              Clear
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
