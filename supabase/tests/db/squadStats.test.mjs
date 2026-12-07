// Migration 009 (DD-FX squad leaderboard stats from drill_sessions + squad_activity refresh ping) on Postgres.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { as, asCommit, createDb, failure, seedUser } from './harness.mjs';

let db, owner, friend, kid, kidVerified, outsider, squad, otherSquad;

const today = () => new Date().toISOString().slice(0, 10);

/** Exactly what SupabaseRepository.saveDrillResult sends, through RLS as the player. */
const saveDrill = (uid, ovr) =>
  asCommit(db, 'authenticated', uid, (t) =>
    t.query(
      `insert into public.drill_sessions (user_id, sport, drill_type, started_at, metrics, ovr)
       values ($1, 'soccer', 'ball_mastery', now(), '{"touches": 40}'::jsonb, $2)`,
      [uid, ovr],
    ),
  );
const stats = (uid, g) =>
  as(db, 'authenticated', uid, (t) =>
    t.query('select * from public.squad_member_stats($1) order by user_id', [g]),
  ).then((r) => Object.fromEntries(r.rows.map((x) => [x.user_id, x])));
const activity = (uid, g) =>
  as(db, 'authenticated', uid, (t) =>
    t.query('select group_id, bumped_at from public.squad_activity where group_id = $1', [g]),
  ).then((r) => r.rows);

before(async () => {
  db = await createDb();
  owner = await seedUser(db, 91, { name: 'Owner' });
  friend = await seedUser(db, 92, { name: 'Friend' });
  kid = await seedUser(db, 93, { ageBracket: 'under_13', name: 'Kiddo' });
  kidVerified = await seedUser(db, 94, { ageBracket: 'under_13', verified: true, name: 'Vera' });
  outsider = await seedUser(db, 95, { name: 'Outsider' });

  // The real Live-mode path: owner creates a squad, friend joins through an invite.
  squad = (
    await asCommit(db, 'authenticated', owner, (t) =>
      t.query('select public.create_demo_squad() as g'),
    )
  ).rows[0].g;
  const code = (
    await asCommit(db, 'authenticated', owner, (t) =>
      t.query('select public.create_group_invite($1) as c', [squad]),
    )
  ).rows[0].c;
  await asCommit(db, 'authenticated', friend, (t) =>
    t.query('select public.join_group_by_invite($1)', [code]),
  );
  // Under-13 members can only be placed by the server (they cannot join by invite).
  await db.query(
    'insert into public.group_members (group_id, user_id) values ($1, $2), ($1, $3)',
    [squad, kid, kidVerified],
  );
  otherSquad = (
    await asCommit(db, 'authenticated', outsider, (t) =>
      t.query('select public.create_demo_squad() as g'),
    )
  ).rows[0].g;
});
after(async () => {
  await db?.close();
});

test('a member’s saved drill shows up in squad_member_stats for their squad', async () => {
  const before = await stats(owner, squad);
  assert.equal(Number(before[friend].best_ovr), 0);
  assert.deepEqual(before[friend].active_days, []);

  await saveDrill(friend, 64.2);
  await saveDrill(friend, 71.5);
  await saveDrill(friend, 69.0);

  const after = await stats(owner, squad);
  assert.equal(Number(after[friend].best_ovr), 71.5);
  assert.equal(after[friend].display_name, 'Friend');
  assert.deepEqual(
    after[friend].active_days.map((d) => new Date(d).toISOString().slice(0, 10)),
    [today()],
  );
  // The friend sees the same numbers (and their own row) from their side.
  assert.equal(Number((await stats(friend, squad))[friend].best_ovr), 71.5);
  // Owner without drills: present, zero.
  assert.equal(Number(after[owner].best_ovr), 0);
  assert.equal(after[owner].display_name, 'Owner');
});

