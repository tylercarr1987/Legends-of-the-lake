'use client';

import { useEffect, useState } from 'react';
import { useProfile } from '@/components/ProfileProvider';
import {
  resolveRegulations,
  legalToKeep,
  inSeason,
  regForSpecies,
  isDemoData,
  OFFICIAL_SUMMARY_URL,
  type Resolution,
  type RegRow,
} from '@/lib/regulations';
import { SPECIES, speciesMeta, LENGTH_MIN_IN, LENGTH_MAX_IN } from '@/lib/constants';
import { fmtLength } from '@/lib/format';

function fmtMD(dateStr: string | null): string {
  if (!dateStr) return '';
  const [, m, d] = dateStr.split('-').map(Number);
  return new Date(2024, m - 1, d).toLocaleDateString([], { month: 'short', day: 'numeric' });
}
function seasonText(r: RegRow): string {
  if (!r.season_open || !r.season_close) return 'Open all year';
  return `${fmtMD(r.season_open)} – ${fmtMD(r.season_close)}`;
}

export default function RegulationsPage() {
  const { profile } = useProfile();
  const [res, setRes] = useState<Resolution | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [usingGps, setUsingGps] = useState(false);

  // keep-checker
  const [species, setSpecies] = useState<string>(SPECIES[0].key);
  const [length, setLength] = useState(18);

  async function load(lat: number, lng: number, gps: boolean) {
    setLoading(true);
    setError(null);
    setUsingGps(gps);
    try {
      setRes(await resolveRegulations(lat, lng));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load regulations.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // Try precise GPS; fall back to home water.
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => load(pos.coords.latitude, pos.coords.longitude, true),
        () => load(profile.home_lat!, profile.home_lng!, false),
        { enableHighAccuracy: true, timeout: 8000 },
      );
    } else {
      load(profile.home_lat!, profile.home_lng!, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const demo = res ? isDemoData(res) : false;
  const reg = res ? regForSpecies(res, species) : null;
  const verdict = reg ? legalToKeep(reg, length) : null;
  const meta = speciesMeta(species);
  const dataAsOf = res?.regulations.find((r) => r.data_as_of)?.data_as_of ?? null;

  return (
    <div className="reveal px-4 pb-8 pt-6" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1.5rem)' }}>
      <h1 className="text-2xl font-bold">Regulations</h1>

      {loading && <p className="mt-4 text-sm text-ink-faint">Locating &amp; loading rules…</p>}
      {error && <p className="mt-4 text-sm text-red-400">{error}</p>}

      {res && (
        <>
          <p className="mt-1 text-sm text-ink-dim">
            {res.fmz ? (
              <>
                {res.fmz.name}
                {res.waterbody ? ` · ${res.waterbody.name}` : ''}
              </>
            ) : (
              'No zone data for this exact spot.'
            )}{' '}
            <span className="text-ink-faint">· {usingGps ? '📍 your location' : 'home water'}</span>
            {res.fromCache && <span className="text-gold"> · offline pack</span>}
          </p>

          {/* DEMO / official deference banner — always present */}
          <div className={`mt-3 rounded-lg border px-3 py-2 text-xs ${demo ? 'border-gold/50 bg-gold/10 text-gold' : 'border-line bg-deep/40 text-ink-dim'}`}>
            {demo ? '⚠️ Demo regulation data — not official and not legal advice. ' : 'Advisory only. '}
            Always confirm with the{' '}
            <a href={OFFICIAL_SUMMARY_URL} target="_blank" rel="noopener noreferrer" className="underline">
              official Ontario summary
            </a>
            .{dataAsOf ? ` Data as of ${dataAsOf}.` : ''}
          </div>

          {/* sanctuaries */}
          {res.sanctuaries.length > 0 && (
            <div className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
              <p className="font-semibold">🚫 Sanctuary / closure at this spot</p>
              {res.sanctuaries.map((s, i) => (
                <p key={i} className="text-xs">
                  {s.description}
                  {s.close_start && s.close_end ? ` (${fmtMD(s.close_start)}–${fmtMD(s.close_end)})` : ''}
                </p>
              ))}
            </div>
          )}

          {/* legal to keep checker */}
          {res.fmz && (
            <section className="card mt-4 p-4">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-faint">
                Legal to keep?
              </h2>
              <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <label className="block">
                  <span className="text-ink-dim">Species</span>
                  <select
                    value={species}
                    onChange={(e) => setSpecies(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-line bg-abyss/60 px-2 py-2 outline-none focus:border-teal"
                  >
                    {SPECIES.filter((s) => s.key !== 'other').map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-ink-dim">Length</span>
                  <input
                    type="number"
                    min={LENGTH_MIN_IN}
                    max={LENGTH_MAX_IN}
                    step={0.5}
                    value={length}
                    onChange={(e) => setLength(parseFloat(e.target.value) || 0)}
                    className="readout mt-1 w-full rounded-lg border border-line bg-abyss/60 px-2 py-2 text-center outline-none focus:border-teal"
                  />
                </label>
              </div>

              {!reg ? (
                <p className="mt-3 text-sm text-ink-faint">
                  No rules loaded for {meta.label} in this zone — check the official summary.
                </p>
              ) : verdict ? (
                <div
                  className={`mt-3 rounded-lg border p-3 ${
                    verdict.legal ? 'border-teal/50 bg-teal/10' : 'border-red-500/50 bg-red-500/10'
                  }`}
                >
                  <p className={`font-semibold ${verdict.legal ? 'text-teal' : 'text-red-300'}`}>
                    {verdict.legal
                      ? `✓ Looks legal to keep a ${fmtLength(length)} ${meta.label}`
                      : `✗ Not legal to keep — release it`}
                  </p>
                  {verdict.reasons.map((r, i) => (
                    <p key={i} className="text-xs text-red-300">
                      • {r}
                    </p>
                  ))}
                  <p className="mt-1 text-[11px] text-ink-faint">
                    Limits: {reg.sport_limit ?? '—'} sport / {reg.conservation_limit ?? '—'} conservation.
                    {demo ? ' Demo numbers — verify officially.' : ''}
                  </p>
                </div>
              ) : null}
            </section>
          )}

          {/* per-species table */}
          {res.fmz && (
            <section className="mt-5">
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-ink-faint">
                Seasons &amp; limits
              </h2>
              <div className="space-y-2">
                {SPECIES.filter((s) => s.key !== 'other').map((s) => {
                  const r = res.regulations.find((x) => x.species === s.key);
                  if (!r) return null;
                  const open = inSeason(r);
                  return (
                    <div key={s.key} className="card p-3">
                      <div className="flex items-center justify-between">
                        <p className="font-semibold" style={{ color: s.color }}>
                          {s.label}
                        </p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${open ? 'bg-teal/20 text-teal' : 'bg-red-500/20 text-red-300'}`}
                        >
                          {open ? 'Open now' : 'Closed now'}
                        </span>
                      </div>
                      <p className="readout mt-1 text-xs text-ink-dim">
                        Season {seasonText(r)} · {r.sport_limit ?? '—'}/{r.conservation_limit ?? '—'} limit
                        {r.slot_low_in != null && r.slot_high_in != null
                          ? ` · protected slot ${r.slot_low_in}"–${r.slot_high_in}"`
                          : ''}
                        {r.min_size_in != null ? ` · min ${r.min_size_in}"` : ''}
                      </p>
                      {r.bait_restriction && (
                        <p className="text-[11px] text-gold">⚠ {r.bait_restriction}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {!res.fmz && (
            <a
              href={OFFICIAL_SUMMARY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-block rounded-lg bg-gradient-to-b from-teal to-teal-deep px-5 py-2.5 font-semibold text-abyss"
            >
              Open the official summary
            </a>
          )}
        </>
      )}
    </div>
  );
}
