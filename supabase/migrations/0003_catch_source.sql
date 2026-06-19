-- =============================================================================
-- Catch source / tournament eligibility (build-order step 3 addendum).
-- 'live'   = logged from the live camera in the field → tournament-eligible.
-- 'upload' = uploaded from the photo library (a past photo) → NOT eligible for
--            tournaments (basic anti-cheat, §11). Still counts toward personal
--            stats, all-time leaderboards, and insights.
-- Run after 0001_init.sql / 0002_storage.sql.
-- =============================================================================

alter table catches add column if not exists source text default 'live';

create index if not exists catches_source_idx on catches (source);
