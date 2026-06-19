import { getMeta, setMeta } from './offline-db';

// =============================================================================
// Downloadable offline tile packs (§10). Pre-fetches map tiles for a region
// around the home water into the shared Cache Storage bucket the service worker
// reads from, so the map renders with no signal. Tiles are fetched no-cors
// (opaque) — cacheable and servable to Leaflet's <img> tile requests.
// =============================================================================

const TILE_CACHE = 'lol-tiles';

function lon2x(lon: number, z: number): number {
  return Math.floor(((lon + 180) / 360) * 2 ** z);
}
function lat2y(lat: number, z: number): number {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
}

function tileUrls(z: number, x: number, y: number): string[] {
  return [
    `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
    `https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/${z}/${y}/${x}`,
  ];
}

export interface PackOptions {
  radiusKm?: number;
  minZoom?: number;
  maxZoom?: number;
  maxTiles?: number;
}

export interface PackProgress {
  done: number;
  total: number;
}

export interface PackInfo {
  tiles: number;
  downloadedAt: number | null;
  approxMB: number;
}

function buildTileList(
  center: { lat: number; lng: number },
  { radiusKm = 10, minZoom = 9, maxZoom = 14, maxTiles = 2500 }: PackOptions,
): string[] {
  const dLat = radiusKm / 111;
  const dLng = radiusKm / (111 * Math.cos((center.lat * Math.PI) / 180));
  const north = center.lat + dLat;
  const south = center.lat - dLat;
  const west = center.lng - dLng;
  const east = center.lng + dLng;

  const urls: string[] = [];
  for (let z = minZoom; z <= maxZoom; z++) {
    const x0 = lon2x(west, z);
    const x1 = lon2x(east, z);
    const y0 = lat2y(north, z);
    const y1 = lat2y(south, z);
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        urls.push(...tileUrls(z, x, y));
      }
    }
    if (urls.length >= maxTiles) break;
  }
  return urls.slice(0, maxTiles);
}

export function estimatePackTiles(center: { lat: number; lng: number }, opts: PackOptions = {}) {
  return buildTileList(center, opts).length;
}

export async function downloadRegionPack(
  center: { lat: number; lng: number },
  opts: PackOptions = {},
  onProgress?: (p: PackProgress) => void,
): Promise<{ tiles: number }> {
  const list = buildTileList(center, opts);
  const cache = await caches.open(TILE_CACHE);
  const total = list.length;
  let done = 0;
  let i = 0;
  const CONCURRENCY = 6;

  async function worker() {
    while (i < list.length) {
      const url = list[i++];
      try {
        const res = await fetch(url, { mode: 'no-cors' });
        await cache.put(url, res);
      } catch {
        /* skip failed tile */
      }
      done++;
      onProgress?.({ done, total });
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  await setMeta('tilePackAt', Date.now());
  return { tiles: total };
}

export async function getPackInfo(): Promise<PackInfo> {
  let tiles = 0;
  try {
    const cache = await caches.open(TILE_CACHE);
    tiles = (await cache.keys()).length;
  } catch {
    /* Cache API unavailable */
  }
  const downloadedAt = await getMeta<number | null>('tilePackAt', null);
  return { tiles, downloadedAt, approxMB: Math.round((tiles * 18) / 1024) }; // ~18KB/tile
}

export async function clearPack(): Promise<void> {
  try {
    await caches.delete(TILE_CACHE);
  } catch {
    /* ignore */
  }
  await setMeta('tilePackAt', null);
}
