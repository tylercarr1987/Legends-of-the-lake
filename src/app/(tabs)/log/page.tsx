'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useProfile } from '@/components/ProfileProvider';
import SpeciesPicker from '@/components/SpeciesPicker';
import { extractPhotoMeta } from '@/lib/exif';
import { saveCatch, type SaveResult, type CatchInput } from '@/lib/catches';
import { enqueueCatch } from '@/lib/sync';
import { classifyTime } from '@/lib/solunar';
import { speciesMeta, LENGTH_MIN_IN, LENGTH_MAX_IN, type SolunarPeriod } from '@/lib/constants';
import { fmtLength } from '@/lib/format';

const LocationPicker = dynamic(() => import('@/components/LocationPicker'), {
  ssr: false,
  loading: () => (
    <div className="flex h-56 w-full items-center justify-center rounded-xl border border-line bg-deep/50 text-sm text-ink-faint">
      Loading map…
    </div>
  ),
});

interface AiGuess {
  species: string;
  confidence: number;
  notes: string;
}

const PRESENTATIONS = ['Jig', 'Troll', 'Cast', 'Fly'];
const STRUCTURES = ['Weed line', 'Drop-off', 'Rocky point', 'Flat'];

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function LogPage() {
  const { profile } = useProfile();
  const cameraRef = useRef<HTMLInputElement>(null);
  const libraryRef = useRef<HTMLInputElement>(null);

  const [photo, setPhoto] = useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  // 'live' = shot now (tournament-eligible); 'upload' = past photo from library.
  const [source, setSource] = useState<'live' | 'upload'>('live');

  const [ai, setAi] = useState<AiGuess | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const [species, setSpecies] = useState<string | null>(null);
  const [speciesOther, setSpeciesOther] = useState('');
  const [lengthIn, setLengthIn] = useState(14);
  const [caughtAt, setCaughtAt] = useState<Date>(() => new Date());
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [recenterTo, setRecenterTo] = useState<{ lat: number; lng: number; nonce: number } | null>(
    null,
  );

  const [detailsOpen, setDetailsOpen] = useState(false);
  const [bait, setBait] = useState('');
  const [baitColor, setBaitColor] = useState('');
  const [depthFt, setDepthFt] = useState('');
  const [presentation, setPresentation] = useState('');
  const [structure, setStructure] = useState('');
  const [released, setReleased] = useState(true);
  const [isPrivate, setIsPrivate] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offlineOption, setOfflineOption] = useState(false);
  const [result, setResult] = useState<SaveResult | null>(null);
  const [queued, setQueued] = useState<{ period: SolunarPeriod } | null>(null);

  useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>, src: 'live' | 'upload') {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSource(src);
    setPhoto(file);
    setPhotoUrl(URL.createObjectURL(file));

    // EXIF: GPS + time. Fall back to device location, then home water.
    const meta = await extractPhotoMeta(file);
    if (meta.takenAt) setCaughtAt(meta.takenAt);
    if (meta.lat != null && meta.lng != null) {
      placePin(meta.lat, meta.lng);
    } else if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => placePin(pos.coords.latitude, pos.coords.longitude),
        () => placePin(profile.home_lat!, profile.home_lng!),
        { timeout: 8000 },
      );
    } else {
      placePin(profile.home_lat!, profile.home_lng!);
    }

    // AI species suggestion (degrades gracefully if offline / unconfigured).
    setAiLoading(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await fetch('/api/identify-species', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: dataUrl, mediaType: file.type }),
      });
      // Only treat a successful response as a suggestion; a 5xx fallback (no
      // API key / offline) means "no suggestion" — let the user pick manually.
      if (res.ok) {
        const guess = (await res.json()) as AiGuess;
        if (guess?.species) {
          setAi(guess);
          // Pre-select only on a confident, specific guess (§6).
          if (guess.confidence >= 0.5 && guess.species !== 'other') {
            setSpecies(guess.species);
          }
        }
      }
    } catch {
      /* offline / error — user picks manually */
    } finally {
      setAiLoading(false);
    }
  }

  function placePin(nextLat: number, nextLng: number) {
    setLat(nextLat);
    setLng(nextLng);
    setRecenterTo({ lat: nextLat, lng: nextLng, nonce: Date.now() });
  }

  function buildInput(): CatchInput | null {
    if (!species || lat == null || lng == null) return null;
    return {
      species,
      speciesOther: species === 'other' ? speciesOther.trim() || null : null,
      aiSpeciesGuess: ai?.species ?? null,
      aiConfidence: ai?.confidence ?? null,
      lengthIn,
      caughtAt,
      lat,
      lng,
      locationLabel: profile.home_label ?? null,
      isPrivate,
      source,
      details: {
        bait: bait.trim() || undefined,
        baitColor: baitColor.trim() || undefined,
        depthFt: depthFt ? parseFloat(depthFt) : null,
        presentation: presentation || undefined,
        structure: structure || undefined,
        released,
      },
    };
  }

  function validate(): string | null {
    if (!species) return 'Pick the species first.';
    if (lat == null || lng == null) return 'Drop a pin where you caught it.';
    return null;
  }

  // Queue the catch on-device; it syncs on reconnect. Used when offline and as
  // a fallback when an online save fails (§10).
  async function saveOffline() {
    const v = validate();
    if (v) return setError(v);
    const input = buildInput();
    if (!photo || !input) return;
    setSaving(true);
    setError(null);
    try {
      await enqueueCatch(input, photo);
      setQueued({ period: classifyTime(caughtAt, lat!, lng!) });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save offline.');
    } finally {
      setSaving(false);
    }
  }

  async function save() {
    const v = validate();
    if (v) return setError(v);
    if (!navigator.onLine) return saveOffline(); // clear offline case → queue
    const input = buildInput();
    if (!photo || !input) return;
    setSaving(true);
    setError(null);
    setOfflineOption(false);
    try {
      setResult(await saveCatch(input, photo));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the catch.');
      setOfflineOption(true); // let the user queue it instead of losing it
    } finally {
      setSaving(false);
    }
  }

  function reset() {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhoto(null);
    setPhotoUrl(null);
    setSource('live');
    setAi(null);
    setSpecies(null);
    setSpeciesOther('');
    setLengthIn(14);
    setCaughtAt(new Date());
    setLat(null);
    setLng(null);
    setResult(null);
    setQueued(null);
    setError(null);
    setOfflineOption(false);
    setDetailsOpen(false);
    setBait('');
    setBaitColor('');
    setDepthFt('');
    setPresentation('');
    setStructure('');
  }

  // ---- queued offline screen -------------------------------------------------
  if (queued) {
    const meta = speciesMeta(species ?? 'other');
    const windowMsg =
      queued.period === 'major'
        ? 'during a Major window'
        : queued.period === 'minor'
          ? 'during a Minor window'
          : '';
    return (
      <div className="reveal flex min-h-dvh flex-col items-center justify-center px-6 text-center">
        <div className="text-5xl">📥</div>
        <h1 className="mt-3 text-2xl font-bold">Saved offline</h1>
        <p className="mt-1 text-ink-dim">
          <span style={{ color: meta.color }}>{meta.label}</span> · {fmtLength(lengthIn)}
          {windowMsg ? ` — caught ${windowMsg} 🎣` : ' 🎣'}
        </p>
        {photoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoUrl} alt={meta.label} className="mt-4 h-48 w-full max-w-xs rounded-2xl object-cover" />
        )}
        <p className="mt-3 text-xs text-ink-faint">
          It&apos;ll upload automatically when you&apos;re back in signal.
        </p>
        <div className="mt-6 flex gap-3">
          <button
            onClick={reset}
            className="rounded-lg bg-gradient-to-b from-teal to-teal-deep px-5 py-2.5 font-semibold text-abyss"
          >
            Log another
          </button>
          <Link href="/downloads" className="rounded-lg border border-line px-5 py-2.5 font-medium text-ink-dim">
            View pending
          </Link>
        </div>
      </div>
    );
  }

  // ---- success screen --------------------------------------------------------
  if (result) {
    const r = result.row;
    const meta = speciesMeta(r.species);
    const windowMsg =
      result.period === 'major'
        ? 'caught during a Major window 🎣'
        : result.period === 'minor'
          ? 'caught during a Minor window 🎣'
          : 'logged 🎣';
    return (
      <div className="reveal flex min-h-dvh flex-col items-center justify-center px-6 text-center">
        <div className="text-5xl">🎣</div>
        <h1 className="mt-3 text-2xl font-bold">Nice fish!</h1>
        <p className="mt-1 text-ink-dim">
          <span style={{ color: meta.color }}>{meta.label}</span> · {fmtLength(r.length_in)} —{' '}
          {windowMsg}
        </p>
        {r.photo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={r.photo_url}
            alt={meta.label}
            className="mt-4 h-48 w-full max-w-xs rounded-2xl object-cover"
          />
        )}
        <p className="readout mt-3 text-xs text-ink-faint">
          {r.moon_phase} · day rating {r.day_rating}/100
        </p>
        {source === 'upload' && (
          <p className="mt-1 text-[11px] text-gold">🖼 Uploaded — counts toward stats, not tournaments.</p>
        )}
        <div className="mt-6 flex gap-3">
          <button
            onClick={reset}
            className="rounded-lg bg-gradient-to-b from-teal to-teal-deep px-5 py-2.5 font-semibold text-abyss"
          >
            Log another
          </button>
          <Link
            href={`/catch/${r.id}`}
            className="rounded-lg border border-line px-5 py-2.5 font-medium text-ink-dim"
          >
            Edit
          </Link>
        </div>
      </div>
    );
  }

  // ---- empty state (no photo yet) -------------------------------------------
  if (!photo) {
    return (
      <div
        className="reveal flex min-h-dvh flex-col items-center justify-center px-8 text-center"
        style={{ paddingBottom: '6rem' }}
      >
        <div className="mb-4 text-6xl">📸</div>
        <h1 className="text-xl font-bold">Log a Catch</h1>
        <p className="mt-2 max-w-xs text-sm text-ink-dim">
          Snap or pick a photo — we&apos;ll suggest the species, read the GPS &amp; time from it, and
          auto-capture the conditions.
        </p>
        <div className="mt-6 flex w-full max-w-xs flex-col gap-3">
          <button
            onClick={() => cameraRef.current?.click()}
            className="rounded-lg bg-gradient-to-b from-teal to-teal-deep px-6 py-3 font-semibold text-abyss"
          >
            📷 Take photo
          </button>
          <button
            onClick={() => libraryRef.current?.click()}
            className="rounded-lg border border-teal/40 px-6 py-3 font-medium text-teal"
          >
            🖼 Upload from library
          </button>
          <p className="text-[11px] text-ink-faint">
            Uploaded past photos still count toward your stats, but not tournaments.
          </p>
        </div>
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => onPhoto(e, 'live')}
        />
        <input
          ref={libraryRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => onPhoto(e, 'upload')}
        />
      </div>
    );
  }

  // ---- main form -------------------------------------------------------------
  return (
    <div className="reveal px-4 pb-8 pt-6" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1.5rem)' }}>
      <h1 className="mb-3 text-2xl font-bold">Log a Catch</h1>

      {/* photo */}
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photoUrl!} alt="catch" className="h-56 w-full rounded-2xl object-cover" />
        {source === 'upload' && (
          <span className="absolute left-2 top-2 rounded-full bg-abyss/80 px-2 py-1 text-[10px] font-medium text-gold backdrop-blur">
            🖼 Uploaded · not in tournaments
          </span>
        )}
        <div className="absolute bottom-2 right-2 flex gap-1.5">
          <button
            onClick={() => cameraRef.current?.click()}
            className="rounded-lg bg-abyss/70 px-3 py-1.5 text-xs font-medium backdrop-blur"
          >
            📷 Retake
          </button>
          <button
            onClick={() => libraryRef.current?.click()}
            className="rounded-lg bg-abyss/70 px-3 py-1.5 text-xs font-medium backdrop-blur"
          >
            🖼 Replace
          </button>
        </div>
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => onPhoto(e, 'live')}
        />
        <input
          ref={libraryRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => onPhoto(e, 'upload')}
        />
      </div>

      {/* species */}
      <section className="mt-5">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-faint">Species</h2>
          {aiLoading ? (
            <span className="text-xs text-teal">Identifying…</span>
          ) : ai ? (
            <span className="text-xs text-gold">AI suggestion — tap to confirm or change</span>
          ) : null}
        </div>
        <SpeciesPicker value={species} aiGuess={ai?.species} onChange={setSpecies} />
        {ai?.notes && <p className="mt-2 text-xs text-ink-faint">AI: {ai.notes}</p>}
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

      {/* date/time */}
      <section className="mt-5">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-ink-faint">When</h2>
        <input
          type="datetime-local"
          value={toLocalInput(caughtAt)}
          onChange={(e) => {
            const v = e.target.value ? new Date(e.target.value) : new Date();
            if (!isNaN(v.getTime())) setCaughtAt(v);
          }}
          className="readout w-full rounded-lg border border-line bg-abyss/60 px-3 py-2 outline-none focus:border-teal"
        />
      </section>

      {/* location */}
      <section className="mt-5">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-ink-faint">
          Where
        </h2>
        <LocationPicker lat={lat} lng={lng} recenterTo={recenterTo} onChange={placePin} />
        <p className="readout mt-2 text-center text-xs text-ink-faint">
          {lat != null && lng != null ? `${lat.toFixed(5)}, ${lng.toFixed(5)}` : 'Drop a pin'}
        </p>
      </section>

      {/* what it hit on */}
      <section className="mt-5">
        <button
          type="button"
          onClick={() => setDetailsOpen((o) => !o)}
          className="flex w-full items-center justify-between rounded-lg border border-line bg-deep/40 px-3 py-2.5 text-sm"
        >
          <span className="font-medium">What it hit on</span>
          <span className="text-ink-faint">{detailsOpen ? '−' : '+'}</span>
        </button>
        {detailsOpen && (
          <div className="mt-3 space-y-3 rounded-xl border border-line bg-deep/30 p-3 text-sm">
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
          </div>
        )}
      </section>

      {/* privacy */}
      <label className="mt-4 flex items-center justify-between rounded-lg border border-line bg-deep/40 px-3 py-2.5 text-sm">
        <span>
          🔒 Keep this spot private
          <span className="block text-xs text-ink-faint">
            Still counts on boards; exact GPS hidden from others.
          </span>
        </span>
        <input
          type="checkbox"
          checked={isPrivate}
          onChange={(e) => setIsPrivate(e.target.checked)}
          className="h-5 w-5 accent-teal"
        />
      </label>

      {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
      {offlineOption && (
        <button
          onClick={saveOffline}
          disabled={saving}
          className="mt-3 w-full rounded-xl border border-teal/50 py-2.5 font-medium text-teal transition active:scale-[0.99] disabled:opacity-60"
        >
          📥 Save offline instead — sync later
        </button>
      )}

      <button
        onClick={save}
        disabled={saving}
        className="mt-5 w-full rounded-xl bg-gradient-to-b from-teal to-teal-deep py-3 text-lg font-semibold text-abyss transition active:scale-[0.99] disabled:opacity-60"
      >
        {saving ? 'Saving…' : 'Save catch'}
      </button>
    </div>
  );
}
