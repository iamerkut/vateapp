import 'reflect-metadata';
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgres://unused';
process.env.REDIS_URL = 'redis://unused';
process.env.WEB_ORIGIN = 'http://localhost:8080';
process.env.MEDIA_DRIVER = 'mock';
process.env.PAYMENT_DRIVER = 'mock';
process.env.REFERRAL_MONTHLY_CAP = '2';
const { extendInTransaction, Calls } = await import('../dist/calls.js');
const { creditOrder, Billing } = await import('../dist/billing.js');
const { AuthService, hashPassword, checkPassword, digest, sessionToken } =
  await import('../dist/auth.js');
const { Social } = await import('../dist/social.js');
const { Push } = await import('../dist/push.js');
const { DirectCalls } = await import('../dist/direct-calls.js');
const { State } = await import('../dist/state.js');
const { compatible } = await import('../dist/matching.js');
const { allowedOrigin } = await import('../dist/main.js');
const { legalTexts, LEGAL_VERSION } = await import('../dist/legal.js');
const { Support } = await import('../dist/support.js');
const { googleClaims } = await import('../dist/google.js');
const { Referrals, recordReferral } = await import('../dist/referrals.js');
const { Metrics } = await import('../dist/metrics.js');
const { Risk, riskSignal } = await import('../dist/risk.js');
let pg, db, a, b, c, call, events;
const wrap = (x) => ({
  query: async (text, values = []) => {
    const r = await x.query(text, values);
    return { rows: r.rows, rowCount: r.rows.length || r.affectedRows || 0 };
  },
});
before(async () => {
  pg = new PGlite();
  await pg.exec(await readFile(new URL('../migrations/001_initial.sql', import.meta.url), 'utf8'));
  await pg.exec(
    await readFile(new URL('../migrations/002_push_subscriptions.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(
    await readFile(new URL('../migrations/003_gender_matching.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(
    await readFile(new URL('../migrations/004_call_invites.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(
    await readFile(new URL('../migrations/005_gold_plus_trial.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(
    await readFile(new URL('../migrations/006_query_indexes.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(
    await readFile(new URL('../migrations/007_compliance_security.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(
    await readFile(new URL('../migrations/008_mfa_recovery_codes.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(
    await readFile(new URL('../migrations/009_age_confirmation.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(
    await readFile(new URL('../migrations/010_support_tickets.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(
    await readFile(new URL('../migrations/011_oauth_identities.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(
    await readFile(new URL('../migrations/012_call_topic.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(
    await readFile(new URL('../migrations/013_referrals.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(
    await readFile(new URL('../migrations/014_daily_metrics.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(
    await readFile(new URL('../migrations/015_call_safety.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(await readFile(new URL('../migrations/016_hearts.sql', import.meta.url), 'utf8'));
  await pg.exec(await readFile(new URL('../migrations/017_avatars.sql', import.meta.url), 'utf8'));
  await pg.exec(
    await readFile(new URL('../migrations/018_contract_requests.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(
    await readFile(new URL('../migrations/019_swipe_calls.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(
    await readFile(new URL('../migrations/020_swipe_photo.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(
    await readFile(new URL('../migrations/021_swipe_reports.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(
    await readFile(new URL('../migrations/022_friend_request_pause.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(
    await readFile(new URL('../migrations/023_match_distance.sql', import.meta.url), 'utf8'),
  );
  await pg.exec(
    await readFile(new URL('../migrations/024_birth_year.sql', import.meta.url), 'utf8'),
  );
  db = { ...wrap(pg), tx: (fn) => pg.transaction((t) => fn(wrap(t))) };
});
beforeEach(async () => {
  await pg.exec('TRUNCATE users CASCADE');
  a = randomUUID();
  b = randomUUID();
  c = randomUUID();
  call = randomUUID();
  events = { publish: async () => {} };
  for (const [id, name] of [
    [a, 'Ada'],
    [b, 'Mert'],
    [c, 'Ece'],
  ])
    await db.query(
      'INSERT INTO users(id,email,email_verified,credits,profile) VALUES($1,$2,true,2,$3)',
      [id, id + '@test.invalid', { name, city: 'İstanbul', country: 'Türkiye', showRegion: true }],
    );
  await db.query(
    "INSERT INTO calls(id,member_a,member_b,state,started_at,expires_at) VALUES($1,$2,$3,'active',now(),now()+interval '120 seconds')",
    [call, a, b],
  );
  await db.query('UPDATE users SET active_call_id=$1 WHERE id=ANY($2::uuid[])', [call, [a, b]]);
});
after(async () => await pg.close());
const row = async (sql, v = []) => (await db.query(sql, v)).rows[0];
const stateCache = { client: { zscore: async () => null }, online: async () => new Set() };
function memoryRedis() {
  const values = new Map();
  return {
    values,
    client: {
      set: async (key, value, ...args) => {
        if (args.includes('NX') && values.has(key)) return null;
        values.set(key, value);
        return 'OK';
      },
      get: async (key) => values.get(key) ?? null,
      del: async (...keys) => keys.filter((key) => values.delete(key)).length,
      exists: async (key) => (values.has(key) ? 1 : 0),
      expire: async () => 1,
      zadd: async (key, ...pairs) => {
        for (let i = 0; i < pairs.length; i += 2) values.set(key + ':' + pairs[i + 1], pairs[i]);
      },
      zrem: async (key, ...members) => members.forEach((m) => values.delete(key + ':' + m)),
      zremrangebyscore: async () => 0,
      zscore: async (key, member) => values.get(key + ':' + member) ?? null,
      zrangebyscore: async (key, min) =>
        [...values]
          .filter(([k, score]) => k.startsWith(key + ':') && score >= min)
          .map(([k]) => k.slice(key.length + 1)),
      zrange: async (key) =>
        [...values.keys()]
          .filter((k) => k.startsWith(key + ':'))
          .map((k) => k.slice(key.length + 1)),
      eval: async (_script, _n, key, value) =>
        values.get(key) === value ? +values.delete(key) : 0,
      mget: async (keys) => keys.map((key) => values.get(key) ?? null),
    },
  };
}
test('extension debits only payer, adds exactly 60 seconds, and records ledger', async () => {
  const before = await row('SELECT * FROM calls WHERE id=$1', [call]);
  await db.tx((tx) => extendInTransaction(tx, call, a, randomUUID()));
  assert.equal((await row('SELECT credits FROM users WHERE id=$1', [a])).credits, 1);
  assert.equal((await row('SELECT credits FROM users WHERE id=$1', [b])).credits, 2);
  const after = await row('SELECT * FROM calls WHERE id=$1', [call]);
  assert.equal(+new Date(after.expires_at) - +new Date(before.expires_at), 60000);
  assert.equal((await row('SELECT COUNT(*)::int AS n FROM wallet_ledger')).n, 1);
});
test('retrying same key cannot double debit', async () => {
  const key = randomUUID();
  await db.tx((tx) => extendInTransaction(tx, call, a, key));
  assert.equal((await db.tx((tx) => extendInTransaction(tx, call, a, key))).duplicate, true);
  assert.equal((await row('SELECT credits FROM users WHERE id=$1', [a])).credits, 1);
});
test('insufficient balance rolls back all effects', async () => {
  await db.query('UPDATE users SET credits=0 WHERE id=$1', [a]);
  await assert.rejects(db.tx((tx) => extendInTransaction(tx, call, a, randomUUID())));
  assert.equal((await row('SELECT added_minutes FROM calls WHERE id=$1', [call])).added_minutes, 0);
  assert.equal((await row('SELECT COUNT(*)::int AS n FROM call_operations')).n, 0);
});
test('expired call cannot be revived or charged', async () => {
  await db.query("UPDATE calls SET expires_at=now()-interval '1 second' WHERE id=$1", [call]);
  await assert.rejects(db.tx((tx) => extendInTransaction(tx, call, a, randomUUID())));
  assert.equal((await row('SELECT credits FROM users WHERE id=$1', [a])).credits, 2);
});
test('non-participant cannot extend', async () => {
  await assert.rejects(db.tx((tx) => extendInTransaction(tx, call, c, randomUUID())));
});
test('paid Gold extends without touching credits', async () => {
  await db.query(
    "INSERT INTO subscriptions(id,user_id,status,paid_until) VALUES('gold',$1,'active',now()+interval '1 day')",
    [a],
  );
  await db.tx((tx) => extendInTransaction(tx, call, a, randomUUID()));
  assert.equal((await row('SELECT credits FROM users WHERE id=$1', [a])).credits, 2);
  assert.equal((await row('SELECT COUNT(*)::int AS n FROM wallet_ledger')).n, 0);
});
test('expired Gold falls back to credits; billing hold blocks extensions', async () => {
  await db.query(
    "INSERT INTO subscriptions(id,user_id,status,paid_until) VALUES('gold',$1,'active',now()-interval '1 day')",
    [a],
  );
  await db.tx((tx) => extendInTransaction(tx, call, a, randomUUID()));
  assert.equal((await row('SELECT credits FROM users WHERE id=$1', [a])).credits, 1);
  await db.query('UPDATE users SET billing_hold=true WHERE id=$1', [a]);
  await assert.rejects(db.tx((tx) => extendInTransaction(tx, call, a, randomUUID())));
});
test('duplicate payment delivery grants a credit order once', async () => {
  const order = { id: randomUUID(), user_id: a, credits: 20, amount_minor: 3990, currency: 'try' };
  assert.equal(await db.tx((tx) => creditOrder(tx, order)), true);
  assert.equal(await db.tx((tx) => creditOrder(tx, order)), false);
  assert.equal((await row('SELECT credits FROM users WHERE id=$1', [a])).credits, 22);
});
test('call timer starts only after both participants are ready', async () => {
  await db.query(
    "UPDATE calls SET state='connecting',started_at=NULL,expires_at=NULL WHERE id=$1",
    [call],
  );
  const service = new Calls(db, { ready: async () => true }, events);
  await service.ready(call, a);
  assert.equal((await row('SELECT state FROM calls WHERE id=$1', [call])).state, 'connecting');
  await service.ready(call, b);
  const result = await row('SELECT * FROM calls WHERE id=$1', [call]);
  assert.equal(result.state, 'active');
  assert.equal(+new Date(result.expires_at) - +new Date(result.started_at), 120000);
});
test('ending releases both users and closes media; repeated end is safe', async () => {
  let count = 0;
  const service = new Calls(
    db,
    {
      close: async () => {
        count++;
      },
    },
    events,
  );
  await service.end(call, a);
  await service.end(call, b);
  assert.equal(count, 1);
  assert.equal(
    (await row('SELECT active_call_id FROM users WHERE id=$1', [b])).active_call_id,
    null,
  );
  assert.equal((await row('SELECT state FROM calls WHERE id=$1', [call])).state, 'ended');
});
test('media cleanup failure persists a retry without reopening call', async () => {
  const service = new Calls(
    db,
    {
      close: async () => {
        throw Error('offline');
      },
    },
    events,
  );
  await service.end(call, a);
  const result = await row('SELECT * FROM calls WHERE id=$1', [call]);
  assert.equal(result.state, 'ended');
  assert.equal(result.close_pending, true);
  assert.equal(result.close_attempts, 1);
});
test('worker closes expired calls even when no browser is present', async () => {
  await db.query("UPDATE calls SET expires_at=now()-interval '1 second' WHERE id=$1", [call]);
  const service = new Calls(db, { close: async () => {} }, events);
  await service.sweep();
  assert.equal((await row('SELECT state FROM calls WHERE id=$1', [call])).state, 'ended');
});
test('new friend request notifies only the recipient and pending retries do not notify again', async () => {
  const published = [];
  const pushed = [];
  const service = new Social(
    db,
    { publish: async (...args) => published.push(args) },
    {},
    {},
    { friendRequest: async (uid) => pushed.push(uid) },
  );
  await service.request(a, b);
  await service.request(a, b);
  assert.deepEqual(
    published.filter((event) => event[1] === 'friend-request'),
    [[[b], 'friend-request']],
  );
  assert.deepEqual(pushed, [b]);
});
test('a refused friend request pauses for 30 days, a withdrawn one does not, and both notify once a day', async () => {
  const pushed = [];
  const service = new Social(
    db,
    events,
    {},
    {},
    { friendRequest: async (uid) => pushed.push(uid) },
  );
  const request = (from) => row('SELECT * FROM friend_requests WHERE from_id=$1', [from]);
  await service.request(a, b);
  await service.decline(a, (await request(a)).id);
  assert.equal((await request(a)).status, 'cancelled');
  await service.request(a, b);
  assert.deepEqual(pushed, [b], 'Withdrawing and asking again must not notify twice');
  await service.decline(b, (await request(a)).id);
  await assert.rejects(service.request(a, b), /şu anda istek gönderilemiyor/);
  await service.request(b, a);
  assert.deepEqual(pushed, [b, a], 'The person who refused may still ask');
  await db.query(
    "UPDATE friend_requests SET declined_at=now()-interval '31 days' WHERE from_id=$1",
    [a],
  );
  await db.query(
    "UPDATE friend_requests SET notified_at=now()-interval '2 days' WHERE from_id=$1",
    [a],
  );
  await service.request(a, b);
  assert.deepEqual(pushed, [b, a, b]);
  await service.accept(b, (await request(a)).id);
  await service.decline(b, (await request(a)).id);
  assert.equal((await request(a)).status, 'accepted', 'Only a pending request can be answered');
});
test('push subscription belongs to the latest authenticated account on a device', async () => {
  const service = new Push(db);
  service.config = {
    ...service.config,
    VAPID_PUBLIC_KEY: 'configured-public-key',
    VAPID_PRIVATE_KEY: 'configured-private-key',
  };
  const subscription = {
    endpoint: 'https://push.example.test/device',
    keys: { p256dh: 'p'.repeat(32), auth: 'a'.repeat(16) },
  };
  await service.subscribe(a, subscription);
  await service.subscribe(b, subscription);
  assert.equal((await row('SELECT user_id FROM push_subscriptions')).user_id, b);
  await service.unsubscribe(a, subscription.endpoint);
  assert.equal((await row('SELECT COUNT(*)::int AS n FROM push_subscriptions')).n, 1);
  await service.unsubscribe(b, subscription.endpoint);
  assert.equal((await row('SELECT COUNT(*)::int AS n FROM push_subscriptions')).n, 0);
});
test('the daily hour keeps its Berlin time across clock changes', async () => {
  const { vateHour } = await import('../dist/vate-hour.js');
  const at = (iso, hour = 21) => new Date(vateHour(Date.parse(iso), hour).startsAt).toISOString();
  assert.equal(at('2027-01-02T12:00:00Z'), '2027-01-02T20:00:00.000Z');
  assert.equal(at('2027-07-02T12:00:00Z'), '2027-07-02T19:00:00.000Z');
  assert.equal(at('2027-01-02T20:59:59Z'), '2027-01-02T20:00:00.000Z', 'still running');
  assert.equal(at('2027-01-02T21:00:00Z'), '2027-01-03T20:00:00.000Z', 'over: tomorrow');
  assert.equal(at('2027-03-27T22:30:00Z'), '2027-03-28T19:00:00.000Z', 'summer time begins');
  assert.equal(at('2027-10-30T22:30:00Z'), '2027-10-31T20:00:00.000Z', 'summer time ends');
  assert.equal(at('2027-01-02T22:30:00Z', 23), '2027-01-02T22:00:00.000Z', 'runs past midnight');
  assert.equal(at('2027-01-02T23:10:00Z', 23), '2027-01-03T22:00:00.000Z');
  const { vateHour: shown, serverNow } = await new State(db, stateCache).bootstrap(a);
  assert.ok(shown.endsAt > serverNow && shown.startsAt - serverNow <= 90000000);
});
test('the daily reminder goes once, only before the start and only to people who asked', async () => {
  const { VateHour } = await import('../dist/vate-hour.js');
  const told = [];
  const service = new VateHour(db, memoryRedis(), { vateHour: async (id) => told.push(id) });
  for (const id of [a, b])
    await db.query(
      "INSERT INTO push_subscriptions(id,user_id,endpoint,p256dh,auth) VALUES($1,$2,$3,'p','a')",
      [randomUUID(), id, 'https://push.example.test/' + id],
    );
  const calls = (await db.query('SELECT id,active_call_id FROM users')).rows;
  await db.query('UPDATE users SET active_call_id=NULL');
  // c asked but has no device; b has a device but never asked.
  await db.query(
    `UPDATE users SET preferences=preferences||'{"vateHour":true}' WHERE id=ANY($1::uuid[])`,
    [[a, c]],
  );
  const at = (time) => service.remind(Date.parse('2027-01-02T' + time + 'Z'));
  assert.equal(await at('19:49:00'), 0);
  assert.equal(await at('20:00:00'), 0, 'no late reminder');
  assert.equal(await at('19:50:30'), 1);
  assert.equal(await at('19:55:00'), 0);
  assert.deepEqual(told, [a]);
  await db.query(`UPDATE users SET preferences=preferences-'vateHour'`);
  await db.query('DELETE FROM push_subscriptions');
  for (const user of calls)
    await db.query('UPDATE users SET active_call_id=$2 WHERE id=$1', [
      user.id,
      user.active_call_id,
    ]);
});
test('only a friend can accept a direct call invitation and create a connecting call', async () => {
  await db.query('UPDATE users SET active_call_id=NULL WHERE id=ANY($1::uuid[])', [[a, b]]);
  await db.query('INSERT INTO friendships(user_a,user_b) VALUES($1,$2)', [a, b].sort());
  const pushed = [];
  const service = new DirectCalls(
    db,
    { client: { zrem: async () => {} } },
    events,
    { end: async () => {} },
    { create: async () => {} },
    { directCall: async (...args) => pushed.push(args) },
  );
  const invitation = await service.invite(a, b);
  assert.deepEqual(pushed, [[b, 'Ada', invitation.id]]);
  await assert.rejects(service.accept(a, invitation.id));
  const accepted = await service.accept(b, invitation.id);
  const created = await row('SELECT * FROM calls WHERE id=$1', [accepted.callId]);
  assert.equal(created.state, 'connecting');
  assert.equal(
    (await row('SELECT active_call_id FROM users WHERE id=$1', [a])).active_call_id,
    created.id,
  );
  assert.equal(
    (await row('SELECT status FROM call_invites WHERE id=$1', [invitation.id])).status,
    'accepted',
  );
});
test('a cancelled or unanswered direct call sends a missed-call notification once', async () => {
  await db.query('UPDATE users SET active_call_id=NULL WHERE id=ANY($1::uuid[])', [[a, b]]);
  await db.query('INSERT INTO friendships(user_a,user_b) VALUES($1,$2)', [a, b].sort());
  const missed = [];
  const service = new DirectCalls(
    db,
    { client: { zrem: async () => {} } },
    events,
    { end: async () => {} },
    { create: async () => {} },
    { directCall: async () => {}, missedCall: async (...args) => missed.push(args) },
  );
  const first = await service.invite(a, b);
  await service.decline(a, first.id);
  assert.deepEqual(missed, [[b, 'Ada', first.id]]);
  const second = await service.invite(a, b);
  await service.decline(b, second.id);
  assert.equal(missed.length, 1);
  const third = await service.invite(a, b);
  await db.query("UPDATE call_invites SET expires_at=now()-interval '1 second' WHERE id=$1", [
    third.id,
  ]);
  await service.sweep();
  await service.sweep();
  assert.deepEqual(missed[1], [b, 'Ada', third.id]);
  assert.equal(missed.length, 2);
});
test('support tickets confirm by email, cap open tickets and are closed with an audit entry', async () => {
  const support = new Support(db);
  const ticket = await support.create(a, 'payment', 'Kredim yüklenmedi, yardım eder misin?');
  const confirmation = await row(
    "SELECT recipient,body FROM mail_outbox WHERE subject='Vateapp destek talebin alındı'",
  );
  assert.ok(confirmation.body.includes(ticket.id));
  await support.create(a, 'technical', 'Ses bağlantısı kuruluyor ama duyamıyorum.');
  await support.create(a, 'other', 'Üçüncü açık talebim bu olacak.');
  await assert.rejects(support.create(a, 'other', 'Dördüncü talep reddedilmeli.'), /Açık 3/);
  assert.equal((await support.list('open')).length, 3);
  await support.close(b, ticket.id, 'Webhook gecikmesi, kredi yüklendi.');
  await assert.rejects(support.close(b, ticket.id), /Açık talep/);
  assert.equal((await support.list('closed'))[0].note, 'Webhook gecikmesi, kredi yüklendi.');
  assert.equal(
    (await row("SELECT action FROM audit_log WHERE action='support_close'")).action,
    'support_close',
  );
  await support.create(a, 'safety', 'Kapatılan talepten sonra yeni talep açılabilir.');
  assert.equal((await support.list('open'))[0].topic, 'safety');
});
test('blocking removes friendship and blocks future friend requests', async () => {
  const calls = new Calls(db, { close: async () => {} }, events);
  const service = new Social(db, events, calls, {}, { friendRequest: async () => {} });
  await service.request(a, b);
  const request = await row('SELECT id FROM friend_requests');
  await service.accept(b, request.id);
  assert.equal((await row('SELECT COUNT(*)::int AS n FROM friendships')).n, 1);
  await service.report(a, call, { reason: 'Diğer', detail: 'test', block: true });
  assert.equal((await row('SELECT COUNT(*)::int AS n FROM friendships')).n, 0);
  await assert.rejects(service.request(b, a));
  assert.equal((await row('SELECT COUNT(*)::int AS n FROM reports')).n, 1);
});
test('a heart is private and idempotent; only reciprocal hearts reveal the selected introduction', async () => {
  const published = [];
  const social = new Social(db, { publish: async (ids) => published.push(ids) });
  const state = new State(db, stateCache);
  const hearts = async (uid) => (await state.bootstrap(uid)).data.hearts;
  await db.query(
    `UPDATE users SET profile=profile||'{"showRegion":false,"bio":"private"}'::jsonb WHERE id=$1`,
    [a],
  );
  await social.heart(a, call, 'hello');
  await social.heart(a, call, 'retry');
  assert.deepEqual(published, [[a]]);
  assert.deepEqual(await hearts(b), []);
  assert.equal((await hearts(a))[0].card, null);
  await db.query("UPDATE calls SET state='ended', ended_at=now() WHERE id=$1", [call]);
  await social.heart(b, call, '');
  assert.deepEqual(published[1].sort(), [a, b].sort());
  assert.deepEqual((await hearts(a))[0].card, { intro: '' });
  const [match] = await hearts(b);
  assert.deepEqual(match.card, { intro: 'hello' });
  assert.equal(match.person.city, '');
  assert.equal(match.person.bio, undefined);
  assert.equal(match.person.email, undefined);
  assert.deepEqual(await hearts(c), []);
  assert.equal(await row('SELECT 1 FROM friendships'), undefined);
  const { Account } = await import('../dist/account.js');
  assert.equal((await new Account(db).exportData(a)).sentHearts[0].intro, 'hello');
  await social.heart(a, call, null);
  await social.heart(a, call, null);
  assert.deepEqual(await hearts(a), []);
  assert.equal((await hearts(b))[0].card, null);
});
test('a delayed withdrawal from another call cannot erase a new heart', async () => {
  const social = new Social(db, events);
  const previous = randomUUID();
  await db.query(
    `INSERT INTO calls(id,member_a,member_b,state,started_at,ended_at)
     VALUES($1,$2,$3,'ended',now()-interval '1 day',now()-interval '23 hours')`,
    [previous, a, b],
  );
  await social.heart(a, previous, 'old');
  await social.heart(a, previous, null);
  await social.heart(a, call, 'new');
  await social.heart(a, previous, null);
  assert.equal((await row('SELECT intro FROM hearts')).intro, 'new');
});
test('hearts require membership, a started call and two eligible accounts', async () => {
  const social = new Social(db, events);
  await assert.rejects(social.heart(c, call, ''));
  await assert.rejects(social.heart(c, call, null));
  await db.query('UPDATE users SET email_verified=false WHERE id=$1', [b]);
  await assert.rejects(social.heart(a, call, ''));
  await db.query("UPDATE users SET email_verified=true,status='suspended' WHERE id=$1", [b]);
  await assert.rejects(social.heart(a, call, ''));
  await db.query("UPDATE users SET status='active' WHERE id=$1", [b]);
  await db.query("UPDATE calls SET state='connecting',started_at=NULL,expires_at=NULL");
  await assert.rejects(social.heart(a, call, ''));
  await db.query("UPDATE calls SET state='ended',ended_at=now()");
  await assert.rejects(social.heart(a, call, ''));
  assert.equal(await row('SELECT 1 FROM hearts'), undefined);
});
test('blocking clears both hearts and prevents disclosure in either direction', async () => {
  const social = new Social(db, events, new Calls(db, { close: async () => {} }, events));
  await social.heart(a, call, 'a');
  await social.heart(b, call, 'b');
  await social.report(b, call, { reason: 'Diğer', block: true });
  assert.equal(await row('SELECT 1 FROM hearts'), undefined);
  await assert.rejects(social.heart(a, call, 'a'));
  await assert.rejects(social.heart(b, call, 'b'));
  await social.unblock(b, a);
  assert.deepEqual((await new State(db, stateCache).bootstrap(a)).data.hearts, []);
});
test('uncomfortable answer withdraws the sender’s heart without sharing the answer', async () => {
  const social = new Social(db, events);
  await social.heart(a, call, 'a');
  await social.heart(b, call, 'b');
  await db.query("UPDATE calls SET state='ended',ended_at=now()");
  await social.safety(a, call, true);
  await assert.rejects(social.heart(a, call, 'retry'));
  const other = await new State(db, stateCache).bootstrap(b);
  assert.equal(other.data.hearts[0].card, null);
  assert.equal(other.lastCall.safety, null);
});
test('ratings require participation and a completed connected call', async () => {
  const service = new Social(db, events, {}, {}, { friendRequest: async () => {} });
  await assert.rejects(service.rate(a, call, 5));
  await db.query("UPDATE calls SET state='ended',ended_at=now() WHERE id=$1", [call]);
  await assert.rejects(service.rate(c, call, 5));
  await service.rate(a, call, 5);
  await service.rate(a, call, 4);
  assert.equal((await row('SELECT rating FROM ratings')).rating, 4);
});
test('profile photo is visible only to its owner, friends and mutual hearts', async () => {
  const { Avatars } = await import('../dist/avatars.js');
  const { Account } = await import('../dist/account.js');
  const avatars = new Avatars(db, events);
  const social = new Social(db, events);
  const jpeg = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff]),
    Buffer.alloc(200, 1),
    Buffer.from([0xff, 0xd9]),
  ]);
  await assert.rejects(
    avatars.set(a, Buffer.from('<svg>'.repeat(50)).toString('base64')),
    /Fotoğraf okunamadı/,
  );
  await assert.rejects(
    avatars.set(a, Buffer.concat([jpeg, Buffer.alloc(65536), jpeg]).toString('base64')),
    /Fotoğraf okunamadı/,
  );
  const old = (await avatars.set(a, jpeg.toString('base64'))).version;
  const { version } = await avatars.set(a, jpeg.toString('base64'));
  await assert.rejects(avatars.view(a, old), /Fotoğraf bulunamadı/);
  assert.deepEqual(await avatars.view(a, version), jpeg);
  const state = new State(db, stateCache);
  const seenByB = async () => (await state.bootstrap(b)).call.person.avatar;
  const hidden = async () => {
    assert.equal(await seenByB(), null);
    await assert.rejects(avatars.view(b, version), /Fotoğraf bulunamadı/);
  };
  const shown = async () => {
    assert.equal(await seenByB(), version);
    assert.deepEqual(await avatars.view(b, version), jpeg);
  };
  assert.equal((await state.bootstrap(a)).data.profile.avatar, version);
  await hidden();
  await social.heart(b, call, '');
  await hidden();
  await social.heart(a, call, '');
  await shown();
  await social.heart(a, call, null);
  await hidden();
  await db.query('INSERT INTO friendships(user_a,user_b) VALUES($1,$2)', [a, b].sort());
  await shown();
  await assert.rejects(avatars.view(c, version), /Fotoğraf bulunamadı/);
  await db.query('INSERT INTO blocks(user_id,target_id) VALUES($1,$2)', [a, b]);
  await hidden();
  assert.equal((await new Account(db).exportData(a)).photo.jpegBase64, jpeg.toString('base64'));
  await avatars.adminRemove(c, a);
  assert.equal((await state.bootstrap(a)).data.profile.avatar, null);
  assert.equal((await row('SELECT action FROM audit_log')).action, 'avatar_removed');
});
test('cancellation and withdrawal need no account and are confirmed with content and time', async () => {
  const { Contracts } = await import('../dist/contracts.js');
  const contracts = new Contracts(db);
  await db.query(
    "INSERT INTO subscriptions(id,user_id,status,paid_until) VALUES('contract-gold',$1,'active',now()+interval '9 days')",
    [a],
  );
  const base = { name: 'Ada Test', contract: 'Gold Plus', extraordinary: false, reason: '' };
  const { id, receivedAt } = await contracts.create(
    { ...base, kind: 'cancel', email: a + '@test.invalid' },
    'de',
  );
  assert.ok(receivedAt);
  const mail = await row('SELECT * FROM mail_outbox WHERE recipient=$1', [a + '@test.invalid']);
  assert.match(mail.subject, /Eingang deiner Kündigung/);
  for (const text of [id, 'Ada Test', 'Gold Plus', 'Eingegangen am', 'frühestmöglichen'])
    assert.ok(mail.body.includes(text), text);
  await contracts.create({ ...base, kind: 'withdraw', email: 'nobody@test.invalid' }, 'tr');
  // An unauthenticated declaration must never change someone's subscription on its own.
  assert.equal((await row('SELECT status FROM subscriptions')).status, 'active');
  assert.equal((await contracts.list('open')).length, 2);
  await contracts.close(c, id, 'done');
  assert.equal((await contracts.list('open')).length, 1);
  await assert.rejects(contracts.close(c, id), /Açık talep/);
});
test('Gold confirmation keeps the withdrawal right; credit confirmation records its end', async () => {
  const { queueOrderConfirmation } = await import('../dist/billing.js');
  const order = {
    user_id: a,
    amount_minor: 1400,
    currency: 'eur',
    credits: 10,
    withdrawal_consent_at: new Date(),
    withdrawal_consent_version: LEGAL_VERSION,
  };
  const body = async (id) =>
    (await row('SELECT body FROM mail_outbox WHERE reference=$1', ['order-confirmation:' + id]))
      .body;
  await queueOrderConfirmation(db, { ...order, id: 'g', kind: 'gold', product_id: 'gold' });
  await queueOrderConfirmation(db, { ...order, id: 'k', kind: 'credits', product_id: 'small' });
  assert.match(await body('g'), /Cayma hakkın sürer/);
  assert.match(await body('g'), /\/cancel/);
  assert.doesNotMatch(await body('g'), /sona ereceğini/);
  assert.match(await body('k'), /sona ereceğini onayladın/);
});
test('public profile does not expose hidden region or email', async () => {
  await db.query('UPDATE users SET profile=profile||\'{"showRegion":false}\'::jsonb WHERE id=$1', [
    b,
  ]);
  const state = await new State(db, stateCache).bootstrap(a);
  assert.equal(state.call.person.city, '');
  assert.equal(state.call.person.email, undefined);
  assert.ok(state.data.profile.email);
});
test('the text about someone is shown only with their permission and only during live contact', async () => {
  const state = () => new State(db, stateCache).bootstrap(a);
  const set = (patch) =>
    db.query('UPDATE users SET profile=profile||$2::jsonb WHERE id=$1', [b, JSON.stringify(patch)]);
  await set({ bio: 'Kahve ve deniz.' });
  assert.equal((await state()).call.person.bio, '', 'texts written as private stay private');
  await set({ showBio: true });
  const view = await state();
  assert.equal(view.call.person.bio, 'Kahve ve deniz.');
  assert.equal(JSON.stringify(view.data).includes('Kahve ve deniz.'), false);
  await set({ showBio: false });
  assert.equal((await state()).call.person.bio, '');
});
test('password hashing, email verification and single-use tokens', async () => {
  const password = 'LongPassword123!';
  const hash = await hashPassword(password);
  assert.ok(await checkPassword(password, hash));
  assert.equal(await checkPassword('wrong', hash), false);
  const service = new AuthService(db, memoryRedis());
  const young = new Date();
  young.setUTCFullYear(young.getUTCFullYear() - 18);
  young.setUTCDate(young.getUTCDate() + 1);
  const minor = {
    name: 'Genç',
    email: 'Minor@test.invalid',
    password,
    gender: 'Belirtmek istemiyorum',
    birthDate: young.toISOString().slice(0, 10),
  };
  await assert.rejects(service.register(minor), /18 yaş/);
  await assert.rejects(
    service.register({ ...minor, email: 'minor@test.invalid', birthDate: '1990-01-01' }),
    /18 yaş/,
  );
  await assert.rejects(
    service.register({ ...minor, email: 'other@test.invalid', birthDate: '1990-02-30' }),
    /doğum tarihi/,
  );
  assert.equal((await row("SELECT COUNT(*)::int AS n FROM users WHERE email LIKE 'minor%'")).n, 0);
  await service.register({
    name: 'Yeni',
    email: 'new@test.invalid',
    password,
    gender: 'Belirtmek istemiyorum',
    birthDate: '1990-01-01',
  });
  assert.ok(
    (await row("SELECT adult_confirmed_at FROM users WHERE email='new@test.invalid'"))
      .adult_confirmed_at,
  );
  const mail = await row("SELECT body FROM mail_outbox WHERE recipient='new@test.invalid'");
  assert.equal(
    (await row("SELECT profile FROM users WHERE email='new@test.invalid'")).profile.language,
    'Türkçe',
  );
  await service.register({
    name: 'Neu',
    email: 'neu@test.invalid',
    password,
    gender: 'Belirtmek istemiyorum',
    birthDate: '1990-01-01',
    language: 'Almanca',
    country: 'Almanya',
    locale: 'de',
  });
  const german = await row("SELECT * FROM users WHERE email='neu@test.invalid'");
  assert.equal(german.profile.language, 'Almanca');
  assert.equal(german.profile.country, 'Almanya');
  assert.equal(german.preferences.locale, 'de');
  assert.equal(german.preferences.notifications, true);
  assert.match(
    (await row("SELECT subject FROM mail_outbox WHERE recipient='neu@test.invalid'")).subject,
    /bestätigen/,
  );
  const token = new URL(mail.body.split(' ').at(-1)).searchParams.get('token');
  await assert.rejects(service.login('new@test.invalid', password));
  await service.consume(token, 'verify');
  await assert.rejects(service.consume(token, 'verify'));
  const { token: session } = await service.login('new@test.invalid', password);
  assert.ok(await service.session(session));
  assert.equal((await row('SELECT token_hash FROM sessions')).token_hash, digest(session));
  await service.logout(session);
  assert.equal(await service.session(session), null);
});
test('Google ID token claims are checked for issuer, audience, expiry, nonce and verified email', () => {
  const token = (claims) =>
    'x.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.sig';
  const good = {
    iss: 'https://accounts.google.com',
    aud: 'client',
    exp: Math.floor(Date.now() / 1000) + 60,
    nonce: 'n',
    sub: '123',
    email: 'g@test.invalid',
    email_verified: true,
    given_name: 'Gül',
  };
  assert.deepEqual(googleClaims(token(good), 'client', 'n'), {
    subject: '123',
    email: 'g@test.invalid',
    name: 'Gül',
  });
  for (const bad of [
    { iss: 'https://evil.test' },
    { aud: 'other' },
    { exp: 1 },
    { nonce: 'replayed' },
    { email_verified: false },
  ])
    assert.throws(() => googleClaims(token({ ...good, ...bad }), 'client', 'n'), /Google/);
  assert.throws(() => googleClaims('garbage', 'client', 'n'), /Google/);
});
test('Google sign-in links verified accounts, strips unverified passwords and requires signup details', async () => {
  const redis = memoryRedis();
  const service = new AuthService(db, redis);
  const email = (await row('SELECT email FROM users WHERE id=$1', [a])).email;
  await db.query('UPDATE users SET email_verified=true,mfa_enabled=false WHERE id=$1', [a]);
  const linked = await service.oauthSignIn({
    provider: 'google',
    subject: 'sub-a',
    email,
    name: 'A',
  });
  assert.ok(linked.token);
  assert.equal((await row('SELECT user_id FROM oauth_identities')).user_id, a);
  assert.ok(await service.session(linked.token));

  await db.query("UPDATE users SET mfa_enabled=true,mfa_secret='x' WHERE id=$1", [a]);
  assert.ok(
    (
      await service.oauthSignIn({
        provider: 'google',
        subject: 'sub-a',
        email: 'changed@test.invalid',
        name: 'A',
      })
    ).challenge,
  );

  await db.query("UPDATE users SET email_verified=false,password_hash='attacker:set' WHERE id=$1", [
    b,
  ]);
  const bEmail = (await row('SELECT email FROM users WHERE id=$1', [b])).email;
  await service.oauthSignIn({
    provider: 'google',
    subject: 'sub-b',
    email: bEmail.toUpperCase(),
    name: 'B',
  });
  const claimed = await row('SELECT email_verified,password_hash FROM users WHERE id=$1', [b]);
  assert.equal(claimed.email_verified, true);
  assert.equal(claimed.password_hash, null);

  await db.query("UPDATE users SET status='suspended' WHERE id=$1", [c]);
  const cEmail = (await row('SELECT email FROM users WHERE id=$1', [c])).email;
  await assert.rejects(
    service.oauthSignIn({ provider: 'google', subject: 'sub-c', email: cEmail, name: 'C' }),
    /giriş yapılamıyor/,
  );
  assert.equal(
    (await row("SELECT COUNT(*)::int AS n FROM oauth_identities WHERE subject='sub-c'")).n,
    0,
  );

  const fresh = await service.oauthSignIn({
    provider: 'google',
    subject: 'sub-new',
    email: 'new-g@test.invalid',
    name: 'Yeni',
  });
  assert.ok(fresh.signup);
  const details = {
    name: 'Yeni',
    gender: 'Kadın',
    birthDate: '1995-05-05',
    keepBirthYear: true,
  };
  await assert.rejects(service.completeOauthSignup('0'.repeat(64), details), /süresi doldu/);
  const done = await service.completeOauthSignup(fresh.signup, details);
  assert.ok(await service.session(done.token));
  const created = await row("SELECT * FROM users WHERE email='new-g@test.invalid'");
  assert.equal(created.email_verified, true);
  assert.equal(created.password_hash, null);
  assert.ok(created.adult_confirmed_at);
  assert.equal(created.birth_year, 1995);
  await assert.rejects(service.completeOauthSignup(fresh.signup, details), /süresi doldu/);
  const minor = await service.oauthSignIn({
    provider: 'google',
    subject: 'sub-minor',
    email: 'minor-g@test.invalid',
    name: 'M',
  });
  await assert.rejects(
    service.completeOauthSignup(minor.signup, {
      ...details,
      birthDate: new Date().toISOString().slice(0, 10),
    }),
    /18 yaş/,
  );
  await assert.rejects(
    service.requestEmailChange(created.id, 'other-g@test.invalid', 'anything'),
    /parola yok/,
  );
});
test('matching preferences respect language, region and bilateral Gold gender filters', () => {
  const x = {
      matching: { language: 'Türkçe', country: 'Türkiye', gender: 'Kadın' },
      profile: { country: 'Almanya', gender: 'Erkek' },
      gold: true,
    },
    y = {
      matching: { language: 'Türkçe', country: 'Almanya', gender: 'Erkek' },
      profile: { country: 'Türkiye', gender: 'Kadın' },
      gold: true,
    };
  assert.equal(compatible(x, y), true);
  assert.equal(compatible(x, { ...y, matching: { ...y.matching, language: 'İngilizce' } }), false);
  assert.equal(compatible(x, { ...y, profile: { ...y.profile, gender: 'Erkek' } }), false);
  const anyLanguage = { ...y, matching: { ...y.matching, language: 'Tümü' } };
  assert.equal(compatible(x, anyLanguage), false, '"Any" does not mean speaking it');
  assert.equal(
    compatible(x, { ...anyLanguage, profile: { ...y.profile, language: 'Türkçe' } }),
    true,
  );
  assert.equal(
    compatible(x, { ...y, gold: false, matching: { ...y.matching, gender: 'Kadın' } }),
    true,
  );
});
test('a distance limit applies to both sides and needs both locations', async () => {
  const open = { language: 'Tümü', country: 'Tümü', gender: 'Karışık' };
  const at = (lat, lon, distance) => ({
    matching: { ...open, distance },
    profile: { country: 'Almanya', language: 'Türkçe' },
    lat,
    lon,
  });
  // Berlin centre to Potsdam is about 27 km.
  const berlin = (km) => at('52.52', '13.40', km);
  const potsdam = (km) => at('52.40', '13.06', km);
  const nowhere = at(null, null, null);
  assert.equal(compatible(berlin(null), potsdam(null)), true);
  assert.equal(compatible(berlin(30), potsdam(null)), true);
  assert.equal(compatible(berlin(25), potsdam(null)), false);
  assert.equal(compatible(berlin(50), potsdam(10)), false, 'the stricter side decides');
  assert.equal(compatible(berlin(50), nowhere), false);
  assert.equal(compatible(nowhere, potsdam(50)), false);
  assert.equal(compatible(berlin(null), nowhere), true);

  const service = new Social(db, events, {}, {}, {});
  await assert.rejects(service.patch(a, 'matching', { distance: 20 }), /önce konumunu paylaş/);
  await service.locate(a, { lat: 52.516274, lon: 13.377704 });
  await service.patch(a, 'matching', { distance: 20 });
  let saved = await row('SELECT lat,lon,matching FROM users WHERE id=$1', [a]);
  assert.deepEqual([Number(saved.lat), Number(saved.lon)], [52.52, 13.38], 'only a rounded place');
  assert.equal(saved.matching.distance, 20);
  await service.locate(a, null);
  saved = await row('SELECT lat,lon,located_at,matching FROM users WHERE id=$1', [a]);
  assert.deepEqual([saved.lat, saved.lon, saved.located_at], [null, null, null]);
  assert.equal('distance' in saved.matching, false);
});
test('an age range applies to both sides, needs a birth year and never exposes the year', async () => {
  const { shownAge } = await import('../dist/age.js');
  assert.equal(shownAge(1990, new Date('2027-01-02')), 36);
  assert.equal(shownAge(1990, new Date('2027-09-02')), 37);
  assert.equal(shownAge(2009, new Date('2027-01-02')), 18, 'adults never look underage');
  assert.equal(shownAge(null), null);
  const year = new Date().getUTCFullYear() - (new Date().getUTCMonth() < 6 ? 1 : 0);
  const aged = (age, ageMin = null, ageMax = null) => ({
    matching: { language: 'Tümü', country: 'Tümü', gender: 'Karışık', ageMin, ageMax },
    profile: { country: 'Almanya', language: 'Türkçe' },
    birth_year: age && year - age,
  });
  assert.equal(compatible(aged(30), aged(null)), true);
  assert.equal(compatible(aged(30, 25, 35), aged(35)), true);
  assert.equal(compatible(aged(30, 25, 35), aged(36)), false);
  assert.equal(compatible(aged(30, 25, 35), aged(28, 31)), false, 'the other side decides too');
  assert.equal(compatible(aged(30, 25), aged(70)), true, 'open-ended');
  assert.equal(compatible(aged(30, null, 40), aged(null)), false);

  const service = new Social(db, events, {}, {}, {});
  await assert.rejects(service.patch(a, 'matching', { ageMin: 25 }), /önce doğum yılını/);
  const now = new Date().getUTCFullYear();
  await assert.rejects(service.setBirthYear(a, now - 17), /18 yaş/);
  await service.setBirthYear(a, now - 30);
  await service.patch(a, 'matching', { ageMin: 25, ageMax: null });
  await assert.rejects(
    service.patch(a, 'matching', { ageMin: 25, distance: 20 }),
    /önce konumunu paylaş/,
  );
  const own = (await new State(db, stateCache).bootstrap(a)).data;
  assert.deepEqual([own.birthYear, own.matching.ageMin], [now - 30, 25]);
  const seen = JSON.stringify(await new State(db, stateCache).bootstrap(b));
  assert.equal(seen.includes(String(now - 30)), false);
  await service.setBirthYear(a, null);
  const saved = await row('SELECT birth_year,matching FROM users WHERE id=$1', [a]);
  assert.equal(saved.birth_year, null);
  assert.equal('ageMin' in saved.matching, false);
});
test('targeted gender preference requires active Gold', async () => {
  const service = new Social(db, events, {}, {}, { friendRequest: async () => {} });
  await assert.rejects(service.patch(a, 'matching', { gender: 'Kadın' }), /yalnız Gold üyelerine/);
  await service.patch(a, 'matching', { gender: 'Karışık' });
  await db.query(
    "INSERT INTO subscriptions(id,user_id,status,paid_until) VALUES('gender-gold',$1,'active',now()+interval '1 day')",
    [a],
  );
  await service.patch(a, 'matching', { gender: 'Kadın' });
  assert.equal((await row('SELECT matching FROM users WHERE id=$1', [a])).matching.gender, 'Kadın');
});
test('CSRF origin policy rejects foreign and missing origins on mutations', () => {
  assert.equal(allowedOrigin('POST', '/api/calls/x/extend', 'https://evil.invalid'), false);
  assert.equal(allowedOrigin('POST', '/api/auth/login', undefined), false);
  assert.equal(allowedOrigin('POST', '/api/auth/login', 'http://localhost:8080'), true);
  assert.equal(allowedOrigin('POST', '/api/webhooks/stripe', undefined), true);
  assert.equal(allowedOrigin('POST', '/api/auth/login', 'capacitor://localhost'), true);
  assert.equal(allowedOrigin('POST', '/api/auth/login', 'http://localhost'), false);
});
test('the app signs in with its own header and the website only with its cookie', () => {
  const token = 'a'.repeat(64);
  const cookies = { anrufix_session: token };
  const app = { origin: 'https://localhost' };
  assert.equal(sessionToken({ cookies, headers: { origin: 'http://localhost:8080' } }), token);
  assert.equal(sessionToken({ headers: { 'x-vate-session': token } }), undefined);
  assert.equal(sessionToken({ cookies, headers: app }), undefined);
  assert.equal(sessionToken({ headers: { ...app, 'x-vate-session': token } }), token);
  assert.equal(sessionToken({ headers: app }, token), token);
  assert.equal(sessionToken({ headers: app }, { $ne: '' }), undefined);
});
test('legal center remains visibly draft until operator identity and approval are provided', () => {
  const legal = legalTexts({
    LEGAL_OPERATOR_NAME: '',
    LEGAL_OPERATOR_ADDRESS: '',
    LEGAL_CONTACT_EMAIL: '',
    LEGAL_DPO_EMAIL: '',
    LEGAL_MANAGING_DIRECTOR: '',
    LEGAL_REGISTER: '',
    LEGAL_VAT_ID: '',
    LEGAL_APPROVED_VERSION: '',
  });
  assert.equal(legal.legalDraft, true);
  assert.equal(legal.legalVersion, LEGAL_VERSION);
  assert.match(legal.privacy, /GDPR m\.6/);
  assert.match(legal.payments, /cayma hakkımın sona ereceğini biliyorum/);
  assert.match(legal.payments, /HUKUKÇU ONAYI BEKLENİYOR/);
  assert.match(legal.imprint, /DDG/);
});
test('Nest constructor dependency metadata exists in compiled output', () => {
  assert.equal(Reflect.getMetadata('design:paramtypes', Calls).length, 3);
  assert.equal(Reflect.getMetadata('design:paramtypes', Billing).length, 2);
});
test('signed Stripe delivery is verified, semantically deduplicated, and amount checked', async () => {
  const { default: Stripe } = await import('stripe');
  const stripe = new Stripe('sk_test_not_a_real_key');
  const billing = new Billing(db, events);
  billing.stripe = stripe;
  billing.config = { ...billing.config, STRIPE_WEBHOOK_SECRET: 'whsec_local_fixture' };
  const orderId = randomUUID();
  await db.query(
    "INSERT INTO orders(id,user_id,product_id,kind,credits,amount_minor,currency,idempotency_key) VALUES($1,$2,'small','credits',20,3990,'try',$3)",
    [orderId, a, randomUUID()],
  );
  const payload = (id) =>
    JSON.stringify({
      id,
      type: 'checkout.session.completed',
      created: Math.floor(Date.now() / 1000),
      data: {
        object: {
          id: 'cs_fixture',
          metadata: { orderId, userId: a },
          client_reference_id: orderId,
          currency: 'try',
          amount_total: 3990,
          payment_status: 'paid',
          payment_intent: 'pi_fixture',
        },
      },
    });
  const deliver = async (raw) =>
    billing.webhook(
      Buffer.from(raw),
      stripe.webhooks.generateTestHeaderString({ payload: raw, secret: 'whsec_local_fixture' }),
    );
  await assert.rejects(billing.webhook(Buffer.from(payload('evt_bad')), 'bad-signature'));
  await deliver(payload('evt_first'));
  await deliver(payload('evt_first'));
  await deliver(payload('evt_second'));
  assert.equal((await row('SELECT credits FROM users WHERE id=$1', [a])).credits, 22);
  const bad = JSON.parse(payload('evt_mismatch'));
  bad.data.object.amount_total = 1;
  await assert.rejects(deliver(JSON.stringify(bad)));
  assert.equal(
    (await row('SELECT COUNT(*)::int AS n FROM provider_events WHERE id=$1', ['evt_mismatch'])).n,
    0,
  );
});
test('Gold Plus trial is single-use and schedules a renewal reminder', async () => {
  const { default: Stripe } = await import('stripe');
  const stripe = new Stripe('sk_test_not_a_real_key');
  const billing = new Billing(db, events);
  billing.stripe = stripe;
  billing.config = { ...billing.config, STRIPE_WEBHOOK_SECRET: 'whsec_trial_fixture' };
  const orderId = randomUUID();
  const trialEnd = Math.floor(Date.now() / 1000) + 7 * 86400;
  await db.query(
    `INSERT INTO orders(id,user_id,product_id,kind,credits,amount_minor,currency,idempotency_key)
     VALUES($1,$2,'gold','gold',10,1400,'eur',$3)`,
    [orderId, a, randomUUID()],
  );
  stripe.subscriptions.retrieve = async () => ({
    id: 'sub_trial_fixture',
    metadata: { userId: a, orderId },
    customer: 'cus_trial_fixture',
    status: 'trialing',
    trial_end: trialEnd,
  });
  const raw = JSON.stringify({
    id: 'evt_trial',
    type: 'customer.subscription.created',
    created: 100,
    data: { object: { id: 'sub_trial_fixture' } },
  });
  await billing.webhook(
    Buffer.from(raw),
    stripe.webhooks.generateTestHeaderString({ payload: raw, secret: 'whsec_trial_fixture' }),
  );
  const state = await new State(db, stateCache).bootstrap(a);
  assert.equal(state.data.gold, true);
  assert.equal(state.data.goldStatus, 'trialing');
  assert.equal(state.data.goldTrialAvailable, false);
  assert.equal((await row('SELECT credits FROM users WHERE id=$1', [a])).credits, 2);
  assert.equal(
    (await row("SELECT COUNT(*)::int AS n FROM mail_outbox WHERE reference LIKE 'gold-trial%'")).n,
    1,
  );
});
test('Gold is granted by a paid invoice, and an older event cannot undo cancellation', async () => {
  const { default: Stripe } = await import('stripe');
  const stripe = new Stripe('sk_test_not_a_real_key');
  const billing = new Billing(db, events);
  billing.stripe = stripe;
  billing.config = { ...billing.config, STRIPE_WEBHOOK_SECRET: 'whsec_gold_fixture' };
  const orderId = randomUUID();
  await db.query(
    `INSERT INTO orders(id,user_id,product_id,kind,credits,amount_minor,currency,idempotency_key)
     VALUES($1,$2,'gold','gold',10,1400,'eur',$3)`,
    [orderId, a, randomUUID()],
  );
  let status = 'active';
  stripe.subscriptions.retrieve = async () => ({
    id: 'sub_fixture',
    metadata: { userId: a, orderId },
    customer: 'cus_fixture',
    status,
  });
  const deliver = async (type, created, id, object) => {
    const raw = JSON.stringify({ id, type, created, data: { object } });
    return billing.webhook(
      Buffer.from(raw),
      stripe.webhooks.generateTestHeaderString({ payload: raw, secret: 'whsec_gold_fixture' }),
    );
  };
  await deliver('invoice.paid', 100, 'evt_invoice', {
    id: 'in_fixture',
    currency: 'eur',
    amount_paid: 1400,
    parent: { subscription_details: { subscription: 'sub_fixture' } },
    lines: {
      data: [
        {
          parent: { subscription_item_details: { subscription_item: 'si_fixture' } },
          period: { end: Math.floor(Date.now() / 1000) + 86400 },
        },
      ],
    },
  });
  assert.equal((await new State(db, stateCache).bootstrap(a)).data.gold, true);
  assert.equal((await row('SELECT credits FROM users WHERE id=$1', [a])).credits, 12);
  status = 'canceled';
  await deliver('customer.subscription.deleted', 200, 'evt_cancel', { id: 'sub_fixture' });
  status = 'active';
  await deliver('customer.subscription.updated', 150, 'evt_delayed', { id: 'sub_fixture' });
  assert.equal((await new State(db, stateCache).bootstrap(a)).data.gold, false);
});
test('ready checks membership before media and maps media failures to not-ready', async () => {
  await db.query(
    "UPDATE calls SET state='connecting',started_at=NULL,expires_at=NULL WHERE id=$1",
    [call],
  );
  let probes = 0;
  const service = new Calls(
    db,
    {
      ready: async () => {
        probes++;
        throw Object.assign(new Error('participant not found'), { status: 404 });
      },
    },
    events,
  );
  await assert.rejects(service.ready(call, c), { name: 'ForbiddenException' });
  assert.equal(probes, 0);
  await assert.rejects(service.ready(call, a), { name: 'ConflictException' });
  assert.equal((await row('SELECT ready_a FROM calls WHERE id=$1', [call])).ready_a, false);
});
test('a call that never connected is reported as not connected and cannot be rated', async () => {
  await db.query(
    "UPDATE calls SET state='ended',started_at=NULL,expires_at=NULL,ended_at=now() WHERE id=$1",
    [call],
  );
  await db.query('UPDATE users SET active_call_id=NULL');
  const state = await new State(db, stateCache).bootstrap(a);
  assert.equal(state.lastCall.connected, false);
  assert.equal(state.lastCall.duration, 0);
  const social = new Social(db, events, {}, {}, {});
  await assert.rejects(social.rate(a, call, 5), /Tamamlanan görüşmeyi/);
});
test('account deletion anonymizes profile and cancels pending invites and matching', async () => {
  await db.query(
    "UPDATE users SET active_call_id=NULL,seeking=true,password_hash=$2,mfa_secret='sealed',mfa_enabled=true WHERE id=$1",
    [a, await hashPassword('correct horse battery')],
  );
  await db.query("INSERT INTO mfa_recovery_codes(user_id,code_hash) VALUES($1,'h')", [a]);
  await db.query('INSERT INTO avatars(user_id,version,image) VALUES($1,$2,$3)', [
    a,
    randomUUID(),
    Buffer.from('x'),
  ]);
  await db.query(
    "INSERT INTO call_invites(id,from_id,to_id,expires_at) VALUES($1,$2,$3,now()+interval '30 seconds')",
    [randomUUID(), b, a],
  );
  const social = new Social(db, events, {}, { cancelAll: async () => {} }, {});
  await social.heart(a, call, 'mine');
  await social.heart(b, call, 'theirs');
  await assert.rejects(social.deleteAccount(a, 'wrong password!'), /Parola hatalı/);
  await social.deleteAccount(a, 'correct horse battery');
  assert.equal(await row('SELECT 1 FROM hearts'), undefined);
  assert.equal(await row('SELECT 1 FROM avatars'), undefined);
  const deleted = await row('SELECT * FROM users WHERE id=$1', [a]);
  assert.equal(deleted.status, 'deleted');
  assert.equal(deleted.seeking, false);
  assert.equal(deleted.password_hash, null);
  assert.equal(deleted.profile.name, 'Silinmiş hesap');
  assert.equal(deleted.email.endsWith('@deleted.invalid'), true);
  assert.equal(deleted.mfa_secret, null);
  assert.equal(deleted.mfa_enabled, false);
  assert.equal(
    (await row('SELECT COUNT(*)::int AS n FROM mfa_recovery_codes WHERE user_id=$1', [a])).n,
    0,
  );
  assert.equal(
    (await row("SELECT COUNT(*)::int AS n FROM call_invites WHERE status='pending'")).n,
    0,
  );
});
test('blocking during a call ends it and cancels pending direct call invites', async () => {
  await db.query(
    "INSERT INTO call_invites(id,from_id,to_id,expires_at) VALUES($1,$2,$3,now()+interval '30 seconds')",
    [randomUUID(), b, a],
  );
  const calls = new Calls(db, { close: async () => {} }, events);
  const social = new Social(db, events, calls, {}, {});
  await social.report(a, call, { reason: 'Diğer', detail: '', block: true });
  assert.equal((await row('SELECT state FROM calls WHERE id=$1', [call])).state, 'ended');
  assert.equal(
    (await row("SELECT COUNT(*)::int AS n FROM call_invites WHERE status='pending'")).n,
    0,
  );
  assert.equal((await row('SELECT COUNT(*)::int AS n FROM blocks')).n, 1);
});
test('unknown and wrong-password logins fail the same way', async () => {
  const service = new AuthService(db);
  await db.query('UPDATE users SET password_hash=$2 WHERE id=$1', [
    a,
    await hashPassword('correct horse battery'),
  ]);
  await assert.rejects(service.login('missing@test.invalid', 'whatever123'), {
    name: 'UnauthorizedException',
  });
  await assert.rejects(service.login(a + '@test.invalid', 'wrong password!'), {
    name: 'UnauthorizedException',
  });
  assert.ok(await service.login(a + '@test.invalid', 'correct horse battery'));
});
test('retention deletes expired operational data but keeps financial and reported calls', async () => {
  const { Retention } = await import('../dist/retention.js');
  const old = randomUUID(),
    paid = randomUUID(),
    reported = randomUUID(),
    fresh = randomUUID();
  for (const [id, days] of [
    [old, 400],
    [paid, 400],
    [reported, 400],
    [fresh, 5],
  ])
    await db.query(
      `INSERT INTO calls(id,member_a,member_b,state,started_at,ended_at,created_at)
       VALUES($1,$2,$3,'ended',now()-make_interval(days=>$4),now()-make_interval(days=>$4),now()-make_interval(days=>$4))`,
      [id, a, c, days],
    );
  await db.query('INSERT INTO ratings(call_id,user_id,target_id,rating) VALUES($1,$2,$3,5)', [
    old,
    a,
    c,
  ]);
  await db.query(
    "INSERT INTO wallet_ledger(id,user_id,delta,balance,kind,reference,call_id) VALUES($1,$2,-1,1,'extension','ext:x',$3)",
    [randomUUID(), a, paid],
  );
  await db.query(
    "INSERT INTO reports(id,reporter_id,target_id,call_id,reason,status) VALUES($1,$2,$3,$4,'Diğer','open')",
    [randomUUID(), a, c, reported],
  );
  await db.query(
    "INSERT INTO provider_events(id,provider,created_at) VALUES('evt_old','stripe',now()-interval '200 days'),('evt_new','stripe',now())",
  );
  await db.query(
    "INSERT INTO audit_log(id,action,created_at) VALUES($1,'old',now()-interval '800 days'),($2,'new',now())",
    [randomUUID(), randomUUID()],
  );
  const removed = await new Retention(db).run();
  assert.equal(removed.calls, 1);
  const ids = (await db.query('SELECT id FROM calls')).rows.map((r) => r.id);
  assert.equal(ids.includes(old), false);
  for (const kept of [paid, reported, fresh, call]) assert.equal(ids.includes(kept), true);
  assert.equal((await row('SELECT COUNT(*)::int AS n FROM ratings')).n, 0);
  assert.equal((await row('SELECT COUNT(*)::int AS n FROM wallet_ledger')).n, 1);
  assert.deepEqual(
    (await db.query("SELECT id FROM provider_events WHERE id IN ('evt_old','evt_new')")).rows.map(
      (r) => r.id,
    ),
    ['evt_new'],
  );
  assert.equal((await row("SELECT COUNT(*)::int AS n FROM audit_log WHERE action='old'")).n, 0);
});
test('data export contains own records without peer identities or secrets', async () => {
  const { Account } = await import('../dist/account.js');
  await db.query("UPDATE users SET password_hash='secret-hash',mfa_secret='sealed' WHERE id=$1", [
    a,
  ]);
  await db.query("UPDATE calls SET state='ended',ended_at=now() WHERE id=$1", [call]);
  await db.query('INSERT INTO friendships(user_a,user_b) VALUES($1,$2)', [
    a < c ? a : c,
    a < c ? c : a,
  ]);
  const data = await new Account(db).exportData(a);
  assert.equal(data.account.email, a + '@test.invalid');
  assert.equal(data.calls.length, 1);
  assert.deepEqual(
    data.friends.map((f) => f.name),
    ['Ece'],
  );
  const text = JSON.stringify(data);
  for (const hidden of ['secret-hash', 'sealed', b + '@test.invalid', b])
    assert.equal(text.includes(hidden), false);
});
test('checkout records withdrawal consent and queues one order confirmation', async () => {
  const billing = new Billing(db, events);
  await db.query('UPDATE users SET active_call_id=NULL');
  const key = randomUUID();
  await billing.checkout(a, 'small', key, true);
  await billing.checkout(a, 'small', key, true);
  const order = await row('SELECT * FROM orders WHERE user_id=$1', [a]);
  assert.ok(order.withdrawal_consent_at);
  assert.equal(order.withdrawal_consent_version, LEGAL_VERSION);
  const mails = (
    await db.query('SELECT body FROM mail_outbox WHERE reference=$1', [
      'order-confirmation:' + order.id,
    ])
  ).rows;
  assert.equal(mails.length, 1);
  assert.match(mails[0].body, /cayma hakkının sona ereceğini/);
});
test('TOTP login requires a fresh code and rejects replays', async () => {
  const { totp, currentStep, verifyTotp } = await import('../dist/totp.js');
  assert.equal(totp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1), '287082');
  const redis = memoryRedis();
  const service = new AuthService(db, redis);
  await db.query('UPDATE users SET password_hash=$2 WHERE id=$1', [
    a,
    await hashPassword('correct horse battery'),
  ]);
  const { secret } = await service.setupMfa(a);
  await assert.rejects(service.enableMfa(a, '000000'), /hatalı/);
  await service.enableMfa(a, totp(secret, currentStep()));
  const first = await service.login(a + '@test.invalid', 'correct horse battery');
  assert.equal(first.token, undefined);
  assert.ok(first.challenge);
  await assert.rejects(service.loginMfa(first.challenge, totp(secret, currentStep())), /hatalı/);
  const next = totp(secret, currentStep() + 1);
  const token = await service.loginMfa(first.challenge, next);
  assert.ok(await service.session(token));
  await assert.rejects(service.loginMfa(first.challenge, next), /süresi doldu/);
  assert.equal(verifyTotp(secret, next, currentStep() + 1), null);
  const stored = await row('SELECT mfa_secret FROM users WHERE id=$1', [a]);
  assert.equal(stored.mfa_secret.includes(secret), false);
});
test('recovery codes sign in once, are hashed, and are replaced on regeneration', async () => {
  const { totp, currentStep } = await import('../dist/totp.js');
  const redis = memoryRedis();
  const service = new AuthService(db, redis);
  const password = 'correct horse battery';
  await db.query('UPDATE users SET password_hash=$2 WHERE id=$1', [
    a,
    await hashPassword(password),
  ]);
  const { secret } = await service.setupMfa(a);
  const step = currentStep();
  const { recoveryCodes } = await service.enableMfa(a, totp(secret, step - 1));
  assert.equal(recoveryCodes.length, 10);
  assert.equal(new Set(recoveryCodes).size, 10);
  const stored = (await db.query('SELECT code_hash FROM mfa_recovery_codes WHERE user_id=$1', [a]))
    .rows;
  assert.equal(stored.length, 10);
  assert.equal(JSON.stringify(stored).includes(recoveryCodes[0].replace('-', '')), false);

  const login = async () => (await service.login(a + '@test.invalid', password)).challenge;
  const first = await login();
  const token = await service.loginMfa(first, recoveryCodes[0].toLowerCase().replace('-', ' '));
  assert.ok(await service.session(token));
  await assert.rejects(service.loginMfa(await login(), recoveryCodes[0]), /hatalı/);
  assert.ok(
    await row("SELECT 1 FROM mail_outbox WHERE recipient=$1 AND subject LIKE '%kurtarma kodu%'", [
      a + '@test.invalid',
    ]),
  );
  const state = await new State(db, stateCache).bootstrap(a);
  assert.equal(state.data.mfaRecoveryRemaining, 9);

  await assert.rejects(
    service.regenerateRecoveryCodes(a, password, recoveryCodes[1]),
    /güncel kodu/,
  );
  const renewed = await service.regenerateRecoveryCodes(a, password, totp(secret, step));
  await assert.rejects(service.loginMfa(await login(), recoveryCodes[2]), /hatalı/);
  assert.ok(await service.loginMfa(await login(), renewed.recoveryCodes[0]));

  await service.disableMfa(a, password, renewed.recoveryCodes[1]);
  assert.equal((await row('SELECT mfa_enabled FROM users WHERE id=$1', [a])).mfa_enabled, false);
  assert.equal(
    (await row('SELECT COUNT(*)::int AS n FROM mfa_recovery_codes WHERE user_id=$1', [a])).n,
    0,
  );
});
test('email change is confirmed from the new address and stays unique', async () => {
  const service = new AuthService(db);
  await db.query('UPDATE users SET password_hash=$2 WHERE id=$1', [
    a,
    await hashPassword('correct horse battery'),
  ]);
  await assert.rejects(
    service.requestEmailChange(a, b + '@test.invalid', 'correct horse battery'),
    /kullanılamıyor/,
  );
  await assert.rejects(service.requestEmailChange(a, 'yeni@test.invalid', 'wrong'), /Parola/);
  await service.requestEmailChange(a, 'Yeni@test.invalid', 'correct horse battery');
  const mail = await row("SELECT body FROM mail_outbox WHERE recipient='yeni@test.invalid'");
  assert.ok(await row('SELECT 1 FROM mail_outbox WHERE recipient=$1', [a + '@test.invalid']));
  const token = new URL(mail.body.split(' ').at(-1)).searchParams.get('token');
  assert.equal(new URL(mail.body.split(' ').at(-1)).searchParams.get('auth'), 'email');
  await service.consume(token, 'email');
  assert.equal((await row('SELECT email FROM users WHERE id=$1', [a])).email, 'yeni@test.invalid');
  await assert.rejects(service.consume(token, 'email'));
});
test('a cancelled search cannot be re-queued by a late join request', async () => {
  const { Matching } = await import('../dist/matching.js');
  await db.query('UPDATE users SET active_call_id=NULL');
  const redis = memoryRedis();
  const matching = new Matching(db, redis, events, {}, {});
  const searchId = randomUUID();
  await matching.leave(a, searchId);
  assert.deepEqual(await matching.join(a, searchId), { cancelled: true });
  assert.equal((await row('SELECT seeking FROM users WHERE id=$1', [a])).seeking, false);
  assert.equal(redis.values.has('match:queue:' + a), false);
  assert.deepEqual(await matching.join(a, randomUUID()), { queued: true });
  assert.equal((await row('SELECT seeking FROM users WHERE id=$1', [a])).seeking, true);
});
test('random matching prefers new people and returns to earlier partners only when alone', async () => {
  const { Matching } = await import('../dist/matching.js');
  const free = () => db.query('UPDATE users SET active_call_id=NULL,seeking=false');
  const met = (peer, ago) =>
    db.query(
      `INSERT INTO calls(id,member_a,member_b,state,created_at,ended_at)
       VALUES($1,$2,$3,'ended',now()-$4::interval,now())`,
      [randomUUID(), a, peer, ago],
    );
  const pair = async (...waiting) => {
    await free();
    const redis = memoryRedis();
    const matching = new Matching(db, redis, events, {}, { create: async () => {} });
    for (const id of waiting) {
      await db.query('UPDATE users SET seeking=true WHERE id=$1', [id]);
      await redis.client.zadd('match:queue', Date.now(), id);
    }
    const { callId } = await matching.join(a);
    const made = await row('SELECT member_b FROM calls WHERE id=$1', [callId]);
    await free();
    await db.query('DELETE FROM calls WHERE id=$1', [callId]);
    return made.member_b;
  };
  await free();
  await db.query("UPDATE calls SET created_at=now()-interval '30 days'");
  await met(b, '1 hour');
  for (let i = 0; i < 8; i++) assert.equal(await pair(b, c), c);
  assert.equal(await pair(b), b, 'nobody else is waiting');
  await met(c, '1 minute');
  for (let i = 0; i < 8; i++) assert.equal(await pair(b, c), b, 'the longest ago comes first');
  await free();
});
test('topics saved before the feature was removed no longer affect matching or reach the client', async () => {
  const { Matching } = await import('../dist/matching.js');
  await db.query('UPDATE users SET active_call_id=NULL WHERE id=ANY($1::uuid[])', [[a, b, c]]);
  await db.query(`UPDATE users SET matching=matching||$2::jsonb WHERE id=$1`, [
    a,
    JSON.stringify({ topic: 'Müzik' }),
  ]);
  await db.query(`UPDATE users SET matching=matching||$2::jsonb WHERE id=$1`, [
    b,
    JSON.stringify({ topic: 'Spor' }),
  ]);
  const matching = new Matching(db, memoryRedis(), events, {}, { create: async () => {} });
  assert.deepEqual(await matching.join(a), { queued: true });
  const { callId } = await matching.join(b);
  const created = await row('SELECT member_a,member_b,topic FROM calls WHERE id=$1', [callId]);
  assert.deepEqual([created.member_a, created.member_b].sort(), [a, b].sort());
  assert.equal(created.topic, null);
  const view = await new State(db, stateCache).bootstrap(a);
  assert.equal('topic' in view.data.matching, false);
  assert.equal('topic' in view.call, false);
});
test('referral reward needs a real call with someone else, pays both once and honors the cap', async () => {
  const service = new Referrals(db, events);
  await db.query('UPDATE users SET adult_confirmed_at=now()');
  const { code } = await service.summary(a);
  assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/);
  assert.equal((await service.summary(a)).code, code);
  await recordReferral(db, a, code);
  await recordReferral(db, b, 'AAAAAAAA');
  assert.equal((await row('SELECT COUNT(*)::int AS n FROM referrals')).n, 0);
  await recordReferral(db, b, code);
  const ended = async (x, y, seconds) =>
    db.query(
      `INSERT INTO calls(id,member_a,member_b,state,started_at,ended_at)
       VALUES($1,$2,$3,'ended',now()-make_interval(secs=>$4),now())`,
      [randomUUID(), x, y, seconds],
    );
  await db.query(
    "UPDATE calls SET state='ended',started_at=now()-interval '5 minutes',ended_at=now()",
  );
  assert.equal(await service.decide(b), false, 'a call with the referrer does not count');
  await ended(b, c, 30);
  assert.equal(await service.decide(b), false, 'a very short call does not count');
  await ended(b, c, 90);
  await db.query(
    "INSERT INTO reports(id,reporter_id,target_id,call_id,reason) SELECT $1,$2,$3,id,'Taciz' FROM calls LIMIT 1",
    [randomUUID(), c, b],
  );
  assert.equal(await service.decide(b), false, 'an open report holds the reward');
  await db.query("UPDATE reports SET status='resolved'");
  const before = await row('SELECT credits FROM users WHERE id=$1', [a]);
  assert.equal(await service.decide(b), true);
  assert.equal(await service.decide(b), false);
  assert.equal(
    (await row('SELECT credits FROM users WHERE id=$1', [a])).credits,
    before.credits + 3,
  );
  assert.equal((await row('SELECT credits FROM users WHERE id=$1', [b])).credits, 5);
  assert.equal(
    (await row("SELECT COUNT(*)::int AS n FROM wallet_ledger WHERE kind='referral'")).n,
    2,
  );
  assert.equal((await service.summary(a)).rewarded, 1);
  for (let i = 0; i < 2; i++) {
    const invitee = randomUUID();
    await db.query(
      "INSERT INTO users(id,email,email_verified,adult_confirmed_at,profile) VALUES($1,$2,true,now(),'{}')",
      [invitee, invitee + '@test.invalid'],
    );
    await recordReferral(db, invitee, code);
    await ended(invitee, c, 120);
    await service.sweep();
  }
  assert.equal((await service.summary(a)).rewarded, 2);
  assert.equal((await service.summary(a)).pending, 1, 'monthly cap keeps the third one waiting');
});
test('post-call safety answer is member-only, private and can only escalate', async () => {
  const service = new Social(db, events, {}, {}, {});
  await assert.rejects(service.safety(a, call, true), /tamamlanan görüşmeler/);
  await db.query("UPDATE calls SET state='ended',ended_at=now() WHERE id=$1", [call]);
  await assert.rejects(service.safety(c, call, true));
  await service.safety(a, call, false);
  await service.safety(a, call, true);
  await service.safety(a, call, false);
  const saved = await row('SELECT target_id,uncomfortable FROM call_safety WHERE user_id=$1', [a]);
  assert.deepEqual(saved, { target_id: b, uncomfortable: true });
  const mine = await new State(db, stateCache).bootstrap(a);
  const theirs = await new State(db, stateCache).bootstrap(b);
  assert.equal(mine.data.history[0].safety, true);
  assert.equal(theirs.data.history[0].safety, null);
});
test('risk signal needs several distinct people and never acts on its own', async () => {
  const zero = { reporters: 0, openReports: 0, minorReports: 0, uncomfortable: 0, blockers: 0 };
  assert.equal(riskSignal({ ...zero, reporters: 1, openReports: 5 }).flagged, false);
  assert.deepEqual(riskSignal({ ...zero, reporters: 2 }).reasons, ['reports']);
  assert.deepEqual(riskSignal({ ...zero, minorReports: 1 }).reasons, ['minor_report']);
  const risk = new Risk(db);
  assert.deepEqual(await risk.list(), []);
  for (const reporter of [a, c])
    await db.query(
      "INSERT INTO reports(id,reporter_id,target_id,call_id,reason) VALUES($1,$2,$3,$4,'Taciz')",
      [randomUUID(), reporter, b, call],
    );
  await db.query(
    "INSERT INTO reports(id,reporter_id,target_id,call_id,reason) VALUES($1,$2,$3,$4,'Taciz')",
    [randomUUID(), a, b, call],
  );
  const [flagged, ...rest] = await risk.list();
  assert.equal(rest.length, 0);
  assert.equal(flagged.id, b);
  assert.equal(flagged.reporters, 2);
  assert.equal(flagged.openReports, 3);
  assert.equal((await row('SELECT status FROM users WHERE id=$1', [b])).status, 'active');
  await db.query("UPDATE users SET status='suspended' WHERE id=$1", [b]);
  assert.deepEqual(await risk.list(), []);
});
test('daily metrics store only totals and recomputing a day does not double count', async () => {
  await pg.exec('TRUNCATE daily_metrics');
  const metrics = new Metrics(db);
  await metrics.refreshRecent();
  await metrics.refreshRecent();
  const { days } = await metrics.summary(7);
  const today = days.find((d) => d.day === new Date().toISOString().slice(0, 10));
  assert.equal(today.signups, 3);
  assert.equal(today.calls, 1);
  assert.equal(today.connectedCalls, 1);
  assert.equal(today.activeCallers, 2);
  const columns = (
    await db.query(
      "SELECT column_name FROM information_schema.columns WHERE table_name='daily_metrics'",
    )
  ).rows.map((r) => r.column_name);
  assert.deepEqual(columns.sort(), ['day', 'metric', 'updated_at', 'value']);
});
test('every Turkish API error message has German and English translations', async () => {
  const { messages } = await import('../dist/messages.js');
  const { readdir } = await import('node:fs/promises');
  const dir = new URL('../src/', import.meta.url);
  const missing = [];
  for (const file of await readdir(dir)) {
    if (!file.endsWith('.ts') || ['messages.ts', 'legal.ts'].includes(file)) continue;
    const src = await readFile(new URL(file, dir), 'utf8');
    for (const m of src.matchAll(
      /(?:Exception|message:|const [A-Z_]+ =)\s*\(?\s*'([^']*[çğıöşüÇĞİÖŞÜ][^']*)'/g,
    ))
      if (!(m[1] in messages.de) || !(m[1] in messages.en)) missing.push(file + ': ' + m[1]);
  }
  assert.deepEqual(missing, []);
});
async function swipeSetup() {
  const { Swipe } = await import('../dist/swipe.js');
  await db.query('UPDATE users SET active_call_id=NULL');
  const redis = memoryRedis();
  const pushed = [];
  const push = {
    directCall: async (...args) => pushed.push(args),
    missedCall: async (...args) => pushed.push(args),
  };
  const calls = new DirectCalls(db, redis, events, {}, { create: async () => {} }, push);
  const swipe = new Swipe(db, redis, calls);
  const names = async (id) => (await swipe.deck(id)).people.map((p) => p.name).sort();
  return { redis, pushed, calls, swipe, names };
}
test('swipe shows only ready, free, compatible and unblocked people', async () => {
  const { redis, swipe, names } = await swipeSetup();
  assert.deepEqual(await names(a), []);
  // Opening the screen is what makes Ada ready; Ece is only signed in.
  assert.deepEqual(await names(b), ['Ada']);
  assert.deepEqual(await names(a), ['Mert']);
  await redis.client.zadd('match:queue', Date.now(), c);
  assert.deepEqual(await names(a), ['Ece', 'Mert']);
  const card = (await swipe.deck(a)).people[0];
  assert.equal('email' in card || 'gender' in card, false);
  await redis.client.zadd('swipe:ready', Date.now() - 60000, b);
  assert.deepEqual(await names(a), ['Ece']);
  await names(b);
  await db.query('INSERT INTO blocks(user_id,target_id) VALUES($1,$2)', [b, a]);
  assert.deepEqual(await names(a), ['Ece']);
  await db.query('UPDATE users SET active_call_id=$1 WHERE id=$2', [call, c]);
  assert.deepEqual(await names(a), []);
  await db.query('UPDATE users SET active_call_id=NULL');
  await db.query(`UPDATE users SET matching=matching||'{"country":"Almanya"}' WHERE id=$1`, [c]);
  assert.deepEqual(await names(a), []);
  await swipe.leave(a);
  assert.equal(await redis.client.zscore('swipe:ready', a), null);
});
test('a right swipe rings a stranger, who decides whether the call starts', async () => {
  const { calls, swipe, names, pushed } = await swipeSetup();
  await assert.rejects(swipe.call(a, b), /artık hazır değil/);
  await names(b);
  await assert.rejects(calls.invite(a, b), /Yalnız arkadaş/);
  const invite = await swipe.call(a, b);
  assert.deepEqual(await names(c), [], 'people who are ringing are not offered to others');
  await assert.rejects(calls.accept(a, invite.id));
  const { callId } = await calls.accept(b, invite.id);
  assert.equal((await row('SELECT state FROM calls WHERE id=$1', [callId])).state, 'connecting');
  assert.deepEqual(pushed, [], 'strangers never cause a push notification');
});
test('a declined swipe is not offered or rung again, and a block stops acceptance', async () => {
  const { calls, swipe, names, pushed } = await swipeSetup();
  await names(b);
  await names(a);
  const first = await swipe.call(a, b);
  await calls.decline(b, first.id);
  assert.deepEqual(await names(a), []);
  await assert.rejects(swipe.call(a, b), /artık hazır değil/);
  await db.query("UPDATE call_invites SET created_at=now()-interval '25 hours'");
  assert.deepEqual(await names(a), ['Mert']);
  const second = await swipe.call(a, b);
  await db.query('INSERT INTO blocks(user_id,target_id) VALUES($1,$2)', [a, b]);
  await assert.rejects(calls.accept(b, second.id), /başlatılamıyor/);
  await calls.decline(a, second.id);
  assert.deepEqual(pushed, []);
});
test('a card photo needs the owner’s permission and readiness, and never crosses a block', async () => {
  const { Avatars } = await import('../dist/avatars.js');
  const { swipe, names } = await swipeSetup();
  const avatars = new Avatars(db, events);
  const jpeg = Buffer.concat([
    Buffer.from([0xff, 0xd8, 0xff]),
    Buffer.alloc(200, 1),
    Buffer.from([0xff, 0xd9]),
  ]);
  // A photo stored before the feature keeps its original, narrower audience.
  await db.query('INSERT INTO avatars(user_id,version,image) VALUES($1,$2,$3)', [
    b,
    randomUUID(),
    jpeg,
  ]);
  await names(b);
  const card = async () => (await swipe.deck(a)).people[0];
  assert.equal((await card()).photo, null);
  const { version } = await avatars.set(b, jpeg.toString('base64'));
  assert.equal((await card()).photo, version);
  assert.equal((await card()).avatar, null);
  assert.deepEqual(await swipe.photo(a, version), jpeg);
  await assert.rejects(avatars.view(a, version), /bulunamadı/);
  await swipe.leave(b);
  await assert.rejects(swipe.photo(a, version), /bulunamadı/);
  await names(b);
  await avatars.showInSwipe(b, false);
  assert.equal((await card()).photo, null);
  await assert.rejects(swipe.photo(a, version), /bulunamadı/);
  await avatars.showInSwipe(b, true);
  await db.query('INSERT INTO blocks(user_id,target_id) VALUES($1,$2)', [b, a]);
  await assert.rejects(swipe.photo(a, version), /bulunamadı/);
});
test('a card can be reported without a call, but only by someone who was shown it', async () => {
  const { redis, swipe, names } = await swipeSetup();
  const social = new Social(db, events, { end: async () => {} }, {}, {});
  await assert.rejects(swipe.assertSeen(a, b), /bildirilemiyor/);
  await names(b);
  assert.deepEqual(await names(a), ['Mert']);
  await assert.rejects(swipe.assertSeen(a, c), /bildirilemiyor/);
  await assert.rejects(swipe.assertSeen(c, b), /bildirilemiyor/);
  await swipe.leave(b);
  await swipe.assertSeen(a, b);
  await social.reportPerson(a, b, { reason: 'Uygunsuz içerik', detail: 'foto', block: false });
  const report = await row('SELECT * FROM reports');
  assert.deepEqual(
    [report.reporter_id, report.target_id, report.call_id, report.reason],
    [a, b, null, 'Uygunsuz içerik'],
  );
  assert.equal((await row('SELECT COUNT(*)::int AS n FROM blocks')).n, 0);
  await names(b);
  const invite = await swipe.call(b, a);
  await social.reportPerson(a, b, { reason: 'Diğer', detail: '', block: true });
  const { status } = await row('SELECT status FROM call_invites WHERE id=$1', [invite.id]);
  assert.equal(status, 'cancelled', 'blocking also stops a ring in progress');
  assert.deepEqual([await names(a), await names(b)], [[], []]);
  await redis.client.zadd('swipe:seen:' + a, Date.now() - 3700000, b);
  await assert.rejects(swipe.assertSeen(a, b), /bildirilemiyor/);
});
test('random matching does not take away someone whose phone is ringing', async () => {
  const { Matching } = await import('../dist/matching.js');
  const { redis, calls, swipe } = await swipeSetup();
  const matching = new Matching(db, redis, events, {}, { create: async () => {} });
  await matching.join(b);
  const invite = await swipe.call(a, b);
  assert.deepEqual(await matching.join(c), { queued: true });
  await calls.decline(b, invite.id);
  assert.ok((await matching.tryMatch(c)).callId);
});
test('friends show online and busy presence', async () => {
  await db.query('INSERT INTO friendships(user_a,user_b) VALUES($1,$2)', [
    a < b ? a : b,
    a < b ? b : a,
  ]);
  await db.query('INSERT INTO friendships(user_a,user_b) VALUES($1,$2)', [
    a < c ? a : c,
    a < c ? c : a,
  ]);
  const cache = { ...stateCache, online: async (ids) => new Set(ids.filter((id) => id === c)) };
  const state = await new State(db, cache).bootstrap(a);
  const presence = Object.fromEntries(state.data.friends.map((f) => [f.name, f.presence]));
  assert.deepEqual(presence, { Mert: 'busy', Ece: 'online' });
});
