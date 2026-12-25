import { Injectable } from '@nestjs/common';
import { Db } from './db.js';
import { settings } from './config.js';

const BATCH = 500;

@Injectable()
export class Retention {
  config = settings();
  constructor(private db: Db) {}

  async run() {
    const c = this.config;
    const removed: Record<string, number> = {};
    const count = async (key: string, sql: string, values: any[] = []) => {
      removed[key] = (await this.db.query(sql, values)).rowCount || 0;
    };
    await count(
      'callOperations',
      `DELETE FROM call_operations WHERE (user_id,idempotency_key) IN (
         SELECT user_id,idempotency_key FROM call_operations
         WHERE created_at<now()-interval '7 days' LIMIT ${BATCH})`,
    );
    await count(
      'callInvites',
      `DELETE FROM call_invites WHERE id IN (
         SELECT id FROM call_invites
         WHERE status<>'pending' AND created_at<now()-interval '30 days' LIMIT ${BATCH})`,
    );
    await count(
      'providerEvents',
      `DELETE FROM provider_events WHERE id IN (
         SELECT id FROM provider_events
         WHERE created_at<now()-make_interval(days=>$1) LIMIT ${BATCH})`,
      [c.RETENTION_PROVIDER_EVENT_DAYS],
    );
    await count(
      'failedMail',
      `DELETE FROM mail_outbox WHERE id IN (
         SELECT id FROM mail_outbox
         WHERE sent_at IS NULL AND attempts>=8 AND next_at<now()-interval '7 days' LIMIT ${BATCH})`,
    );
    await count(
      'reports',
      `DELETE FROM reports WHERE id IN (
         SELECT id FROM reports
         WHERE status='resolved' AND created_at<now()-make_interval(days=>$1) LIMIT ${BATCH})`,
      [c.RETENTION_REPORT_DAYS],
    );
    await count(
      'supportTickets',
      `DELETE FROM support_tickets WHERE id IN (
         SELECT id FROM support_tickets
         WHERE status='closed' AND closed_at<now()-make_interval(days=>$1) LIMIT ${BATCH})`,
      [c.RETENTION_REPORT_DAYS],
    );
    // Declarations are evidence for contract claims (regular limitation period: three years).
    await count(
      'contractRequests',
      `DELETE FROM contract_requests WHERE id IN (
         SELECT id FROM contract_requests
         WHERE status='closed' AND closed_at<now()-interval '3 years 6 months' LIMIT ${BATCH})`,
    );
    removed.calls = await this.db.tx(async (db) => {
      // Calls referenced by the wallet ledger or an open report are kept for financial/safety records.
      const ids = (
        await db.query(
          `SELECT id FROM calls c
           WHERE state='ended' AND NOT close_pending
             AND ended_at<now()-make_interval(days=>$1)
             AND NOT EXISTS(SELECT 1 FROM reports r WHERE r.call_id=c.id)
             AND NOT EXISTS(SELECT 1 FROM wallet_ledger l WHERE l.call_id=c.id)
           LIMIT ${BATCH} FOR UPDATE SKIP LOCKED`,
          [c.RETENTION_CALL_DAYS],
        )
      ).rows.map((row) => row.id);
      if (!ids.length) return 0;
      for (const table of ['ratings', 'call_operations', 'call_invites'])
        await db.query(`DELETE FROM ${table} WHERE call_id=ANY($1::uuid[])`, [ids]);
      return (await db.query('DELETE FROM calls WHERE id=ANY($1::uuid[])', [ids])).rowCount || 0;
    });
    await count(
      'auditLog',
      `DELETE FROM audit_log WHERE id IN (
         SELECT id FROM audit_log
         WHERE created_at<now()-make_interval(days=>$1) LIMIT ${BATCH})`,
      [c.RETENTION_AUDIT_DAYS],
    );
    return removed;
  }
}
