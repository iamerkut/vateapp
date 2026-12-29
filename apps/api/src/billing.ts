import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import Stripe from 'stripe';
import { Db, user, type SQL } from './db.js';
import { settings, products } from './config.js';
import { Events } from './redis.js';
import { LEGAL_VERSION } from './legal.js';
import { intlTag, mailLocale, mails } from './mail.js';
import type { Locale } from './i18n.js';
export async function creditOrder(db: SQL, order: any) {
  const u = await user(db, order.user_id, true);
  const reference = 'order:' + order.id;
  if ((await db.query('SELECT 1 FROM wallet_ledger WHERE reference=$1', [reference])).rowCount)
    return false;
  await db.query('UPDATE users SET credits=credits+$2 WHERE id=$1', [u.id, order.credits]);
  await db.query(
    'INSERT INTO wallet_ledger(id,user_id,delta,balance,kind,reference,amount_minor,currency) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
    [
      randomUUID(),
      u.id,
      order.credits,
      u.credits + order.credits,
      'purchase',
      reference,
      order.amount_minor,
      order.currency,
    ],
  );
  await queueOrderConfirmation(db, order);
  return true;
}
const money = (minor: number, currency: string, locale: Locale) =>
  new Intl.NumberFormat(intlTag(locale), {
    style: 'currency',
    currency: currency.toUpperCase(),
  }).format(minor / 100);
