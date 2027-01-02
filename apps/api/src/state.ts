import { Injectable } from '@nestjs/common';
import { Db, user, person, cardDetails, goldSQL } from './db.js';
import { Cache } from './redis.js';
import { avatarVisibleSQL } from './avatars.js';
import { vateHour } from './vate-hour.js';
@Injectable()
export class State {
  constructor(
    private db: Db,
    private cache: Cache,
  ) {}
  async bootstrap(uid: string) {
    const u = await user(this.db, uid);
    const peers = (
      await this.db.query(
        `SELECT u.*,${goldSQL()} AS gold, (SELECT AVG(rating)::float FROM ratings WHERE target_id=u.id) AS rating,(SELECT COUNT(*)::int FROM ratings WHERE target_id=u.id) AS reviews,(SELECT a.version FROM avatars a WHERE a.user_id=u.id AND ${avatarVisibleSQL('a.user_id', '$1')}) AS avatar FROM users u WHERE u.id IN (
 SELECT CASE WHEN member_a=$1 THEN member_b ELSE member_a END FROM calls WHERE member_a=$1 OR member_b=$1
 UNION SELECT CASE WHEN user_a=$1 THEN user_b ELSE user_a END FROM friendships WHERE user_a=$1 OR user_b=$1
 UNION SELECT CASE WHEN from_id=$1 THEN to_id ELSE from_id END FROM friend_requests WHERE from_id=$1 OR to_id=$1
 UNION SELECT CASE WHEN from_id=$1 THEN to_id ELSE from_id END FROM call_invites WHERE status='pending' AND expires_at>now() AND (from_id=$1 OR to_id=$1)
 UNION SELECT target_id FROM blocks WHERE user_id=$1)`,
        [uid],
      )
    ).rows;
    const map = new Map(peers.map((p) => [p.id, person(p)]));
    // Age and the text about someone belong to a live contact, not to history or friend lists.
    const onCard = (id: string) => ({
      ...map.get(id)!,
      ...cardDetails(peers.find((p) => p.id === id)),
    });
    const [
      friends,
      requests,
      blocked,
      history,
      ledger,
      current,
      inviteResult,
      subscriptionResult,
      hearts,
    ] = await Promise.all([
      this.db.query(
        'SELECT CASE WHEN user_a=$1 THEN user_b ELSE user_a END AS id FROM friendships WHERE user_a=$1 OR user_b=$1',
        [uid],
      ),
      this.db.query(
        "SELECT * FROM friend_requests WHERE (from_id=$1 OR to_id=$1) AND status='pending'",
        [uid],
      ),
      this.db.query('SELECT target_id FROM blocks WHERE user_id=$1', [uid]),
      this.db.query(
        "SELECT c.*,r.rating,s.uncomfortable FROM calls c LEFT JOIN ratings r ON r.call_id=c.id AND r.user_id=$1 LEFT JOIN call_safety s ON s.call_id=c.id AND s.user_id=$1 WHERE (member_a=$1 OR member_b=$1) AND state='ended' ORDER BY c.created_at DESC LIMIT 100",
        [uid],
      ),
      this.db.query(
        'SELECT * FROM wallet_ledger WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100',
        [uid],
      ),
      u.active_call_id
        ? this.db.query('SELECT * FROM calls WHERE id=$1', [u.active_call_id])
        : Promise.resolve({ rows: [] }),
      this.db.query(
        `SELECT * FROM call_invites
         WHERE status='pending' AND expires_at>now() AND (from_id=$1 OR to_id=$1)
         ORDER BY created_at DESC LIMIT 1`,
        [uid],
      ),
      this.db.query(
        `SELECT status,paid_until,trial_end FROM subscriptions
         WHERE user_id=$1 AND status IN ('active','trialing') AND paid_until>now()
         ORDER BY paid_until DESC LIMIT 1`,
        [uid],
      ),
      // Start from the viewer's outgoing hearts. Never expose incoming likes, even as counts.
      this.db.query(
        `SELECT mine.to_id, mine.call_id, mine.intro, reciprocal.intro AS card_intro
           FROM hearts mine
           JOIN users peer ON peer.id=mine.to_id
           JOIN users viewer ON viewer.id=mine.from_id
           LEFT JOIN hearts reciprocal ON reciprocal.from_id=mine.to_id AND reciprocal.to_id=mine.from_id
             AND peer.status='active' AND peer.email_verified
             AND viewer.status='active' AND viewer.email_verified
           WHERE mine.from_id=$1
             AND NOT EXISTS (SELECT 1 FROM blocks b WHERE
               (b.user_id=$1 AND b.target_id=mine.to_id) OR (b.user_id=mine.to_id AND b.target_id=$1))
           ORDER BY mine.created_at DESC`,
        [uid],
      ),
    ]);
    const recoveryLeft = u.mfa_enabled
      ? (
          await this.db.query(
            'SELECT COUNT(*)::int AS n FROM mfa_recovery_codes WHERE user_id=$1 AND used_at IS NULL',
            [uid],
          )
        ).rows[0].n
      : 0;
    const avatar = (
      await this.db.query('SELECT version,swipe_visible FROM avatars WHERE user_id=$1', [uid])
    ).rows[0];
    const friendIds = friends.rows.map((x) => x.id);
    const online = await this.cache.online(friendIds).catch(() => new Set<string>());
    const busy = new Set(peers.filter((p) => p.active_call_id).map((p) => p.id));
    const call = current.rows[0];
    const invite = inviteResult.rows[0];
    const subscription = subscriptionResult.rows[0];
    const data = {
      version: 1,
      profile: {
        ...u.profile,
        gender: u.profile.gender || 'Belirtmek istemiyorum',
        email: u.email,
        avatar: avatar?.version || null,
        photoInSwipe: !!avatar?.swipe_visible,
      },
      preferences: u.preferences,
      matching: {
        language: u.matching.language,
        country: u.matching.country,
        gender: u.gold ? u.matching.gender || 'Karışık' : 'Karışık',
        distance: u.matching.distance ?? null,
        ageMin: u.matching.ageMin ?? null,
        ageMax: u.matching.ageMax ?? null,
      },
      locatedAt: u.located_at,
      birthYear: u.birth_year,
      credits: u.credits,
      gold: !!u.gold,
      goldStatus: subscription?.status || null,
      goldUntil: subscription?.paid_until || null,
      goldTrialAvailable: !u.gold_trial_used_at,
      mfaEnabled: !!u.mfa_enabled,
      mfaRecoveryRemaining: recoveryLeft,
      hearts: hearts.rows
        .filter((h) => map.has(h.to_id))
        .map((h) => ({
          person: map.get(h.to_id),
          callId: h.call_id,
          intro: h.intro,
          card: h.card_intro === null ? null : { intro: h.card_intro },
        })),
      friends: friendIds.map((id) => ({
        ...map.get(id)!,
        presence: busy.has(id) ? 'busy' : online.has(id) ? 'online' : 'offline',
      })),
      requests: requests.rows.map((r) => ({
        id: r.id,
        person: map.get(r.from_id === uid ? r.to_id : r.from_id),
        direction: r.to_id === uid ? 'incoming' : 'outgoing',
      })),
      blocked: blocked.rows.map((b) => map.get(b.target_id)),
      history: history.rows.map((c) => ({
        id: c.id,
        person: map.get(c.member_a === uid ? c.member_b : c.member_a),
        date: c.created_at,
        duration: c.started_at
          ? Math.max(
              0,
              Math.floor(
                (new Date(c.ended_at).getTime() - new Date(c.started_at).getTime()) / 1000,
              ),
            )
          : 0,
        connected: !!c.started_at,
        addedMinutes: c.added_minutes,
        rating: c.rating,
        safety: c.uncomfortable ?? null,
      })),
      transactions: ledger.rows.map((t) => ({
        id: t.id,
        date: t.created_at,
        credits: t.delta,
        label:
          t.kind === 'purchase'
            ? 'Kredi yükleme'
            : t.kind === 'subscription_bonus'
              ? 'Gold Plus aylık kredisi'
              : t.kind === 'extension'
                ? 'Görüşme uzatma'
                : t.kind === 'referral'
                  ? 'Davet ödülü'
                  : 'Bakiye düzenleme',
        amount: t.amount_minor / 100,
        currency: t.currency,
      })),
    };
    return {
      data,
      call:
        call && call.state !== 'ended'
          ? {
              id: call.id,
              person: onCard(call.member_a === uid ? call.member_b : call.member_a),
              status: call.state,
              startedAt: call.started_at ? new Date(call.started_at).getTime() : 0,
              expiresAt: call.expires_at ? new Date(call.expires_at).getTime() : 0,
              addedMinutes: call.added_minutes,
            }
          : null,
      lastCall: data.history[0] || null,
      callInvite: invite
        ? {
            id: invite.id,
            kind: invite.kind,
            direction: invite.to_id === uid ? 'incoming' : 'outgoing',
            person: onCard(invite.from_id === uid ? invite.to_id : invite.from_id),
            expiresAt: new Date(invite.expires_at).getTime(),
          }
        : null,
      vateHour: vateHour(),
      serverNow: Date.now(),
      userId: uid,
      role: u.role,
      billingHold: u.billing_hold,
      queued: !!(await this.cache.client.zscore('match:queue', uid)),
    };
  }
}
