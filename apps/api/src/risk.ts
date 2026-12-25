import { Injectable } from '@nestjs/common';
import { Db } from './db.js';

export interface RiskCounts {
  reporters: number;
  openReports: number;
  minorReports: number;
  uncomfortable: number;
  blockers: number;
}

/**
 * Counts distinct people over the last 30 days, so one upset user cannot raise an account on
 * their own. The result only orders the moderation queue; no action is taken automatically.
 */
export function riskSignal(c: RiskCounts) {
  const reasons: string[] = [];
  if (c.minorReports > 0) reasons.push('minor_report');
  if (c.reporters >= 2) reasons.push('reports');
  if (c.uncomfortable >= 3) reasons.push('uncomfortable');
  if (c.blockers >= 3) reasons.push('blocks');
  const score = c.minorReports * 10 + c.reporters * 3 + c.uncomfortable * 2 + c.blockers;
  return { score, reasons, flagged: reasons.length > 0 };
}

@Injectable()
export class Risk {
  constructor(private db: Db) {}
  async list(limit = 50) {
    const rows = (
      await this.db.query(
        `WITH candidates AS (
           SELECT target_id AS id FROM reports WHERE created_at>now()-interval '30 days'
           UNION SELECT target_id FROM call_safety WHERE uncomfortable AND created_at>now()-interval '30 days'
           UNION SELECT target_id FROM blocks WHERE created_at>now()-interval '30 days'
         )
         SELECT u.id,u.email,u.profile->>'name' AS name,u.status,u.created_at,
           (SELECT COUNT(DISTINCT reporter_id)::int FROM reports
             WHERE target_id=u.id AND created_at>now()-interval '30 days') AS reporters,
           (SELECT COUNT(*)::int FROM reports WHERE target_id=u.id AND status='open') AS open_reports,
           (SELECT COUNT(*)::int FROM reports WHERE target_id=u.id AND status='open'
             AND reason='Reşit olmayan kullanıcı') AS minor_reports,
           (SELECT COUNT(DISTINCT user_id)::int FROM call_safety
             WHERE target_id=u.id AND uncomfortable AND created_at>now()-interval '30 days') AS uncomfortable,
           (SELECT COUNT(*)::int FROM blocks
             WHERE target_id=u.id AND created_at>now()-interval '30 days') AS blockers
         FROM candidates JOIN users u ON u.id=candidates.id
         WHERE u.status='active'`,
      )
    ).rows;
    return rows
      .map((r) => {
        const counts: RiskCounts = {
          reporters: r.reporters,
          openReports: r.open_reports,
          minorReports: r.minor_reports,
          uncomfortable: r.uncomfortable,
          blockers: r.blockers,
        };
        return {
          id: r.id,
          email: r.email,
          name: r.name,
          createdAt: r.created_at,
          ...counts,
          ...riskSignal(counts),
        };
      })
      .filter((r) => r.flagged)
      .sort((x, y) => y.score - x.score)
      .slice(0, limit);
  }
}
