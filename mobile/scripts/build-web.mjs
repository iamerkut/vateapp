// Builds apps/web for the app: the screens go into mobile/www, the data comes from VITE_API_ORIGIN.
import { spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
// Local, never committed: VITE_SITE_AUTH for the closed test site, or another VITE_API_ORIGIN.
if (existsSync(at('../.env.local'))) process.loadEnvFile(at('../.env.local'));
process.env.VITE_API_ORIGIN ||= 'https://vateapp.com';

const vite = at('../../node_modules/vite/bin/vite.js');
const { status } = spawnSync(
  process.execPath,
  [vite, 'build', '--outDir', at('../www'), '--emptyOutDir'],
  { cwd: at('../../apps/web'), stdio: 'inherit' },
);
if (status) process.exit(status);
// Only the website uses these.
for (const file of ['sw.js', 'offline.html', 'robots.txt', 'manifest.webmanifest'])
  rmSync(at('../www/' + file), { force: true });
console.log(
  `App screens ready for ${process.env.VITE_API_ORIGIN}` +
    (process.env.VITE_SITE_AUTH ? ' (contains the test site password: testers only)' : ''),
);
