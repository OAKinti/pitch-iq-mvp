-- 008_demo_squad.sql — DD-S3: a real squad for every grown-up player, with clearly-labelled rival bots.
--
-- create_demo_squad(): the caller creates (or re-reads) THEIR OWN squad. Idempotent: one owned squad per user,
-- so a reinstall or a double tap never makes a second one. Under-13 users without verified parental consent
-- cannot create squads (D-9C), exactly like the invite RPCs.
-- squad_bot_stats(): the seeded rivals ("Maya", "Jonas", "Amara") are rows in public.squad_bots, NOT
-- profiles or auth users. They hold fixed fictional numbers (no user data is copied) and are readable only
-- through this members-only RPC. Every row carries is_bot = true.

create table public.squad_bots (
  id            uuid primary key default gen_random_uuid(),
  group_id      uuid not null references public.groups (id) on delete cascade,
  display_name  text not null check (char_length(display_name) between 1 and 40),
  best_ovr      numeric(4,1) not null check (best_ovr between 0 and 99.9),
  days_ago      integer[] not null default '{}',
  is_bot        boolean not null default true check (is_bot),
  created_at    timestamptz not null default now()
);
create index squad_bots_group_idx on public.squad_bots (group_id);
alter table public.squad_bots enable row level security; -- no policies: reachable only via the RPCs below
revoke all on public.squad_bots from anon, authenticated;

create or replace function public.create_demo_squad(p_name text default 'Sunday league')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_group uuid;
  v_name text := coalesce(nullif(btrim(p_name), ''), 'Sunday league');
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if not exists (select 1 from public.profiles p where p.id = v_uid) then
    raise exception 'profile_required' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles p where p.id = v_uid
               and p.age_bracket = 'under_13' and p.parental_consent_verified_at is null) then
    raise exception 'parental_consent_required' using errcode = '42501';
  end if;
  if char_length(v_name) > 60 then
    v_name := left(v_name, 60);
  end if;

  -- Serialise concurrent calls from the same user, then re-use an existing owned squad.
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text, 8));
  select g.id into v_group from public.groups g where g.owner_id = v_uid order by g.created_at, g.id limit 1;
  if v_group is not null then
    return v_group;
  end if;

  insert into public.groups (name, owner_id) values (v_name, v_uid) returning id into v_group;
  insert into public.squad_bots (group_id, display_name, best_ovr, days_ago) values
    (v_group, 'Maya',  78.4, '{0,1,3,4,6,9,12,15,21,30,44,60,75}'),
    (v_group, 'Jonas', 83.1, '{2,9,20,41,70}'),
    (v_group, 'Amara', 71.9, '{0,2,5,7,10,14,19,33,50,66,88}');
  return v_group;
end $$;
revoke execute on function public.create_demo_squad(text) from public, anon;
grant execute on function public.create_demo_squad(text) to authenticated, service_role;

create or replace function public.squad_bot_stats(p_group_id uuid)
returns table (bot_id uuid, display_name text, best_ovr numeric, active_days date[], is_bot boolean)
language sql stable security definer set search_path = '' as $$
  select b.id,
         b.display_name,
         b.best_ovr,
         array(select (current_date - d) from unnest(b.days_ago) as d order by 1),
         b.is_bot
    from public.squad_bots b
   where b.group_id = p_group_id
     and exists (select 1 from public.group_members me
                  where me.group_id = p_group_id and me.user_id = auth.uid())
   order by b.display_name
$$;
revoke execute on function public.squad_bot_stats(uuid) from public, anon;
grant execute on function public.squad_bot_stats(uuid) to authenticated, service_role;
