import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import nodemailer from 'nodemailer';
import { CoreModule } from './module.js';
import { Db } from './db.js';
import { Calls } from './calls.js';
import { Media } from './media.js';
import { settings } from './config.js';
import { DirectCalls } from './direct-calls.js';
import { Retention } from './retention.js';
import { Referrals } from './referrals.js';
import { Metrics } from './metrics.js';
import { VateHour } from './vate-hour.js';
import { Cache, type WorkerLoop } from './redis.js';
async function main() {
  const app = await NestFactory.createApplicationContext(CoreModule);
  const db = app.get(Db),
    calls = app.get(Calls),
    directCalls = app.get(DirectCalls),
    media = app.get(Media),
    retention = app.get(Retention),
    referrals = app.get(Referrals),
    metrics = app.get(Metrics),
    vateHour = app.get(VateHour),
    cache = app.get(Cache),
    c = settings();
  const beat = (loop: WorkerLoop) =>
    cache.client.set('worker:heartbeat:' + loop, String(Date.now()), 'PX', 15000).catch(() => {});
  let lastRetention = 0,
    lastMetrics = 0;
  const smtp = nodemailer.createTransport({
    host: c.SMTP_HOST,
    port: c.SMTP_PORT,
    secure: c.SMTP_PORT === 465,
    ...(c.SMTP_USER ? { auth: { user: c.SMTP_USER, pass: c.SMTP_PASS } } : {}),
    connectionTimeout: 10000,
    socketTimeout: 15000,
  });
  let stopped = false;
  for (const signal of ['SIGINT', 'SIGTERM'] as const)
    process.on(signal, () => {
      stopped = true;
    });
  let tick = 0;
  const deadlineLoop = async () => {
    while (!stopped) {
      try {
        await calls.sweep();
        await directCalls.sweep();
        await beat('deadline');
      } catch (e: any) {
        console.error('Deadline sweep failed:', e.name);
      }
      await new Promise((r) => setTimeout(r, 500));
    }
  };
  const cleanupLoop = async () => {
    while (!stopped) {
      try {
        await calls.cleanupPending();
        await beat('cleanup');
      } catch (e: any) {
        console.error('Media cleanup failed:', e.name);
      }
      await new Promise((r) => setTimeout(r, 500));
    }
  };
  const maintenanceLoop = async () => {
    while (!stopped) {
      const started = Date.now();
      try {
        if (tick++ % 10 === 0) {
          const restricted = (
            await db.query(
              "SELECT DISTINCT active_call_id AS id FROM users WHERE active_call_id IS NOT NULL AND (status!='active' OR billing_hold)",
            )
          ).rows;
          for (const row of restricted) await calls.end(row.id, undefined, 'restricted', false);
          if (media.rooms) {
            const active = (await db.query("SELECT * FROM calls WHERE state='active' LIMIT 500"))
              .rows;
            for (const call of active) {
              try {
                const participants = await media.rooms.listParticipants(call.id);
                const both = [call.member_a, call.member_b].every((uid) =>
                  participants.some((p) => p.identity === uid),
                );
                if (both)
                  await db.query('UPDATE calls SET disconnected_at=NULL WHERE id=$1', [call.id]);
                else if (
                  call.disconnected_at &&
                  Date.now() - new Date(call.disconnected_at).getTime() > 30000
                )
                  await calls.end(call.id, undefined, 'disconnected', false);
                else
                  await db.query(
                    'UPDATE calls SET disconnected_at=COALESCE(disconnected_at,now()) WHERE id=$1',
                    [call.id],
                  );
              } catch {
                console.error('Media presence check failed');
              }
            }
          }
          await referrals.sweep();
          // Not awaited: many slow deliveries must not hold up mail and call checks.
          void vateHour.remind().catch((e) => console.error('Vate hour reminder failed:', e.name));
          if (Date.now() - lastMetrics > 600000) {
            await metrics.refreshRecent();
            lastMetrics = Date.now();
          }
          await db.query('DELETE FROM sessions WHERE expires_at<now()');
          await db.query('DELETE FROM auth_tokens WHERE expires_at<now()');
          if (Date.now() - lastRetention > 3600000) {
            const removed = await retention.run();
            lastRetention = Date.now();
            const total = Object.values(removed).reduce((sum, n) => sum + n, 0);
            if (total) console.log('Retention removed:', JSON.stringify(removed));
          }
        }
        // Claim one mail with row locking; successful messages are erased to avoid retaining reset links.
        await db.tx(async (tx) => {
          const mail = (
            await tx.query(
              'SELECT * FROM mail_outbox WHERE sent_at IS NULL AND next_at<=now() AND attempts<8 ORDER BY next_at FOR UPDATE SKIP LOCKED LIMIT 1',
            )
          ).rows[0];
          if (!mail) return;
          try {
            await smtp.sendMail({
              from: c.SMTP_FROM,
              to: mail.recipient,
              subject: mail.subject,
              text: mail.body,
            });
            await tx.query('DELETE FROM mail_outbox WHERE id=$1', [mail.id]);
          } catch {
            await tx.query(
              "UPDATE mail_outbox SET attempts=attempts+1,next_at=now()+interval '60 seconds' WHERE id=$1",
              [mail.id],
            );
          }
        });
        await beat('maintenance');
      } catch (e: any) {
        console.error('Worker iteration failed:', e.name, e.code || 'internal');
      }
      await new Promise((r) => setTimeout(r, Math.max(50, 1000 - (Date.now() - started))));
    }
  };
  await Promise.all([deadlineLoop(), cleanupLoop(), maintenanceLoop()]);
  smtp.close();
  await app.close();
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
