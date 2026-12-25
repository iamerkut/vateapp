import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Db, user, type SQL } from './db.js';
import { Media } from './media.js';
import { Events } from './redis.js';
export async function memberCall(db: SQL, id: string, uid: string, lock = false) {
  const c = (await db.query(`SELECT * FROM calls WHERE id=$1 ${lock ? 'FOR UPDATE' : ''}`, [id]))
    .rows[0];
  if (!c) throw new NotFoundException('Görüşme bulunamadı.');
  if (c.member_a !== uid && c.member_b !== uid)
    throw new ForbiddenException('Bu görüşmenin katılımcısı değilsin.');
  return c;
}
export function assertActive(c: any, now = Date.now()) {
  if (c.state !== 'active' || new Date(c.expires_at).getTime() <= now)
    throw new ConflictException('Görüşme aktif değil.');
}
export async function extendInTransaction(db: SQL, id: string, uid: string, key: string) {
  const c = await memberCall(db, id, uid, true);
  const op = (
    await db.query('SELECT call_id FROM call_operations WHERE user_id=$1 AND idempotency_key=$2', [
      uid,
      key,
    ])
  ).rows[0];
  if (op) {
    if (op.call_id !== id)
      throw new ConflictException('İşlem anahtarı başka görüşmede kullanılmış.');
    return { duplicate: true };
  }
  assertActive(c);
  const u = await user(db, uid, true);
  if (u.status !== 'active' || u.billing_hold)
    throw new ForbiddenException('Hesap işlemi kısıtlı.');
  if (!u.gold && u.credits < 1) throw new BadRequestException('Yeterli kredi yok.');
  await db.query('INSERT INTO call_operations(idempotency_key,user_id,call_id) VALUES($1,$2,$3)', [
    key,
    uid,
    id,
  ]);
  if (!u.gold) {
    await db.query('UPDATE users SET credits=credits-1 WHERE id=$1', [uid]);
    await db.query(
      'INSERT INTO wallet_ledger(id,user_id,delta,balance,kind,reference,call_id) VALUES($1,$2,-1,$3,$4,$5,$6)',
      [randomUUID(), uid, u.credits - 1, 'extension', `extend:${uid}:${key}`, id],
    );
  }
  await db.query(
    "UPDATE calls SET expires_at=expires_at+interval '60 seconds',added_minutes=added_minutes+1 WHERE id=$1",
    [id],
  );
  return { duplicate: false };
}
@Injectable()
export class Calls {
  constructor(
    private db: Db,
    private media: Media,
    private events: Events,
  ) {}
  async token(id: string, uid: string) {
    const c = await memberCall(this.db, id, uid);
    if (c.state === 'ended' || (c.expires_at && new Date(c.expires_at).getTime() <= Date.now()))
      throw new ConflictException('Görüşme sona erdi.');
    return this.media.token(id, uid);
  }
  async ready(id: string, uid: string) {
    const current = await memberCall(this.db, id, uid);
    if (current.state === 'ended') throw new ConflictException('Görüşme sona erdi.');
    if (current.state !== 'connecting') return;
    let published = false;
    try {
      published = await this.media.ready(id, uid);
    } catch {
      published = false;
    }
    if (!published) throw new ConflictException('Mikrofon bağlantısı henüz hazır değil.');
    await this.db.tx(async (db) => {
      const c = await memberCall(db, id, uid, true);
      if (c.state !== 'connecting') return;
      await db.query(
        `UPDATE calls SET ${c.member_a === uid ? 'ready_a' : 'ready_b'}=true WHERE id=$1`,
        [id],
      );
      await db.query(
        "UPDATE calls SET state='active',started_at=now(),expires_at=now()+interval '120 seconds' WHERE id=$1 AND ready_a AND ready_b",
        [id],
      );
    });
    await this.signal(id);
  }
  async extend(id: string, uid: string, key: string) {
    const result = await this.db.tx((db) => extendInTransaction(db, id, uid, key));
    await this.signal(id);
    return result;
  }
  async end(id: string, uid?: string, reason = 'ended', closeNow = true) {
    await this.db.tx(async (db) => {
      const c = (await db.query('SELECT * FROM calls WHERE id=$1 FOR UPDATE', [id])).rows[0];
      if (!c) return;
      if (uid && c.member_a !== uid && c.member_b !== uid)
        throw new ForbiddenException('Bu görüşmenin katılımcısı değilsin.');
      if (c.state === 'ended') return;
      await db.query(
        "UPDATE calls SET state='ended',ended_at=LEAST(now(),COALESCE(expires_at,now())),end_reason=$2,close_pending=true WHERE id=$1",
        [id, reason],
      );
      await db.query('UPDATE users SET active_call_id=NULL WHERE active_call_id=$1', [id]);
    });
    await this.signal(id);
    if (closeNow) await this.cleanup(id);
  }
  async signal(id: string) {
    const c = (await this.db.query('SELECT member_a,member_b FROM calls WHERE id=$1', [id]))
      .rows[0];
    if (c) await this.events.publish([c.member_a, c.member_b]);
  }
  async reaction(id: string, uid: string, emoji: string) {
    const c = await memberCall(this.db, id, uid);
    assertActive(c);
    await this.events.publish([c.member_a, c.member_b], 'reaction', {
      callId: id,
      userId: uid,
      emoji,
    });
  }
  async cleanup(id: string) {
    const c = (
      await this.db.query(
        'SELECT * FROM calls WHERE id=$1 AND close_pending AND next_close_at<=now()',
        [id],
      )
    ).rows[0];
    if (!c) return;
    try {
      await this.media.close(id, [c.member_a, c.member_b]);
      await this.db.query('UPDATE calls SET close_pending=false WHERE id=$1', [id]);
    } catch {
      await this.db.query(
        "UPDATE calls SET close_attempts=close_attempts+1,next_close_at=now()+interval '5 seconds' WHERE id=$1",
        [id],
      );
    }
  }
  async sweep() {
    const due = (
      await this.db.query(
        "SELECT id FROM calls WHERE (state='connecting' AND created_at<now()-interval '60 seconds') OR (state='active' AND expires_at<=now()+interval '3 seconds') LIMIT 100",
      )
    ).rows;
    for (const { id } of due) {
      let end = false;
      await this.db.tx(async (db) => {
        const c = (await db.query('SELECT * FROM calls WHERE id=$1 FOR UPDATE', [id])).rows[0];
        if (c.state === 'connecting') {
          end = true;
          return;
        }
        if (c.state !== 'active' || new Date(c.expires_at).getTime() > Date.now() + 3000) return;
        // Automatic Gold continuation is decided only by the server; it cannot revive an expired call.
        const rows = (
          await db.query('SELECT id FROM users WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE', [
            [c.member_a, c.member_b],
          ])
        ).rows;
        let auto = false;
        for (const row of rows) {
          const u = await user(db, row.id);
          if (u.status === 'active' && u.gold && u.preferences.goldAutoExtend) auto = true;
        }
        if (auto && new Date(c.expires_at).getTime() > Date.now()) {
          await db.query(
            "UPDATE calls SET expires_at=expires_at+interval '60 seconds',added_minutes=added_minutes+1 WHERE id=$1",
            [id],
          );
        } else if (new Date(c.expires_at).getTime() <= Date.now()) end = true;
      });
      if (end) await this.end(id, undefined, 'timeout', false);
      else await this.signal(id);
    }
  }
  async cleanupPending() {
    const closed = (
      await this.db.query(
        'SELECT id FROM calls WHERE close_pending AND next_close_at<=now() LIMIT 100',
      )
    ).rows;
    await Promise.all(closed.map((row) => this.cleanup(row.id)));
  }
}
