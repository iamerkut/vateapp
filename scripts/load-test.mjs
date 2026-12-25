// Local load test for matching and credit extensions against the Docker stack with mock adapters.
// Usage: node scripts/load-test.mjs [users=100] [rounds=2] [base=http://localhost:8080]
// Accounts come from: docker compose exec api node dist/cli.js seed-load <users>
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

const USERS = Number(process.argv[2]) || 100;
const ROUNDS = Number(process.argv[3]) || 2;
const BASE = process.argv[4] || 'http://localhost:8080';
const PASSWORD = 'AnrufixLoad123!';
const MATCH_TIMEOUT = 60000;

const timings = {};
const errors = {};
const record = (name, ms) => (timings[name] ||= []).push(ms);
const fail = (name, detail) => {
  errors[name] = (errors[name] || 0) + 1;
  if (errors[name] <= 3) console.error('  ✖', name, detail);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (list, p) => {
  const s = [...list].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] ?? 0;
};

class Client {
  constructor(email) {
    this.email = email;
    this.cookie = '';
  }
  async req(name, path, method = 'GET', body) {
    const started = performance.now();
    const res = await fetch(BASE + '/api' + path, {
      method,
      headers: {
        origin: BASE,
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    record(name, performance.now() - started);
    const set = res.headers.getSetCookie?.() || [];
    const session = set.find((c) => c.startsWith('anrufix_session='));
    if (session) this.cookie = session.split(';')[0];
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) {
      const error = new Error(`${name} ${res.status} ${data?.message || ''}`);
      error.status = res.status;
      throw error;
    }
    return data;
  }
}

const shared = new Map();
const totals = { calls: 0, extensions: 0, duplicates: 0 };

async function virtualUser(i) {
  const c = new Client(`load-${i}@load.test`);
  await c.req('login', '/auth/login', 'POST', { email: c.email, password: PASSWORD });
  const start = await c.req('bootstrap', '/bootstrap');
  if (start.call) await c.req('end', '/calls/' + start.call.id + '/end', 'POST');
  await c.req('leave', '/matching', 'DELETE', {});
  const credits0 = (await c.req('bootstrap', '/bootstrap')).data.credits;
  let debited = 0;
  for (let round = 0; round < ROUNDS; round++) {
    const searchId = randomUUID();
    const began = Date.now();
    let state;
    while (Date.now() - began < MATCH_TIMEOUT) {
      await c.req('join', '/matching', 'POST', { searchId });
      state = await c.req('bootstrap', '/bootstrap');
      if (state.call) break;
      await sleep(1000 + Math.random() * 1000);
    }
    if (!state?.call) {
      fail('match-timeout', c.email);
      await c.req('leave', '/matching', 'DELETE', { searchId });
      continue;
    }
    record('time-to-match', Date.now() - began);
    const id = state.call.id;
    const me = state.userId;
    const entry = shared.get(id) || { done: new Set(), extensions: 0, before: 0 };
    shared.set(id, entry);
    await c.req('ready', '/calls/' + id + '/ready', 'POST');
    const connectBegan = Date.now();
    while (Date.now() - connectBegan < 20000) {
      state = await c.req('bootstrap', '/bootstrap');
      if (!state.call || state.call.status === 'active') break;
      await sleep(300);
    }
    if (state.call?.status !== 'active') {
      fail('connect-timeout', c.email);
      if (state.call) await c.req('end', '/calls/' + id + '/end', 'POST').catch(() => {});
      continue;
    }
    entry.before ||= state.call.expiresAt;
    entry.members ||= new Set();
    entry.members.add(me);
    // Same key sent twice at once must debit once; both members extend at the same time.
    const key = randomUUID();
    const results = await Promise.allSettled([
      c.req('extend', '/calls/' + id + '/extend', 'POST', { key }),
      c.req('extend', '/calls/' + id + '/extend', 'POST', { key }),
    ]);
    const ok = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    const fresh = ok.filter((r) => !r.duplicate).length;
    if (fresh !== 1) fail('idempotency', `${c.email} fresh=${fresh} ok=${ok.length}`);
    for (const r of results)
      if (r.status === 'rejected' && r.reason.status !== 409)
        fail('extend-error', r.reason.message);
    totals.duplicates += ok.length - fresh;
    debited += fresh;
    entry.extensions += fresh;
    totals.extensions += fresh;
    entry.done.add(me);
    const waitBegan = Date.now();
    while (entry.done.size < 2 && Date.now() - waitBegan < 15000) await sleep(100);
    const members = [...entry.members].sort();
    if (members[0] === me) {
      const after = await c.req('bootstrap', '/bootstrap');
      if (after.call) {
        const added = after.call.expiresAt - entry.before;
        if (Math.abs(added - entry.extensions * 60000) > 1000)
          fail('duration', `${id} added=${added} extensions=${entry.extensions}`);
      }
      await c.req('end', '/calls/' + id + '/end', 'POST');
      totals.calls++;
    } else {
      const endBegan = Date.now();
      while (Date.now() - endBegan < 20000) {
        if (!(await c.req('bootstrap', '/bootstrap')).call) break;
        await sleep(500);
      }
    }
  }
  const final = await c.req('bootstrap', '/bootstrap');
  if (final.data.credits !== credits0 - debited)
    fail('credits', `${c.email} before=${credits0} after=${final.data.credits} debited=${debited}`);
  if (final.data.credits < 0) fail('negative-credits', c.email);
}

console.log(`Load test: ${USERS} users × ${ROUNDS} rounds → ${BASE}`);
const began = Date.now();
const outcomes = await Promise.allSettled(
  Array.from({ length: USERS }, (_, i) => sleep(Math.random() * 2000).then(() => virtualUser(i))),
);
for (const o of outcomes) if (o.status === 'rejected') fail('virtual-user', o.reason.message);
const seconds = (Date.now() - began) / 1000;
const requests = Object.values(timings).reduce((n, list) => n + list.length, 0);
console.log(
  `\nDone in ${seconds.toFixed(1)} s · ${requests} requests · ${(requests / seconds).toFixed(0)} req/s`,
);
console.log(
  `Calls ended: ${totals.calls} · paid extensions: ${totals.extensions} · duplicate replies: ${totals.duplicates}`,
);
console.log('\nendpoint         count    p50 ms   p95 ms   p99 ms   max ms');
for (const [name, list] of Object.entries(timings))
  console.log(
    name.padEnd(16),
    String(list.length).padStart(6),
    ...[50, 95, 99, 100].map((p) => pct(list, p).toFixed(0).padStart(8)),
  );
console.log('\nErrors:', Object.keys(errors).length ? errors : 'none');
assert.deepEqual(errors, {}, 'Load test found errors');
