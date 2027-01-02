import { Injectable, ForbiddenException } from '@nestjs/common';
import { randomUUID, randomInt } from 'node:crypto';
import { Db, goldSQL } from './db.js';
import { Cache, Events } from './redis.js';
import { Calls } from './calls.js';
import { Media } from './media.js';
import { shownAge } from './age.js';
const RADIANS = Math.PI / 180;
/** Kilometres between two shared (rounded) locations, or null when either one is missing. */
export function kilometres(a: any, b: any) {
  if (a.lat == null || b.lat == null) return null;
  const [lat1, lat2] = [a.lat * RADIANS, b.lat * RADIANS];
  const h =
    Math.sin((lat2 - lat1) / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(((b.lon - a.lon) * RADIANS) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** Both limits apply; with a limit on either side, someone without a location cannot match. */
function near(a: any, b: any) {
  const limits = [a.matching.distance, b.matching.distance].filter(Boolean);
  if (!limits.length) return true;
  const km = kilometres(a, b);
  return km !== null && km <= Math.min(...limits);
}
/** With an age range, someone who has not added their age cannot match. */
function inAgeRange({ ageMin, ageMax }: any, other: any) {
  if (!ageMin && !ageMax) return true;
  const age = shownAge(other.birth_year);
  return age !== null && age >= (ageMin ?? 0) && age <= (ageMax ?? Infinity);
}
export function compatible(a: any, b: any) {
  const x = a.matching,
    y = b.matching,
    xGender = a.gold ? x.gender || 'Karışık' : 'Karışık',
    yGender = b.gold ? y.gender || 'Karışık' : 'Karışık';
  // The other side counts as a speaker through their own language or the one they ask for.
  const speaks = (wanted: string, other: any) =>
    wanted === 'Tümü' || wanted === other.matching.language || wanted === other.profile.language;
  return (
    speaks(x.language, b) &&
    speaks(y.language, a) &&
    (x.country === 'Tümü' || x.country === b.profile.country) &&
    (y.country === 'Tümü' || y.country === a.profile.country) &&
    (xGender === 'Karışık' || xGender === b.profile.gender) &&
    (yGender === 'Karışık' || yGender === a.profile.gender) &&
    inAgeRange(x, b) &&
    inAgeRange(y, a) &&
    near(a, b)
  );
}
@Injectable()
export class Matching {
  constructor(
    private db: Db,
    private cache: Cache,
    private events: Events,
    private calls: Calls,
    private media: Media,
  ) {}
  private cancelledKey = (uid: string, searchId: string) =>
    'match:cancelled:' + uid + ':' + searchId;
  private async cancelled(uid: string, searchId?: string) {
    return !!searchId && !!(await this.cache.client.exists(this.cancelledKey(uid, searchId)));
  }
  async leave(uid: string, searchId?: string) {
    if (searchId) await this.cache.client.set(this.cancelledKey(uid, searchId), '1', 'EX', 60);
    await this.cache.client.zrem('match:queue', uid);
    const u = (
      await this.db.query('UPDATE users SET seeking=false WHERE id=$1 RETURNING active_call_id', [
        uid,
      ])
    ).rows[0];
    if (u?.active_call_id) {
      const c = (await this.db.query('SELECT state FROM calls WHERE id=$1', [u.active_call_id]))
        .rows[0];
      if (c?.state === 'connecting')
        await this.calls.end(u.active_call_id, uid, 'matching_cancelled');
    }
  }
  async join(uid: string, searchId?: string) {
    const u = (await this.db.query('SELECT * FROM users WHERE id=$1', [uid])).rows[0];
    if (u.status !== 'active' || !u.email_verified || u.billing_hold)
      throw new ForbiddenException('Hesabın eşleşmeye uygun değil.');
    if (u.active_call_id) return { callId: u.active_call_id };
    if (await this.cancelled(uid, searchId)) return { cancelled: true };
    await this.db.query('UPDATE users SET seeking=true WHERE id=$1 AND active_call_id IS NULL', [
      uid,
    ]);
    await this.cache.client.zadd('match:queue', Date.now(), uid);
    // A cancel that landed between the first check and queueing must still win.
    if (await this.cancelled(uid, searchId)) {
      await this.leave(uid);
      return { cancelled: true };
    }
    return this.tryMatch(uid);
  }
  async tryMatch(uid: string) {
    const key = randomUUID();
    if (!(await this.cache.client.set('match:lock', key, 'PX', 8000, 'NX')))
      return { queued: true };
    try {
      await this.cache.client.zremrangebyscore('match:queue', '-inf', String(Date.now() - 35000));
      const ids = (await this.cache.client.zrange('match:queue', 0, '99')).filter((x) => x !== uid);
      // New people first, in random order; then earlier partners, the longest ago first.
      const met = (
        await this.db.query(
          `SELECT peer FROM (
             SELECT CASE WHEN member_a=$1 THEN member_b ELSE member_a END AS peer,
                    MAX(created_at) AS last
             FROM calls
             WHERE (member_a=$1 OR member_b=$1) AND created_at>now()-interval '7 days'
             GROUP BY 1) recent
           WHERE peer=ANY($2::uuid[]) ORDER BY last`,
          [uid, ids],
        )
      ).rows.map((row) => row.peer);
      const fresh = ids.filter((x) => !met.includes(x));
      while (fresh.length || met.length) {
        const peer = fresh.length ? fresh.splice(randomInt(fresh.length), 1)[0] : met.shift();
        const id = await this.db.tx(async (db) => {
          const rows = (
            await db.query(
              `SELECT u.*,${goldSQL()} AS gold
               FROM users u
               WHERE u.id=ANY($1::uuid[])
               ORDER BY u.id
               FOR UPDATE OF u`,
              [[uid, peer]],
            )
          ).rows;
          const a = rows.find((u) => u.id === uid),
            b = rows.find((u) => u.id === peer);
          if (
            !a ||
            !b ||
            [a, b].some(
              (u) => u.status !== 'active' || u.billing_hold || u.active_call_id || !u.seeking,
            ) ||
            !compatible(a, b)
          )
            return null;
          if (
            (
              await db.query(
                'SELECT 1 FROM blocks WHERE (user_id=$1 AND target_id=$2) OR (user_id=$2 AND target_id=$1)',
                [uid, peer],
              )
            ).rowCount
          )
            return null;
          // Someone whose phone is ringing answers that call first.
          if (
            (
              await db.query(
                `SELECT 1 FROM call_invites WHERE status='pending' AND expires_at>now()
                   AND (from_id=ANY($1::uuid[]) OR to_id=ANY($1::uuid[]))`,
                [[uid, peer]],
              )
            ).rowCount
          )
            return null;
          const id = randomUUID();
          await db.query('INSERT INTO calls(id,member_a,member_b) VALUES($1,$2,$3)', [
            id,
            uid,
            peer,
          ]);
          await db.query(
            'UPDATE users SET active_call_id=$1,seeking=false WHERE id=ANY($2::uuid[])',
            [id, [uid, peer]],
          );
          return id;
        });
        if (id) {
          await this.cache.client.zrem('match:queue', uid, peer);
          try {
            await this.media.create(id);
          } catch {
            await this.calls.end(id, undefined, 'media_error');
            throw new Error('Ses odası oluşturulamadı.');
          }
          await this.events.publish([uid, peer]);
          return { callId: id };
        }
      }
      return { queued: true };
    } finally {
      await this.cache.client.eval(
        "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) else return 0 end",
        1,
        'match:lock',
        key,
      );
    }
  }
}
