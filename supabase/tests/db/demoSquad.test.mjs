// Migration 008 (DD-S3 demo squad + rival bots) on Postgres.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { as, asCommit, createDb, failure, seedUser } from './harness.mjs';

let db, adult, other, kid, kidVerified, noProfile;

before(async () => {
  db = await createDb();
  adult = await seedUser(db, 71, { name: 'Adult' });
  other = await seedUser(db, 72, { name: 'Other' });
  kid = await seedUser(db, 73, { ageBracket: 'under_13' });
  kidVerified = await seedUser(db, 74, { ageBracket: 'under_13', verified: true });
  noProfile = '00000000-0000-4000-8000-000000000075';
  await db.query('insert into auth.users (id) values ($1)', [noProfile]);
});
after(async () => {
  await db?.close();
});

const create = (uid, name) =>
  asCommit(db, 'authenticated', uid, (t) =>
    name === undefined
      ? t.query('select public.create_demo_squad() as g')
      : t.query('select public.create_demo_squad($1) as g', [name]),
  ).then((r) => r.rows[0].g);
const bots = (uid, g) =>
  as(db, 'authenticated', uid, (t) =>
    t.query('select * from public.squad_bot_stats($1)', [g]),
  ).then((r) => r.rows);

test('creates an owned squad with the owner as member, and is idempotent', async () => {
  const g = await create(adult);
  assert.match(g, /^[0-9a-f-]{36}$/);
  assert.equal(await create(adult), g);
  assert.equal((await db.query('select 1 from public.groups where owner_id = $1', [adult])).rows.length, 1);
  const m = await db.query('select 1 from public.group_members where group_id = $1 and user_id = $2', [g, adult]);
  assert.equal(m.rows.length, 1);
});

test('seeds exactly three flagged bot rivals', async () => {
  const g = await create(adult);
  const rows = await bots(adult, g);
  assert.deepEqual(rows.map((r) => r.display_name), ['Amara', 'Jonas', 'Maya']);
  assert.ok(rows.every((r) => r.is_bot === true));
  assert.ok(rows.every((r) => r.active_days.length > 0));
  assert.equal((await db.query('select 1 from public.squad_bots where group_id = $1', [g])).rows.length, 3);
});

test('bots never leak: non-members, anon and direct table reads see nothing', async () => {
  const g = await create(adult);
  assert.equal((await bots(other, g)).length, 0);
  assert.match(
    (await failure(
      as(db, 'anon', null, (t) => t.query('select * from public.squad_bot_stats($1)', [g])),
    )) ?? '',
    /permission denied/,
  );
  assert.match(
    (await failure(
      as(db, 'authenticated', adult, (t) => t.query('select * from public.squad_bots')),
    )) ?? '',
    /permission denied/,
  );
});

test("another user's squad is separate and has its own bots", async () => {
  const a = await create(adult);
  const b = await create(other);
  assert.notEqual(a, b);
  assert.equal((await bots(other, b)).length, 3);
  assert.equal((await bots(other, a)).length, 0);
});

test('unverified under-13 and missing profile are refused; verified under-13 is allowed', async () => {
  assert.match((await failure(create(kid))) ?? '', /parental_consent_required/);
  assert.equal((await db.query('select 1 from public.groups where owner_id = $1', [kid])).rows.length, 0);
  assert.match((await failure(create(noProfile))) ?? '', /profile_required/);
  assert.ok(await create(kidVerified));
});

test('anon cannot call create_demo_squad; long names are truncated to 60', async () => {
  assert.match(
    (await failure(as(db, 'anon', null, (t) => t.query('select public.create_demo_squad()')))) ?? '',
    /permission denied/,
  );
  const u = await seedUser(db, 76);
  const g = await create(u, 'x'.repeat(100));
  const r = await db.query('select char_length(name) as n from public.groups where id = $1', [g]);
  assert.equal(r.rows[0].n, 60);
});
