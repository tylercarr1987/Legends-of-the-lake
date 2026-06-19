# Legends of the Lake 🎣🌙

A mobile-first PWA for Ontario freshwater anglers: a **solunar bite forecast**, a
**photo catch log on a map** with auto-captured conditions, **leaderboards &
tournaments**, **GPS-aware Ontario regulations**, and full **offline / off-grid**
operation.

> **Status — build-order steps 1–4 done.**
> Working now: auth + profile/home location, the solunar engine, the **Today**
> screen (day rating, star meter, crafted moon disc, 24h bite-window timeline,
> sun/moon times, best-day teaser, rules chip), the **7-day forecast** with a
> combined solunar + weather bite score, the **Log a catch** flow (photo → AI
> species suggestion + EXIF GPS/time → confirm → length → "what it hit on" →
> auto-captured conditions → Storage upload → save, with a satellite map pin),
> the **Catch Map** (species-colored pins, filter, list toggle, tap cards), and
> full **offline mode**: catches logged with no signal queue in IndexedDB and
> sync on reconnect, the forecast + map render from cache offline, a service
> worker serves the offline shell + cached tiles, and a **Downloads/Offline**
> screen offers downloadable region tile packs + a sync status view. Remaining
> screens (Leaderboard, Insights, Regulations, Alerts) are illustrated
> placeholders that name their build-order step.

## Tech stack

| Concern | Choice |
| --- | --- |
| Framework | Next.js (App Router) + React + TypeScript |
| Styling | Tailwind CSS v4 (deep-water theme tokens in `globals.css`) |
| Backend / DB / Auth / Storage | Supabase (Postgres + PostGIS, Auth, Storage) |
| Maps | Leaflet + OpenStreetMap (offline tile packs planned) |
| Geospatial | PostGIS server-side; Turf.js client-side |
| Solunar / astronomy | `suncalc` (pure math, offline) — `src/lib/solunar.ts` |
| Weather | Open-Meteo (free, no key) — `src/lib/weather.ts` |
| Photo metadata | `exifr` (GPS + timestamp) |
| AI species ID | server-side vision model (Anthropic Claude) |
| Charts | Recharts |
| Offline | service worker + IndexedDB (Dexie) — planned |
| Push | Web Push API (VAPID) — planned |
| Hosting | Vercel (frontend) + Supabase (backend) |

## Getting started

### 1. Install

```bash
npm install
```

### 2. Environment

Copy `.env.example` to `.env.local` and fill in the values:

| Var | Needed for | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | everything | from Supabase project settings |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | everything | public anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | API routes / cron | **server-only** |
| `ANTHROPIC_API_KEY` | AI species ID (step 3) | server-side vision calls |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | push alerts (step 9) | `npx web-push generate-vapid-keys` |

Open-Meteo and OSM tiles need **no key**.

### 3. Database

In the Supabase SQL editor (or via the CLI), run the migrations **in order**:

```
supabase/migrations/0001_init.sql     -- schema + RLS + PostGIS + public_catches view
supabase/migrations/0002_storage.sql  -- catch-photos Storage bucket + policies (needed to log a catch)
```

`0001` enables PostGIS, creates the schema from spec §15 (profiles, groups,
group_members, tournaments, catches, badges, the regulations/PostGIS layers, and
push_subscriptions), wires a trigger that auto-creates a `profiles` row on
sign-up, and applies Row Level Security plus a privacy-safe `public_catches`
view that coarsens coordinates for private catches. `0002` creates the public
`catch-photos` Storage bucket with per-user write policies.

**AI species ID:** set `ANTHROPIC_API_KEY` to enable photo→species suggestions
(optional — without it the Log screen just lets you pick manually). Override the
model with `SPECIES_MODEL` (defaults to `claude-opus-4-8`; `claude-sonnet-4-6`
or `claude-haiku-4-5` are cheaper and also support vision + JSON output).

In **Auth → Providers**, enable Email. (Turn off "Confirm email" for the fastest
local loop, or leave it on — the login screen handles the confirm flow.)

### 4. Run

```bash
npm run dev      # http://localhost:3000
```

First run: create an account → set your angler name + home water → land on Today.

### 5. Deploy

- **Frontend:** import the repo into Vercel, add the env vars, deploy.
- **Backend:** Supabase project hosts Postgres/Auth/Storage. Apply migrations
  there; restrict the service-role key to server env only.

## Offline / off-grid (§10)

- **Catch logging works fully offline.** With no signal, a catch is written to
  IndexedDB (photo blob + fields + local solunar stamp) and flushed to Supabase
  on reconnect or app load. The **Downloads** screen shows pending catches, a
  manual "Sync now", and last-synced time; the Today header shows a sync pill.
  This path works in `npm run dev`.
- **The service worker** (offline shell, cached navigations, cached map tiles,
  cached weather/catch reads) registers **only in production** so it doesn't
  fight Next's HMR. To exercise true offline serving: `npm run build && npm start`,
  install the PWA, then go offline.
- **Tile packs:** the Downloads screen pre-fetches a ~12 km satellite pack
  around your home water into Cache Storage. The download runs in dev too; the
  service worker serves those tiles offline in the installed/production app.

## Project layout

```
src/
  app/
    layout.tsx              root layout, PWA metadata
    page.tsx                routing hub → login / onboarding / today
    login/                  email + password auth
    onboarding/             display name + home location
    (tabs)/                 authenticated shell (BottomNav + ProfileProvider)
      today/                Today screen + signature visuals
      forecast/             7-day forecast + best day
      map | log | leaderboard | insights | regulations | alerts  (placeholders)
  components/               BottomNav, MoonDisc, StarMeter, BiteTimeline, …
  lib/
    constants.ts            species (§3) + trophy thresholds + accent colors
    solunar.ts              §4 engine: windows, rating, classifyTime
    weather.ts              Open-Meteo current + 7-day (cached for offline)
    bite-score.ts           combined solunar + conditions score (§5)
    forecast.ts             week outlook join + best-day
    supabase/               browser + server clients
supabase/migrations/        SQL schema + RLS
```

## Regulations data (build-order step 8)

The regulations module is **not hand-transcribed**. It ingests Ontario's official
open GIS data (FMZ boundaries, waterbodies, sanctuary closures) into PostGIS, then
resolves the user's GPS to the applicable rules. It always links to and defers to
the official summary and stamps `data_as_of`. A scheduled refresh job re-ingests
the open data; an offline region pack mirrors the FMZ + waterbody polygons + rules
for off-grid "legal to keep?" checks. See `regulations-module-build-prompt.md`
(separate spec). The `catches` table already carries `fmz_id`, `waterbody_id`, and
`was_legal` for it.

## Next steps (build order)

3. ~~Log a catch + Storage + Map.~~ ✅
4. ~~Offline mode (IndexedDB queue + sync, cached forecast, tile packs).~~ ✅ (regulation pack lands with step 8)
5. ~~Groups + Leaderboards + Tournaments.~~ ✅ (needs `0004_groups_tournaments.sql`)
6. Insights (solunar + conditions + species-activity models).
7. Legends / badges.
8. ~~Ontario regulations module.~~ ✅ (GPS→FMZ resolution + "legal to keep?" + offline pack; needs `0005_regulations.sql` + `supabase/seed/regs_demo_fmz16.sql`; real boundaries via `scripts/ingest-fmz.mjs`)
9. Alerts + PWA polish.
