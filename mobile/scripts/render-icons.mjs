// iOS app icon and launch images from the logo. Android draws the same logo from vector files.
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  'playwright-core',
);
const icons = fileURLToPath(new URL('../../apps/web/public/icons/', import.meta.url));
const assets = fileURLToPath(new URL('../ios/App/App/Assets.xcassets/', import.meta.url));
const tile = (await readFile(icons + 'icon.svg', 'utf8')).replace(/rx="284"/, 'rx="0"');
const dark = tile
  .replace('fill="#FAF7F2"/>', 'fill="#181513"/>')
  .replace('<g fill="#BB302B">', '<g fill="#FF9079">')
  .replace('<g fill="#FFFFFF"', '<g fill="#371712"')
  .replace('<g fill="#301E1B"', '<g fill="#FFF7EB"')
  .replace('<g fill="#FAF7F2"', '<g fill="#371712"');

const browser = await chromium.launch({ channel: process.env.E2E_BROWSER_CHANNEL || 'msedge' });
const page = await browser.newPage();
async function render(file, size, logo, svg, background) {
  await page.setViewportSize({ width: size, height: size });
  const inner = svg.replace('<svg ', `<svg width="${logo}" height="${logo}" `);
  await page.setContent(
    `<body style="margin:0;height:100vh;display:grid;place-items:center;background:${background}">${inner}</body>`,
  );
  await page.screenshot({ path: assets + file });
}
await mkdir(assets + 'Splash.imageset', { recursive: true });
await render('AppIcon.appiconset/AppIcon-512@2x.png', 1024, 1024, tile, '#FAF7F2');
await render('Splash.imageset/splash.png', 2048, 440, tile, '#FAF7F2');
await render('Splash.imageset/splash-dark.png', 2048, 440, dark, '#181513');
await browser.close();
await writeFile(
  assets + 'Splash.imageset/Contents.json',
  JSON.stringify(
    {
      images: [
        { idiom: 'universal', filename: 'splash.png' },
        {
          idiom: 'universal',
          filename: 'splash-dark.png',
          appearances: [{ appearance: 'luminosity', value: 'dark' }],
        },
      ],
      info: { author: 'xcode', version: 1 },
    },
    null,
    2,
  ) + '\n',
);
console.log('iOS icon and launch images written.');
