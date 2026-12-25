import { Injectable } from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import { Db, type SQL } from './db.js';
import { Events } from './redis.js';
import { settings } from './config.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const REFERRAL_CODE = /^[A-HJ-NP-Z2-9]{8}$/;
const WINDOW_DAYS = 30;
const MIN_CALL_SECONDS = 60;

function newCode() {
  return [...randomBytes(8)].map((b) => ALPHABET[b % ALPHABET.length]).join('');
}

/**
 * Records who invited a new account. Unknown, own or inactive codes are ignored silently so the
 * signup form does not reveal which codes exist.
 */
export async function recordReferral(db: SQL, inviteeId: string, code?: string) {
  if (!code || !REFERRAL_CODE.test(code)) return;
  const referrer = (
    await db.query(
      "SELECT id FROM users WHERE referral_code=$1 AND status='active' AND email_verified",
      [code],
    )
  ).rows[0];
  if (!referrer || referrer.id === inviteeId) return;
  await db.query(
    'INSERT INTO referrals(invitee_id,referrer_id) VALUES($1,$2) ON CONFLICT DO NOTHING',
    [inviteeId, referrer.id],
  );
}

@Injectable()
export class Referrals {
  constructor(
    private db: Db,
    private events: Events,
  ) {}
  async summary(uid: string) {
    let code = (await this.db.query('SELECT referral_code FROM users WHERE id=$1', [uid])).rows[0]
      ?.referral_code;
    for (let attempt = 0; !code && attempt < 5; attempt++) {
      try {
        code = (
          await this.db.query(
            'UPDATE users SET referral_code=COALESCE(referral_code,$2) WHERE id=$1 RETURNING referral_code',
            [uid, newCode()],
          )
        ).rows[0]?.referral_code;
      } catch (e: any) {
        if (e.code !== '23505') throw e;
      }
    }
    const counts = (
      await this.db.query(
        `SELECT COUNT(*) FILTER (WHERE status='pending')::int AS pending,
                COUNT(*) FILTER (WHERE status='rewarded')::int AS rewarded
         FROM referrals WHERE referrer_id=$1`,
        [uid],
      )
    ).rows[0];
    const c = settings();
    return {
      code,
      link: c.WEB_ORIGIN + '/?ref=' + code,
      credits: c.REFERRAL_CREDITS,
      monthlyCap: c.REFERRAL_MONTHLY_CAP,
      pending: counts.pending,
      rewarded: counts.rewarded,
    };
  }
  async sweep(limit = 50) {
    if (!settings().REFERRAL_CREDITS) return 0;
    const pending = (
      await this.db.query(
        "SELECT invitee_id FROM referrals WHERE status='pending' ORDER BY checked_at NULLS FIRST LIMIT $1",
        [limit],
      )
    ).rows;
    for (const r of pending) await this.decide(r.invitee_id);
    return pending.length;
  }
  /**
   * Rewards both people once the invitee has had a real conversation: a connected call of at
   * least a minute with someone other than the referrer. An open report against the invitee holds
   * the reward until a moderator resolves it.
   */
  async decide(inviteeId: string) {
    const c = settings();
    const outcome = await this.db.tx(async (db) => {
      const ref = (await db.query('SELECT * FROM referrals WHERE invitee_id=$1', [inviteeId]))
        .rows[0];
      if (!ref || ref.status !== 'pending' || !c.REFERRAL_CREDITS) return null;
      const ids = [ref.invitee_id, ref.referrer_id].sort();
      const users = (
        await db.query(
          'SELECT id,status,email_verified,adult_confirmed_at,credits FROM users WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE',
          [ids],
        )
      ).rows;
      const locked = (
        await db.query('SELECT status FROM referrals WHERE invitee_id=$1 FOR UPDATE', [inviteeId])
      ).rows[0];
      if (locked?.status !== 'pending') return null;
      const invitee = users.find((u) => u.id === ref.invitee_id),
        referrer = users.find((u) => u.id === ref.referrer_id);
      const reject = async (reason: string) => {
        await db.query(
          "UPDATE referrals SET status='rejected',reason=$2,decided_at=now() WHERE invitee_id=$1",
          [inviteeId, reason],
        );
        return null;
      };
      const hold = async () => {
        await db.query('UPDATE referrals SET checked_at=now() WHERE invitee_id=$1', [inviteeId]);
        return null;
      };
      if (!invitee || invitee.status !== 'active') return reject('invitee_inactive');
      if (!referrer || referrer.status !== 'active') return reject('referrer_inactive');
      const expired = Date.now() - new Date(ref.created_at).getTime() > WINDOW_DAYS * 86400000;
      if (
        (
          await db.query("SELECT 1 FROM reports WHERE target_id=$1 AND status='open' LIMIT 1", [
            inviteeId,
          ])
        ).rowCount
      )
        return expired ? reject('reported') : hold();
      const qualifying =
        invitee.email_verified &&
        invitee.adult_confirmed_at &&
        (
          await db.query(
            `SELECT 1 FROM calls
             WHERE state='ended' AND started_at IS NOT NULL
               AND ended_at-started_at>=make_interval(secs=>$3)
               AND (member_a=$1 OR member_b=$1)
               AND member_a!=$2 AND member_b!=$2
             LIMIT 1`,
            [inviteeId, ref.referrer_id, MIN_CALL_SECONDS],
          )
        ).rowCount;
      const recent = (
        await db.query(
          "SELECT COUNT(*)::int AS n FROM referrals WHERE referrer_id=$1 AND status='rewarded' AND decided_at>now()-interval '30 days'",
          [ref.referrer_id],
        )
      ).rows[0].n;
      if (!qualifying || recent >= c.REFERRAL_MONTHLY_CAP)
        return expired ? reject(qualifying ? 'monthly_cap' : 'expired') : hold();
      for (const u of users) {
        const balance = (
          await db.query('UPDATE users SET credits=credits+$2 WHERE id=$1 RETURNING credits', [
            u.id,
            c.REFERRAL_CREDITS,
          ])
        ).rows[0].credits;
        await db.query(
          "INSERT INTO wallet_ledger(id,user_id,delta,balance,kind,reference) VALUES($1,$2,$3,$4,'referral',$5)",
          [randomUUID(), u.id, c.REFERRAL_CREDITS, balance, `referral:${inviteeId}:${u.id}`],
        );
      }
      await db.query(
        "UPDATE referrals SET status='rewarded',decided_at=now() WHERE invitee_id=$1",
        [inviteeId],
      );
      await db.query('INSERT INTO audit_log(id,target_id,action,details) VALUES($1,$2,$3,$4)', [
        randomUUID(),
        inviteeId,
        'referral_rewarded',
        { referrer: ref.referrer_id, credits: c.REFERRAL_CREDITS },
      ]);
      return ids;
    });
    if (outcome) await this.events.publish(outcome);
    return !!outcome;
  }
}
