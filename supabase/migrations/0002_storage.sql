-- =============================================================================
-- Catch photo storage (build-order step 3).
-- Public-read bucket so photos render on the map/leaderboards; each user may
-- only write/update/delete objects under their own user-id prefix.
-- Run after 0001_init.sql.
-- =============================================================================

insert into storage.buckets (id, name, public)
values ('catch-photos', 'catch-photos', true)
on conflict (id) do nothing;

-- Anyone can read (bucket is public).
drop policy if exists "catch photos public read" on storage.objects;
create policy "catch photos public read"
  on storage.objects for select
  using (bucket_id = 'catch-photos');

-- Authenticated users write only under their own uid/ prefix:  <uid>/<file>.
drop policy if exists "users upload own catch photos" on storage.objects;
create policy "users upload own catch photos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'catch-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "users update own catch photos" on storage.objects;
create policy "users update own catch photos"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'catch-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "users delete own catch photos" on storage.objects;
create policy "users delete own catch photos"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'catch-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
