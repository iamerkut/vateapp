import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Db } from './db.js';
import { settings } from './config.js';
import type { Locale } from './i18n.js';

export type ContractRequest = {
  kind: 'cancel' | 'withdraw';
  name: string;
  email: string;
  contract: string;
  extraordinary: boolean;
  reason: string;
  effectiveOn?: string;
};
const TEXT = {
  tr: {
    cancel: 'Vateapp fesih bildirimin alındı',
    withdraw: 'Vateapp cayma bildirimin alındı',
    intro: 'Aşağıdaki bildirimin bize ulaştı. Bu e-posta içeriği ve ulaşma zamanını belgeler.',
    received: 'Alınma zamanı',
    reference: 'Referans',
    name: 'Ad',
    contract: 'Sözleşme / sipariş',
    type: 'Fesih türü',
    ordinary: 'Olağan',
    extraordinary: 'Haklı nedenle (olağanüstü)',
    reason: 'Neden',
    effective: 'Bitiş zamanı',
    earliest: 'Mümkün olan en erken tarih',
    outro: 'Sonucu ve varsa iadeyi ayrıca bildireceğiz. Bu bildirimi sen göndermediysen yanıtla.',
  },
  de: {
    cancel: 'Vateapp: Eingang deiner Kündigung',
    withdraw: 'Vateapp: Eingang deines Widerrufs',
    intro:
      'Deine folgende Erklärung ist bei uns eingegangen. Diese E-Mail dokumentiert Inhalt und Zeitpunkt des Eingangs.',
    received: 'Eingegangen am',
    reference: 'Referenz',
    name: 'Name',
    contract: 'Vertrag / Bestellung',
    type: 'Art der Kündigung',
    ordinary: 'Ordentlich',
    extraordinary: 'Außerordentlich',
    reason: 'Grund',
    effective: 'Vertragsende',
    earliest: 'Zum frühestmöglichen Zeitpunkt',
    outro:
      'Über das Ergebnis und eine mögliche Erstattung informieren wir dich gesondert. Falls du das nicht warst, antworte bitte.',
  },
  en: {
    cancel: 'Vateapp: we received your cancellation',
    withdraw: 'Vateapp: we received your withdrawal',
    intro:
      'We received the following declaration. This email documents its content and time of receipt.',
    received: 'Received',
    reference: 'Reference',
    name: 'Name',
    contract: 'Contract / order',
    type: 'Type of cancellation',
    ordinary: 'Ordinary',
    extraordinary: 'For cause',
    reason: 'Reason',
    effective: 'End date',
    earliest: 'Earliest possible date',
    outro:
      'We will tell you the outcome and any refund separately. If this was not you, please reply.',
  },
} satisfies Record<Locale, Record<string, string>>;

@Injectable()
export class Contracts {
  constructor(private db: Db) {}

  /** Never reveals whether an account exists and never changes a subscription by itself. */
  async create(input: ContractRequest, locale: Locale) {
    const id = randomUUID();
    return this.db.tx(async (db) => {
      const receivedAt: Date = (
        await db.query(
          `INSERT INTO contract_requests(id,kind,name,email,contract,extraordinary,reason,effective_on)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING created_at`,
          [
            id,
            input.kind,
            input.name,
            input.email.toLowerCase(),
            input.contract,
            input.kind === 'cancel' && input.extraordinary,
            input.reason,
            (input.kind === 'cancel' && input.effectiveOn) || null,
          ],
        )
      ).rows[0].created_at;
      const body = (language: Locale) => {
        const x = TEXT[language];
        const time = new Intl.DateTimeFormat({ tr: 'tr-TR', de: 'de-DE', en: 'en-GB' }[language], {
          dateStyle: 'long',
          timeStyle: 'long',
          timeZone: 'Europe/Berlin',
        }).format(new Date(receivedAt));
        return [
          x.intro,
          '',
          `${x.received}: ${time}`,
          `${x.reference}: ${id}`,
          `${x.name}: ${input.name}`,
          `${x.contract}: ${input.contract}`,
          ...(input.kind === 'cancel'
            ? [
                `${x.type}: ${input.extraordinary ? x.extraordinary : x.ordinary}`,
                `${x.effective}: ${input.effectiveOn || x.earliest}`,
              ]
            : []),
          ...(input.reason ? [`${x.reason}: ${input.reason}`] : []),
          '',
          x.outro,
        ].join('\n');
      };
      const mail = (to: string, subject: string, text: string) =>
        db.query('INSERT INTO mail_outbox(id,recipient,subject,body) VALUES($1,$2,$3,$4)', [
          randomUUID(),
          to,
          subject,
          text,
        ]);
      await mail(input.email, TEXT[locale][input.kind], body(locale));
      const inbox = settings().LEGAL_CONTACT_EMAIL;
      if (inbox) await mail(inbox, TEXT.tr[input.kind], input.email + '\n\n' + body('tr'));
      return { id, receivedAt };
    });
  }
  async list(status: 'open' | 'closed' | null) {
    return (
      await this.db.query(
        `SELECT id,kind,name,email,contract,extraordinary,reason,effective_on::text,status,note,
                created_at,closed_at
         FROM contract_requests WHERE $1::text IS NULL OR status=$1 ORDER BY created_at LIMIT 100`,
        [status],
      )
    ).rows;
  }
  async close(actor: string, id: string, note?: string) {
    await this.db.tx(async (db) => {
      const updated = await db.query(
        `UPDATE contract_requests SET status='closed',note=$3,closed_by=$2,closed_at=now()
         WHERE id=$1 AND status='open'`,
        [id, actor, note || null],
      );
      if (!updated.rowCount) throw new BadRequestException('Açık talep bulunamadı.');
      await db.query('INSERT INTO audit_log(id,actor_id,action,details) VALUES($1,$2,$3,$4)', [
        randomUUID(),
        actor,
        'contract_close',
        { request: id, note: note || null },
      ]);
    });
    return { ok: true };
  }
}
