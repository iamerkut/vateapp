import { z } from 'zod';
import { LEGAL_VERSION } from './legal.js';
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3001),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  WEB_ORIGIN: z.string().url(),
  COOKIE_SECURE: z.enum(['true', 'false']).default('false'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  MEDIA_DRIVER: z.enum(['mock', 'livekit']).default('livekit'),
  PAYMENT_DRIVER: z.enum(['mock', 'stripe']).default('stripe'),
  LIVEKIT_URL: z.string().default(''),
  LIVEKIT_API_KEY: z.string().default(''),
  LIVEKIT_API_SECRET: z.string().default(''),
  STRIPE_SECRET_KEY: z.string().default(''),
  STRIPE_WEBHOOK_SECRET: z.string().default(''),
  STRIPE_CURRENCY: z.string().default('try'),
  STRIPE_PRICE_SMALL: z.string().default(''),
  STRIPE_PRICE_MEDIUM: z.string().default(''),
  STRIPE_PRICE_LARGE: z.string().default(''),
  STRIPE_PRICE_GOLD: z.string().default(''),
  CREDITS_SMALL_AMOUNT_MINOR: z.coerce.number().int().positive().default(3990),
  CREDITS_MEDIUM_AMOUNT_MINOR: z.coerce.number().int().positive().default(9990),
  CREDITS_LARGE_AMOUNT_MINOR: z.coerce.number().int().positive().default(19990),
  APP_STORE_URL: z
    .string()
    .regex(/^(https:\/\/apps\.apple\.com\/.+)?$/)
    .default(''),
  PLAY_STORE_URL: z
    .string()
    .regex(/^(https:\/\/play\.google\.com\/.+)?$/)
    .default(''),
  STRIPE_GOLD_CURRENCY: z.string().default('eur'),
  STRIPE_GOLD_AMOUNT_MINOR: z.coerce.number().int().positive().default(1400),
  GOLD_TRIAL_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  RATE_LIMIT_API_PER_MIN: z.coerce.number().int().min(30).max(1000000).default(300),
  RATE_LIMIT_AUTH_PER_MIN: z.coerce.number().int().min(5).max(1000000).default(25),
  /** Start of the daily meeting hour, on the Berlin clock. */
  VATE_HOUR: z.coerce.number().int().min(0).max(23).default(21),
  REFERRAL_CREDITS: z.coerce.number().int().min(0).max(20).default(3),
  REFERRAL_MONTHLY_CAP: z.coerce.number().int().min(0).max(100).default(10),
  GOLD_MONTHLY_CREDITS: z.coerce.number().int().min(0).max(1000).default(10),
  RETENTION_CALL_DAYS: z.coerce.number().int().min(30).max(3650).default(180),
  RETENTION_REPORT_DAYS: z.coerce.number().int().min(30).max(3650).default(365),
  RETENTION_AUDIT_DAYS: z.coerce.number().int().min(90).max(3650).default(730),
  RETENTION_PROVIDER_EVENT_DAYS: z.coerce.number().int().min(30).max(3650).default(90),
  MFA_ENCRYPTION_KEY: z.string().default(''),
  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().default(1025),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),
  SMTP_FROM: z.string().default('Vateapp <noreply@localhost>'),
  VAPID_SUBJECT: z.string().default('mailto:noreply@localhost'),
  VAPID_PUBLIC_KEY: z.string().default(''),
  VAPID_PRIVATE_KEY: z.string().default(''),
  LEGAL_OPERATOR_NAME: z.string().default(''),
  LEGAL_OPERATOR_ADDRESS: z.string().default(''),
  LEGAL_CONTACT_EMAIL: z.string().default(''),
  LEGAL_DPO_EMAIL: z.string().default(''),
  LEGAL_MANAGING_DIRECTOR: z.string().default(''),
  LEGAL_REGISTER: z.string().default(''),
  LEGAL_VAT_ID: z.string().default(''),
  LEGAL_APPROVED_VERSION: z.string().default(''),
  LEGAL_PRIVACY: z.string().default(''),
  LEGAL_TERMS: z.string().default(''),
  LEGAL_COMMUNITY: z.string().default(''),
  LEGAL_COOKIES: z.string().default(''),
  LEGAL_PAYMENTS: z.string().default(''),
  LEGAL_IMPRINT: z.string().default(''),
  LEGAL_SECURITY: z.string().default(''),
});
export type Settings = z.infer<typeof schema>;
let cached: Settings;
export function settings(): Settings {
  if (cached) return cached;
  const c = schema.parse(process.env);
  if (
    c.NODE_ENV === 'production' &&
    (c.MEDIA_DRIVER !== 'livekit' ||
      c.PAYMENT_DRIVER !== 'stripe' ||
      c.COOKIE_SECURE !== 'true' ||
      !c.WEB_ORIGIN.startsWith('https://'))
  )
    throw new Error('Production requires real providers, HTTPS and secure cookies.');
  if (c.NODE_ENV === 'production' && c.MFA_ENCRYPTION_KEY.length < 32)
    throw new Error('Production requires MFA_ENCRYPTION_KEY with at least 32 characters.');
  if (
    c.MEDIA_DRIVER === 'livekit' &&
    (!c.LIVEKIT_URL || !c.LIVEKIT_API_KEY || !c.LIVEKIT_API_SECRET)
  )
    throw new Error('LiveKit credentials missing.');
  if (
    c.PAYMENT_DRIVER === 'stripe' &&
    (!c.STRIPE_SECRET_KEY ||
      !c.STRIPE_WEBHOOK_SECRET ||
      ![
        c.STRIPE_PRICE_SMALL,
        c.STRIPE_PRICE_MEDIUM,
        c.STRIPE_PRICE_LARGE,
        c.STRIPE_PRICE_GOLD,
      ].every(Boolean))
  )
    throw new Error('Stripe keys/price IDs missing.');
  if (!!c.GOOGLE_CLIENT_ID !== !!c.GOOGLE_CLIENT_SECRET)
    throw new Error('Google client ID and secret must be configured together.');
  if (!!c.VAPID_PUBLIC_KEY !== !!c.VAPID_PRIVATE_KEY)
    throw new Error('VAPID public and private keys must be configured together.');
  if (
    c.NODE_ENV === 'production' &&
    (![
      c.LEGAL_OPERATOR_NAME,
      c.LEGAL_OPERATOR_ADDRESS,
      c.LEGAL_CONTACT_EMAIL,
      c.LEGAL_MANAGING_DIRECTOR,
      c.LEGAL_REGISTER,
    ].every(Boolean) ||
      ![
        c.LEGAL_PRIVACY,
        c.LEGAL_TERMS,
        c.LEGAL_COMMUNITY,
        c.LEGAL_COOKIES,
        c.LEGAL_PAYMENTS,
        c.LEGAL_IMPRINT,
        c.LEGAL_SECURITY,
      ].every(Boolean) ||
      c.LEGAL_APPROVED_VERSION !== LEGAL_VERSION)
  )
    throw new Error('Production requires completed and approved legal documents.');
  cached = c;
  return c;
}
export const products = () => {
  const c = settings();
  return [
    {
      id: 'small',
      kind: 'credits',
      credits: 20,
      amount: c.CREDITS_SMALL_AMOUNT_MINOR,
      currency: c.STRIPE_CURRENCY,
      priceId: c.STRIPE_PRICE_SMALL,
      label: 'Biraz daha sohbet',
    },
    {
      id: 'medium',
      kind: 'credits',
      credits: 60,
      amount: c.CREDITS_MEDIUM_AMOUNT_MINOR,
      currency: c.STRIPE_CURRENCY,
      priceId: c.STRIPE_PRICE_MEDIUM,
      label: 'Sohbete yer aç',
    },
    {
      id: 'large',
      kind: 'credits',
      credits: 150,
      amount: c.CREDITS_LARGE_AMOUNT_MINOR,
      currency: c.STRIPE_CURRENCY,
      priceId: c.STRIPE_PRICE_LARGE,
      label: 'Uzun uzun konuş',
    },
    {
      id: 'gold',
      kind: 'gold',
      credits: c.GOLD_MONTHLY_CREDITS,
      amount: c.STRIPE_GOLD_AMOUNT_MINOR,
      currency: c.STRIPE_GOLD_CURRENCY,
      priceId: c.STRIPE_PRICE_GOLD,
      label: 'Gold Plus aylık',
    },
  ];
};
