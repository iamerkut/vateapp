import { MINIMUM_AGE, UNDERAGE } from './age.js';
import { Injectable, ForbiddenException, BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Db, user, type SQL } from './db.js';
import { assertActive, Calls, memberCall } from './calls.js';
import { Events } from './redis.js';
import { Billing } from './billing.js';
import { checkPassword, NO_PASSWORD } from './auth.js';
import { Push } from './push.js';
/** A refused request cannot be repeated for this long; the other side may still ask. */
const REFUSAL_DAYS = 30;
@Injectable()
export class Social {
  constructor(
    private db: Db,
    private events: Events,
    private calls: Calls,
    private billing: Billing,
    private push: Push,
  ) {}
  async patch(uid: string, field: 'profile' | 'preferences' | 'matching', value: any) {
    if (field === 'matching' && value.gender && value.gender !== 'Karışık') {
      const account = await user(this.db, uid);
      if (!account?.gold)
        throw new ForbiddenException('Kadın veya Erkek filtresi yalnız Gold üyelerine özeldir.');
    }
    const ages = value.ageMin || value.ageMax;
    if (field === 'matching' && (value.distance || ages)) {
      // One statement, so a location or year removed at the same moment cannot leave a limit behind.
      const saved = await this.db.query(
        `UPDATE users SET matching=matching||$2::jsonb
         WHERE id=$1 AND (NOT $3 OR lat IS NOT NULL) AND (NOT $4 OR birth_year IS NOT NULL)`,
        [uid, JSON.stringify(value), !!value.distance, !!ages],
      );
      if (!saved.rowCount) {
        const account = await user(this.db, uid);
        throw new BadRequestException(
          value.distance && account?.lat == null
            ? 'Mesafe seçmek için önce konumunu paylaş.'
            : 'Yaş aralığı için önce doğum yılını seç.',
        );
      }
      return this.events.publish([uid]);
    }
    await this.db.query(`UPDATE users SET ${field}=${field}||$2::jsonb WHERE id=$1`, [
      uid,
      JSON.stringify(value),
    ]);
    await this.events.publish([uid]);
  }
  /** Keeps about one kilometre of precision; null stops sharing and lifts the distance limit. */
  async locate(uid: string, place: { lat: number; lon: number } | null) {
    if (place)
      await this.db.query(
        `UPDATE users SET lat=round($2::numeric,2),lon=round($3::numeric,2),located_at=now()
         WHERE id=$1`,
        [uid, place.lat, place.lon],
      );
    else
      await this.db.query(
        `UPDATE users SET lat=NULL,lon=NULL,located_at=NULL,matching=matching-'distance'
         WHERE id=$1`,
        [uid],
      );
    await this.events.publish([uid]);
  }
  /** Null removes the year and lifts the person's own age range. */
  async setBirthYear(uid: string, year: number | null) {
    if (year && new Date().getUTCFullYear() - year < MINIMUM_AGE)
      throw new ForbiddenException(UNDERAGE);
    await this.db.query(
      `UPDATE users SET birth_year=$2::int,
         matching=CASE WHEN $2::int IS NULL THEN matching-'ageMin'-'ageMax' ELSE matching END
       WHERE id=$1`,
      [uid, year],
    );
    await this.events.publish([uid]);
  }
  // null withdraws a heart; an empty introduction is a valid, intentional like.
  async heart(uid: string, id: string, intro: string | null) {
    const recipients = await this.db.tx(async (db) => {
      const call = await memberCall(db, id, uid, true);
      const target = call.member_a === uid ? call.member_b : call.member_a;
      const pair = [uid, target];
      const { rows } = await db.query(
        'SELECT status,email_verified FROM users WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',
        [pair],
      );
      if (intro !== null) {
        if (call.state !== 'ended') assertActive(call);
        if (
          !call.started_at ||
          call.end_reason === 'blocked' ||
          rows.length !== 2 ||
          rows.some((u) => u.status !== 'active' || !u.email_verified) ||
          (
            await db.query(
              `SELECT 1 FROM blocks WHERE (user_id=$1 AND target_id=$2) OR (user_id=$2 AND target_id=$1)
             UNION ALL SELECT 1 FROM call_safety WHERE user_id=$1 AND call_id=$3 AND uncomfortable`,
              [uid, target, id],
            )
          ).rowCount
        )
          throw new ForbiddenException('Kalp gönderilemiyor.');
      }
      const change =
        intro === null
          ? await db.query('DELETE FROM hearts WHERE from_id=$1 AND to_id=$2 AND call_id=$3', [
              uid,
              target,
              id,
            ])
          : await db.query(
              `INSERT INTO hearts(from_id,to_id,call_id,intro) VALUES($1,$2,$3,$4)
             ON CONFLICT(from_id,to_id) DO NOTHING`,
              [uid, target, id, intro],
            );
      if (!change.rowCount) return [];
      const other = await db.query('SELECT 1 FROM hearts WHERE from_id=$2 AND to_id=$1', pair);
      // A one-sided like must not trigger any event on the other user's devices.
      return other.rowCount ? pair : [uid];
    });
    if (recipients.length) await this.events.publish(recipients);
  }
  async request(uid: string, target: string) {
    if (uid === target) throw new BadRequestException('Kendine arkadaşlık isteği gönderemezsin.');
    const shouldNotify = await this.db.tx(async (db) => {
      await db.query('SELECT id FROM users WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE', [
        [uid, target],
      ]);
      if (
        !(
          await db.query(
            'SELECT 1 FROM calls WHERE (member_a=$1 AND member_b=$2) OR (member_a=$2 AND member_b=$1) LIMIT 1',
            [uid, target],
          )
        ).rowCount
      )
        throw new ForbiddenException('Önce görüşmelisiniz.');
      if (
        (
          await db.query(
            'SELECT 1 FROM blocks WHERE (user_id=$1 AND target_id=$2) OR (user_id=$2 AND target_id=$1)',
            [uid, target],
          )
        ).rowCount
      )
        throw new ForbiddenException('İstek gönderilemiyor.');
      const pair = [uid, target].sort();
      if (
        (await db.query('SELECT 1 FROM friendships WHERE user_a=$1 AND user_b=$2', pair)).rowCount
      )
        return false;
      const existing = (
        await db.query(
          `SELECT status,declined_at>now()-interval '${REFUSAL_DAYS} days' AS paused,
                  notified_at>now()-interval '24 hours' AS notified
           FROM friend_requests WHERE from_id=$1 AND to_id=$2`,
          [uid, target],
        )
      ).rows[0];
      if (existing?.status === 'pending') return false;
      if (existing?.paused) throw new ForbiddenException('Bu kişiye şu anda istek gönderilemiyor.');
      const notify = !existing?.notified;
      await db.query(
        `INSERT INTO friend_requests(id,from_id,to_id,notified_at) VALUES($1,$2,$3,now())
         ON CONFLICT(from_id,to_id) DO UPDATE SET status='pending',declined_at=NULL,
           notified_at=CASE WHEN $4 THEN now() ELSE friend_requests.notified_at END`,
        [randomUUID(), uid, target, notify],
      );
      return notify;
    });
    await this.events.publish([uid, target]);
    if (shouldNotify) {
      await this.events.publish([target], 'friend-request');
      await this.push.friendRequest(target);
    }
  }
  async accept(uid: string, id: string) {
    const ids = await this.db.tx(async (db) => {
      const r = (await db.query('SELECT * FROM friend_requests WHERE id=$1', [id])).rows[0];
      if (!r || r.to_id !== uid) throw new ForbiddenException('Bu isteği yanıtlayamazsın.');
      await db.query('SELECT id FROM users WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE', [
        [r.from_id, r.to_id],
      ]);
      if (
        !(await db.query("SELECT 1 FROM friend_requests WHERE id=$1 AND status='pending'", [id]))
          .rowCount
      )
        return [uid];
      if (
        (
          await db.query(
            'SELECT 1 FROM blocks WHERE (user_id=$1 AND target_id=$2) OR (user_id=$2 AND target_id=$1)',
            [r.from_id, uid],
          )
        ).rowCount
      )
        throw new ForbiddenException('Bu isteği kabul edemezsin.');
      await db.query(
        'INSERT INTO friendships(user_a,user_b) VALUES($1,$2) ON CONFLICT DO NOTHING',
        [r.from_id, uid].sort(),
      );
      await db.query(
        "UPDATE friend_requests SET status='accepted' WHERE (from_id=$1 AND to_id=$2) OR (from_id=$2 AND to_id=$1)",
        [r.from_id, uid],
      );
      return [r.from_id, uid];
    });
    await this.events.publish(ids);
  }
  async decline(uid: string, id: string) {
    const r = (
      await this.db.query(
        `UPDATE friend_requests SET status=CASE WHEN to_id=$2 THEN 'declined' ELSE 'cancelled' END,
           declined_at=CASE WHEN to_id=$2 THEN now() ELSE declined_at END
         WHERE id=$1 AND status='pending' AND (from_id=$2 OR to_id=$2) RETURNING *`,
        [id, uid],
      )
    ).rows[0];
    if (r) await this.events.publish([r.from_id, r.to_id]);
  }
  async remove(uid: string, target: string) {
    await this.db.tx(async (db) => {
      await db.query('DELETE FROM friendships WHERE user_a=$1 AND user_b=$2', [uid, target].sort());
      await db.query(
        `UPDATE call_invites SET status='cancelled',responded_at=now()
         WHERE status='pending'
           AND ((from_id=$1 AND to_id=$2) OR (from_id=$2 AND to_id=$1))`,
        [uid, target],
      );
    });
    await this.events.publish([uid, target]);
  }
  async unblock(uid: string, target: string) {
    await this.db.query('DELETE FROM blocks WHERE user_id=$1 AND target_id=$2', [uid, target]);
    await this.events.publish([uid]);
  }
  async report(uid: string, id: string, input: any) {
    await this.fileReport(uid, id, input, async (db) => {
      const c = await memberCall(db, id, uid, true);
      return c.member_a === uid ? c.member_b : c.member_a;
    });
  }
  /** No call exists yet; the caller must have verified that `uid` was really shown `target`. */
  async reportPerson(uid: string, target: string, input: any) {
    await this.fileReport(uid, null, input, async () => target);
  }
  private async fileReport(
    uid: string,
    callId: string | null,
    input: any,
    findTarget: (db: SQL) => Promise<string>,
  ) {
    const target = await this.db.tx(async (db) => {
      const target = await findTarget(db);
      await db.query('SELECT id FROM users WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE', [
        [uid, target],
      ]);
      await db.query(
        'INSERT INTO reports(id,reporter_id,target_id,call_id,reason,detail) VALUES($1,$2,$3,$4,$5,$6)',
        [randomUUID(), uid, target, callId, input.reason, input.detail || ''],
      );
      if (input.block) {
        await db.query(
          'DELETE FROM hearts WHERE (from_id=$1 AND to_id=$2) OR (from_id=$2 AND to_id=$1)',
          [uid, target],
        );
        await db.query(
          'INSERT INTO blocks(user_id,target_id) VALUES($1,$2) ON CONFLICT DO NOTHING',
          [uid, target],
        );
        await db.query(
          'DELETE FROM friendships WHERE user_a=$1 AND user_b=$2',
          [uid, target].sort(),
        );
        await db.query(
          'DELETE FROM friend_requests WHERE (from_id=$1 AND to_id=$2) OR (from_id=$2 AND to_id=$1)',
          [uid, target],
        );
        await db.query(
          `UPDATE call_invites SET status='cancelled',responded_at=now()
           WHERE status='pending'
             AND ((from_id=$1 AND to_id=$2) OR (from_id=$2 AND to_id=$1))`,
          [uid, target],
        );
      }
      return target;
    });
    if (input.block) {
      const active = (
        await this.db.query(
          "SELECT id FROM calls WHERE state!='ended' AND ((member_a=$1 AND member_b=$2) OR (member_a=$2 AND member_b=$1))",
          [uid, target],
        )
      ).rows;
      for (const row of active) await this.calls.end(row.id, uid, 'blocked');
    }
    await this.events.publish([uid, target]);
  }
  async rate(uid: string, id: string, rating: number) {
    const c = await memberCall(this.db, id, uid);
    if (c.state !== 'ended' || !c.started_at)
      throw new BadRequestException('Tamamlanan görüşmeyi değerlendirebilirsin.');
    await this.db.query(
      'INSERT INTO ratings(call_id,user_id,target_id,rating) VALUES($1,$2,$3,$4) ON CONFLICT(call_id,user_id) DO UPDATE SET rating=EXCLUDED.rating',
      [id, uid, c.member_a === uid ? c.member_b : c.member_a, rating],
    );
    await this.events.publish([uid]);
  }
  /** The answer is private; a later "yes" may replace a "no", never the reverse. */
  async safety(uid: string, id: string, uncomfortable: boolean) {
    const recipients = await this.db.tx(async (db) => {
      const c = await memberCall(db, id, uid, true);
      if (c.state !== 'ended' || !c.started_at)
        throw new BadRequestException('Bu soru yalnız tamamlanan görüşmeler için.');
      const target = c.member_a === uid ? c.member_b : c.member_a;
      const pair = [uid, target];
      await db.query('SELECT id FROM users WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE', [
        pair,
      ]);
      await db.query(
        `INSERT INTO call_safety(call_id,user_id,target_id,uncomfortable) VALUES($1,$2,$3,$4)
         ON CONFLICT(call_id,user_id) DO UPDATE SET uncomfortable=call_safety.uncomfortable OR EXCLUDED.uncomfortable`,
        [id, uid, target, uncomfortable],
      );
      if (uncomfortable) {
        const removed = await db.query(
          `DELETE FROM hearts WHERE from_id=$1 AND to_id=$2
           RETURNING EXISTS(SELECT 1 FROM hearts WHERE from_id=$2 AND to_id=$1) AS mutual`,
          pair,
        );
        if (removed.rows[0]?.mutual) return pair;
      }
      return [uid];
    });
    await this.events.publish(recipients);
  }
  async deleteAccount(uid: string, password: string) {
    const u = (await this.db.query('SELECT * FROM users WHERE id=$1', [uid])).rows[0];
    if (!u.password_hash) throw new BadRequestException(NO_PASSWORD);
    if (!(await checkPassword(password, u.password_hash)))
      throw new ForbiddenException('Parola hatalı.');
    await this.billing.cancelAll(uid);
    if (u.active_call_id) await this.calls.end(u.active_call_id, uid, 'account_deleted');
    await this.db.tx(async (db) => {
      await db.query(
        "UPDATE users SET status='deleted',seeking=false,email=$2,password_hash=NULL,profile=$3,preferences='{}',matching='{}',mfa_secret=NULL,mfa_pending_secret=NULL,mfa_enabled=false,referral_code=NULL,lat=NULL,lon=NULL,located_at=NULL,birth_year=NULL WHERE id=$1",
        [uid, uid + '@deleted.invalid', { name: 'Silinmiş hesap' }],
      );
      await db.query(
        `UPDATE call_invites SET status='cancelled',responded_at=now()
         WHERE status='pending' AND (from_id=$1 OR to_id=$1)`,
        [uid],
      );
      for (const table of [
        'sessions',
        'auth_tokens',
        'push_subscriptions',
        'mfa_recovery_codes',
        'support_tickets',
        'avatars',
      ])
        await db.query(`DELETE FROM ${table} WHERE user_id=$1`, [uid]);
      await db.query('DELETE FROM friendships WHERE user_a=$1 OR user_b=$1', [uid]);
      await db.query('DELETE FROM hearts WHERE from_id=$1 OR to_id=$1', [uid]);
      await db.query('DELETE FROM referrals WHERE invitee_id=$1 OR referrer_id=$1', [uid]);
      await db.query('DELETE FROM call_safety WHERE user_id=$1 OR target_id=$1', [uid]);
      await db.query('DELETE FROM friend_requests WHERE from_id=$1 OR to_id=$1', [uid]);
      await db.query('DELETE FROM blocks WHERE user_id=$1 OR target_id=$1', [uid]);
      await db.query('DELETE FROM mail_outbox WHERE recipient=$1', [u.email]);
    });
    await this.events.publish([uid], 'signed-out');
  }
}
