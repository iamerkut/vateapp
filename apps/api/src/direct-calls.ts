import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Db } from './db.js';
import { Cache, Events } from './redis.js';
import { Calls } from './calls.js';
import { Media } from './media.js';
import { Push } from './push.js';

@Injectable()
export class DirectCalls {
  constructor(
    private db: Db,
    private cache: Cache,
    private events: Events,
    private calls: Calls,
    private media: Media,
    private push: Push,
  ) {}

  async invite(uid: string, target: string) {
    if (uid === target) throw new BadRequestException('Kendini arayamazsın.');
    const result = await this.db.tx(async (db) => {
      const ids = [uid, target].sort();
      const users = (
        await db.query('SELECT * FROM users WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE', [ids])
      ).rows;
      const caller = users.find((item) => item.id === uid);
      const recipient = users.find((item) => item.id === target);
      if (!caller || !recipient) throw new NotFoundException('Arkadaş bulunamadı.');
      if (
        [caller, recipient].some(
          (item) =>
            item.status !== 'active' ||
            !item.email_verified ||
            item.billing_hold ||
            item.active_call_id,
        )
      )
        throw new ConflictException('Şu anda arama başlatılamıyor.');
      if (
        !(await db.query('SELECT 1 FROM friendships WHERE user_a=$1 AND user_b=$2', ids)).rowCount
      )
        throw new ForbiddenException('Yalnız arkadaşlarını arayabilirsin.');

      await db.query(
        `UPDATE call_invites SET status='expired',responded_at=now()
         WHERE status='pending' AND expires_at<=now()
           AND (from_id=ANY($1::uuid[]) OR to_id=ANY($1::uuid[]))`,
        [ids],
      );
      const pending = (
        await db.query(
          `SELECT * FROM call_invites
           WHERE status='pending' AND expires_at>now()
             AND (from_id=ANY($1::uuid[]) OR to_id=ANY($1::uuid[]))
           ORDER BY created_at LIMIT 1`,
          [ids],
        )
      ).rows[0];
      if (pending) {
        if (pending.from_id === uid && pending.to_id === target)
          return { invite: pending, callerName: caller.profile.name, created: false };
        throw new ConflictException('Kullanıcılardan biri başka bir arama bekliyor.');
      }

      const invite = (
        await db.query(
          `INSERT INTO call_invites(id,from_id,to_id,expires_at)
           VALUES($1,$2,$3,now()+interval '30 seconds') RETURNING *`,
          [randomUUID(), uid, target],
        )
      ).rows[0];
      return { invite, callerName: caller.profile.name, created: true };
    });
    await this.events.publish([uid, target]);
    if (result.created) {
      await this.events.publish([target], 'incoming-call');
      await this.push.directCall(target, result.callerName, result.invite.id);
    }
    return {
      id: result.invite.id,
      expiresAt: new Date(result.invite.expires_at).getTime(),
    };
  }

  async accept(uid: string, id: string) {
    const result = await this.db.tx(async (db) => {
      const initial = (await db.query('SELECT * FROM call_invites WHERE id=$1', [id])).rows[0];
      if (!initial) throw new NotFoundException('Arama daveti bulunamadı.');
      if (initial.to_id !== uid) throw new ForbiddenException('Bu arama daveti sana ait değil.');
      const ids = [initial.from_id, initial.to_id].sort();
      const users = (
        await db.query('SELECT * FROM users WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE', [ids])
      ).rows;
      const invite = (await db.query('SELECT * FROM call_invites WHERE id=$1 FOR UPDATE', [id]))
        .rows[0];
      if (invite.status !== 'pending' || new Date(invite.expires_at).getTime() <= Date.now())
        throw new ConflictException('Arama davetinin süresi doldu.');
      if (
        users.length !== 2 ||
        users.some(
          (item) =>
            item.status !== 'active' ||
            !item.email_verified ||
            item.billing_hold ||
            item.active_call_id,
        )
      )
        throw new ConflictException('Şu anda görüşme başlatılamıyor.');
      if (
        !(await db.query('SELECT 1 FROM friendships WHERE user_a=$1 AND user_b=$2', ids)).rowCount
      )
        throw new ForbiddenException('Arkadaşlık artık aktif değil.');

      const callId = randomUUID();
      await db.query('INSERT INTO calls(id,member_a,member_b) VALUES($1,$2,$3)', [
        callId,
        invite.from_id,
        invite.to_id,
      ]);
      await db.query('UPDATE users SET active_call_id=$1,seeking=false WHERE id=ANY($2::uuid[])', [
        callId,
        ids,
      ]);
      await db.query(
        "UPDATE call_invites SET status='accepted',call_id=$2,responded_at=now() WHERE id=$1",
        [id, callId],
      );
      return { callId, users: ids };
    });

    await this.cache.client.zrem('match:queue', ...result.users);
    try {
      await this.media.create(result.callId);
    } catch {
      await this.calls.end(result.callId, undefined, 'media_error');
      throw new Error('Ses odası oluşturulamadı.');
    }
    await this.events.publish(result.users);
    return { callId: result.callId };
  }

  async decline(uid: string, id: string) {
    const invite = (
      await this.db.query(
        `UPDATE call_invites
         SET status=CASE WHEN from_id=$2 THEN 'cancelled' ELSE 'declined' END,
             responded_at=now()
         WHERE id=$1 AND status='pending' AND (from_id=$2 OR to_id=$2)
         RETURNING *`,
        [id, uid],
      )
    ).rows[0];
    if (!invite) throw new NotFoundException('Aktif arama daveti bulunamadı.');
    await this.events.publish([invite.from_id, invite.to_id]);
    if (invite.status === 'cancelled') await this.notifyMissed([invite]);
    return { ok: true };
  }

  async sweep() {
    const expired = (
      await this.db.query(
        `UPDATE call_invites SET status='expired',responded_at=now()
         WHERE id IN (
           SELECT id FROM call_invites
           WHERE status='pending' AND expires_at<=now()
           ORDER BY expires_at LIMIT 100
         )
         RETURNING id,from_id,to_id`,
      )
    ).rows;
    const users = [...new Set(expired.flatMap((invite) => [invite.from_id, invite.to_id]))];
    if (users.length) await this.events.publish(users);
    await this.notifyMissed(expired);
  }

  private async notifyMissed(invites: { id: string; from_id: string; to_id: string }[]) {
    if (!invites.length) return;
    const names = new Map<string, string>(
      (
        await this.db.query(
          "SELECT id,profile->>'name' AS name FROM users WHERE id=ANY($1::uuid[])",
          [[...new Set(invites.map((invite) => invite.from_id))]],
        )
      ).rows.map((row) => [row.id, row.name]),
    );
    for (const invite of invites)
      await this.push.missedCall(invite.to_id, names.get(invite.from_id) || 'Vateapp', invite.id);
  }
}
