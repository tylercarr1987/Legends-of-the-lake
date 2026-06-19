import Anthropic from '@anthropic-ai/sdk';
import { NextResponse } from 'next/server';

// =============================================================================
// AI species recognition (§6). Classifies a fish photo into exactly one species
// key from §3 (or "other"), returning strict JSON {species, confidence, notes}.
// Vision + structured outputs. Defaults to Opus 4.8; override with SPECIES_MODEL
// (e.g. claude-sonnet-4-6 / claude-haiku-4-5 — all support vision + JSON schema).
// Degrades gracefully: if no API key, returns 503 so the client just lets the
// user pick the species manually.
// =============================================================================

export const runtime = 'nodejs';
export const maxDuration = 30;

const MODEL = process.env.SPECIES_MODEL || 'claude-opus-4-8';

const SPECIES_KEYS = [
  'northern_pike',
  'walleye',
  'lake_trout',
  'black_crappie',
  'smallmouth_bass',
  'largemouth_bass',
  'brook_trout',
  'other',
] as const;

const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
type MediaType = (typeof MEDIA_TYPES)[number];

const SCHEMA = {
  type: 'object',
  properties: {
    species: { type: 'string', enum: [...SPECIES_KEYS] },
    confidence: { type: 'number', description: '0..1 confidence in the species call' },
    notes: { type: 'string', description: 'one short sentence: the visual cues used' },
  },
  required: ['species', 'confidence', 'notes'],
  additionalProperties: false,
} as const;

const PROMPT = `You are an Ontario fishing guide identifying a freshwater fish from a photo.
Classify it into exactly ONE of these species keys:
- northern_pike (Pike)
- walleye (Walleye)
- lake_trout (Lake Trout)
- black_crappie (Crappie)
- smallmouth_bass (Smallmouth Bass)
- largemouth_bass (Largemouth Bass)
- brook_trout (Speckled/Brook Trout)
- other (anything else, or if you can't tell)

Use markings, body shape, fin placement, and coloration. Distinguish smallmouth (bronze, vertical bars, jaw to mid-eye) from largemouth (green, lateral stripe, jaw past eye). If the image is unclear, not a fish, or you are unsure, return "other" with low confidence. Set confidence honestly (0..1).`;

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      { error: 'AI species ID not configured', species: 'other', confidence: 0 },
      { status: 503 },
    );
  }

  let imageBase64: string;
  let mediaType: MediaType;
  try {
    const body = await req.json();
    imageBase64 = String(body.imageBase64 || '').replace(/^data:[^;]+;base64,/, '');
    mediaType = (MEDIA_TYPES as readonly string[]).includes(body.mediaType)
      ? body.mediaType
      : 'image/jpeg';
    if (!imageBase64) throw new Error('missing image');
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  try {
    const client = new Anthropic();
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 300,
      output_config: { format: { type: 'json_schema', schema: SCHEMA } },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mediaType, data: imageBase64 } },
            { type: 'text', text: PROMPT },
          ],
        },
      ],
    });

    const text = response.content.find((b) => b.type === 'text');
    if (!text || text.type !== 'text') throw new Error('no text block');
    const parsed = JSON.parse(text.text) as {
      species: string;
      confidence: number;
      notes: string;
    };
    return NextResponse.json(parsed);
  } catch (err) {
    console.error('identify-species failed:', err);
    // Fail soft so logging a catch never blocks on the model.
    return NextResponse.json(
      { error: 'identification failed', species: 'other', confidence: 0, notes: '' },
      { status: 502 },
    );
  }
}
