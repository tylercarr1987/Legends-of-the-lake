-- =============================================================================
-- Legends of the Lake — initial schema (spec §15)
-- Postgres + PostGIS. Run against your Supabase project (SQL editor or CLI).
-- =============================================================================

create extension if not exists postgis;
create extension if not exists "pgcrypto"; -- gen_random_uuid()

-- ── profiles ────────────────────────────────────────────────────────────────
create table if not exists profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  home_lat double precision,
  home_lng double precision,
  home_label text,
  units text default 'in',
  show_on_universal boolean default false,
  created_at timestamptz default now()
);

-- Self-heal: if a `profiles` table already existed (e.g. from a prior app
-- sharing this project), `create table if not exists` skips it and these
-- columns would be missing. Add them idempotently so onboarding can save.
alter table profiles add column if not exists display_name text;
alter table profiles add column if not exists home_lat double precision;
alter table profiles add column if not exists home_lng double precision;
alter table profiles add column if not exists home_label text;
alter table profiles add column if not exists units text default 'in';
alter table profiles add column if not exists show_on_universal boolean default false;
alter table profiles add column if not exists created_at timestamptz default now();

-- Create a profile row automatically when a new auth user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── groups ──────────────────────────────────────────────────────────────────
create table if not exists groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text unique not null,
  created_by uuid references profiles (id),
  created_at timestamptz default now()
);

create table if not exists group_members (
  group_id uuid references groups (id) on delete cascade,
  user_id uuid references profiles (id) on delete cascade,
  joined_at timestamptz default now(),
  primary key (group_id, user_id)
);

create table if not exists tournaments (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references groups (id) on delete cascade,
  name text,
  format text, -- 'biggest_single' | 'total_length' | 'most_species'
  starts_at timestamptz,
  ends_at timestamptz,
  area_geojson jsonb,
  created_by uuid references profiles (id)
);

-- ── catches ───────────────────────────────────────────────────────────────--
create table if not exists catches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles (id) on delete cascade,
  species text not null,
  species_other text,
  ai_species_guess text,
  ai_confidence numeric,
  length_in numeric not null,
  caught_at timestamptz not null,
  lat double precision,
  lng double precision,
  location_label text,
  photo_url text,
  solunar_period text, -- 'major' | 'minor' | 'off'
  moon_phase text,
  day_rating int,
  bait text,
  bait_color text,
  depth_ft numeric,
  presentation text,
  structure text,
  released boolean,
  pressure_hpa numeric,
  pressure_trend text,
  wind_kmh numeric,
  wind_dir text,
  cloud_pct int,
  air_temp_c numeric,
  water_temp_c numeric,
  fmz_id text,
  waterbody_id text,
  was_legal boolean,
  is_private boolean default false,
  synced boolean default true,
  created_at timestamptz default now()
);

create index if not exists catches_user_idx on catches (user_id);
create index if not exists catches_species_idx on catches (species);
create index if not exists catches_caught_at_idx on catches (caught_at);

create table if not exists badges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles (id) on delete cascade,
  code text not null,
  species text,
  earned_at timestamptz default now()
);

-- ── regulations layers (loaded from Ontario open data, §9) ───────────────────
create table if not exists fmz_zones (
  geom geometry (MultiPolygon, 4326),
  zone_id text primary key,
  name text
);
create index if not exists fmz_zones_geom_idx on fmz_zones using gist (geom);

create table if not exists waterbodies (
  geom geometry (MultiPolygon, 4326),
  waterbody_id text primary key,
  name text,
  fmz_id text
);
create index if not exists waterbodies_geom_idx on waterbodies using gist (geom);

create table if not exists regulations (
  id uuid primary key default gen_random_uuid(),
  waterbody_id text,
  fmz_id text,
  species text,
  season_open date,
  season_close date,
  min_size_in numeric,
  max_size_in numeric,
  slot_low_in numeric,
  slot_high_in numeric,
  sport_limit int,
  conservation_limit int,
  bait_restriction text,
  source_note text,
  data_as_of date
);

