'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { getSupabaseBrowser } from '@/lib/supabase/client';
import { geocode, type GeoResult } from '@/lib/geocode';

// First-run setup (build-order §1): display name + home location. The home
// location powers the Today bite forecast and daily alerts. Location is set on
// an interactive map — tap or drag the pin — not by typing coordinates.
const LocationPicker = dynamic(() => import('@/components/LocationPicker'), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 w-full items-center justify-center rounded-xl border border-line bg-deep/50 text-sm text-ink-faint">
      Loading map…
    </div>
  ),
});

// Supabase returns Postgrest errors as plain objects (not Error instances), so
// pull the message/details out for a useful on-screen reason.
function saveErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object') {
    const e = err as { message?: string; details?: string; hint?: string; code?: string };
    return e.message || e.details || e.hint || (e.code ? `Error ${e.code}` : 'Could not save.');
  }
  return 'Could not save.';
}

export default function OnboardingPage() {
  const router = useRouter();
  const supabase = getSupabaseBrowser();
  const [ready, setReady] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [label, setLabel] = useState('');
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [recenterTo, setRecenterTo] = useState<{ lat: number; lng: number; nonce: number } | null>(
    null,
  );
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<GeoResult[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.replace('/login');
        return;
      }
      const { data } = await supabase
        .from('profiles')
        .select('display_name')
        .eq('id', user.id)
        .maybeSingle();
      if (data?.display_name) setDisplayName(data.display_name);
      setReady(true);
    })();
  }, [router, supabase]);

  function place(nextLat: number, nextLng: number) {
    setLat(nextLat);
    setLng(nextLng);
    setError(null);
  }

  // Look up the typed lake/town and fly the map there.
  async function runSearch() {
    const q = label.trim();
    if (q.length < 2) return;
    setSearching(true);
    setError(null);
    const found = await geocode(q);
    setSearching(false);
    if (found.length === 0) {
      setError(`No match for “${q}”. Try adding a nearby town, or drop the pin manually.`);
      return;
    }
    // One clear hit: jump straight there. Otherwise let the user choose.
    if (found.length === 1) {
      pickResult(found[0]);
    } else {
      setResults(found);
    }
  }

  function pickResult(r: GeoResult) {
    setLabel(r.label);
    place(r.lat, r.lng);
    setRecenterTo({ lat: r.lat, lng: r.lng, nonce: Date.now() });
    setResults([]);
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setError('Geolocation is not available on this device.');
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        place(latitude, longitude);
        setRecenterTo({ lat: latitude, lng: longitude, nonce: Date.now() });
        setLocating(false);
      },
      (err) => {
        setError(err.message || 'Could not get your location.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Not signed in.');
      if (lat == null || lng == null) throw new Error('Tap the map to set your home water first.');

      const { error } = await supabase.from('profiles').upsert({
        id: user.id,
        display_name: displayName.trim() || null,
        home_lat: lat,
        home_lng: lng,
        home_label: label.trim() || null,
      });
      if (error) throw error;
      router.replace('/today');
      router.refresh();
    } catch (err) {
      console.error('Onboarding save failed:', err);
      setError(saveErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!ready) {
    return <main className="flex min-h-dvh items-center justify-center text-ink-faint">Loading…</main>;
  }

  return (
    <main className="flex min-h-dvh flex-col justify-center px-6 py-12">
      <div className="reveal mx-auto w-full max-w-sm">
        <h1 className="text-2xl font-bold">Set up your spot</h1>
        <p className="mt-1 text-sm text-ink-dim">
          Drop a pin on your home water — it sets your daily bite forecast. You can change it later
          in your profile.
        </p>

        <form onSubmit={save} className="card mt-6 space-y-4 p-6">
          <label className="block text-sm">
            <span className="text-ink-dim">Angler name</span>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Shown on leaderboards"
              className="mt-1 w-full rounded-lg border border-line bg-abyss/60 px-3 py-2.5 outline-none focus:border-teal"
            />
          </label>

          <div className="relative block text-sm">
            <span className="text-ink-dim">Home water</span>
            <div className="mt-1 flex gap-2">
              <input
                value={label}
                onChange={(e) => {
                  setLabel(e.target.value);
                  setResults([]);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    runSearch();
                  }
                }}
                placeholder="Search a lake or town…"
                className="w-full rounded-lg border border-line bg-abyss/60 px-3 py-2.5 outline-none focus:border-teal"
              />
              <button
                type="button"
                onClick={runSearch}
                disabled={searching || label.trim().length < 2}
                className="shrink-0 rounded-lg border border-teal/40 px-3 text-sm font-medium text-teal transition hover:bg-teal/10 disabled:opacity-50"
              >
                {searching ? '…' : 'Search'}
              </button>
            </div>

            {results.length > 0 && (
              <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-line bg-deep shadow-xl">
                {results.map((r, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      onClick={() => pickResult(r)}
                      className="flex w-full flex-col items-start px-3 py-2 text-left hover:bg-surface-2"
                    >
                      <span className="font-medium text-ink">{r.label}</span>
                      <span className="line-clamp-1 text-xs text-ink-faint">{r.full}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="text-ink-dim">Home location</span>
              <button
                type="button"
                onClick={useMyLocation}
                disabled={locating}
                className="rounded-md border border-teal/40 px-2.5 py-1 text-xs font-medium text-teal transition hover:bg-teal/10 disabled:opacity-60"
              >
                {locating ? 'Locating…' : '📍 Use my location'}
              </button>
            </div>

            <LocationPicker lat={lat} lng={lng} recenterTo={recenterTo} onChange={place} />

            <p className="readout mt-2 text-center text-xs text-ink-faint">
              {lat != null && lng != null
                ? `${lat.toFixed(5)}, ${lng.toFixed(5)}`
                : 'Tap the map or use your location to drop a pin'}
            </p>
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-gradient-to-b from-teal to-teal-deep py-2.5 font-semibold text-abyss transition active:scale-[0.99] disabled:opacity-60"
          >
            {busy ? 'Saving…' : 'Start fishing'}
          </button>
        </form>
      </div>
    </main>
  );
}
