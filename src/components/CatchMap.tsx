'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { MapContainer, TileLayer, Marker, Popup, LayersControl, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { fetchCatches, type CatchRow } from '@/lib/catches';
import { SPECIES, speciesMeta } from '@/lib/constants';
import { fmtLength } from '@/lib/format';

const { BaseLayer, Overlay } = LayersControl;

// Teardrop pin filled with the species accent color (custom pin art, §14/§17).
const iconCache = new Map<string, L.DivIcon>();
function pinFor(species: string): L.DivIcon {
  const { color } = speciesMeta(species);
  let icon = iconCache.get(color);
  if (!icon) {
    icon = L.divIcon({
      className: '',
      iconSize: [28, 38],
      iconAnchor: [14, 38],
      popupAnchor: [0, -34],
      html: `<svg width="28" height="38" viewBox="0 0 28 38" xmlns="http://www.w3.org/2000/svg">
        <path d="M14 37C14 37 26 23 26 13A12 12 0 1 0 2 13C2 23 14 37 14 37Z"
          fill="${color}" stroke="#04121c" stroke-width="2"/>
        <circle cx="14" cy="13" r="5" fill="#04121c"/>
      </svg>`,
    });
    iconCache.set(color, icon);
  }
  return icon;
}

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length) map.fitBounds(points, { padding: [40, 40], maxZoom: 12 });
  }, [points, map]);
  return null;
}

function CatchPopup({ c }: { c: CatchRow }) {
  const meta = speciesMeta(c.species);
  return (
    <div style={{ width: 180 }}>
      {c.photo_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={c.photo_url}
          alt={meta.label}
          style={{ width: '100%', height: 96, objectFit: 'cover', borderRadius: 8 }}
        />
      )}
      <div style={{ marginTop: 6, fontWeight: 700, color: meta.color }}>{meta.label}</div>
      <div style={{ fontSize: 12, color: '#9fc1d2' }}>
        {fmtLength(c.length_in)} · {new Date(c.caught_at).toLocaleDateString()}
        {c.is_private ? ' · 🔒 approx.' : ''}
      </div>
      {c.solunar_period && c.solunar_period !== 'off' && (
        <div style={{ fontSize: 11, color: c.solunar_period === 'major' ? '#f5b73d' : '#2fd9c8' }}>
          {c.solunar_period} window
        </div>
      )}
      <a
        href={`/catch/${c.id}`}
        style={{ display: 'block', marginTop: 6, fontSize: 12, color: '#2fd9c8', fontWeight: 600 }}
      >
        View / edit →
      </a>
    </div>
  );
}

export default function CatchMap({ home }: { home: { lat: number; lng: number; label?: string } }) {
  const [catches, setCatches] = useState<CatchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState<Set<string>>(() => new Set(SPECIES.map((s) => s.key)));
  const [showList, setShowList] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchCatches()
      .then((rows) => alive && setCatches(rows))
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const visible = useMemo(
    () => catches.filter((c) => active.has(c.species) && c.lat != null && c.lng != null),
    [catches, active],
  );
  const points = useMemo(
    () => visible.map((c) => [c.lat as number, c.lng as number] as [number, number]),
    [visible],
  );

  function toggle(key: string) {
    setActive((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return (
    <div className="flex h-dvh flex-col">
      {/* filter bar */}
      <div className="flex items-center gap-2 border-b border-line bg-deep/80 px-3 py-2 backdrop-blur" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 0.5rem)' }}>
        <div className="no-scrollbar flex flex-1 gap-1.5 overflow-x-auto">
          {SPECIES.map((s) => {
            const on = active.has(s.key);
            return (
              <button
                key={s.key}
                onClick={() => toggle(s.key)}
                className="shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium transition"
                style={{
                  borderColor: on ? s.color : 'var(--color-line)',
                  background: on ? `${s.color}22` : 'transparent',
                  color: on ? s.color : 'var(--color-ink-faint)',
                }}
              >
                {s.label}
              </button>
            );
          })}
        </div>
        <button
          onClick={() => setShowList((v) => !v)}
          className="shrink-0 rounded-lg border border-line px-3 py-1 text-xs font-medium text-ink-dim"
        >
          {showList ? 'Map' : 'List'}
        </button>
      </div>

      {error && <p className="px-4 py-2 text-sm text-red-400">{error}</p>}
      {loading && <p className="px-4 py-2 text-sm text-ink-faint">Loading catches…</p>}

      {!loading && visible.length === 0 && !error ? (
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <div className="mb-3 text-5xl">🗺️</div>
          <p className="text-ink-dim">No catches pinned yet.</p>
          <p className="text-sm text-ink-faint">Log one from the + tab and it lands here.</p>
        </div>
      ) : showList ? (
        <div className="flex-1 space-y-2 overflow-y-auto p-3 pb-24">
          {visible.map((c) => {
            const meta = speciesMeta(c.species);
            return (
              <Link
                key={c.id}
                href={`/catch/${c.id}`}
                className="card flex items-center gap-3 p-2 transition active:scale-[0.99]"
              >
                {c.photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.photo_url} alt={meta.label} className="h-14 w-14 rounded-lg object-cover" />
                ) : (
                  <div className="h-14 w-14 rounded-lg" style={{ background: `${meta.color}33` }} />
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold" style={{ color: meta.color }}>
                    {meta.label}
                  </p>
                  <p className="readout text-xs text-ink-dim">
                    {fmtLength(c.length_in)} · {new Date(c.caught_at).toLocaleDateString()}
                  </p>
                </div>
                {c.day_rating != null && (
                  <span className="readout text-sm text-gold">{c.day_rating}</span>
                )}
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="relative flex-1">
          <MapContainer
            center={[home.lat, home.lng]}
            zoom={9}
            scrollWheelZoom
            className="h-full w-full"
            style={{ zIndex: 0 }}
          >
            <LayersControl position="topright">
              <BaseLayer checked name="Satellite">
                <TileLayer
                  attribution="Imagery &copy; Esri, Maxar, Earthstar Geographics"
                  url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                  maxZoom={19}
                />
              </BaseLayer>
              <BaseLayer name="Streets">
                <TileLayer
                  className="tiles-dark"
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  maxZoom={19}
                />
              </BaseLayer>
              <Overlay checked name="Labels">
                <TileLayer
                  url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
                  maxZoom={19}
                />
              </Overlay>
            </LayersControl>

            {visible.map((c) => (
              <Marker key={c.id} position={[c.lat as number, c.lng as number]} icon={pinFor(c.species)}>
                <Popup>
                  <CatchPopup c={c} />
                </Popup>
              </Marker>
            ))}
            <FitBounds points={points} />
          </MapContainer>
        </div>
      )}
    </div>
  );
}
