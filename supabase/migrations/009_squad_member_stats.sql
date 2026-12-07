-- 009_squad_member_stats.sql — DD-FX: squad leaderboard stats come from the drills players actually save.
--
-- Bug: the client read group_session_results filtered by the squad id, but that table is keyed by
-- group_sessions.id and nothing in the app ever writes it. saveDrillResult writes public.drill_sessions
-- (with the client-computed ovr, column from 001), so every human squad member showed 0.0 OVR in Live mode.
--
-- squad_member_stats(p_group_id): members-only SECURITY DEFINER read of each member's leaderboard row,
-- derived from drill_sessions (which stay owner-only under RLS; co-members never read the rows).
--   * names: same rule as squad_member_names (007) — an unverified under-13 is 'Player';
--   * stats: an unverified under-13's drills are hidden from co-members (0 OVR, no active days);
--     the caller always sees their own;
--   * best_ovr: highest saved ovr (0 when none); active_days: distinct UTC days (server created_at,
--     not the client-supplied started_at) with >= 1 drill in the trailing 90 days — the window the
--     consistency crown uses.
-- A caller who is not a member of p_group_id gets an error (not an empty list).
--
-- squad_activity: one row per squad, bumped by a trigger whenever a member saves a drill or a member
-- joins. Members may SELECT it (RLS); it is in the supabase_realtime publication so clients subscribe to
-- it (filtered by group_id) and refetch squad_member_stats. The row carries no player data.

create or replace function public.squad_member_stats(p_group_id uuid)
returns table (user_id uuid, display_name text, best_ovr numeric, active_days date[])
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not exists (select 1 from public.group_members me
                  where me.group_id = p_group_id and me.user_id = v_uid) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  return query
    select m.user_id,
           case when h.hidden then 'Player' else coalesce(p.display_name, 'Player') end,
           coalesce(s.best_ovr, 0)::numeric,
           coalesce(s.days, '{}'::date[])
      from public.group_members m
      left join public.profiles p on p.id = m.user_id
      cross join lateral (
        select coalesce(p.age_bracket = 'under_13' and p.parental_consent_verified_at is null, false)
               as hidden
      ) h
      left join lateral (
        select (select max(d.ovr) from public.drill_sessions d where d.user_id = m.user_id) as best_ovr,
               array(select distinct (d.created_at at time zone 'utc')::date
                       from public.drill_sessions d
                      where d.user_id = m.user_id
                        and d.created_at > now() - interval '90 days'
                      order by 1) as days
      ) s on (not h.hidden or m.user_id = v_uid)
     where m.group_id = p_group_id
     order by m.user_id;
end $$;
revoke execute on function public.squad_member_stats(uuid) from public, anon;
grant execute on function public.squad_member_stats(uuid) to authenticated, service_role;

-- ──────────────── Realtime refresh trigger (payload is a ping, never data) ────────────────
create table public.squad_activity (
  group_id   uuid primary key references public.groups (id) on delete cascade,
  bumped_at  timestamptz not null default now()
);
alter table public.squad_activity enable row level security;
revoke all on public.squad_activity from anon, authenticated;
grant select on public.squad_activity to authenticated;
create policy squad_activity_member_read on public.squad_activity
  for select using (public.is_group_member(group_id));

-- A saved drill bumps every squad the player is in (an unverified under-13's activity is not signalled).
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
  order by m.group_id -- deterministic lock order: concurrent drills sharing squads cannot deadlock
  on conflict (group_id) do update set bumped_at = excluded.bumped_at;
  return null;
end $$;
revoke execute on function public.squad_activity_on_drill() from public, anon, authenticated;

create trigger drill_sessions_squad_activity
  after insert or update of ovr on public.drill_sessions
  for each row execute function public.squad_activity_on_drill();

-- A new member (invite join / squad creation) bumps that squad so open leaderboards show them.
create or replace function public.squad_activity_on_join()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.squad_activity (group_id, bumped_at)
  values (new.group_id, now())
  on conflict (group_id) do update set bumped_at = excluded.bumped_at;
  return null;
end $$;
revoke execute on function public.squad_activity_on_join() from public, anon, authenticated;

create trigger group_members_squad_activity
  after insert on public.group_members
  for each row execute function public.squad_activity_on_join();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.squad_activity;
  end if;
end $$;
