'use client';

import { useEffect } from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  LayersControl,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Interactive home-location picker (onboarding). Tap the map or drag the pin to
// place your spot; emits lat/lng up. Loaded client-only (Leaflet needs window).
//
// Defaults to a satellite + place-labels "hybrid" view (great for reading
// shoreline/structure when picking a fishing spot), with a dark street layer
// toggle. All tiles are free + keyless and cacheable for offline (§10).

const { BaseLayer, Overlay } = LayersControl;
const ONTARIO_CENTER: [number, number] = [46.3, -79.46]; // Lake Nipissing-ish

// Custom teal pin so we don't depend on Leaflet's bundled marker images.
const pinIcon = L.divIcon({
  className: '',
  iconSize: [32, 42],
  iconAnchor: [16, 42],
  html: `<svg width="32" height="42" viewBox="0 0 32 42" xmlns="http://www.w3.org/2000/svg">
    <path d="M16 41C16 41 29 26.5 29 15A13 13 0 1 0 3 15C3 26.5 16 41 16 41Z"
      fill="#2fd9c8" stroke="#04121c" stroke-width="2"/>
    <circle cx="16" cy="15" r="5" fill="#04121c"/>
  </svg>`,
});

function ClickToPlace({ onChange }: { onChange: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onChange(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

// Pans the map when an external recenter is requested (e.g. "use my location").
function Recenter({ target }: { target: { lat: number; lng: number; nonce: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo([target.lat, target.lng], 14, { duration: 0.8 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.nonce]);
  return null;
}

export default function LocationPicker({
  lat,
  lng,
  recenterTo,
  onChange,
}: {
  lat: number | null;
  lng: number | null;
  recenterTo: { lat: number; lng: number; nonce: number } | null;
  onChange: (lat: number, lng: number) => void;
}) {
  const hasPin = lat != null && lng != null;
  const center: [number, number] = hasPin ? [lat!, lng!] : ONTARIO_CENTER;

  return (
    <MapContainer
      center={center}
      zoom={hasPin ? 13 : 5}
      scrollWheelZoom
      className="h-64 w-full rounded-xl"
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
        {/* Place names overlaid on satellite = a Google-style "hybrid" view. */}
        <Overlay checked name="Labels">
          <TileLayer
            url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
            maxZoom={19}
          />
        </Overlay>
      </LayersControl>

      <ClickToPlace onChange={onChange} />
      <Recenter target={recenterTo} />
      {hasPin && (
        <Marker
          position={[lat!, lng!]}
          icon={pinIcon}
          draggable
          eventHandlers={{
            dragend: (e) => {
              const m = e.target.getLatLng();
              onChange(m.lat, m.lng);
            },
          }}
        />
      )}
    </MapContainer>
  );
}
