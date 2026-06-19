'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { getSupabaseBrowser } from '@/lib/supabase/client';
import { getCatch, updateCatch, deleteCatch, type CatchDetailRow } from '@/lib/catches';
import SpeciesPicker from '@/components/SpeciesPicker';
import { speciesMeta, LENGTH_MIN_IN, LENGTH_MAX_IN } from '@/lib/constants';
import { fmtLength, fmtTime } from '@/lib/format';

const PRESENTATIONS = ['Jig', 'Troll', 'Cast', 'Fly'];
const STRUCTURES = ['Weed line', 'Drop-off', 'Rocky point', 'Flat'];

export default function CatchDetailPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const id = params.id;

  const [row, setRow] = useState<CatchDetailRow | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // editable fields
  const [species, setSpecies] = useState('other');
  const [speciesOther, setSpeciesOther] = useState('');
  const [lengthIn, setLengthIn] = useState(14);
  const [bait, setBait] = useState('');
  const [baitColor, setBaitColor] = useState('');
  const [depthFt, setDepthFt] = useState('');
  const [presentation, setPresentation] = useState('');
  const [structure, setStructure] = useState('');
  const [released, setReleased] = useState(true);
  const [isPrivate, setIsPrivate] = useState(false);

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const supabase = getSupabaseBrowser();
        const [{ data: auth }, c] = await Promise.all([supabase.auth.getUser(), getCatch(id)]);
        setRow(c);
        setCanEdit(auth.user?.id === c.user_id);
        setSpecies(c.species);
        setSpeciesOther(c.species_other ?? '');
        setLengthIn(Number(c.length_in));
        setBait(c.bait ?? '');
        setBaitColor(c.bait_color ?? '');
        setDepthFt(c.depth_ft != null ? String(c.depth_ft) : '');
        setPresentation(c.presentation ?? '');
        setStructure(c.structure ?? '');
        setReleased(c.released ?? true);
        setIsPrivate(c.is_private);
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : 'Could not load this catch.');
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  async function save() {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await updateCatch(id, {
        species,
        species_other: species === 'other' ? speciesOther.trim() || null : null,
        length_in: lengthIn,
        bait: bait.trim() || null,
        bait_color: baitColor.trim() || null,
        depth_ft: depthFt ? parseFloat(depthFt) : null,
        presentation: presentation || null,
        structure: structure || null,
        released,
        is_private: isPrivate,
      });
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save changes.');
    } finally {
      setSaving(false);
    }
  }

  async function del() {
    if (!confirm('Delete this catch? This cannot be undone.')) return;
    setSaving(true);
    setError(null);
    try {
      await deleteCatch(id);
      router.replace('/map');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete.');
      setSaving(false);
    }
  }

  if (loading) {
    return <main className="flex min-h-dvh items-center justify-center text-ink-faint">Loading…</main>;
  }
  if (loadError || !row) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center px-8 text-center">
        <p className="text-ink-dim">{loadError ?? 'Catch not found.'}</p>
        <Link href="/map" className="mt-4 rounded-lg border border-line px-4 py-2 text-sm text-ink-dim">
          Back to map
        </Link>
      </main>
    );
  }

  const meta = speciesMeta(species);
  const caught = new Date(row.caught_at);

  return (
    <div className="reveal px-4 pb-8 pt-6" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1.5rem)' }}>
      <div className="mb-3 flex items-center justify-between">
        <Link href="/map" className="text-sm text-ink-dim">
          ← Map
        </Link>
        {row.source === 'upload' && (
          <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[10px] font-medium text-gold">
            🖼 Uploaded · not in tournaments
          </span>
        )}
      </div>

      {row.photo_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={row.photo_url} alt={meta.label} className="h-56 w-full rounded-2xl object-cover" />
      )}

      {/* read-only stamp */}
      <p className="readout mt-3 text-xs text-ink-faint">
        {caught.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} ·{' '}
        {fmtTime(caught)}
        {row.solunar_period && row.solunar_period !== 'off' && (
          <span className={row.solunar_period === 'major' ? 'text-gold' : 'text-teal'}>
            {' '}
            · {row.solunar_period} window
          </span>
        )}
        {row.moon_phase ? ` · ${row.moon_phase}` : ''}
      </p>

      {!canEdit && (
        <p className="mt-3 rounded-lg border border-line bg-deep/40 px-3 py-2 text-sm text-ink-dim">
          {meta.label} · {fmtLength(Number(row.length_in))} — you can only edit your own catches.
        </p>
      )}

      {canEdit && (
        <>
          {/* species */}
          <section className="mt-5">
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-ink-faint">
              Species
            </h2>
            <SpeciesPicker value={species} onChange={setSpecies} />
            {species === 'other' && (
              <input
                value={speciesOther}
                onChange={(e) => setSpeciesOther(e.target.value)}
                placeholder="What is it?"
                className="mt-2 w-full rounded-lg border border-line bg-abyss/60 px-3 py-2 text-sm outline-none focus:border-teal"
              />
            )}
          </section>

          {/* length */}
          <section className="mt-5">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-faint">Length</h2>
              <span className="readout text-lg font-bold text-ink">{fmtLength(lengthIn)}</span>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={LENGTH_MIN_IN}
                max={LENGTH_MAX_IN}
                step={0.5}
                value={lengthIn}
                onChange={(e) => setLengthIn(parseFloat(e.target.value))}
                className="h-2 flex-1 accent-teal"
              />
              <input
                type="number"
                min={LENGTH_MIN_IN}
                max={LENGTH_MAX_IN}
                step={0.5}
                value={lengthIn}
                onChange={(e) => setLengthIn(parseFloat(e.target.value) || LENGTH_MIN_IN)}
                className="readout w-16 rounded-lg border border-line bg-abyss/60 px-2 py-1.5 text-center outline-none focus:border-teal"
              />
            </div>
          </section>

          {/* what it hit on */}
          <section className="mt-5 space-y-3 rounded-xl border border-line bg-deep/30 p-3 text-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-faint">
              What it hit on
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-ink-dim">Bait / lure</span>
                <input
                  value={bait}
                  onChange={(e) => setBait(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line bg-abyss/60 px-2 py-1.5 outline-none focus:border-teal"
                />
              </label>
              <label className="block">
                <span className="text-ink-dim">Color</span>
                <input
                  value={baitColor}
                  onChange={(e) => setBaitColor(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line bg-abyss/60 px-2 py-1.5 outline-none focus:border-teal"
                />
              </label>
              <label className="block">
                <span className="text-ink-dim">Depth (ft)</span>
                <input
                  type="number"
                  value={depthFt}
                  onChange={(e) => setDepthFt(e.target.value)}
                  className="readout mt-1 w-full rounded-lg border border-line bg-abyss/60 px-2 py-1.5 outline-none focus:border-teal"
                />
              </label>
              <label className="block">
                <span className="text-ink-dim">Presentation</span>
                <select
                  value={presentation}
                  onChange={(e) => setPresentation(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-line bg-abyss/60 px-2 py-1.5 outline-none focus:border-teal"
                >
                  <option value="">—</option>
                  {PRESENTATIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block">
              <span className="text-ink-dim">Structure</span>
              <select
                value={structure}
                onChange={(e) => setStructure(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line bg-abyss/60 px-2 py-1.5 outline-none focus:border-teal"
              >
                <option value="">—</option>
                {STRUCTURES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-center justify-between pt-1">
              <span className="text-ink-dim">Released</span>
              <button
                type="button"
                onClick={() => setReleased((v) => !v)}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${released ? 'bg-teal/20 text-teal' : 'bg-surface-2 text-ink-dim'}`}
              >
                {released ? 'Released' : 'Harvested'}
              </button>
            </div>
          </section>

          {/* privacy */}
          <label className="mt-4 flex items-center justify-between rounded-lg border border-line bg-deep/40 px-3 py-2.5 text-sm">
            <span>🔒 Keep this spot private</span>
            <input
              type="checkbox"
              checked={isPrivate}
              onChange={(e) => setIsPrivate(e.target.checked)}
              className="h-5 w-5 accent-teal"
            />
          </label>

          {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
          {saved && <p className="mt-3 text-sm text-teal">Saved ✓</p>}

          <button
            onClick={save}
            disabled={saving}
            className="mt-5 w-full rounded-xl bg-gradient-to-b from-teal to-teal-deep py-3 text-lg font-semibold text-abyss transition active:scale-[0.99] disabled:opacity-60"
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
          <button
            onClick={del}
            disabled={saving}
            className="mt-3 w-full rounded-lg border border-red-500/40 py-2.5 text-sm font-medium text-red-400 transition hover:bg-red-500/10 disabled:opacity-60"
          >
            Delete catch
          </button>
        </>
      )}
    </div>
  );
}
