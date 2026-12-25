// Render the PNG app icons from the master tile, public/icons/icon.svg.
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../public/icons/', import.meta.url));
const svg = (await readFile(dir + 'icon.svg', 'utf8')).replace(
  '<svg ',
  '<svg width="100%" height="100%" style="display:block" ',
);
const browser = await chromium.launch({ channel: process.env.E2E_BROWSER_CHANNEL || 'msedge' });
const page = await browser.newPage();
// The mark already fits the 80% maskable safe zone; bleed icons only lose the rounded corners.
const targets = [
  { file: 'icon-192.png', size: 192, bleed: false },
  { file: 'icon-512.png', size: 512, bleed: false },
  { file: 'apple-touch-icon.png', size: 180, bleed: true },
  { file: 'icon-maskable-512.png', size: 512, bleed: true },
];
for (const t of targets) {
  await page.setViewportSize({ width: t.size, height: t.size });
  await page.setContent(
    `<body style="margin:0">${t.bleed ? svg.replace(/rx="\d+"/, 'rx="0"') : svg}</body>`,
  );
  await page.screenshot({ path: dir + t.file, omitBackground: !t.bleed });
  console.log('Wrote ' + t.file);
}
await browser.close();
