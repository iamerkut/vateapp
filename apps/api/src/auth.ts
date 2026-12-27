import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import {
  createHash,
  randomBytes,
  randomUUID,
  scrypt as scryptCb,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';
import { Db, user, type SQL } from './db.js';
import { settings } from './config.js';
import { LEGAL_VERSION } from './legal.js';
import { Cache } from './redis.js';
import {
  isRecoveryCode,
  newRecoveryCodes,
  newTotpSecret,
  normalizeRecoveryCode,
  openSecret,
  otpauthUri,
  sealSecret,
  verifyTotp,
} from './totp.js';
import { ageOn, MINIMUM_AGE } from './age.js';
import { recordReferral } from './referrals.js';
type TokenPurpose = 'verify' | 'reset' | 'email';
const UNDERAGE = 'Vateapp yalnız 18 yaş ve üzeri kişiler içindir.';
const scrypt = promisify(scryptCb);
let dummyHash: Promise<string> | undefined;
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const key = (await scrypt(password, salt, 64)) as Buffer;
  return salt + ':' + key.toString('hex');
}
export async function checkPassword(password: string, hash: string | null) {
  if (!hash) return false;
  const [salt, key] = hash.split(':');
  if (!salt || !key) return false;
  const actual = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(key, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export const NO_PASSWORD =
  'Hesabında parola yok. Önce girişteki “Parolamı unuttum” ile bir parola oluştur.';
export async function assertPassword(password: string, hash: string | null) {
  if (!hash) throw new BadRequestException(NO_PASSWORD);
  if (!(await checkPassword(password, hash))) throw new UnauthorizedException('Parola hatalı.');
}
/** Origins of the installed Android and iOS apps; no website can be served from them. */
export const APP_ORIGINS = ['https://localhost', 'capacitor://localhost'];
export const fromApp = (req: any) => APP_ORIGINS.includes(req.headers?.origin);
/**
 * The website signs in with an httpOnly cookie, the app with a header (or the socket handshake).
 * An app origin never gets to use a cookie, so a page on a visitor's own machine gains nothing.
 */
export function sessionToken(req: any, handshake?: unknown) {
  if (fromApp(req)) {
    const token = handshake ?? req.headers['x-vate-session'];
    return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token) ? token : undefined;
  }
  return (
    req.cookies?.anrufix_session ||
    req.headers?.cookie?.match(/(?:^|;\s*)anrufix_session=([a-f0-9]{64})/)?.[1]
  );
}
@Injectable()
export class AuthService {
  constructor(
    private db: Db,
    private cache: Cache,
  ) {}
  async session(token?: string) {
    if (!token) return null;
    return (
      (
        await this.db.query(
          `SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND u.status='active'`,
          [digest(token)],
        )
      ).rows[0] || null
    );
  }
  async issue(id: string) {
    const token = randomBytes(32).toString('hex');
    await this.db.query(
      "INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '14 days')",
      [digest(token), id],
    );
    return token;
  }
  async sendToken(db: SQL, u: any, purpose: TokenPurpose, newEmail?: string) {
    const raw = randomBytes(32).toString('hex');
    await db.query('DELETE FROM auth_tokens WHERE user_id=$1 AND purpose=$2', [u.id, purpose]);
    await db.query(
      "INSERT INTO auth_tokens(token_hash,user_id,purpose,expires_at,payload) VALUES($1,$2,$3,now()+interval '30 minutes',$4)",
      [digest(raw), u.id, purpose, newEmail || null],
    );
    const url = new URL(settings().WEB_ORIGIN);
    url.searchParams.set('auth', purpose);
    url.searchParams.set('token', raw);
    await db.query('INSERT INTO mail_outbox(id,recipient,subject,body) VALUES($1,$2,$3,$4)', [
      randomUUID(),
      newEmail || u.email,
      {
        verify: 'Vateapp e-posta doğrulama',
        reset: 'Vateapp parola yenileme',
        email: 'Vateapp yeni e-posta adresini onayla',
      }[purpose],
      'Bu bağlantı 30 dakika geçerlidir: ' + url.toString(),
    ]);
  }
  private async assertAdult(email: string, birthDate: string) {
    const emailKey = 'underage:' + digest(email.toLowerCase());
    if (await this.cache.client.get(emailKey)) throw new ForbiddenException(UNDERAGE);
    const age = ageOn(birthDate);
    if (age === null || age > 120) throw new BadRequestException('Geçerli bir doğum tarihi gir.');
    if (age < MINIMUM_AGE) {
      await this.cache.client.set(emailKey, '1', 'EX', 30 * 86400);
      throw new ForbiddenException(UNDERAGE);
    }
  }
  private async insertUser(
    db: SQL,
    input: { email: string; name: string; gender: string; referralCode?: string },
    passwordHash: string | null,
    verified: boolean,
  ) {
    const id = randomUUID();
    try {
      await db.query(
        'INSERT INTO users(id,email,password_hash,profile,adult_confirmed_at,email_verified,terms_version) VALUES($1,$2,$3,$4,now(),$5,$6)',
        [
          id,
          input.email.toLowerCase(),
          passwordHash,
          {
            name: input.name,
            city: '',
            country: 'Türkiye',
            bio: '',
            showRegion: true,
            language: 'Türkçe',
            gender: input.gender,
          },
          verified,
          LEGAL_VERSION,
        ],
      );
    } catch (e: any) {
      if (e.code === '23505') throw new ConflictException('Bu e-posta ile kayıt oluşturulamıyor.');
      throw e;
    }
    await recordReferral(db, id, input.referralCode);
    return id;
  }
  async register(input: any) {
    await this.assertAdult(input.email, input.birthDate);
    const passwordHash = await hashPassword(input.password);
    return this.db.tx(async (db) => {
      const id = await this.insertUser(db, input, passwordHash, false);
      const u = await user(db, id);
      await this.sendToken(db, u, 'verify');
      return { message: 'Doğrulama bağlantısı e-postana gönderildi.' };
    });
  }
  private async signedIn(u: any) {
    if (u.mfa_enabled) {
      const challenge = randomBytes(32).toString('hex');
      await this.cache.client.set('mfa:challenge:' + digest(challenge), u.id, 'EX', 300);
      return { challenge };
    }
    return { token: await this.issue(u.id) };
  }
  /**
   * Signs in with a provider identity whose email the provider has verified. Links an existing
   * account with the same email; an unverified password account loses its password because its
   * owner never proved control of the address.
   */
  async oauthSignIn(identity: {
    provider: 'google';
    subject: string;
    email: string;
    name: string;
  }) {
    const email = identity.email.toLowerCase();
    const linked = await this.db.tx(async (db) => {
      let u = (
        await db.query(
          `SELECT u.* FROM oauth_identities o JOIN users u ON u.id=o.user_id
           WHERE o.provider=$1 AND o.subject=$2 FOR UPDATE OF u`,
          [identity.provider, identity.subject],
        )
      ).rows[0];
      if (!u) {
        u = (await db.query('SELECT * FROM users WHERE email=$1 FOR UPDATE', [email])).rows[0];
        if (!u) return null;
        if (u.status === 'active') {
          if (!u.email_verified)
            await db.query('UPDATE users SET email_verified=true,password_hash=NULL WHERE id=$1', [
              u.id,
            ]);
          await db.query(
            'INSERT INTO oauth_identities(provider,subject,user_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
            [identity.provider, identity.subject, u.id],
          );
          await db.query(
            'INSERT INTO audit_log(id,actor_id,target_id,action,details) VALUES($1,$2,$2,$3,$4)',
            [randomUUID(), u.id, 'oauth_linked', { provider: identity.provider }],
          );
        }
      }
      return u;
    });
    if (linked) {
      if (linked.status !== 'active') throw new ForbiddenException('Bu hesapla giriş yapılamıyor.');
      return this.signedIn(linked);
    }
    const signup = randomBytes(32).toString('hex');
    await this.cache.client.set(
      'oauth:signup:' + digest(signup),
      JSON.stringify({ ...identity, email }),
      'EX',
      900,
    );
    return { signup };
  }
  async completeOauthSignup(
    raw: string,
    input: { name: string; gender: string; birthDate: string; referralCode?: string },
  ) {
    const key = 'oauth:signup:' + digest(raw);
    const stored = await this.cache.client.get(key);
    if (!stored) throw new BadRequestException('Kayıt süresi doldu. Google ile yeniden başla.');
    const identity = JSON.parse(stored);
    await this.assertAdult(identity.email, input.birthDate);
    const uid = await this.db.tx(async (db) => {
      const id = await this.insertUser(db, { ...input, email: identity.email }, null, true);
      await db.query('INSERT INTO oauth_identities(provider,subject,user_id) VALUES($1,$2,$3)', [
        identity.provider,
        identity.subject,
        id,
      ]);
      return id;
    });
    await this.cache.client.del(key);
    return { token: await this.issue(uid) };
  }
  async login(email: string, password: string) {
    const u = (await this.db.query('SELECT * FROM users WHERE email=$1', [email.toLowerCase()]))
      .rows[0];
    // Unknown accounts still pay the scrypt cost so response time does not reveal registration.
    dummyHash ||= hashPassword(randomBytes(16).toString('hex'));
    const valid = await checkPassword(password, u?.password_hash || (await dummyHash));
    if (!u || !u.password_hash || !valid || u.status !== 'active')
      throw new UnauthorizedException('E-posta veya parola hatalı.');
    if (!u.email_verified) throw new ForbiddenException('Önce e-posta adresini doğrula.');
    return this.signedIn(u);
  }
  async loginMfa(challenge: string, code: string) {
    const key = 'mfa:challenge:' + digest(challenge);
    const uid = await this.cache.client.get(key);
    if (!uid) throw new UnauthorizedException('Doğrulama süresi doldu. Yeniden giriş yap.');
    const ok = await this.db.tx(async (db) => {
      const u = (
        await db.query("SELECT * FROM users WHERE id=$1 AND status='active' FOR UPDATE", [uid])
      ).rows[0];
      if (!u?.mfa_enabled || !u.mfa_secret) return false;
      return !!(await this.consumeSecondFactor(db, u, code));
    });
    if (!ok) throw new UnauthorizedException('Doğrulama kodu hatalı.');
    await this.cache.client.del(key);
    return this.issue(uid);
  }
  async setupMfa(uid: string) {
    const u = await user(this.db, uid);
    if (u.mfa_enabled) throw new ConflictException('İki adımlı doğrulama zaten açık.');
    const secret = newTotpSecret();
    await this.db.query('UPDATE users SET mfa_pending_secret=$2 WHERE id=$1', [
      uid,
      sealSecret(secret),
    ]);
    return { secret, uri: otpauthUri(secret, u.email) };
  }
  async enableMfa(uid: string, code: string) {
    return this.db.tx(async (db) => {
      const u = await user(db, uid, true);
      if (u.mfa_enabled) throw new ConflictException('İki adımlı doğrulama zaten açık.');
      if (!u.mfa_pending_secret) throw new BadRequestException('Önce kurulumu başlat.');
      const step = verifyTotp(openSecret(u.mfa_pending_secret), code);
      if (step === null) throw new BadRequestException('Doğrulama kodu hatalı.');
      await db.query(
        'UPDATE users SET mfa_secret=mfa_pending_secret,mfa_pending_secret=NULL,mfa_enabled=true,mfa_last_step=$2 WHERE id=$1',
        [uid, step],
      );
      await db.query('INSERT INTO audit_log(id,actor_id,target_id,action) VALUES($1,$2,$2,$3)', [
        randomUUID(),
        uid,
        'mfa_enabled',
      ]);
      return { ok: true, recoveryCodes: await this.replaceRecoveryCodes(db, uid) };
    });
  }
  async regenerateRecoveryCodes(uid: string, password: string, code: string) {
    return this.db.tx(async (db) => {
      const u = await user(db, uid, true);
      if (!u.mfa_enabled || !u.mfa_secret)
        throw new BadRequestException('İki adımlı doğrulama kapalı.');
      await assertPassword(password, u.password_hash);
      if ((await this.consumeSecondFactor(db, u, code)) !== 'totp')
        throw new BadRequestException('Doğrulayıcı uygulamadaki güncel kodu yaz.');
      await db.query('INSERT INTO audit_log(id,actor_id,target_id,action) VALUES($1,$2,$2,$3)', [
        randomUUID(),
        uid,
        'mfa_recovery_regenerated',
      ]);
      return { recoveryCodes: await this.replaceRecoveryCodes(db, uid) };
    });
  }
  private async replaceRecoveryCodes(db: SQL, uid: string) {
    const codes = newRecoveryCodes();
    await db.query('DELETE FROM mfa_recovery_codes WHERE user_id=$1', [uid]);
    for (const code of codes)
      await db.query('INSERT INTO mfa_recovery_codes(user_id,code_hash) VALUES($1,$2)', [
        uid,
        digest('recovery:' + normalizeRecoveryCode(code)),
      ]);
    return codes;
  }
  /** Accepts a fresh TOTP code or an unused recovery code; either is consumed on success. */
  private async consumeSecondFactor(db: SQL, u: any, code: string) {
    if (/^\d{6}$/.test(code)) {
      const step = verifyTotp(openSecret(u.mfa_secret), code, Number(u.mfa_last_step));
      if (step === null) return null;
      await db.query('UPDATE users SET mfa_last_step=$2 WHERE id=$1', [u.id, step]);
      return 'totp' as const;
    }
    if (!isRecoveryCode(code)) return null;
    const used = await db.query(
      'UPDATE mfa_recovery_codes SET used_at=now() WHERE user_id=$1 AND code_hash=$2 AND used_at IS NULL',
      [u.id, digest('recovery:' + normalizeRecoveryCode(code))],
    );
    if (!used.rowCount) return null;
    const left = (
      await db.query(
        'SELECT COUNT(*)::int AS n FROM mfa_recovery_codes WHERE user_id=$1 AND used_at IS NULL',
        [u.id],
      )
    ).rows[0].n;
    await db.query(
      'INSERT INTO audit_log(id,actor_id,target_id,action,details) VALUES($1,$2,$2,$3,$4)',
      [randomUUID(), u.id, 'mfa_recovery_used', { remaining: left }],
    );
    await db.query('INSERT INTO mail_outbox(id,recipient,subject,body) VALUES($1,$2,$3,$4)', [
      randomUUID(),
      u.email,
      'Vateapp kurtarma kodu kullanıldı',
      `Hesabında bir kurtarma kodu kullanıldı. Kalan kod: ${left}.\n\nBunu sen yapmadıysan hemen parolanı değiştir ve Profil > Hesap güvenliği bölümünden yeni kurtarma kodları oluştur.`,
    ]);
    return 'recovery' as const;
  }
  async disableMfa(uid: string, password: string, code: string) {
    return this.db.tx(async (db) => {
      const u = await user(db, uid, true);
      if (!u.mfa_enabled || !u.mfa_secret) return { ok: true };
      await assertPassword(password, u.password_hash);
      if (!(await this.consumeSecondFactor(db, u, code)))
        throw new BadRequestException('Doğrulama kodu hatalı.');
      await db.query(
        'UPDATE users SET mfa_secret=NULL,mfa_pending_secret=NULL,mfa_enabled=false WHERE id=$1',
        [uid],
      );
      await db.query('DELETE FROM mfa_recovery_codes WHERE user_id=$1', [uid]);
      await db.query('INSERT INTO audit_log(id,actor_id,target_id,action) VALUES($1,$2,$2,$3)', [
        randomUUID(),
        uid,
        'mfa_disabled',
      ]);
      return { ok: true };
    });
  }
  async requestEmailChange(uid: string, newEmail: string, password: string) {
    const address = newEmail.toLowerCase();
    return this.db.tx(async (db) => {
      const u = await user(db, uid, true);
      await assertPassword(password, u.password_hash);
      if (address === u.email) throw new BadRequestException('Bu zaten mevcut e-posta adresin.');
      if ((await db.query('SELECT 1 FROM users WHERE email=$1', [address])).rowCount)
        throw new ConflictException('Bu e-posta adresi kullanılamıyor.');
      await this.sendToken(db, u, 'email', address);
      await db.query('INSERT INTO mail_outbox(id,recipient,subject,body) VALUES($1,$2,$3,$4)', [
        randomUUID(),
        u.email,
        'Vateapp e-posta değişikliği talebi',
        'Hesabının e-posta adresini değiştirme talebi alındı. Yeni adres onaylanana kadar bu adres geçerli kalır. Bu talebi sen yapmadıysan hemen parolanı değiştir.',
      ]);
      return { message: 'Onay bağlantısı yeni e-posta adresine gönderildi.' };
    });
  }
  async forgot(email: string) {
    const u = (
      await this.db.query("SELECT * FROM users WHERE email=$1 AND status='active'", [
        email.toLowerCase(),
      ])
    ).rows[0];
    if (u) await this.db.tx((db) => this.sendToken(db, u, 'reset'));
    return { message: 'Hesap mevcutsa bağlantı gönderildi.' };
  }
  async resend(email: string) {
    const u = (
      await this.db.query(
        "SELECT * FROM users WHERE email=$1 AND status='active' AND NOT email_verified",
        [email.toLowerCase()],
      )
    ).rows[0];
    if (u) await this.db.tx((db) => this.sendToken(db, u, 'verify'));
    return { message: 'Doğrulanmamış hesap varsa yeni bağlantı gönderildi.' };
  }
  async consume(raw: string, purpose: TokenPurpose, password?: string) {
    const newHash = password ? await hashPassword(password) : null;
    return this.db
      .tx(async (db) => {
        const token = (
          await db.query(
            'DELETE FROM auth_tokens WHERE token_hash=$1 AND purpose=$2 AND expires_at>now() RETURNING *',
            [digest(raw), purpose],
          )
        ).rows[0];
        if (!token) throw new BadRequestException('Bağlantı geçersiz veya süresi dolmuş.');
        if (purpose === 'verify')
          await db.query('UPDATE users SET email_verified=true WHERE id=$1', [token.user_id]);
        else if (purpose === 'email') {
          const updated = await db.query(
            "UPDATE users SET email=$2,email_verified=true WHERE id=$1 AND status='active' AND NOT EXISTS(SELECT 1 FROM users o WHERE o.email=$2)",
            [token.user_id, token.payload],
          );
          if (!updated.rowCount) throw new ConflictException('Bu e-posta adresi kullanılamıyor.');
          await db.query("DELETE FROM auth_tokens WHERE user_id=$1 AND purpose='reset'", [
            token.user_id,
          ]);
        } else {
          await db.query('UPDATE users SET password_hash=$2 WHERE id=$1', [token.user_id, newHash]);
          await db.query('DELETE FROM sessions WHERE user_id=$1', [token.user_id]);
        }
        return {
          message: {
            verify: 'E-posta doğrulandı. Giriş yapabilirsin.',
            reset: 'Parolan yenilendi. Giriş yapabilirsin.',
            email: 'Yeni e-posta adresin onaylandı.',
          }[purpose],
        };
      })
      .catch((e: any) => {
        if (e.code === '23505') throw new ConflictException('Bu e-posta adresi kullanılamıyor.');
        throw e;
      });
  }
  async logout(raw?: string) {
    if (raw) await this.db.query('DELETE FROM sessions WHERE token_hash=$1', [digest(raw)]);
  }
}
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private auth: AuthService) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const u = await this.auth.session(sessionToken(req));
    if (!u) throw new UnauthorizedException('Giriş yapmalısın.');
    req.user = u;
    return true;
  }
}
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) {
    const u = ctx.switchToHttp().getRequest().user;
    if (u?.role !== 'admin') throw new ForbiddenException('Yetki gerekli.');
    if (settings().NODE_ENV === 'production' && !u.mfa_enabled)
      throw new ForbiddenException('Yönetici paneli için iki adımlı doğrulamayı aç.');
    return true;
  }
}
