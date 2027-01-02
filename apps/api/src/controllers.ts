import {
  Controller,
  Get,
  Post,
  Patch,
  Put,
  Delete,
  Body,
  Param,
  Req,
  Res,
  UseGuards,
  BadRequestException,
  ForbiddenException,
  HttpException,
} from '@nestjs/common';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { AuthService, SessionGuard, AdminGuard, fromApp, sessionToken } from './auth.js';
import { settings } from './config.js';
import { Db } from './db.js';
import { Cache } from './redis.js';
import { State } from './state.js';
import { Calls } from './calls.js';
import { Matching } from './matching.js';
import { Social } from './social.js';
import { Billing } from './billing.js';
import { Push } from './push.js';
import { DirectCalls } from './direct-calls.js';
import { Swipe } from './swipe.js';
import { legalTexts } from './legal.js';
import { Account } from './account.js';
import { Support, SUPPORT_TOPICS } from './support.js';
import { Google } from './google.js';
import { Referrals } from './referrals.js';
import { Metrics } from './metrics.js';
import { Risk } from './risk.js';
import { Contracts } from './contracts.js';
import { localeOf } from './i18n.js';
import { mailLocale, mails, queueMail } from './mail.js';
import { Avatars, AVATAR_MAX_BYTES } from './avatars.js';
const OAUTH_COOKIE = 'anrufix_oauth';
const uuid = z.string().uuid();
const reportBody = z.object({
  reason: z.enum([
    'Rahatsız edici davranış',
    'Uygunsuz içerik',
    'Sahte hesap / Spam',
    'Reşit olmayan kullanıcı',
    'Diğer',
  ]),
  detail: z.string().max(500).default(''),
  block: z.boolean(),
});
const email = z.string().email().max(254);
const password = z.string().min(10).max(128);
const name = z.string().trim().min(2).max(30);
const language = z.enum(['Türkçe', 'Almanca', 'İngilizce']);
const country = z.enum(['Türkiye', 'Almanya', 'Diğer']);
/** Older app versions send neither language nor country. */
const signupDetails = {
  name,
  gender: z.enum(['Kadın', 'Erkek', 'Belirtmek istemiyorum']),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  keepBirthYear: z.boolean().optional(),
  adultConsent: z.literal(true),
  referralCode: z.string().max(16).optional(),
  language: language.optional(),
  country: country.optional(),
};
const parse = <T>(schema: z.ZodType<T>, v: unknown): T => {
  const result = schema.safeParse(v);
  if (!result.success)
    throw new BadRequestException(
      'Alanları kontrol et: ' + result.error.issues.map((i) => i.path.join('.')).join(', '),
    );
  return result.data;
};
const id = (v: string) => parse(uuid, v);
const searchBody = z.object({ searchId: uuid.optional() });
const totpCode = z
  .string()
  .transform((v) => v.replace(/\s/g, ''))
  .pipe(z.string().regex(/^\d{6}$/));
const secondFactor = z
  .string()
  .max(20)
  .transform((v) => v.replace(/\s/g, ''))
  .pipe(z.string().min(6));
