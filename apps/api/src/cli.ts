import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
const __dirname = dirname(fileURLToPath(import.meta.url));
import 'reflect-metadata';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Db } from './db.js';
import { hashPassword } from './auth.js';
import { settings } from './config.js';
async function main() {
  const db = new Db();
  try {
    const command = process.argv[2];
    if (command === 'migrate') {
      await db.tx(async (tx) => {
        await tx.query('SELECT pg_advisory_xact_lock(72184512)');
        await tx.query(
          'CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY,applied_at timestamptz DEFAULT now())',
        );
        const dir = join(__dirname, '../migrations');
        for (const name of (await readdir(dir)).filter((n) => n.endsWith('.sql')).sort()) {
          if ((await tx.query('SELECT 1 FROM schema_migrations WHERE name=$1', [name])).rowCount)
            continue;
          await tx.query(await readFile(join(dir, name), 'utf8'));
          await tx.query('INSERT INTO schema_migrations(name) VALUES($1)', [name]);
          console.log('Applied', name);
        }
      });
    } else if (command === 'seed') {
      if (settings().NODE_ENV === 'production')
        throw new Error('Seed production ortamında kapalı.');
      const hash = await hashPassword('AnrufixDemo123!');
      for (const [email, name, city, gender] of [
        ['ada@example.test', 'Ada', 'İstanbul', 'Kadın'],
        ['mert@example.test', 'Mert', 'İzmir', 'Erkek'],
      ])
        await db.query(
          'INSERT INTO users(id,email,password_hash,email_verified,credits,profile) VALUES($1,$2,$3,true,25,$4) ON CONFLICT(email) DO NOTHING',
          [
            randomUUID(),
            email,
            hash,
            {
              name,
              city,
              country: 'Türkiye',
              bio: '',
              showRegion: true,
              language: 'Türkçe',
              gender,
            },
          ],
        );
      console.log(
        'Local accounts: ada@example.test / mert@example.test · password: AnrufixDemo123!',
      );
    } else if (command === 'seed-load') {
      const c = settings();
      if (c.NODE_ENV === 'production' || c.MEDIA_DRIVER !== 'mock' || c.PAYMENT_DRIVER !== 'mock')
        throw new Error('Yük testi hesapları yalnız yerel örnek adaptörlerle oluşturulur.');
      const count = Math.min(2000, Math.max(2, Number(process.argv[3]) || 100));
      const hash = await hashPassword('AnrufixLoad123!');
      for (let i = 0; i < count; i++)
        await db.query(
          `INSERT INTO users(id,email,password_hash,email_verified,credits,profile,preferences,adult_confirmed_at)
           VALUES($1,$2,$3,true,50,$4,$5,now()) ON CONFLICT(email) DO NOTHING`,
          [
            randomUUID(),
            `load-${i}@load.test`,
            hash,
            { name: 'Yük ' + i, city: '', country: 'Türkiye', bio: '', showRegion: false },
            { theme: 'system', notifications: false, reduceMotion: true, onboarded: true },
          ],
        );
      console.log(`${count} load accounts: load-N@load.test · password: AnrufixLoad123!`);
    } else if (command === 'admin') {
      const email = process.argv[3];
      if (!email) throw new Error('Usage: npm run admin -- email@example.com');
      const result = await db.query(
        "UPDATE users SET role='admin' WHERE email=$1 AND status='active'",
        [email.toLowerCase()],
      );
      if (!result.rowCount) throw new Error('Önce hesabı oluştur ve doğrula.');
      console.log('Admin role granted.');
    } else throw new Error('Unknown command');
  } finally {
    await db.onModuleDestroy();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
