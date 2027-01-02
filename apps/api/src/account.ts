import { Injectable, NotFoundException } from '@nestjs/common';
import { Db } from './db.js';
import { LEGAL_VERSION } from './legal.js';

@Injectable()
export class Account {
  constructor(private db: Db) {}

  async exportData(uid: string) {
    const q = async (sql: string) => (await this.db.query(sql, [uid])).rows;
    const [user] = await q(
      `SELECT id,email,email_verified,role,status,credits,profile,preferences,matching,
              lat::float,lon::float,located_at,birth_year,
              created_at,terms_accepted_at,gold_trial_used_at,mfa_enabled
       FROM users WHERE id=$1 AND status<>'deleted'`,
    );
    if (!user) throw new NotFoundException('Hesap bulunamadı.');
    const [photo] = await q('SELECT image,updated_at,swipe_visible FROM avatars WHERE user_id=$1');
    return {
      format: 'anrufix-export-v1',
      exportedAt: new Date().toISOString(),
      legalVersion: LEGAL_VERSION,
      account: {
        id: user.id,
        email: user.email,
        emailVerified: user.email_verified,
        role: user.role,
        status: user.status,
        createdAt: user.created_at,
        termsAcceptedAt: user.terms_accepted_at,
        goldTrialUsedAt: user.gold_trial_used_at,
        twoFactorEnabled: user.mfa_enabled,
      },
      profile: user.profile,
      photo: photo
        ? {
            updatedAt: photo.updated_at,
            visibleInSwipe: photo.swipe_visible,
            jpegBase64: Buffer.from(photo.image).toString('base64'),
          }
        : null,
      preferences: user.preferences,
      matchingPreferences: user.matching,
      birthYear: user.birth_year,
      approximateLocation: user.located_at
        ? { latitude: user.lat, longitude: user.lon, updatedAt: user.located_at }
        : null,
      wallet: {
        credits: user.credits,
        ledger: await q(
          `SELECT created_at,kind,delta,balance,amount_minor,currency,reference
           FROM wallet_ledger WHERE user_id=$1 ORDER BY created_at`,
        ),
      },
      orders: await q(
        `SELECT id,created_at,product_id,kind,credits,amount_minor,currency,status,
                withdrawal_consent_at,withdrawal_consent_version
         FROM orders WHERE user_id=$1 ORDER BY created_at`,
      ),
      subscriptions: await q(
        `SELECT status,paid_until,trial_end,updated_at FROM subscriptions WHERE user_id=$1`,
      ),
      calls: await q(
        `SELECT c.created_at,c.started_at,c.ended_at,c.end_reason,c.added_minutes,
                GREATEST(0,EXTRACT(EPOCH FROM (c.ended_at-c.started_at)))::int AS duration_seconds,
                r.rating AS my_rating
         FROM calls c LEFT JOIN ratings r ON r.call_id=c.id AND r.user_id=$1
         WHERE c.member_a=$1 OR c.member_b=$1 ORDER BY c.created_at`,
      ),
      friends: await q(
        `SELECT u.profile->>'name' AS name,f.created_at
         FROM friendships f JOIN users u ON u.id=CASE WHEN f.user_a=$1 THEN f.user_b ELSE f.user_a END
         WHERE f.user_a=$1 OR f.user_b=$1 ORDER BY f.created_at`,
      ),
      sentHearts: await q(
        `SELECT h.created_at,h.intro,u.profile->>'name' AS name
         FROM hearts h JOIN users u ON u.id=h.to_id WHERE h.from_id=$1 ORDER BY h.created_at`,
      ),
      friendRequests: await q(
        `SELECT CASE WHEN fr.from_id=$1 THEN 'sent' ELSE 'received' END AS direction,
                u.profile->>'name' AS name,fr.status,fr.created_at
         FROM friend_requests fr
         JOIN users u ON u.id=CASE WHEN fr.from_id=$1 THEN fr.to_id ELSE fr.from_id END
         WHERE fr.from_id=$1 OR fr.to_id=$1 ORDER BY fr.created_at`,
      ),
      blocks: await q(
        `SELECT u.profile->>'name' AS name,b.created_at
         FROM blocks b JOIN users u ON u.id=b.target_id WHERE b.user_id=$1 ORDER BY b.created_at`,
      ),
      safetyAnswers: await q(
        'SELECT call_id,uncomfortable,created_at FROM call_safety WHERE user_id=$1 ORDER BY created_at',
      ),
      referralsSent: await q(
        `SELECT status,created_at,decided_at FROM referrals WHERE referrer_id=$1 ORDER BY created_at`,
      ),
      invitedByReferral: !!(await q('SELECT 1 FROM referrals WHERE invitee_id=$1')).length,
      supportTickets: await q(
        `SELECT topic,message,status,created_at,closed_at FROM support_tickets
         WHERE user_id=$1 ORDER BY created_at`,
      ),
      reportsSubmitted: await q(
        `SELECT reason,detail,status,created_at FROM reports WHERE reporter_id=$1 ORDER BY created_at`,
      ),
      sessions: await q(
        `SELECT created_at,expires_at FROM sessions WHERE user_id=$1 ORDER BY created_at`,
      ),
      pushSubscriptions: (await q(`SELECT created_at FROM push_subscriptions WHERE user_id=$1`))
        .length,
    };
  }
}
