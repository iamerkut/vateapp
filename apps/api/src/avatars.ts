import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Db } from './db.js';
import { Events } from './redis.js';

export const AVATAR_MAX_BYTES = 65536;
/**
 * Random matching is voice first: strangers never receive a photo there. Only the owner,
 * friends and mutual hearts do; Swipe cards have their own opt-out rule in swipe.ts. `owner` is a SQL column and `viewer` a SQL placeholder, never user input.
 */
export const avatarVisibleSQL = (owner: string, viewer: string) => `(${owner}=${viewer} OR (
  EXISTS(SELECT 1 FROM users o WHERE o.id=${owner} AND o.status='active')
  AND NOT EXISTS(SELECT 1 FROM blocks b WHERE
    (b.user_id=${viewer} AND b.target_id=${owner}) OR (b.user_id=${owner} AND b.target_id=${viewer}))
  AND (
    EXISTS(SELECT 1 FROM friendships f WHERE
      (f.user_a=${viewer} AND f.user_b=${owner}) OR (f.user_a=${owner} AND f.user_b=${viewer}))
    OR (EXISTS(SELECT 1 FROM hearts h WHERE h.from_id=${viewer} AND h.to_id=${owner})
      AND EXISTS(SELECT 1 FROM hearts h WHERE h.from_id=${owner} AND h.to_id=${viewer}))
  )))`;

export function decodeJpeg(base64: string) {
  const image = Buffer.from(base64, 'base64');
  if (
    image.length < 100 ||
    image.length > AVATAR_MAX_BYTES ||
    image.readUIntBE(0, 3) !== 0xffd8ff ||
    image.readUInt16BE(image.length - 2) !== 0xffd9
  )
    throw new BadRequestException('Fotoğraf okunamadı. Başka bir fotoğraf dene.');
  return image;
}

@Injectable()
export class Avatars {
  constructor(
    private db: Db,
    private events: Events,
  ) {}
  async set(uid: string, base64: string) {
    const version = randomUUID();
    await this.db.query(
      `INSERT INTO avatars(user_id,version,image,swipe_visible) VALUES($1,$2,$3,true)
       ON CONFLICT(user_id) DO UPDATE
         SET version=EXCLUDED.version,image=EXCLUDED.image,updated_at=now(),
             swipe_visible=true`,
      [uid, version, decodeJpeg(base64)],
    );
    await this.events.publish([uid]);
    return { version };
  }
  async remove(uid: string) {
    await this.db.query('DELETE FROM avatars WHERE user_id=$1', [uid]);
    await this.events.publish([uid]);
  }
  async showInSwipe(uid: string, visible: boolean) {
    await this.db.query('UPDATE avatars SET swipe_visible=$2 WHERE user_id=$1', [uid, visible]);
    await this.events.publish([uid]);
  }
  async view(viewer: string, version: string) {
    return this.image(
      `SELECT a.image FROM avatars a WHERE a.version=$2 AND ${avatarVisibleSQL('a.user_id', '$1')}`,
      [viewer, version],
    );
  }
  async adminView(version: string) {
    return this.image('SELECT image FROM avatars WHERE version=$1', [version]);
  }
  async adminRemove(actor: string, target: string) {
    await this.db.tx(async (db) => {
      if (!(await db.query('DELETE FROM avatars WHERE user_id=$1', [target])).rowCount)
        throw new NotFoundException('Fotoğraf bulunamadı.');
      await db.query('INSERT INTO audit_log(id,actor_id,target_id,action) VALUES($1,$2,$3,$4)', [
        randomUUID(),
        actor,
        target,
        'avatar_removed',
      ]);
    });
    await this.events.publish([target]);
  }
  private async image(sql: string, values: string[]) {
    const row = (await this.db.query(sql, values)).rows[0];
    if (!row) throw new NotFoundException('Fotoğraf bulunamadı.');
    return Buffer.from(row.image);
  }
}