const ORDER = {
  tr: {
    subject: 'Vateapp sipariş teyidi',
    received: 'Siparişin alındı.',
    order: 'Sipariş numarası: ',
    product: 'Ürün: ',
    amount: 'Tutar: ',
    monthly: ' / ay (deneme süresi varsa bitiminde tahsil edilir)',
    credits: 'Krediler: ',
    goldConsent: (at: string, version: string) =>
      `Hizmetin 14 günlük cayma süresi dolmadan başlamasını açıkça talep ettin (${at}, metin sürümü ${version}). Cayma hakkın sürer; süresi içinde cayarsan o ana kadar sağlanan hizmetin orantılı bedeli istenebilir.`,
    creditsConsent: (at: string, version: string) =>
      `Dijital içeriğin cayma süresi dolmadan hemen sağlanmasını açıkça talep ettin ve bu durumda 14 günlük cayma hakkının sona ereceğini onayladın (${at}, metin sürümü ${version}).`,
    terms: 'Ödeme, cayma ve iade koşulları Vateapp uygulamasındaki Hukuki Merkez’de yer alır: ',
    withdraw: 'Cayma bildirimi: ',
    cancel: 'Abonelik feshi: ',
    names: {} as Record<string, string>,
  },
  de: {
    subject: 'Vateapp: Bestellbestätigung',
    received: 'Deine Bestellung ist eingegangen.',
    order: 'Bestellnummer: ',
    product: 'Produkt: ',
    amount: 'Betrag: ',
    monthly: ' / Monat (bei einer Testphase erst nach deren Ende fällig)',
    credits: 'Credits: ',
    goldConsent: (at: string, version: string) =>
      `Du hast ausdrücklich verlangt, dass die Leistung vor Ablauf der 14-tägigen Widerrufsfrist beginnt (${at}, Textfassung ${version}). Dein Widerrufsrecht besteht weiter; bei einem fristgerechten Widerruf kann für die bis dahin erbrachte Leistung ein anteiliger Betrag verlangt werden.`,
    creditsConsent: (at: string, version: string) =>
      `Du hast ausdrücklich verlangt, dass die digitalen Inhalte sofort und vor Ablauf der Widerrufsfrist bereitgestellt werden, und bestätigt, dass dein 14-tägiges Widerrufsrecht dadurch erlischt (${at}, Textfassung ${version}).`,
    terms: 'Die Zahlungs-, Widerrufs- und Erstattungsbedingungen findest du in Vateapp unter: ',
    withdraw: 'Widerruf erklären: ',
    cancel: 'Abo kündigen: ',
    names: {
      small: 'Noch ein bisschen reden',
      medium: 'Mehr Zeit zum Reden',
      large: 'Ausgiebig plaudern',
      gold: 'Gold Plus monatlich',
    } as Record<string, string>,
  },
  en: {
    subject: 'Vateapp: order confirmation',
    received: 'We received your order.',
    order: 'Order number: ',
    product: 'Product: ',
    amount: 'Amount: ',
    monthly: ' / month (charged after the trial, if there is one)',
    credits: 'Credits: ',
    goldConsent: (at: string, version: string) =>
      `You expressly asked for the service to start before the 14-day withdrawal period ends (${at}, text version ${version}). You keep your right of withdrawal; if you withdraw in time, a proportionate amount for the service provided until then may be charged.`,
    creditsConsent: (at: string, version: string) =>
      `You expressly asked for the digital content to be supplied immediately, before the withdrawal period ends, and confirmed that your 14-day right of withdrawal is lost as a result (${at}, text version ${version}).`,
    terms: 'The payment, withdrawal and refund terms are available in Vateapp at: ',
    withdraw: 'Withdraw from the contract: ',
    cancel: 'Cancel the subscription: ',
    names: {
      small: 'A little longer',
      medium: 'More time to talk',
      large: 'Long conversations',
      gold: 'Gold Plus monthly',
    } as Record<string, string>,
  },
} satisfies Record<Locale, unknown>;
export async function queueOrderConfirmation(db: SQL, order: any) {
  const locale = mailLocale(
    (await db.query('SELECT preferences FROM users WHERE id=$1', [order.user_id])).rows[0],
  );
  const x = ORDER[locale];
  const product = products().find((p) => p.id === order.product_id);
  const gold = order.kind === 'gold';
  const origin = settings().WEB_ORIGIN;
  const consent = gold ? x.goldConsent : x.creditsConsent;
  const lines = [
    x.received,
    '',
    x.order + order.id,
    x.product + (x.names[order.product_id] || product?.label || order.product_id),
    x.amount + money(order.amount_minor, order.currency, locale) + (gold ? x.monthly : ''),
    order.kind === 'credits' ? x.credits + order.credits : '',
    '',
    order.withdrawal_consent_at
      ? consent(
          new Date(order.withdrawal_consent_at).toISOString(),
          order.withdrawal_consent_version,
        )
      : '',
    x.terms + origin + '/payments',
    x.withdraw + origin + '/withdraw',
    gold ? x.cancel + origin + '/cancel' : '',
  ].filter((line, i, all) => line || all[i - 1]);
  await db.query(
    `INSERT INTO mail_outbox(id,recipient,subject,body,reference)
     SELECT $1,email,$2,$3,$4 FROM users WHERE id=$5
     ON CONFLICT(reference) WHERE reference IS NOT NULL DO NOTHING`,
    [randomUUID(), x.subject, lines.join('\n'), 'order-confirmation:' + order.id, order.user_id],
  );
}
async function grantGoldCredits(
  db: SQL,
  uid: string,
  invoiceId: string,
  credits: number,
  currency: string,
) {
  if (!credits) return false;
  const reference = 'gold-plus-invoice:' + invoiceId;
  if ((await db.query('SELECT 1 FROM wallet_ledger WHERE reference=$1', [reference])).rowCount)
    return false;
  const u = await user(db, uid, true);
  await db.query('UPDATE users SET credits=credits+$2 WHERE id=$1', [uid, credits]);
  await db.query(
    'INSERT INTO wallet_ledger(id,user_id,delta,balance,kind,reference,currency) VALUES($1,$2,$3,$4,$5,$6,$7)',
    [randomUUID(), uid, credits, u.credits + credits, 'subscription_bonus', reference, currency],
  );
  return true;
}
@Injectable()
export class Billing {
  readonly config = settings();
  readonly stripe =
    this.config.PAYMENT_DRIVER === 'stripe' ? new Stripe(this.config.STRIPE_SECRET_KEY) : null;
  constructor(
    private db: Db,
    private events: Events,
  ) {}
  private catalogCache?: { at: number; value: Promise<any[]> };
  async catalog() {
    if (this.stripe && this.catalogCache && Date.now() - this.catalogCache.at < 300000)
      return this.catalogCache.value;
    const value = this.loadCatalog();
    if (this.stripe) {
      this.catalogCache = { at: Date.now(), value };
      value.catch(() => (this.catalogCache = undefined));
    }
    return value;
  }
  private async loadCatalog() {
    return Promise.all(
      products().map(async (p) => {
        if (!this.stripe) return { ...p, priceId: undefined };
        const price = await this.stripe.prices.retrieve(p.priceId);
        if (
          !price.active ||
          price.unit_amount === null ||
          price.unit_amount !== p.amount ||
          price.currency !== p.currency ||
          (p.kind === 'gold'
            ? price.recurring?.interval !== 'month' || price.recurring.interval_count !== 1
            : !!price.recurring)
        )
          throw new Error('Stripe ürün yapılandırması hatalı: ' + p.id);
        return { ...p, priceId: undefined, amount: price.unit_amount, currency: price.currency };
      }),
    );
  }
  async checkout(uid: string, productId: string, key: string, withdrawalConsent = false) {
    const product = (await this.catalog()).find((p) => p.id === productId);
    if (!product) throw new BadRequestException('Paket bulunamadı.');
    const order = await this.db.tx(async (db) => {
      const u = await user(db, uid, true);
      if (u.billing_hold) throw new ForbiddenException('Ödeme hesabı inceleniyor.');
      if (product.kind === 'gold' && u.gold) throw new ConflictException('Gold zaten aktif.');
      const old = (
        await db.query('SELECT * FROM orders WHERE user_id=$1 AND idempotency_key=$2', [uid, key])
      ).rows[0];
      if (old) {
        if (old.product_id !== productId)
          throw new ConflictException('İşlem anahtarı başka paket için kullanılmış.');
        return old;
      }
      if (
        product.kind === 'gold' &&
        (
          await db.query(
            "SELECT 1 FROM orders WHERE user_id=$1 AND kind='gold' AND status='pending' AND created_at>now()-interval '31 minutes'",
            [uid],
          )
        ).rowCount
      )
        throw new ConflictException(
          'Önceki Gold ödeme oturumun açık. 31 dakika sonra tekrar deneyebilirsin.',
        );
      return (
        await db.query(
          `INSERT INTO orders(id,user_id,product_id,kind,credits,amount_minor,currency,idempotency_key,
             withdrawal_consent_at,withdrawal_consent_version)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,CASE WHEN $10::boolean THEN now() END,
             CASE WHEN $10::boolean THEN $9 END) RETURNING *`,
          [
            randomUUID(),
            uid,
            product.id,
            product.kind,
            product.credits,
            product.amount,
            product.currency,
            key,
            LEGAL_VERSION,
            withdrawalConsent,
          ],
        )
      ).rows[0];
    });
    if (order.status === 'paid' || order.status === 'trialing') return { complete: true };
    if (order.checkout_url) return { url: order.checkout_url };
    if (!this.stripe) {
      await this.db.tx(async (db) => {
        const o = (await db.query('SELECT * FROM orders WHERE id=$1 FOR UPDATE', [order.id]))
          .rows[0];
        if (o.status === 'paid' || o.status === 'trialing') return;
        let nextStatus = 'paid';
        if (o.kind === 'credits') await creditOrder(db, o);
        else {
          const account = await user(db, uid, true);
          const trial = !account.gold_trial_used_at;
          nextStatus = trial ? 'trialing' : 'paid';
          await db.query(
            `INSERT INTO subscriptions(id,user_id,status,paid_until,trial_end)
             VALUES($1,$2,$3,now()+($4 || ' days')::interval,
               CASE WHEN $3='trialing' THEN now()+($4 || ' days')::interval END)
             ON CONFLICT(id) DO UPDATE SET status=EXCLUDED.status,
               paid_until=EXCLUDED.paid_until,trial_end=EXCLUDED.trial_end`,
            [
              'mock:' + uid,
              uid,
              trial ? 'trialing' : 'active',
              trial ? this.config.GOLD_TRIAL_DAYS : 30,
            ],
          );
          if (trial)
            await db.query(
              'UPDATE users SET gold_trial_used_at=COALESCE(gold_trial_used_at,now()) WHERE id=$1',
              [uid],
            );
          await queueOrderConfirmation(db, o);
        }
        await db.query('UPDATE orders SET status=$2 WHERE id=$1', [o.id, nextStatus]);
      });
      await this.events.publish([uid]);
      return { complete: true };
    }
    const u = await user(this.db, uid);
    const configProduct = products().find((p) => p.id === productId)!;
    const trialEligible = product.kind === 'gold' && !u.gold_trial_used_at;
    const session = await this.stripe.checkout.sessions.create(
      {
        mode: product.kind === 'gold' ? 'subscription' : 'payment',
        customer_email: u.email,
        client_reference_id: order.id,
        metadata: { orderId: order.id, userId: uid },
        line_items: [{ price: configProduct.priceId, quantity: 1 }],
        expires_at: Math.floor(Date.now() / 1000) + 1800,
        success_url:
          this.config.WEB_ORIGIN +
          (product.kind === 'gold' ? '/gold' : '/credits') +
          '?payment=success',
        cancel_url:
          this.config.WEB_ORIGIN +
          (product.kind === 'gold' ? '/gold' : '/credits') +
          '?payment=cancelled',
        ...(product.kind === 'gold'
          ? {
              payment_method_collection: 'always',
              subscription_data: {
                metadata: { userId: uid, orderId: order.id },
                ...(trialEligible ? { trial_period_days: this.config.GOLD_TRIAL_DAYS } : {}),
              },
            }
          : { payment_intent_data: { metadata: { orderId: order.id } } }),
      },
      { idempotencyKey: order.id },
    );
    await this.db.query('UPDATE orders SET checkout_id=$2,checkout_url=$3 WHERE id=$1', [
      order.id,
      session.id,
      session.url,
    ]);
    return { url: session.url };
  }
  async webhook(raw: Buffer, signature: string) {
    if (!this.stripe) throw new BadRequestException('Stripe kapalı.');
    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(
        raw,
        signature,
        this.config.STRIPE_WEBHOOK_SECRET,
      );
    } catch {
      throw new BadRequestException('Geçersiz ödeme imzası.');
    }
    const object: any = event.data.object;
    let snapshot: any = null;
    let paidUntil: number | null = null;
    if (event.type.startsWith('customer.subscription.')) {
      snapshot = await this.stripe.subscriptions.retrieve(object.id);
      if (snapshot.status === 'trialing') paidUntil = snapshot.trial_end;
    }
    if (event.type === 'invoice.paid') {
      const subscriptionId =
        object.parent?.subscription_details?.subscription || object.subscription;
      if (subscriptionId) {
        snapshot = await this.stripe.subscriptions.retrieve(
          typeof subscriptionId === 'string' ? subscriptionId : subscriptionId.id,
        );
        const periods = object.lines.data
          .filter(
            (l: any) => l.parent?.subscription_item_details?.subscription_item || l.subscription,
          )
          .map((l: any) => l.period?.end || 0);
        paidUntil = periods.length ? Math.max(...periods) : null;
      }
    }
    const affected: string[] = await this.db.tx(async (db) => {
      const inserted = await db.query(
        "INSERT INTO provider_events(id,provider) VALUES($1,'stripe') ON CONFLICT DO NOTHING RETURNING id",
        [event.id],
      );
      if (!inserted.rowCount) return [];
      if (
        event.type === 'checkout.session.completed' ||
        event.type === 'checkout.session.async_payment_succeeded'
      ) {
        const o = (
          await db.query('SELECT * FROM orders WHERE id=$1 FOR UPDATE', [object.metadata?.orderId])
        ).rows[0];
        if (!o) throw new BadRequestException('Sipariş bulunamadı.');
        if (
          object.client_reference_id !== o.id ||
          object.metadata?.userId !== o.user_id ||
          object.currency !== o.currency ||
          (o.checkout_id && o.checkout_id !== object.id)
        )
          throw new BadRequestException('Ödeme ve sipariş uyuşmuyor.');
        if (o.kind === 'credits') {
          if (object.amount_total !== o.amount_minor)
            throw new BadRequestException('Ödeme ve sipariş uyuşmuyor.');
          if (object.payment_status !== 'paid') return [];
          await creditOrder(db, o);
        } else if (
          object.mode !== 'subscription' ||
          !object.subscription ||
          !['paid', 'no_payment_required'].includes(object.payment_status) ||
          ![0, o.amount_minor].includes(object.amount_total)
        )
          throw new BadRequestException('Gold Plus aboneliği doğrulanamadı.');
        // Gold entitlement is granted by invoice.paid; Checkout redirect never grants it.
        await db.query('UPDATE orders SET status=$2,checkout_id=$3,payment_id=$4 WHERE id=$1', [
          o.id,
          o.kind === 'gold' && object.payment_status === 'no_payment_required'
            ? 'trialing'
            : 'paid',
          object.id,
          object.payment_intent || null,
        ]);
        if (o.kind === 'gold') await queueOrderConfirmation(db, o);
        return [o.user_id];
      }
      if (snapshot) {
        const uid = snapshot.metadata.userId;
        const orderId = snapshot.metadata.orderId;
        if (!uid || !orderId) return [];
        const order = (
          await db.query("SELECT * FROM orders WHERE id=$1 AND user_id=$2 AND kind='gold'", [
            orderId,
            uid,
          ])
        ).rows[0];
        const goldProduct = products().find((p) => p.id === 'gold')!;
        const subscriptionPriceIds = (snapshot.items?.data || []).map((x: any) => x.price?.id);
        if (
          !order ||
          order.amount_minor !== goldProduct.amount ||
          order.currency !== goldProduct.currency ||
          (subscriptionPriceIds.length && !subscriptionPriceIds.includes(goldProduct.priceId))
        )
          throw new BadRequestException('Gold Plus aboneliği siparişle uyuşmuyor.');
        let paidRenewal = false;
        if (event.type === 'invoice.paid') {
          if (
            object.currency !== order.currency ||
            ![0, order.amount_minor].includes(object.amount_paid)
          )
            throw new BadRequestException('Gold Plus yenileme tutarı uyuşmuyor.');
          paidRenewal = object.amount_paid === order.amount_minor;
        }
        const customer =
          typeof snapshot.customer === 'string' ? snapshot.customer : snapshot.customer.id;
        await db.query(
          `INSERT INTO subscriptions(id,user_id,customer_id,status,paid_until,trial_end,last_event_created)
           VALUES($1,$2,$3,$4,COALESCE(to_timestamp($5),'1970-01-01'::timestamptz),
             to_timestamp($6),$7)
           ON CONFLICT(id) DO UPDATE SET
             status=CASE WHEN EXCLUDED.last_event_created>=subscriptions.last_event_created
               THEN EXCLUDED.status ELSE subscriptions.status END,
             trial_end=CASE WHEN EXCLUDED.last_event_created>=subscriptions.last_event_created
               THEN EXCLUDED.trial_end ELSE subscriptions.trial_end END,
             last_event_created=GREATEST(subscriptions.last_event_created,EXCLUDED.last_event_created),
             customer_id=EXCLUDED.customer_id,
             paid_until=GREATEST(subscriptions.paid_until,EXCLUDED.paid_until),updated_at=now()`,
          [
            snapshot.id,
            uid,
            customer,
            snapshot.status,
            paidUntil,
            snapshot.trial_end || null,
            event.created,
          ],
        );
        if (
          snapshot.status === 'trialing' &&
          snapshot.trial_end &&
          !snapshot.cancel_at_period_end
        ) {
          await db.query(
            'UPDATE users SET gold_trial_used_at=COALESCE(gold_trial_used_at,now()) WHERE id=$1',
            [uid],
          );
          const locale = mailLocale(
            (await db.query('SELECT preferences FROM users WHERE id=$1', [uid])).rows[0],
          );
          const reminder = mails.trialReminder[locale](
            money(order.amount_minor, order.currency, locale),
            this.config.WEB_ORIGIN,
          );
          await db.query(
            `INSERT INTO mail_outbox(id,recipient,subject,body,next_at,reference)
             SELECT $1,email,$2,$3,GREATEST(now(),to_timestamp($4)-interval '48 hours'),$5
             FROM users WHERE id=$6
             ON CONFLICT(reference) WHERE reference IS NOT NULL DO UPDATE SET next_at=EXCLUDED.next_at,
               subject=EXCLUDED.subject,body=EXCLUDED.body`,
            [
              randomUUID(),
              reminder.subject,
              reminder.body,
              snapshot.trial_end,
              'gold-trial-reminder:' + snapshot.id,
              uid,
            ],
          );
        } else if (
          snapshot.cancel_at_period_end ||
          ['canceled', 'incomplete_expired'].includes(snapshot.status)
        ) {
          await db.query('DELETE FROM mail_outbox WHERE reference=$1 AND sent_at IS NULL', [
            'gold-trial-reminder:' + snapshot.id,
          ]);
        }
        if (paidRenewal)
          await grantGoldCredits(
            db,
            uid,
            object.id,
            this.config.GOLD_MONTHLY_CREDITS,
            order.currency,
          );
        return [uid];
      }
      if (event.type === 'charge.refunded' || event.type === 'charge.dispute.created') {
        const charge =
          event.type === 'charge.refunded'
            ? object
            : await this.stripe!.charges.retrieve(
                typeof object.charge === 'string' ? object.charge : object.charge.id,
              );
        const o = (
          await db.query('SELECT * FROM orders WHERE payment_id=$1', [charge.payment_intent])
        ).rows[0];
        let uid = o?.user_id;
        if (!uid && charge.customer)
          uid = (
            await db.query('SELECT user_id FROM subscriptions WHERE customer_id=$1 LIMIT 1', [
              typeof charge.customer === 'string' ? charge.customer : charge.customer.id,
            ])
          ).rows[0]?.user_id;
        if (uid) {
          await db.query('UPDATE users SET billing_hold=true WHERE id=$1', [uid]);
          await db.query('INSERT INTO audit_log(id,target_id,action,details) VALUES($1,$2,$3,$4)', [
            randomUUID(),
            uid,
            'payment_review',
            { eventId: event.id, type: event.type },
          ]);
          return [uid];
        }
      }
      return [];
    });
    if (affected.length) await this.events.publish(affected);
    return { received: true };
  }
  async portal(uid: string) {
    if (!this.stripe) {
      await this.db.query("UPDATE subscriptions SET status='canceled' WHERE user_id=$1", [uid]);
      await this.events.publish([uid]);
      return { complete: true };
    }
    const sub = (
      await this.db.query(
        'SELECT customer_id FROM subscriptions WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 1',
        [uid],
      )
    ).rows[0];
    if (!sub?.customer_id) throw new BadRequestException('Abonelik bulunamadı.');
    return {
      url: (
        await this.stripe.billingPortal.sessions.create({
          customer: sub.customer_id,
          return_url: this.config.WEB_ORIGIN + '/gold',
        })
      ).url,
    };
  }
  async cancelAll(uid: string) {
    const subs = (
      await this.db.query(
        "SELECT id FROM subscriptions WHERE user_id=$1 AND status NOT IN ('canceled','incomplete_expired')",
        [uid],
      )
    ).rows;
    for (const sub of subs) {
      if (this.stripe && !sub.id.startsWith('mock:'))
        await this.stripe.subscriptions.cancel(sub.id);
      await this.db.query("UPDATE subscriptions SET status='canceled' WHERE id=$1", [sub.id]);
    }
  }
}