function setSession(res: any, token: string) {
  res.cookie('anrufix_session', token, {
    httpOnly: true,
    secure: settings().COOKIE_SECURE === 'true',
    sameSite: 'lax',
    path: '/',
    maxAge: 14 * 86400000,
  });
}
/** The app keeps the token itself; a browser only ever gets it as an httpOnly cookie. */
function signedIn(req: any, res: any, token: string) {
  if (fromApp(req)) return { ok: true, session: token };
  setSession(res, token);
  return { ok: true };
}
function sendAvatar(res: any, image: Buffer) {
  res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' }).send(image);
}
async function limit(cache: Cache, key: string, max: number, seconds: number, message: string) {
  if (!(await cache.rate(key, max, seconds))) throw new HttpException(message, 429);
}
@Controller()
export class PublicController {
  constructor(
    private auth: AuthService,
    private billing: Billing,
    private db: Db,
    private cache: Cache,
    private google: Google,
    private contracts: Contracts,
  ) {}
  @Get('health') async health() {
    await this.db.query('SELECT 1');
    await this.cache.client.ping();
    return { ok: true };
  }
  @Get('health/worker') async workerHealth() {
    const health = await this.cache.workerHealth();
    if (!health.ok) throw new HttpException({ message: 'Worker yanıt vermiyor.', ...health }, 503);
    return health;
  }
  @Get('config') config() {
    const c = settings();
    const legal = legalTexts(c);
    const customLegal = [
      c.LEGAL_PRIVACY,
      c.LEGAL_TERMS,
      c.LEGAL_COMMUNITY,
      c.LEGAL_COOKIES,
      c.LEGAL_PAYMENTS,
      c.LEGAL_IMPRINT,
      c.LEGAL_SECURITY,
    ].every(Boolean);
    return {
      mediaDriver: c.MEDIA_DRIVER,
      paymentDriver: c.PAYMENT_DRIVER,
      goldTrialDays: c.GOLD_TRIAL_DAYS,
      goldMonthlyCredits: c.GOLD_MONTHLY_CREDITS,
      pushPublicKey: c.VAPID_PUBLIC_KEY,
      contactEmail: c.LEGAL_CONTACT_EMAIL,
      appStoreUrl: c.APP_STORE_URL,
      playStoreUrl: c.PLAY_STORE_URL,
      googleSignIn: this.google.enabled,
      // Mail then only reaches the test mailbox, never the person who signs up.
      mailTest: ['mailpit', 'localhost'].includes(c.SMTP_HOST),
      legalDraft: legal.legalDraft || !customLegal,
      legalVersion: legal.legalVersion,
      privacy: c.LEGAL_PRIVACY || legal.privacy,
      terms: c.LEGAL_TERMS || legal.terms,
      community: c.LEGAL_COMMUNITY || legal.community,
      cookies: c.LEGAL_COOKIES || legal.cookies,
      payments: c.LEGAL_PAYMENTS || legal.payments,
      imprint: c.LEGAL_IMPRINT || legal.imprint,
      security: c.LEGAL_SECURITY || legal.security,
    };
  }
  @Get('products') products() {
    return this.billing.catalog();
  }
  @Post('contracts') async contractRequest(@Req() r: any, @Body() b: unknown) {
    const p = parse(
      z.object({
        kind: z.enum(['cancel', 'withdraw']),
        name: z.string().trim().min(2).max(100),
        email,
        contract: z.string().trim().min(2).max(200),
        extraordinary: z.boolean().default(false),
        reason: z.string().trim().max(500).default(''),
        effectiveOn: z.iso.date().optional(),
      }),
      b,
    );
    const busy = 'Çok fazla talep. Biraz bekle.';
    await limit(this.cache, 'contract-ip:' + r.ip, 10, 3600, busy);
    await limit(this.cache, 'contract-mail:' + p.email.toLowerCase(), 4, 86400, busy);
    return this.contracts.create(p, localeOf(r));
  }
  @Post('auth/register') register(@Req() r: any, @Body() b: unknown) {
    const p = parse(z.object({ email, password, ...signupDetails }), b);
    return this.auth.register({ ...p, locale: localeOf(r) });
  }
  @Post('auth/login') async login(
    @Req() req: any,
    @Body() b: unknown,
    @Res({ passthrough: true }) res: any,
  ) {
    const p = parse(z.object({ email, password: z.string().max(128) }), b);
    await limit(
      this.cache,
      'login:' + p.email.toLowerCase(),
      10,
      900,
      'Çok fazla giriş denemesi. 15 dakika sonra tekrar dene veya parolanı sıfırla.',
    );
    const result = await this.auth.login(p.email, p.password);
    if ('challenge' in result) return { mfaRequired: true, challenge: result.challenge };
    return signedIn(req, res, result.token);
  }
  @Post('auth/mfa') async loginMfa(
    @Req() req: any,
    @Body() b: unknown,
    @Res({ passthrough: true }) res: any,
  ) {
    const p = parse(
      z.object({ challenge: z.string().regex(/^[a-f0-9]{64}$/), code: secondFactor }),
      b,
    );
    await limit(
      this.cache,
      'mfa:' + p.challenge,
      5,
      300,
      'Çok fazla hatalı kod. Yeniden giriş yap.',
    );
    return signedIn(req, res, await this.auth.loginMfa(p.challenge, p.code));
  }
  @Post('auth/email') confirmEmail(@Body() b: unknown) {
    return this.auth.consume(parse(z.object({ token: z.string().length(64) }), b).token, 'email');
  }
  @Post('auth/logout') async logout(@Req() req: any, @Res({ passthrough: true }) res: any) {
    await this.auth.logout(sessionToken(req));
    res.clearCookie('anrufix_session', { path: '/' });
    return { ok: true };
  }
  @Post('auth/forgot') async forgot(@Body() b: unknown) {
    const address = parse(z.object({ email }), b).email.toLowerCase();
    await limit(this.cache, 'mail:' + address, 3, 900, 'Çok sık istek gönderildi. Biraz bekle.');
    return this.auth.forgot(address);
  }
  @Post('auth/resend') async resend(@Body() b: unknown) {
    const address = parse(z.object({ email }), b).email.toLowerCase();
    await limit(this.cache, 'mail:' + address, 3, 900, 'Çok sık istek gönderildi. Biraz bekle.');
    return this.auth.resend(address);
  }
  @Post('auth/verify') verify(@Body() b: unknown) {
    return this.auth.consume(parse(z.object({ token: z.string().length(64) }), b).token, 'verify');
  }
  @Post('auth/reset') reset(@Body() b: unknown) {
    const p = parse(z.object({ token: z.string().length(64), password }), b);
    return this.auth.consume(p.token, 'reset', p.password);
  }
  @Get('auth/google') async googleStart(@Res() res: any) {
    const { url, state } = await this.google.start();
    res.cookie(OAUTH_COOKIE, state, {
      httpOnly: true,
      secure: settings().COOKIE_SECURE === 'true',
      sameSite: 'lax',
      path: '/api/auth/google',
      maxAge: 600000,
    });
    res.redirect(302, url);
  }
  @Get('auth/google/callback') async googleCallback(@Req() req: any, @Res() res: any) {
    const web = (query: Record<string, string>) =>
      new URL('/?' + new URLSearchParams(query), settings().WEB_ORIGIN).toString();
    const state = String(req.query.state || '');
    const bound = req.cookies?.[OAUTH_COOKIE];
    res.clearCookie(OAUTH_COOKIE, { path: '/api/auth/google' });
    if (!state || state !== bound || !req.query.code || req.query.error)
      return res.redirect(302, web({ auth: 'oauth-error' }));
    try {
      const identity = await this.google.finish(state, String(req.query.code));
      const result = await this.auth.oauthSignIn({ provider: 'google', ...identity });
      if ('signup' in result)
        return res.redirect(
          302,
          web({ auth: 'oauth-signup', token: result.signup, name: identity.name }),
        );
      if (result.challenge)
        return res.redirect(302, web({ auth: 'mfa', challenge: result.challenge }));
      setSession(res, result.token as string);
      return res.redirect(302, web({}));
    } catch (e) {
      if (!(e instanceof HttpException)) console.error('Google sign-in failed:', (e as any)?.name);
      return res.redirect(302, web({ auth: 'oauth-error' }));
    }
  }
  @Post('auth/oauth/complete') async oauthComplete(
    @Req() req: any,
    @Body() b: unknown,
    @Res({ passthrough: true }) res: any,
  ) {
    const p = parse(
      z.object({
        token: z.string().regex(/^[a-f0-9]{64}$/),
        ...signupDetails,
      }),
      b,
    );
    return signedIn(
      req,
      res,
      (await this.auth.completeOauthSignup(p.token, { ...p, locale: localeOf(req) })).token,
    );
  }
  @Post('webhooks/stripe') webhook(@Req() req: any) {
    if (!req.rawBody) throw new BadRequestException('Raw body missing.');
    return this.billing.webhook(req.rawBody, req.headers['stripe-signature']);
  }
}
@Controller()
@UseGuards(SessionGuard)
export class AppController {
  constructor(
    private state: State,
    private calls: Calls,
    private matching: Matching,
    private social: Social,
    private billing: Billing,
    private cache: Cache,
    private push: Push,
    private directCalls: DirectCalls,
    private swipe: Swipe,
    private account: Account,
    private auth: AuthService,
    private support: Support,
    private referrals: Referrals,
    private avatars: Avatars,
  ) {}
  @Post('support') async supportTicket(@Req() r: any, @Body() b: unknown) {
    await limit(this.cache, 'support:' + r.user.id, 5, 3600, 'Çok fazla talep. Biraz bekle.');
    const p = parse(
      z.object({
        topic: z.enum(SUPPORT_TOPICS),
        message: z.string().trim().min(10).max(2000),
      }),
      b,
    );
    return this.support.create(r.user.id, p.topic, p.message);
  }
  @Post('account/mfa/setup') async mfaSetup(@Req() r: any) {
    await limit(this.cache, 'mfa-setup:' + r.user.id, 10, 3600, 'Çok fazla deneme. Biraz bekle.');
    return this.auth.setupMfa(r.user.id);
  }
  @Post('account/mfa/enable') async mfaEnable(@Req() r: any, @Body() b: unknown) {
    await limit(this.cache, 'mfa-code:' + r.user.id, 10, 900, 'Çok fazla deneme. Biraz bekle.');
    return this.auth.enableMfa(r.user.id, parse(z.object({ code: totpCode }), b).code);
  }
  @Post('account/mfa/disable') async mfaDisable(@Req() r: any, @Body() b: unknown) {
    await limit(this.cache, 'mfa-code:' + r.user.id, 10, 900, 'Çok fazla deneme. Biraz bekle.');
    const p = parse(z.object({ password: z.string().max(128), code: secondFactor }), b);
    return this.auth.disableMfa(r.user.id, p.password, p.code);
  }
  @Post('account/mfa/recovery-codes') async mfaRecovery(@Req() r: any, @Body() b: unknown) {
    await limit(this.cache, 'mfa-code:' + r.user.id, 10, 900, 'Çok fazla deneme. Biraz bekle.');
    const p = parse(z.object({ password: z.string().max(128), code: totpCode }), b);
    return this.auth.regenerateRecoveryCodes(r.user.id, p.password, p.code);
  }
  @Post('account/email') async changeEmail(@Req() r: any, @Body() b: unknown) {
    await limit(this.cache, 'email-change:' + r.user.id, 3, 3600, 'Çok sık istek. Biraz bekle.');
    const p = parse(z.object({ email, password: z.string().max(128) }), b);
    return this.auth.requestEmailChange(r.user.id, p.email, p.password);
  }
  @Get('account/export') async exportData(@Req() r: any) {
    await limit(this.cache, 'export:' + r.user.id, 3, 3600, 'Saatte en fazla 3 kez indirilebilir.');
    return this.account.exportData(r.user.id);
  }
  @Get('bootstrap') bootstrap(@Req() r: any) {
    return this.state.bootstrap(r.user.id);
  }
  @Get('referral') referral(@Req() r: any) {
    return this.referrals.summary(r.user.id);
  }
  @Post('matching') join(@Req() r: any, @Body() b: unknown) {
    return this.matching.join(r.user.id, parse(searchBody, b ?? {}).searchId);
  }
  @Delete('matching') leave(@Req() r: any, @Body() b: unknown) {
    return this.matching.leave(r.user.id, parse(searchBody, b ?? {}).searchId);
  }
  @Post('swipe') swipeDeck(@Req() r: any) {
    return this.swipe.deck(r.user.id);
  }
  @Delete('swipe') leaveSwipe(@Req() r: any) {
    return this.swipe.leave(r.user.id);
  }
  @Get('swipe/photos/:version') async swipePhoto(
    @Req() r: any,
    @Param('version') version: string,
    @Res() res: any,
  ) {
    sendAvatar(res, await this.swipe.photo(r.user.id, id(version)));
  }
  @Post('swipe/:id/call') async swipeCall(@Req() r: any, @Param('id') target: string) {
    if (!(await this.cache.rate('swipe-call:' + r.user.id, 10, 60)))
      throw new BadRequestException('Çok sık arama yapıyorsun. Biraz bekle.');
    return this.swipe.call(r.user.id, id(target));
  }
  @Post('swipe/:id/report') async swipeReport(
    @Req() r: any,
    @Param('id') target: string,
    @Body() b: unknown,
  ) {
    await limit(this.cache, 'report:' + r.user.id, 10, 3600, 'Çok fazla bildirim. Biraz bekle.');
    const input = parse(reportBody, b);
    await this.swipe.assertSeen(r.user.id, id(target));
    return this.social.reportPerson(r.user.id, id(target), input);
  }
  @Post('calls/:id/token') token(@Req() r: any, @Param('id') call: string) {
    return this.calls.token(id(call), r.user.id);
  }
  @Post('calls/:id/ready') ready(@Req() r: any, @Param('id') call: string) {
    return this.calls.ready(id(call), r.user.id);
  }
  @Post('calls/:id/extend') extend(@Req() r: any, @Param('id') call: string, @Body() b: unknown) {
    return this.calls.extend(id(call), r.user.id, parse(z.object({ key: uuid }), b).key);
  }
  @Post('calls/:id/end') end(@Req() r: any, @Param('id') call: string) {
    return this.calls.end(id(call), r.user.id);
  }
  @Post('calls/:id/heart') async heart(
    @Req() r: any,
    @Param('id') call: string,
    @Body() b: unknown,
  ) {
    await limit(this.cache, 'heart:' + r.user.id, 30, 3600, 'Çok fazla istek. Biraz bekle.');
    const { intro } = parse(
      z.object({ intro: z.string().trim().max(160).default('') }).strict(),
      b ?? {},
    );
    return this.social.heart(r.user.id, id(call), intro);
  }
  @Delete('calls/:id/heart') withdrawHeart(@Req() r: any, @Param('id') call: string) {
    return this.social.heart(r.user.id, id(call), null);
  }
  @Post('calls/:id/reaction') async reaction(
    @Req() r: any,
    @Param('id') call: string,
    @Body() b: unknown,
  ) {
    if (!(await this.cache.rate('reaction:' + r.user.id, 10, 10)))
      throw new BadRequestException('Biraz bekle.');
    return this.calls.reaction(
      id(call),
      r.user.id,
      parse(z.object({ emoji: z.enum(['👋', '❤️', '😂', '👏', '🔥']) }), b).emoji,
    );
  }
  @Post('calls/:id/report') async report(
    @Req() r: any,
    @Param('id') call: string,
    @Body() b: unknown,
  ) {
    await limit(this.cache, 'report:' + r.user.id, 10, 3600, 'Çok fazla bildirim. Biraz bekle.');
    return this.social.report(r.user.id, id(call), parse(reportBody, b));
  }
  @Post('calls/:id/safety') safety(@Req() r: any, @Param('id') call: string, @Body() b: unknown) {
    return this.social.safety(
      r.user.id,
      id(call),
      parse(z.object({ uncomfortable: z.boolean() }), b).uncomfortable,
    );
  }
  @Post('calls/:id/rating') rate(@Req() r: any, @Param('id') call: string, @Body() b: unknown) {
    return this.social.rate(
      r.user.id,
      id(call),
      parse(z.object({ rating: z.number().int().min(1).max(5) }), b).rating,
    );
  }
  @Patch('profile') profile(@Req() r: any, @Body() b: unknown) {
    const p = parse(
      z
        .object({
          name,
          city: z.string().trim().max(60),
          country,
          bio: z.string().max(160),
          showBio: z.boolean(),
          showRegion: z.boolean(),
          language,
          gender: z.enum(['Kadın', 'Erkek', 'Belirtmek istemiyorum']),
        })
        .partial(),
      b,
    );
    // Older app versions tell people this text stays private, so their edits never publish it.
    if (p.bio !== undefined && p.showBio === undefined) p.showBio = false;
    return this.social.patch(r.user.id, 'profile', p);
  }
  @Put('profile/avatar') async setAvatar(@Req() r: any, @Body() b: unknown) {
    await limit(this.cache, 'avatar:' + r.user.id, 20, 3600, 'Çok fazla deneme. Biraz bekle.');
    const image = z.string().max(Math.ceil(AVATAR_MAX_BYTES / 3) * 4);
    return this.avatars.set(r.user.id, parse(z.object({ image }), b).image);
  }
  @Patch('profile/avatar') avatarVisibility(@Req() r: any, @Body() b: unknown) {
    const { swipeVisible } = parse(z.object({ swipeVisible: z.boolean() }), b);
    return this.avatars.showInSwipe(r.user.id, swipeVisible);
  }
  @Delete('profile/avatar') removeAvatar(@Req() r: any) {
    return this.avatars.remove(r.user.id);
  }
  @Get('avatars/:version') async avatar(
    @Req() r: any,
    @Param('version') version: string,
    @Res() res: any,
  ) {
    sendAvatar(res, await this.avatars.view(r.user.id, id(version)));
  }
  @Patch('preferences') preferences(@Req() r: any, @Body() b: unknown) {
    return this.social.patch(
      r.user.id,
      'preferences',
      parse(
        z
          .object({
            theme: z.enum(['light', 'dark', 'system']),
            notifications: z.boolean(),
            reduceMotion: z.boolean(),
            goldAutoExtend: z.boolean(),
            sounds: z.boolean(),
            vateHour: z.boolean(),
            ageAsked: z.boolean(),
            locale: z.enum(['tr', 'de', 'en']),
            onboarded: z.boolean(),
          })
          .partial(),
        b,
      ),
    );
  }
  @Patch('matching-preferences') preferencesMatch(@Req() r: any, @Body() b: unknown) {
    return this.social.patch(
      r.user.id,
      'matching',
      parse(
        z
          .object({
            language: z.enum(['Tümü', 'Türkçe', 'Almanca', 'İngilizce']),
            country: z.enum(['Tümü', 'Türkiye', 'Almanya']),
            gender: z.enum(['Karışık', 'Kadın', 'Erkek']),
            // Kilometres; null means no limit. Older app versions do not send it.
            distance: z.number().int().min(5).max(50).multipleOf(5).nullable().optional(),
            // Null on either side means open-ended.
            ageMin: z.number().int().min(18).max(56).nullable().optional(),
            ageMax: z.number().int().min(22).max(59).nullable().optional(),
          })
          .refine((v) => (v.ageMax ?? 60) - (v.ageMin ?? 18) >= 4, { path: ['ageMin'] }),
        b,
      ),
    );
  }
  @Put('birth-year') async birthYear(@Req() r: any, @Body() b: unknown) {
    const { year } = parse(z.object({ year: z.number().int().min(1900).max(2100) }), b);
    // Enough to fix a typing mistake, too few to keep switching ages.
    await limit(
      this.cache,
      'birth-year:' + r.user.id,
      3,
      30 * 86400,
      'Doğum yılını kısa sürede çok değiştirdin. Daha sonra dene.',
    );
    return this.social.setBirthYear(r.user.id, year);
  }
  @Delete('birth-year') noBirthYear(@Req() r: any) {
    return this.social.setBirthYear(r.user.id, null);
  }
  @Put('location') async locate(@Req() r: any, @Body() b: unknown) {
    // Also slows down anyone probing distances by moving their own location around.
    await limit(this.cache, 'location:' + r.user.id, 12, 3600, 'Çok fazla deneme. Biraz bekle.');
    return this.social.locate(
      r.user.id,
      parse(z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }), b),
    );
  }
  @Delete('location') unlocate(@Req() r: any) {
    return this.social.locate(r.user.id, null);
  }
  @Post('friends/:id/request') async request(@Req() r: any, @Param('id') target: string) {
    await limit(this.cache, 'friend:' + r.user.id, 30, 3600, 'Çok fazla istek. Biraz bekle.');
    return this.social.request(r.user.id, id(target));
  }
  @Post('friends/:id/call') async callFriend(@Req() r: any, @Param('id') target: string) {
    if (!(await this.cache.rate('direct-call:' + r.user.id, 5, 60)))
      throw new BadRequestException('Çok sık arama yapıyorsun. Biraz bekle.');
    return this.directCalls.invite(r.user.id, id(target));
  }
  @Post('call-invites/:id/accept') acceptCall(@Req() r: any, @Param('id') invite: string) {
    return this.directCalls.accept(r.user.id, id(invite));
  }
  @Delete('call-invites/:id') declineCall(@Req() r: any, @Param('id') invite: string) {
    return this.directCalls.decline(r.user.id, id(invite));
  }
  @Post('requests/:id/accept') accept(@Req() r: any, @Param('id') request: string) {
    return this.social.accept(r.user.id, id(request));
  }
  @Delete('requests/:id') decline(@Req() r: any, @Param('id') request: string) {
    return this.social.decline(r.user.id, id(request));
  }
  @Delete('friends/:id') remove(@Req() r: any, @Param('id') target: string) {
    return this.social.remove(r.user.id, id(target));
  }
  @Delete('blocks/:id') unblock(@Req() r: any, @Param('id') target: string) {
    return this.social.unblock(r.user.id, id(target));
  }
  @Post('push/subscriptions') subscribePush(@Req() r: any, @Body() b: unknown) {
    return this.push.subscribe(
      r.user.id,
      parse(
        z.object({
          endpoint: z.string().url().max(2048).startsWith('https://'),
          keys: z.object({
            p256dh: z.string().min(20).max(200),
            auth: z.string().min(8).max(100),
          }),
        }),
        b,
      ),
    );
  }
  @Delete('push/subscriptions') unsubscribePush(@Req() r: any, @Body() b: unknown) {
    return this.push.unsubscribe(
      r.user.id,
      parse(z.object({ endpoint: z.string().url().max(2048).startsWith('https://') }), b).endpoint,
    );
  }
  @Post('billing/checkout') checkout(@Req() r: any, @Body() b: unknown) {
    const p = parse(
      z.object({
        productId: z.enum(['small', 'medium', 'large', 'gold']),
        key: uuid,
        withdrawalConsent: z.literal(true),
      }),
      b,
    );
    return this.billing.checkout(r.user.id, p.productId, p.key, true);
  }
  @Post('billing/portal') portal(@Req() r: any) {
    return this.billing.portal(r.user.id);
  }
  @Delete('account') async delete(@Req() r: any, @Body() b: unknown) {
    await limit(this.cache, 'delete:' + r.user.id, 5, 900, 'Çok fazla deneme. 15 dakika bekle.');
    return this.social.deleteAccount(
      r.user.id,
      parse(z.object({ password: z.string().max(128) }), b).password,
    );
  }
}
@Controller('admin')
@UseGuards(SessionGuard, AdminGuard)
export class AdminController {
  constructor(
    private db: Db,
    private calls: Calls,
    private support: Support,
    private metrics: Metrics,
    private risk: Risk,
    private avatars: Avatars,
    private contracts: Contracts,
  ) {}
  @Get('contracts') contractRequests() {
    return this.contracts.list('open');
  }
  @Patch('contracts/:id') closeContract(
    @Req() r: any,
    @Param('id') request: string,
    @Body() b: unknown,
  ) {
    const p = parse(z.object({ note: z.string().trim().max(500).optional() }), b ?? {});
    return this.contracts.close(r.user.id, id(request), p.note);
  }
  @Get('avatars/:version') async avatar(@Param('version') version: string, @Res() res: any) {
    sendAvatar(res, await this.avatars.adminView(id(version)));
  }
  @Delete('users/:id/avatar') removeAvatar(@Req() r: any, @Param('id') target: string) {
    return this.avatars.adminRemove(r.user.id, id(target));
  }
  @Get('risk') riskSignals() {
    return this.risk.list();
  }
  @Get('metrics') dailyMetrics(@Req() r: any) {
    const days = Math.min(90, Math.max(1, Number(r.query.days) || 30));
    return this.metrics.summary(days);
  }
  @Get('support') supportTickets(@Req() r: any) {
    const status =
      r.query.status === 'closed' ? 'closed' : r.query.status === 'all' ? null : 'open';
    return this.support.list(status);
  }
  @Patch('support/:id') closeTicket(
    @Req() r: any,
    @Param('id') ticket: string,
    @Body() b: unknown,
  ) {
    const p = parse(z.object({ note: z.string().trim().max(500).optional() }), b ?? {});
    return this.support.close(r.user.id, id(ticket), p.note);
  }
  @Get('reports') async reports(@Req() r: any) {
    const status =
      r.query.status === 'resolved' ? 'resolved' : r.query.status === 'all' ? null : 'open';
    return (
      await this.db.query(
        `SELECT r.id,r.reason,r.detail,r.status,r.created_at,r.target_id,r.reporter_id,
                r.resolution_note,r.resolved_at,
                t.profile->>'name' AS target_name,t.status AS target_status,
                t.suspension_reason AS target_suspension_reason,
                (SELECT version FROM avatars WHERE user_id=t.id) AS target_avatar,
                CASE WHEN t.profile->'showBio'='true'::jsonb THEN t.profile->>'bio' END AS target_bio,
                rp.profile->>'name' AS reporter_name,
                rs.profile->>'name' AS resolved_by_name,
                c.created_at AS call_created_at,c.started_at AS call_started_at,
                GREATEST(0,EXTRACT(EPOCH FROM (c.ended_at-c.started_at)))::int AS call_duration,
                (SELECT COUNT(*)::int FROM reports x WHERE x.target_id=r.target_id) AS target_report_count,
                (SELECT COUNT(DISTINCT x.reporter_id)::int FROM reports x WHERE x.target_id=r.target_id) AS target_reporter_count
         FROM reports r
         JOIN users t ON t.id=r.target_id
         JOIN users rp ON rp.id=r.reporter_id
         LEFT JOIN users rs ON rs.id=r.resolved_by
         LEFT JOIN calls c ON c.id=r.call_id
         WHERE $1::text IS NULL OR r.status=$1
         ORDER BY (r.status='open' AND r.reason='Reşit olmayan kullanıcı') DESC, r.created_at DESC
         LIMIT 100`,
        [status],
      )
    ).rows;
  }
  @Patch('reports/:id') async resolve(
    @Req() r: any,
    @Param('id') report: string,
    @Body() b: unknown,
  ) {
    const p = parse(
      z.object({
        status: z.enum(['open', 'resolved']),
        note: z.string().trim().max(500).optional(),
      }),
      b,
    );
    await this.db.tx(async (db) => {
      const updated = await db.query(
        `UPDATE reports SET status=$2,
           resolution_note=CASE WHEN $2='resolved' THEN $3 END,
           resolved_by=CASE WHEN $2='resolved' THEN $4::uuid END,
           resolved_at=CASE WHEN $2='resolved' THEN now() END
         WHERE id=$1`,
        [id(report), p.status, p.note || null, r.user.id],
      );
      if (!updated.rowCount) throw new BadRequestException('Rapor bulunamadı.');
      await db.query('INSERT INTO audit_log(id,actor_id,action,details) VALUES($1,$2,$3,$4)', [
        randomUUID(),
        r.user.id,
        'report_update',
        { report, status: p.status, note: p.note || null },
      ]);
    });
    return { ok: true };
  }
  @Get('audit') async audit() {
    return (
      await this.db.query(
        `SELECT a.id,a.action,a.details,a.created_at,
                actor.profile->>'name' AS actor_name,target.profile->>'name' AS target_name
         FROM audit_log a
         LEFT JOIN users actor ON actor.id=a.actor_id
         LEFT JOIN users target ON target.id=a.target_id
         ORDER BY a.created_at DESC LIMIT 100`,
      )
    ).rows;
  }
  @Get('users') async users(@Req() r: any) {
    const q = String(r.query.q || '').slice(0, 100);
    return (
      await this.db.query(
        `SELECT u.id,u.email,u.profile,u.credits,u.status,u.billing_hold,u.role,u.suspension_reason,
                u.mfa_enabled,(SELECT version FROM avatars WHERE user_id=u.id) AS avatar,
                (SELECT COUNT(*)::int FROM reports x WHERE x.target_id=u.id) AS report_count
         FROM users u WHERE u.email ILIKE $1 OR u.profile->>'name' ILIKE $1
         ORDER BY u.created_at DESC LIMIT 50`,
        ['%' + q + '%'],
      )
    ).rows;
  }
  @Patch('users/:id') async update(@Req() r: any, @Param('id') target: string, @Body() b: unknown) {
    const p = parse(
      z.object({
        status: z.enum(['active', 'suspended']).optional(),
        billingHold: z.boolean().optional(),
        reason: z.string().trim().min(5).max(500).optional(),
      }),
      b,
    );
    id(target);
    if (target === r.user.id && p.status === 'suspended')
      throw new ForbiddenException('Kendini askıya alamazsın.');
    if (p.status === 'suspended' && !p.reason)
      throw new BadRequestException('Askıya alma gerekçesi yaz (en az 5 karakter).');
    const call = await this.db.tx(async (db) => {
      const u = (await db.query('SELECT * FROM users WHERE id=$1 FOR UPDATE', [target])).rows[0];
      if (!u || u.status === 'deleted') throw new BadRequestException('Hesap bulunamadı.');
      await db.query(
        `UPDATE users SET status=COALESCE($2,status),billing_hold=COALESCE($3,billing_hold),
           suspension_reason=CASE WHEN $2='suspended' THEN $4 WHEN $2='active' THEN NULL
             ELSE suspension_reason END
         WHERE id=$1`,
        [target, p.status ?? null, p.billingHold ?? null, p.reason ?? null],
      );
      if (p.status === 'suspended') {
        await db.query('DELETE FROM sessions WHERE user_id=$1', [target]);
        await db.query('UPDATE users SET seeking=false WHERE id=$1', [target]);
        await queueMail(
          db,
          u.email,
          mails.suspended[mailLocale(u)](
            p.reason!,
            new Date().toISOString().slice(0, 10),
            settings().LEGAL_CONTACT_EMAIL,
          ),
        );
      }
      await db.query(
        'INSERT INTO audit_log(id,actor_id,target_id,action,details) VALUES($1,$2,$3,$4,$5)',
        [randomUUID(), r.user.id, target, 'account_review', p],
      );
      return u.active_call_id;
    });
    if (call && (p.status === 'suspended' || p.billingHold))
      await this.calls.end(call, undefined, 'restricted');
    return { ok: true };
  }
  @Post('users/:id/mfa-reset') async resetMfa(
    @Req() r: any,
    @Param('id') target: string,
    @Body() b: unknown,
  ) {
    const p = parse(z.object({ reason: z.string().trim().min(10).max(500) }), b);
    id(target);
    if (target === r.user.id)
      throw new ForbiddenException('Kendi 2FA ayarını Ayarlar sayfasından değiştir.');
    await this.db.tx(async (db) => {
      const u = (await db.query('SELECT * FROM users WHERE id=$1 FOR UPDATE', [target])).rows[0];
      if (!u || u.status === 'deleted') throw new BadRequestException('Hesap bulunamadı.');
      if (!u.mfa_enabled) throw new BadRequestException('Bu hesapta 2FA açık değil.');
      await db.query(
        'UPDATE users SET mfa_enabled=false,mfa_secret=NULL,mfa_pending_secret=NULL WHERE id=$1',
        [target],
      );
      await db.query('DELETE FROM mfa_recovery_codes WHERE user_id=$1', [target]);
      await db.query('DELETE FROM sessions WHERE user_id=$1', [target]);
      await queueMail(db, u.email, mails.mfaReset[mailLocale(u)](settings().LEGAL_CONTACT_EMAIL));
      await db.query(
        'INSERT INTO audit_log(id,actor_id,target_id,action,details) VALUES($1,$2,$3,$4,$5)',
        [randomUUID(), r.user.id, target, 'mfa_reset', { reason: p.reason }],
      );
    });
    return { ok: true };
  }
}
