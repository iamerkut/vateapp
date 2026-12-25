import { createHash, randomBytes } from 'node:crypto';
import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { settings } from './config.js';
import { Cache } from './redis.js';

const AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const b64url = (value: Buffer) => value.toString('base64url');

export function googleClaims(idToken: string, clientId: string, nonce: string, now = Date.now()) {
  const [, payload] = idToken.split('.');
  let claims: any;
  try {
    claims = JSON.parse(Buffer.from(payload || '', 'base64url').toString('utf8'));
  } catch {
    claims = null;
  }
  if (
    !claims ||
    !ISSUERS.includes(claims.iss) ||
    claims.aud !== clientId ||
    typeof claims.exp !== 'number' ||
    claims.exp * 1000 < now ||
    claims.nonce !== nonce ||
    typeof claims.sub !== 'string' ||
    typeof claims.email !== 'string' ||
    claims.email_verified !== true
  )
    throw new UnauthorizedException('Google hesabı doğrulanamadı.');
  return {
    subject: claims.sub as string,
    email: claims.email as string,
    name: String(claims.given_name || claims.name || '').slice(0, 30),
  };
}

@Injectable()
export class Google {
  constructor(private cache: Cache) {}

  get enabled() {
    const c = settings();
    return !!(c.GOOGLE_CLIENT_ID && c.GOOGLE_CLIENT_SECRET);
  }

  private get redirectUri() {
    return new URL('/api/auth/google/callback', settings().WEB_ORIGIN).toString();
  }

  /** Returns the Google consent URL and the state value that must be bound to the browser. */
  async start() {
    if (!this.enabled) throw new ServiceUnavailableException('Google ile giriş yapılandırılmadı.');
    const state = b64url(randomBytes(32));
    const nonce = b64url(randomBytes(32));
    const verifier = b64url(randomBytes(48));
    await this.cache.client.set(
      'oauth:state:' + state,
      JSON.stringify({ nonce, verifier }),
      'EX',
      600,
    );
    const url = new URL(AUTHORIZE);
    url.search = new URLSearchParams({
      client_id: settings().GOOGLE_CLIENT_ID,
      redirect_uri: this.redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      nonce,
      code_challenge: b64url(createHash('sha256').update(verifier).digest()),
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString();
    return { url: url.toString(), state };
  }

  /**
   * Exchanges the authorization code directly with Google's token endpoint over TLS. Per OpenID
   * Connect Core 3.1.3.7 the ID token from this channel is authenticated by TLS; its claims are
   * still checked for issuer, audience, expiry and nonce.
   */
  async finish(state: string, code: string) {
    const key = 'oauth:state:' + state;
    const stored = await this.cache.client.get(key);
    await this.cache.client.del(key);
    if (!stored) throw new UnauthorizedException('Google girişi süresi doldu. Yeniden dene.');
    const { nonce, verifier } = JSON.parse(stored);
    const c = settings();
    const response = await fetch(TOKEN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: c.GOOGLE_CLIENT_ID,
        client_secret: c.GOOGLE_CLIENT_SECRET,
        redirect_uri: this.redirectUri,
        grant_type: 'authorization_code',
        code_verifier: verifier,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new UnauthorizedException('Google hesabı doğrulanamadı.');
    const body = (await response.json()) as { id_token?: string };
    if (!body.id_token) throw new UnauthorizedException('Google hesabı doğrulanamadı.');
    return googleClaims(body.id_token, c.GOOGLE_CLIENT_ID, nonce);
  }
}
