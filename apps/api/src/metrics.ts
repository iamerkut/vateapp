import { Injectable } from '@nestjs/common';
import { Db } from './db.js';

/**
 * Product numbers as daily totals only. Nothing is collected from the browser and no per-person
 * row is written; the rollup counts rows the app already stores, so the totals survive retention.
 */
const QUERIES: Record<string, string> = {
  signups: 'SELECT COUNT(*) FROM users WHERE created_at>=$1 AND created_at<$2',
  calls: 'SELECT COUNT(*) FROM calls WHERE created_at>=$1 AND created_at<$2',
  connectedCalls:
    'SELECT COUNT(*) FROM calls WHERE created_at>=$1 AND created_at<$2 AND started_at IS NOT NULL',
  activeCallers: `SELECT COUNT(DISTINCT m) FROM calls, LATERAL (VALUES (member_a),(member_b)) v(m)
                  WHERE created_at>=$1 AND created_at<$2`,
  avgCallSeconds: `SELECT COALESCE(ROUND(AVG(EXTRACT(EPOCH FROM ended_at-started_at))),0) FROM calls
                   WHERE created_at>=$1 AND created_at<$2 AND started_at IS NOT NULL AND ended_at IS NOT NULL`,
  addedMinutes:
    'SELECT COALESCE(SUM(added_minutes),0) FROM calls WHERE created_at>=$1 AND created_at<$2',
  paidExtensions:
    "SELECT COUNT(*) FROM wallet_ledger WHERE kind='extension' AND created_at>=$1 AND created_at<$2",
  creditOrders:
    "SELECT COUNT(*) FROM orders WHERE kind='credits' AND status='paid' AND created_at>=$1 AND created_at<$2",
  goldOrders:
    "SELECT COUNT(*) FROM orders WHERE kind='gold' AND status IN ('paid','trialing') AND created_at>=$1 AND created_at<$2",
  reports: 'SELECT COUNT(*) FROM reports WHERE created_at>=$1 AND created_at<$2',
  safetyAnswers: 'SELECT COUNT(*) FROM call_safety WHERE created_at>=$1 AND created_at<$2',
  safetyUncomfortable:
    'SELECT COUNT(*) FROM call_safety WHERE uncomfortable AND created_at>=$1 AND created_at<$2',
  supportTickets: 'SELECT COUNT(*) FROM support_tickets WHERE created_at>=$1 AND created_at<$2',
  referralRewards:
    "SELECT COUNT(*) FROM referrals WHERE status='rewarded' AND decided_at>=$1 AND decided_at<$2",
};
export const METRICS = Object.keys(QUERIES);

@Injectable()
export class Metrics {
  constructor(private db: Db) {}
  /** Recomputes one UTC day. Days whose source rows are already gone keep their stored totals. */
  async rollup(day: string) {
    const start = new Date(day + 'T00:00:00Z');
    const end = new Date(start.getTime() + 86400000);
    await this.db.tx(async (db) => {
      for (const [metric, sql] of Object.entries(QUERIES)) {
        const value = Number(Object.values((await db.query(sql, [start, end])).rows[0])[0]);
        await db.query(
          `INSERT INTO daily_metrics(day,metric,value) VALUES($1,$2,$3)
           ON CONFLICT(day,metric) DO UPDATE SET value=EXCLUDED.value,updated_at=now()`,
          [day, metric, value],
        );
      }
    });
  }
  async refreshRecent(now = new Date()) {
    const today = now.toISOString().slice(0, 10);
    const yesterday = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);
    await this.rollup(yesterday);
    await this.rollup(today);
  }
  async summary(days = 30) {
    await this.refreshRecent();
    const rows = (
      await this.db.query(
        `SELECT to_char(day,'YYYY-MM-DD') AS day,metric,value::float AS value FROM daily_metrics
         WHERE day>current_date-$1::int ORDER BY day DESC`,
        [days],
      )
    ).rows;
    const byDay = new Map<string, Record<string, number>>();
    for (const r of rows) byDay.set(r.day, { ...byDay.get(r.day), [r.metric]: r.value });
    return {
      metrics: METRICS,
      days: [...byDay].map(([day, values]) => ({ day, ...values })),
    };
  }
}
