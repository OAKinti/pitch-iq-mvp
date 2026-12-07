-- 010: deterministic lock order for the squad_activity upsert (DD-FX2).
-- A player in several squads bumps one squad_activity row per squad. Two concurrent drills by players
-- who share more than one squad could take those row locks in different orders and deadlock. Ordering
-- by group_id makes every transaction lock rows in the same order. Same body as 009 otherwise.
create or replace function public.squad_activity_on_drill()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.profiles p
              where p.id = new.user_id
                and p.age_bracket = 'under_13' and p.parental_consent_verified_at is null) then
    return null;
  end if;
  insert into public.squad_activity (group_id, bumped_at)
  select m.group_id, now() from public.group_members m where m.user_id = new.user_id
  order by m.group_id
  on conflict (group_id) do update set bumped_at = excluded.bumped_at;
  return null;
end $$;
revoke execute on function public.squad_activity_on_drill() from public, anon, authenticated;
