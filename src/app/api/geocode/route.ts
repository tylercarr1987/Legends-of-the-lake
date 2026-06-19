import { NextResponse } from 'next/server';

// Server-side proxy for OpenStreetMap Nominatim geocoding (free, keyless).
// Proxying lets us set a proper User-Agent (Nominatim's usage policy requires
// one) and cache results, rather than hitting it from every client.
export const runtime = 'nodejs';

interface NominatimResult {
  name?: string;
  display_name: string;
  lat: string;
  lon: string;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q')?.trim();
  if (!q || q.length < 2) return NextResponse.json([]);

  const params = new URLSearchParams({
    q,
    format: 'jsonv2',
    limit: '6',
    countrycodes: 'ca', // bias to Canada (Ontario anglers)
  });

  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
      headers: {
        'User-Agent': 'LegendsOfTheLake/0.1 (fishing PWA; contact tyler@carrlandscapedepot.com)',
        'Accept-Language': 'en',
      },
      next: { revalidate: 86400 }, // cache identical lookups for a day
    });
    if (!res.ok) return NextResponse.json([]);
    const data = (await res.json()) as NominatimResult[];
    const results = data.map((d) => ({
      label: d.name || d.display_name.split(',')[0],
      full: d.display_name,
      lat: parseFloat(d.lat),
      lng: parseFloat(d.lon),
    }));
    return NextResponse.json(results);
  } catch {
    return NextResponse.json([]);
  }
}
