-- =============================================================================
-- Groups + tournaments support (build-order step 5).
-- Run after 0001–0003. Leaderboards read catches/profiles directly under the
-- existing "readable by all authenticated" policies (selecting no coordinates),
-- so the only new pieces are a safe join-by-code path and owner-gated
-- tournament creation.
-- =============================================================================

-- Join a group by its invite code. SECURITY DEFINER so a non-member can resolve
-- a code without us exposing every group via SELECT. Adds the caller to the
-- roster and returns the group.
create or replace function public.join_group_by_code(p_code text)
returns groups
language plpgsql
security definer set search_path = public
as $$
declare g groups;
begin
  select * into g from groups where invite_code = upper(trim(p_code));
  if g.id is null then
    raise exception 'No group found for that code';
  end if;
  insert into group_members (group_id, user_id)
  values (g.id, auth.uid())
  on conflict do nothing;
  return g;
end;
$$;

grant execute on function public.join_group_by_code(text) to authenticated;

-- Only the group's creator (owner) may start a tournament in it.
drop policy if exists "members create tournaments" on tournaments;
drop policy if exists "owner creates tournaments" on tournaments;
create policy "owner creates tournaments"
  on tournaments for insert to authenticated
  with check (
    auth.uid() = created_by
    and exists (select 1 from groups gr where gr.id = group_id and gr.created_by = auth.uid())
  );
