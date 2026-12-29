import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Db } from './db.js';
import { settings } from './config.js';
import { mailLocale, mails, queueMail, topicLabel } from './mail.js';

export const SUPPORT_TOPICS = ['account', 'payment', 'safety', 'technical', 'other'] as const;
export type SupportTopic = (typeof SUPPORT_TOPICS)[number];

@Injectable()
export class Support {
  constructor(private db: Db) {}

  async create(uid: string, topic: SupportTopic, message: string) {
    return this.db.tx(async (db) => {
      const u = (
        await db.query(
          "SELECT email,profile,preferences FROM users WHERE id=$1 AND status='active' FOR UPDATE",
          [uid],
        )
      ).rows[0];
      if (!u) throw new NotFoundException('Hesap bulunamadı.');
      const open = (
        await db.query(
          "SELECT COUNT(*)::int AS n FROM support_tickets WHERE user_id=$1 AND status='open'",
          [uid],
        )
      ).rows[0].n;
      if (open >= 3)
        throw new BadRequestException(
          'Açık 3 talebin var. Yanıt geldikten sonra yeni talep oluşturabilirsin.',
        );
      const id = randomUUID();
      await db.query('INSERT INTO support_tickets(id,user_id,topic,message) VALUES($1,$2,$3,$4)', [
        id,
        uid,
        topic,
        message,
      ]);
      const inbox = settings().LEGAL_CONTACT_EMAIL;
      if (inbox)
        await queueMail(db, inbox, {
          subject: 'Vateapp destek talebi: ' + topicLabel('tr', topic),
          body: [
            'Talep: ' + id,
            'Konu: ' + topicLabel('tr', topic),
            'Kullanıcı: ' + u.profile.name + ' <' + u.email + '>',
            '',
            message,
          ].join('\n'),
        });
      await queueMail(db, u.email, mails.supportReceipt[mailLocale(u)](id, topic));
      return { id, message: 'Talebin alındı. Yanıtı e-posta adresine göndereceğiz.' };
    });
  }

  async list(status: 'open' | 'closed' | null) {
    return (
      await this.db.query(
        `SELECT t.id,t.topic,t.message,t.status,t.note,t.created_at,t.closed_at,
                u.email,u.profile->>'name' AS name,c.profile->>'name' AS closed_by_name
         FROM support_tickets t
         JOIN users u ON u.id=t.user_id
         LEFT JOIN users c ON c.id=t.closed_by
         WHERE $1::text IS NULL OR t.status=$1
         ORDER BY (t.topic='safety' AND t.status='open') DESC, t.created_at
         LIMIT 100`,
        [status],
      )
    ).rows;
  }

  async close(actor: string, id: string, note?: string) {
    await this.db.tx(async (db) => {
      const updated = await db.query(
        `UPDATE support_tickets SET status='closed',note=$3,closed_by=$2,closed_at=now()
         WHERE id=$1 AND status='open'`,
        [id, actor, note || null],
      );
      if (!updated.rowCount) throw new BadRequestException('Açık talep bulunamadı.');
      await db.query('INSERT INTO audit_log(id,actor_id,action,details) VALUES($1,$2,$3,$4)', [
        randomUUID(),
        actor,
        'support_close',
        { ticket: id, note: note || null },
      ]);
    });
    return { ok: true };
  }
}
