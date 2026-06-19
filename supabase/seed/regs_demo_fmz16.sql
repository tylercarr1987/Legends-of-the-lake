-- =============================================================================
-- ⚠️  DEMO REGULATION DATA — NOT OFFICIAL, NOT LEGAL ADVICE.  ⚠️
-- A simplified FMZ 16 boundary (a rough box around Lake Simcoe) and an
-- approximate, ROUNDED ruleset for the 7 species, so the regulations module is
-- demonstrable end-to-end. Seasons/limits/slots here are illustrative only.
-- Replace with official data (boundaries via scripts/ingest-fmz.mjs; rules from
-- the Ontario Fishing Regulations Summary) before relying on any keep/release
-- verdict. The app always links to and defers to the official summary.
--
-- Season dates use a neutral reference year (2000); only month/day are compared.
-- Run after 0005_regulations.sql.
-- =============================================================================

-- --- FMZ 16 boundary (DEMO — approximate box covering Lake Simcoe area) -------
insert into fmz_zones (zone_id, name, geom) values (
  'FMZ16',
  'Fisheries Management Zone 16 (demo boundary)',
  ST_Multi(ST_GeomFromText(
    'POLYGON((-80.2 43.9, -78.4 43.9, -78.4 45.0, -80.2 45.0, -80.2 43.9))', 4326))
)
on conflict (zone_id) do update set name = excluded.name, geom = excluded.geom;

-- --- Regulations for FMZ 16 (DEMO) -------------------------------------------
delete from regulations where fmz_id = 'FMZ16' and source_note like 'DEMO%';

insert into regulations
  (fmz_id, species, season_open, season_close, min_size_in, max_size_in,
   slot_low_in, slot_high_in, sport_limit, conservation_limit, bait_restriction,
   source_note, data_as_of)
values
  -- Walleye: open ~mid-May through end of Feb; protected slot 16–22"
  ('FMZ16','walleye','2000-05-15','2000-03-01', null, null, 16, 22, 4, 2, null,
   'DEMO DATA — not official. Confirm at ontario.ca/fishing', '2026-01-01'),
  -- Northern Pike: open all year (demo)
  ('FMZ16','northern_pike', null, null, null, null, null, null, 6, 2, null,
   'DEMO DATA — not official. Confirm at ontario.ca/fishing', '2026-01-01'),
  -- Lake Trout: open Jan 1 – Sep 30 (fall closure)
  ('FMZ16','lake_trout','2000-01-01','2000-09-30', null, null, null, null, 2, 1, null,
   'DEMO DATA — not official. Confirm at ontario.ca/fishing', '2026-01-01'),
  -- Black Crappie: open all year (demo)
  ('FMZ16','black_crappie', null, null, null, null, null, null, 25, 10, null,
   'DEMO DATA — not official. Confirm at ontario.ca/fishing', '2026-01-01'),
  -- Smallmouth Bass: open 4th Sat June – Dec 15 (spring spawn closure)
  ('FMZ16','smallmouth_bass','2000-06-22','2000-12-15', null, null, null, null, 6, 2, null,
   'DEMO DATA — not official. Confirm at ontario.ca/fishing', '2026-01-01'),
  -- Largemouth Bass: same bass season
  ('FMZ16','largemouth_bass','2000-06-22','2000-12-15', null, null, null, null, 6, 2, null,
   'DEMO DATA — not official. Confirm at ontario.ca/fishing', '2026-01-01'),
  -- Brook (Speckled) Trout: open Jan 1 – Sep 30
  ('FMZ16','brook_trout','2000-01-01','2000-09-30', null, null, null, null, 5, 2,
   'No live bait in some waters',
   'DEMO DATA — not official. Confirm at ontario.ca/fishing', '2026-01-01');

-- --- One sample sanctuary (DEMO): spring closure near a tributary mouth -------
delete from sanctuaries where description like 'DEMO%';
insert into sanctuaries (description, close_start, close_end, geom) values (
  'DEMO sanctuary — spring closure near Talbot River mouth',
  '2000-03-01', '2000-06-30',
  ST_Multi(ST_GeomFromText(
    'POLYGON((-79.18 44.50, -79.10 44.50, -79.10 44.56, -79.18 44.56, -79.18 44.50))', 4326))
)
on conflict do nothing;
