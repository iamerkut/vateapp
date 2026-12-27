import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { HttpException, type ArgumentsHost } from '@nestjs/common';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { ApiModule } from './module.js';
import { Cache } from './redis.js';
import { settings } from './config.js';
import { APP_ORIGINS } from './auth.js';
import { localeOf, translate } from './i18n.js';
export function allowedOrigin(method: string, path: string, origin: string | undefined) {
  return (
    ['GET', 'HEAD', 'OPTIONS'].includes(method) ||
    path === '/api/webhooks/stripe' ||
    origin === settings().WEB_ORIGIN ||
    APP_ORIGINS.includes(origin!)
  );
}
async function main() {
  const c = settings();
  const app = await NestFactory.create(ApiModule, { rawBody: true });
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  const express = app.getHttpAdapter().getInstance();
  express.set('trust proxy', c.TRUST_PROXY);
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({ origin: [c.WEB_ORIGIN, ...APP_ORIGINS], credentials: true, maxAge: 7200 });
  app.use((req: any, res: any, next: any) => {
    const locale = localeOf(req);
    if (locale !== 'tr') {
      const json = res.json.bind(res);
      res.json = (body: any) =>
        json(
          body && typeof body === 'object' && typeof body.message === 'string'
            ? { ...body, message: translate(body.message, locale) }
            : body,
        );
    }
    next();
  });
  app.use(async (req: any, res: any, next: any) => {
    if (!allowedOrigin(req.method, req.path, req.headers.origin))
      return res.status(403).json({ message: 'Geçersiz istek kaynağı.' });
    if (req.path === '/api/health' || req.path === '/api/webhooks/stripe') return next();
    try {
      const auth = req.path.startsWith('/api/auth/');
      const perMinute = auth ? c.RATE_LIMIT_AUTH_PER_MIN : c.RATE_LIMIT_API_PER_MIN;
      if (!(await app.get(Cache).rate((auth ? 'auth:' : 'api:') + req.ip, perMinute, 60)))
        return res.status(429).json({ message: 'Çok fazla istek. Bir dakika sonra tekrar dene.' });
      next();
    } catch {
      res.status(503).json({ message: 'Hizmet geçici olarak kullanılamıyor.' });
    }
  });
  app.useGlobalFilters({
    catch(e: any, host: ArgumentsHost) {
      const res = host.switchToHttp().getResponse();
      const status = e instanceof HttpException ? e.getStatus() : 500;
      if (status >= 500) console.error('Request failed:', e?.name, e?.code || 'internal');
      res.status(status).json({
        message:
          status < 500
            ? typeof e.getResponse() === 'string'
              ? e.getResponse()
              : (e.getResponse() as any).message
            : 'İşlem tamamlanamadı. Tekrar dene.',
      });
    },
  });
  await app.listen(c.PORT, '0.0.0.0');
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]))
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
