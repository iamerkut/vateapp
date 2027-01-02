import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Db, goldSQL, person, cardDetails, user } from './db.js';
import { Cache } from './redis.js';
import { DirectCalls, swipePausedSQL } from './direct-calls.js';
import { compatible } from './matching.js';
import { avatarVisibleSQL } from './avatars.js';

const READY = 'swipe:ready';
const QUEUE = 'match:queue';
// Same freshness window as the matching queue: clients renew every 10 seconds.
const FRESH_MS = 35000;
const DECK_SIZE = 30;
// Someone shown on a card can be reported for an hour, even after they leave.
const SEEN = 'swipe:seen:';
const SEEN_SECONDS = 3600;
const photoVisibleSQL = `(a.swipe_visible OR ${avatarVisibleSQL('a.user_id', '$1')})`;

/**
 * Being online is not consent to be called by strangers. Only people who opened the swipe
 * screen or are waiting in random matching count as ready.
 */
@Injectable()
export class Swipe {
  constructor(
    private db: Db,
    private cache: Cache,
    private calls: DirectCalls,
  ) {}

  async deck(uid: string) {
    const viewer = await user(this.db, uid);
    if (viewer.status !== 'active' || !viewer.email_verified || viewer.billing_hold)
      throw new ForbiddenException('Hesabın eşleşmeye uygun değil.');
    const now = Date.now();
    const redis = this.cache.client;
    if (!viewer.active_call_id) await redis.zadd(READY, now, uid);
    await redis.zremrangebyscore(READY, '-inf', String(now - FRESH_MS));
    const ready = await Promise.all(
      [READY, QUEUE].map((key) => redis.zrangebyscore(key, now - FRESH_MS, '+inf')),
    );
    const ids = [...new Set(ready.flat())].filter((id) => id !== uid);
    if (!ids.length) return { people: [] };
    const rows = (
      await this.db.query(
        `SELECT u.*,${goldSQL()} AS gold,
           (SELECT AVG(rating)::float FROM ratings WHERE target_id=u.id) AS rating,
           (SELECT COUNT(*)::int FROM ratings WHERE target_id=u.id) AS reviews,
           (SELECT a.version FROM avatars a WHERE a.user_id=u.id
              AND ${avatarVisibleSQL('a.user_id', '$1')}) AS avatar,
           (SELECT a.version FROM avatars a WHERE a.user_id=u.id AND ${photoVisibleSQL}) AS photo
         FROM users u
         WHERE u.id=ANY($2::uuid[]) AND u.status='active' AND u.email_verified
           AND NOT u.billing_hold AND u.active_call_id IS NULL
           AND NOT EXISTS(SELECT 1 FROM blocks b WHERE
             (b.user_id=$1 AND b.target_id=u.id) OR (b.user_id=u.id AND b.target_id=$1))
           AND NOT EXISTS(SELECT 1 FROM call_invites i WHERE i.status='pending'
             AND i.expires_at>now() AND (i.from_id=u.id OR i.to_id=u.id))
           AND NOT ${swipePausedSQL('$1::uuid', 'u.id')}`,
        [uid, ids],
      )
    ).rows;
    const shown = rows.filter((row) => compatible(viewer, row)).slice(0, DECK_SIZE);
    if (shown.length) {
      await redis.zadd(SEEN + uid, ...shown.flatMap((row) => [now, row.id]));
      await redis.expire(SEEN + uid, SEEN_SECONDS);
    }
    return {
      people: shown.map((row) => ({ ...person(row), photo: row.photo, ...cardDetails(row) })),
    };
  }

  /** Stops reports against arbitrary ids: only people on this viewer's recent cards count. */
  async assertSeen(uid: string, target: string) {
    const at = Number(await this.cache.client.zscore(SEEN + uid, target));
    if (!(at > Date.now() - SEEN_SECONDS * 1000))
      throw new NotFoundException('Bu kişi artık bildirilemiyor. Sayfayı yenileyip tekrar dene.');
  }

  async leave(uid: string) {
    await this.cache.client.zrem(READY, uid);
  }

  private async isReady(id: string) {
    const scores = await Promise.all(
      [READY, QUEUE].map((key) => this.cache.client.zscore(key, id)),
    );
    return scores.some((score) => Number(score) > Date.now() - FRESH_MS);
  }

  /** Strangers can load a card photo only while its owner is ready to talk. */
  async photo(uid: string, version: string) {
    const row = (
      await this.db.query(
        `SELECT a.user_id,a.image FROM avatars a JOIN users u ON u.id=a.user_id
         WHERE a.version=$2 AND u.status='active' AND ${photoVisibleSQL}
           AND NOT EXISTS(SELECT 1 FROM blocks b WHERE
             (b.user_id=$1 AND b.target_id=u.id) OR (b.user_id=u.id AND b.target_id=$1))`,
        [uid, version],
      )
    ).rows[0];
    if (!row || !(await this.isReady(row.user_id)))
      throw new NotFoundException('Fotoğraf bulunamadı.');
    return Buffer.from(row.image);
  }

  async call(uid: string, target: string) {
    if (!(await this.isReady(target)))
      throw new ConflictException('Bu kişi artık hazır değil. Sıradaki kişiyi dene.');
    return this.calls.invite(uid, target, 'swipe');
  }
}
