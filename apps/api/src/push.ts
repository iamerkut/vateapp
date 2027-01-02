import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import webpush from 'web-push';
import { Db } from './db.js';
import { settings } from './config.js';
import type { Locale } from './i18n.js';

const PUSH_TEXT = {
  tr: {
    friend: 'Yeni bir arkadaşlık isteğin var.',
    call: '{name} seni arıyor.',
    missed: '{name} seni aradı. Cevapsız arama.',
    vateHour: 'Vate Saati birazdan başlıyor. Yeni biriyle tanışmaya hazır mısın?',
  },
  de: {
    friend: 'Du hast eine neue Freundschaftsanfrage.',
    call: '{name} ruft dich an.',
    missed: 'Verpasster Anruf von {name}.',
    vateHour: 'Gleich beginnt die Vate-Stunde. Lust, jemanden kennenzulernen?',
  },
  en: {
    friend: 'You have a new friend request.',
    call: '{name} is calling you.',
    missed: 'Missed call from {name}.',
    vateHour: 'Vate Hour starts soon. Ready to meet someone new?',
  },
};

type SubscriptionInput = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

@Injectable()
export class Push {
  private readonly config = settings();

  constructor(private db: Db) {
    if (this.enabled)
      webpush.setVapidDetails(
        this.config.VAPID_SUBJECT,
        this.config.VAPID_PUBLIC_KEY,
        this.config.VAPID_PRIVATE_KEY,
      );
  }

  get enabled() {
    return !!(this.config.VAPID_PUBLIC_KEY && this.config.VAPID_PRIVATE_KEY);
  }

  async subscribe(uid: string, input: SubscriptionInput) {
    if (!this.enabled) throw new ServiceUnavailableException('Push bildirimleri yapılandırılmadı.');
    await this.db.query(
      `INSERT INTO push_subscriptions(id,user_id,endpoint,p256dh,auth)
       VALUES($1,$2,$3,$4,$5)
       ON CONFLICT(endpoint) DO UPDATE
       SET user_id=EXCLUDED.user_id,p256dh=EXCLUDED.p256dh,auth=EXCLUDED.auth,updated_at=now()`,
      [randomUUID(), uid, input.endpoint, input.keys.p256dh, input.keys.auth],
    );
    return { ok: true };
  }

  async unsubscribe(uid: string, endpoint: string) {
    await this.db.query('DELETE FROM push_subscriptions WHERE user_id=$1 AND endpoint=$2', [
      uid,
      endpoint,
    ]);
    return { ok: true };
  }

  async friendRequest(uid: string) {
    await this.send(uid, 'friend', {}, { url: '/?open=friends', tag: 'friend-request', ttl: 3600 });
  }

  async directCall(uid: string, callerName: string, inviteId: string) {
    await this.send(
      uid,
      'call',
      { name: callerName },
      { url: '/', tag: 'call-' + inviteId, ttl: 30, kind: 'call' },
    );
  }

  /** Replaces the ringing notification of the same invite on the device. */
  async missedCall(uid: string, callerName: string, inviteId: string) {
    await this.send(
      uid,
      'missed',
      { name: callerName },
      { url: '/?open=friends', tag: 'call-' + inviteId, ttl: 3600 },
    );
  }

  async vateHour(uid: string) {
    await this.send(uid, 'vateHour', {}, { url: '/', tag: 'vate-hour', ttl: 600 });
  }

  private async send(
    uid: string,
    text: keyof typeof PUSH_TEXT.tr,
    vars: Record<string, string>,
    options: { url: string; tag: string; ttl: number; kind?: string },
  ) {
    if (!this.enabled) return;
    try {
      const subscriptions = (
        await this.db.query(
          `SELECT ps.*,u.preferences->>'locale' AS locale FROM push_subscriptions ps
           JOIN users u ON u.id=ps.user_id
           WHERE ps.user_id=$1 AND u.status='active'
             AND COALESCE((u.preferences->>'notifications')::boolean,true)`,
          [uid],
        )
      ).rows;
      await Promise.all(
        subscriptions.map(async (subscription) => {
          const locale = (subscription.locale in PUSH_TEXT ? subscription.locale : 'tr') as Locale;
          const payload = JSON.stringify({
            title: 'Vateapp',
            body: PUSH_TEXT[locale][text].replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? ''),
            url: options.url,
            tag: options.tag,
            kind: options.kind,
          });
          try {
            await webpush.sendNotification(
              {
                endpoint: subscription.endpoint,
                keys: { p256dh: subscription.p256dh, auth: subscription.auth },
              },
              payload,
              { TTL: options.ttl, urgency: 'high', timeout: 5000 },
            );
          } catch (error: any) {
            if (error?.statusCode === 404 || error?.statusCode === 410)
              await this.db.query('DELETE FROM push_subscriptions WHERE id=$1', [subscription.id]);
            else
              console.error('Push notification delivery failed:', error?.statusCode || 'network');
          }
        }),
      );
    } catch {
      console.error('Push notification delivery unavailable.');
    }
  }
}
