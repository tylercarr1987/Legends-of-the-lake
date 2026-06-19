-- =============================================================================
-- Regulations resolution (build-order step 8, §9).
-- regulations_at(lat,lng): point-in-polygon against the FMZ layer (loaded from
-- Ontario's official open GIS data — see scripts/ingest-fmz.mjs), plus the
-- zone's regulation rows and any sanctuary closures active today. Returns jsonb.
-- The "legal to keep?" verdict is computed client/server-side from these rules
-- (lib/regulations.ts). Run after 0001–0004.
-- =============================================================================

create or replace function public.regulations_at(p_lat double precision, p_lng double precision)
returns jsonb
language plpgsql
stable
security definer set search_path = public
as $$
declare
  pt geometry := ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326);
  zone record;
  regs jsonb;
  sancts jsonb;
  wb record;
begin
  select zone_id, name into zone from fmz_zones where ST_Contains(geom, pt) limit 1;
  if zone.zone_id is null then
    return jsonb_build_object('fmz', null, 'regulations', '[]'::jsonb, 'sanctuaries', '[]'::jsonb);
  end if;

  -- Optional waterbody the point falls in (for waterbody-specific exceptions).
  select waterbody_id, name into wb from waterbodies where ST_Contains(geom, pt) limit 1;

  -- Regulations for this zone (and waterbody-specific rows take precedence —
  -- the client merges by species, preferring waterbody_id matches).
  select coalesce(jsonb_agg(to_jsonb(r) order by r.species), '[]'::jsonb)
    into regs
  from regulations r
  where r.fmz_id = zone.zone_id
     or (wb.waterbody_id is not null and r.waterbody_id = wb.waterbody_id);

  select coalesce(
    jsonb_agg(jsonb_build_object(
      'description', s.description, 'close_start', s.close_start, 'close_end', s.close_end)),
    '[]'::jsonb)
    into sancts
  from sanctuaries s
  where ST_Contains(s.geom, pt);

  return jsonb_build_object(
    'fmz', jsonb_build_object('zone_id', zone.zone_id, 'name', zone.name),
    'waterbody', case when wb.waterbody_id is null then null
                      else jsonb_build_object('waterbody_id', wb.waterbody_id, 'name', wb.name) end,
    'regulations', regs,
    'sanctuaries', sancts
  );
end;
$$;

grant execute on function public.regulations_at(double precision, double precision) to anon, authenticated;

-- Ingestion helper used by scripts/ingest-fmz.mjs (service-role only): upsert an
-- FMZ boundary from GeoJSON geometry. Not exposed to anon/authenticated.
create or replace function public.upsert_fmz(p_zone_id text, p_name text, p_geojson jsonb)
returns void
language sql
security definer set search_path = public
as $$
  insert into fmz_zones (zone_id, name, geom)
  values (p_zone_id, p_name, ST_Multi(ST_GeomFromGeoJSON(p_geojson::text)))
  on conflict (zone_id) do update set name = excluded.name, geom = excluded.geom;
$$;

revoke all on function public.upsert_fmz(text, text, jsonb) from anon, authenticated;
grant execute on function public.upsert_fmz(text, text, jsonb) to service_role;