create table if not exists sanctuaries (
  id uuid primary key default gen_random_uuid(),
  geom geometry (MultiPolygon, 4326),
  close_start date,
  close_end date,
  description text
);
create index if not exists sanctuaries_geom_idx on sanctuaries using gist (geom);

-- ── push subscriptions (§16) ─────────────────────────────────────────────────
create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles (id) on delete cascade,
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz default now()
);

-- =============================================================================
-- Row Level Security (§15)
--   * Anyone authenticated can READ catches (for boards/insights). The client
--     must never SELECT lat/lng for is_private rows of other users — enforced
--     in queries + a coarsened public view below.
--   * Users write/update/delete only their own rows.
-- =============================================================================
alter table profiles enable row level security;
alter table catches enable row level security;
alter table groups enable row level security;
alter table group_members enable row level security;
alter table tournaments enable row level security;
alter table badges enable row level security;
alter table push_subscriptions enable row level security;

-- profiles
create policy "profiles readable by all authenticated"
  on profiles for select to authenticated using (true);
create policy "users upsert own profile"
  on profiles for insert to authenticated with check (auth.uid() = id);
create policy "users update own profile"
  on profiles for update to authenticated using (auth.uid() = id);

-- catches
create policy "catches readable by all authenticated"
  on catches for select to authenticated using (true);
create policy "users insert own catches"
  on catches for insert to authenticated with check (auth.uid() = user_id);
create policy "users update own catches"
  on catches for update to authenticated using (auth.uid() = user_id);
create policy "users delete own catches"
  on catches for delete to authenticated using (auth.uid() = user_id);

-- groups: readable by members; created by self
create policy "groups readable by members"
  on groups for select to authenticated using (
    exists (select 1 from group_members m where m.group_id = id and m.user_id = auth.uid())
  );
create policy "users create groups"
  on groups for insert to authenticated with check (auth.uid() = created_by);

-- group_members: a user sees memberships of groups they belong to; manages own
create policy "members read group roster"
  on group_members for select to authenticated using (
    exists (select 1 from group_members m where m.group_id = group_members.group_id and m.user_id = auth.uid())
  );
create policy "users join groups"
  on group_members for insert to authenticated with check (auth.uid() = user_id);
create policy "users leave groups"
  on group_members for delete to authenticated using (auth.uid() = user_id);

-- tournaments: readable by group members; created by group members
create policy "tournaments readable by members"
  on tournaments for select to authenticated using (
    exists (select 1 from group_members m where m.group_id = tournaments.group_id and m.user_id = auth.uid())
  );
create policy "members create tournaments"
  on tournaments for insert to authenticated with check (auth.uid() = created_by);

-- badges: readable by all (for Hall of Legends); written by owner
create policy "badges readable by all authenticated"
  on badges for select to authenticated using (true);
create policy "users insert own badges"
  on badges for insert to authenticated with check (auth.uid() = user_id);

-- push subscriptions: fully private to owner
create policy "users manage own push subs"
  on push_subscriptions for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Regulations layers are public reference data — readable by anyone.
alter table regulations enable row level security;
alter table fmz_zones enable row level security;
alter table waterbodies enable row level security;
alter table sanctuaries enable row level security;
create policy "regs public read" on regulations for select using (true);
create policy "fmz public read" on fmz_zones for select using (true);
create policy "waterbodies public read" on waterbodies for select using (true);
create policy "sanctuaries public read" on sanctuaries for select using (true);

-- =============================================================================
-- Public, privacy-safe view of catches for leaderboards/maps (§13):
-- coarsens (rounds) coordinates for private catches so exact spots never leak,
-- while the catch still counts toward boards/analytics.
-- =============================================================================
create or replace view public_catches as
select
  c.id,
  c.user_id,
  c.species,
  c.length_in,
  c.caught_at,
  c.photo_url,
  c.solunar_period,
  c.moon_phase,
  c.day_rating,
  c.is_private,
  -- private spots: round to ~1km grid; public spots: exact
  case when c.is_private then round(c.lat::numeric, 2) else c.lat::numeric end as lat,
  case when c.is_private then round(c.lng::numeric, 2) else c.lng::numeric end as lng
from catches c;
