#!/usr/bin/env node
/* eslint-disable no-console */
// =============================================================================
// Ingest Ontario Fisheries Management Zone (FMZ) boundaries from official open
// GIS data into PostGIS (the fmz_zones table), via the service-role upsert_fmz
// RPC. This is the "ingested, not hand-transcribed" part of §9 for boundaries.
//
// Usage:
//   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
//   FMZ_SERVICE_URL="<ArcGIS FeatureServer layer URL>" \
//   ZONE_ID_FIELD=ZONE_ID ZONE_NAME_FIELD=ZONE_DESC \
//   node scripts/ingest-fmz.mjs
//
// FMZ_SERVICE_URL should point at an Ontario MNRF / GeoHub ArcGIS REST layer
// that serves the FMZ polygons (find the current layer on geohub.lio.gov.on.ca
// — search "Fisheries Management Zone"). The script requests GeoJSON in WGS84.
// Confirm the property field names (ZONE_ID_FIELD / ZONE_NAME_FIELD) against the
// layer's attributes; defaults are guesses.
//
// Re-run periodically (e.g. a yearly cron) to refresh boundaries; rules are a
// separate concern (see supabase/seed + the official summary).
// =============================================================================

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const FMZ_SERVICE_URL = process.env.FMZ_SERVICE_URL;
const ZONE_ID_FIELD = process.env.ZONE_ID_FIELD || 'ZONE_ID';
const ZONE_NAME_FIELD = process.env.ZONE_NAME_FIELD || 'ZONE_DESC';

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}
if (!FMZ_SERVICE_URL) {
  console.error('Set FMZ_SERVICE_URL to the Ontario FMZ ArcGIS FeatureServer layer URL.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

async function main() {
  const url = new URL(`${FMZ_SERVICE_URL.replace(/\/$/, '')}/query`);
  url.searchParams.set('where', '1=1');
  url.searchParams.set('outFields', '*');
  url.searchParams.set('outSR', '4326');
  url.searchParams.set('f', 'geojson');

  console.log('Fetching FMZ boundaries from', url.toString());
  const res = await fetch(url);
  if (!res.ok) throw new Error(`ArcGIS query failed: HTTP ${res.status}`);
  const fc = await res.json();
  if (!fc.features?.length) throw new Error('No features returned — check the layer URL.');

  let ok = 0;
  for (const f of fc.features) {
    const props = f.properties ?? {};
    const zoneId = String(props[ZONE_ID_FIELD] ?? '').trim();
    const name = String(props[ZONE_NAME_FIELD] ?? `FMZ ${zoneId}`).trim();
    if (!zoneId || !f.geometry) {
      console.warn('Skipping feature with no zone id / geometry:', Object.keys(props));
      continue;
    }
    const { error } = await supabase.rpc('upsert_fmz', {
      p_zone_id: zoneId.startsWith('FMZ') ? zoneId : `FMZ${zoneId}`,
      p_name: name,
      p_geojson: f.geometry,
    });
    if (error) {
      console.error(`  ✗ ${zoneId}: ${error.message}`);
    } else {
      ok++;
      console.log(`  ✓ ${zoneId} — ${name}`);
    }
  }
  console.log(`Done. Upserted ${ok}/${fc.features.length} zones.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