test('returns exactly the squad members, names only, no bots and no other squads', async () => {
  const rows = await as(db, 'authenticated', owner, (t) =>
    t.query('select * from public.squad_member_stats($1)', [squad]),
  ).then((r) => r.rows);
  assert.deepEqual(Object.keys(rows[0]).sort(), ['active_days', 'best_ovr', 'display_name', 'user_id']);
  assert.deepEqual(rows.map((r) => r.user_id).sort(), [owner, friend, kid, kidVerified].sort());
  await saveDrill(outsider, 99.0);
  assert.equal((await stats(owner, squad))[outsider], undefined);
});

test('best OVR is all-time; active days only count the trailing 90 days (server time)', async () => {
  const u = await seedUser(db, 96, { name: 'Vet' });
  await db.query('insert into public.group_members (group_id, user_id) values ($1, $2)', [squad, u]);
  await db.query(
    `insert into public.drill_sessions (user_id, drill_type, started_at, metrics, ovr, created_at, raw_video_expires_at)
     values ($1, 'agility_shuttle', now() - interval '120 days', '{}'::jsonb, 88.8,
             now() - interval '120 days', now() - interval '100 days')`,
    [u],
  );
  await saveDrill(u, 50);
  const s = (await stats(owner, squad))[u];
  assert.equal(Number(s.best_ovr), 88.8);
  assert.equal(s.active_days.length, 1);
});

test('non-members are refused; anon is refused; a missing uid is refused', async () => {
  assert.match((await failure(stats(outsider, squad))) ?? '', /not_a_member/);
  assert.match(
    (await failure(
      as(db, 'anon', null, (t) => t.query('select * from public.squad_member_stats($1)', [squad])),
    )) ?? '',
    /permission denied/,
  );
  assert.match((await failure(stats(null, squad))) ?? '', /not_authenticated/);
  // The outsider's own squad works for them and leaks nothing about ours.
  const mine = await stats(outsider, otherSquad);
  assert.deepEqual(Object.keys(mine), [outsider]);
});

test('an unverified under-13 is hidden from co-members (name and stats); visible to themself', async () => {
  await saveDrill(kid, 77.7);
  await saveDrill(kidVerified, 66.6);
  const seen = await stats(owner, squad);
  assert.equal(seen[kid].display_name, 'Player');
  assert.equal(Number(seen[kid].best_ovr), 0);
  assert.deepEqual(seen[kid].active_days, []);
  assert.equal(seen[kidVerified].display_name, 'Vera');
  assert.equal(Number(seen[kidVerified].best_ovr), 66.6);
  const own = (await stats(kid, squad))[kid];
  assert.equal(Number(own.best_ovr), 77.7);
  assert.equal(own.display_name, 'Player');
});

test('squad_activity: a member’s drill bumps their squad; members-only read; no client writes', async () => {
  const before = (await activity(owner, squad))[0];
  assert.ok(before, 'joins already created the ping row');
  await saveDrill(friend, 60);
  const after = (await activity(owner, squad))[0];
  assert.ok(new Date(after.bumped_at) > new Date(before.bumped_at));
  assert.equal((await activity(outsider, squad)).length, 0);
  assert.match(
    (await failure(
      as(db, 'anon', null, (t) => t.query('select * from public.squad_activity')),
    )) ?? '',
    /permission denied/,
  );
  assert.match(
    (await failure(
      as(db, 'authenticated', owner, (t) =>
        t.query('update public.squad_activity set bumped_at = now() where group_id = $1', [squad]),
      ),
    )) ?? '',
    /permission denied/,
  );
});

test('squad_activity: an unverified under-13 drill sends no signal', async () => {
  const before = (await activity(owner, squad))[0];
  await saveDrill(kid, 70);
  const after = (await activity(owner, squad))[0];
  assert.equal(new Date(after.bumped_at).getTime(), new Date(before.bumped_at).getTime());
});

test('migration 010: the drill trigger upserts squad_activity rows in group_id order (no deadlock)', async () => {
  const def = (
    await db.query(
      `select pg_get_functiondef('public.squad_activity_on_drill()'::regprocedure) as d`,
    )
  ).rows[0].d;
  assert.match(def, /order by m\.group_id/i);
});
