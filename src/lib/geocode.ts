export interface GeoResult {
  label: string;
  full: string;
  lat: number;
  lng: number;
}

// Client helper: look up a place by name via our /api/geocode proxy.
export async function geocode(query: string): Promise<GeoResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  try {
    const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
    if (!res.ok) return [];
    return (await res.json()) as GeoResult[];
  } catch {
    return [];
  }
}
