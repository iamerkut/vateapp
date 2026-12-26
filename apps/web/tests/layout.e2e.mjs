// Read-only screen tour (apart from signing into the local demo). Never submit
// a purchase, profile change, support ticket, or administrative action.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const base = 'http://localhost:8080';
const config = await (await fetch(`${base}/api/config`)).json();
assert.equal(config.mediaDriver, 'mock');
assert.equal(config.paymentDriver, 'mock');
const shots = fileURLToPath(new URL('./screenshots/', import.meta.url));
await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ channel: process.env.E2E_BROWSER_CHANNEL || 'msedge' });
const page = await browser.newPage({
  locale: 'tr-TR',
  colorScheme: 'light',
  reducedMotion: 'reduce',
});
page.setDefaultTimeout(8000);
const issues = [];
page.on('pageerror', (e) => issues.push(e.message));
let count = 0;
async function check(label, preview = false) {
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 768, 920, 1280]) {
    await page.setViewportSize({ width, height: width === 320 ? 640 : 820 });
    const errors = await page.evaluate(() => {
      const root = document.documentElement;
      const dialog = document.querySelector('dialog[open]');
      const results = [];
      if (root.scrollWidth > innerWidth + 1)
        results.push(`overflow ${root.scrollWidth - innerWidth}px`);
      if (dialog && dialog.scrollWidth > dialog.clientWidth + 1) results.push('dialog overflow');
      const heading = document.querySelector('.page-heading');
      if (heading && !dialog) {
        const orb = heading.querySelector('.sound-orb')?.getBoundingClientRect();
        if (!orb || !heading.querySelector('.sound-orb svg')) results.push('missing page icon');
        else
          for (const text of heading.querySelectorAll('.eyebrow, h1, .lead')) {
            const box = text.getBoundingClientRect();
            if (box.right > orb.left && box.top < orb.bottom && box.bottom > orb.top)
              results.push('text overlaps page icon');
          }
        if (getComputedStyle(document.querySelector('#main-content')).animationName !== 'none')
          results.push('page animation with reduced motion');
      }
      for (const el of (dialog || document).querySelectorAll(
        'button, input, select, textarea, .panel',
      )) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        if (r.left < -1 || r.right > innerWidth + 1 || r.height < 24 || r.width < 24)
          results.push(
            `${el.className || el.tagName} ${Math.round(r.left)}, ${Math.round(r.width)}x${Math.round(r.height)}`,
          );
      }
      return results;
    });
    count++;
    if (errors.length) issues.push({ label, width, errors: [...new Set(errors)] });
    if (preview && width === 1280) await page.screenshot({ path: `${shots}${label}.png` });
  }
}
try {
  await page.goto(base);
  await page.locator('.landing-hero').waitFor();
  await page.locator('.landing-plans').waitFor();
  await check('landing', true);
  for (const path of ['install', 'cancel', 'withdraw', 'imprint']) {
    await page.goto(`${base}/${path}`);
    await page.locator('.page-heading').waitFor();
    await check('public-' + path);
  }
  await page.goto(`${base}/login`);
  await page.locator('.auth-submit').waitFor();
  await check('desktop-login', true);
  await page.getByRole('button', { name: 'Yeni hesap oluştur' }).click();
  await check('signup');
  await page.getByText('Kullanım koşullarını', { exact: true }).click();
  await page.locator('dialog[open]').waitFor();
  await check('terms-dialog');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Girişe dön' }).click();
  await page.getByRole('button', { name: 'Parolamı unuttum' }).click();
  await check('reset');
  await page.getByRole('button', { name: 'Girişe dön' }).click();
  await page.getByLabel('E-posta', { exact: true }).fill('ada@example.test');
  await page
    .getByLabel('Parola', { exact: true })
    .fill(process.env.E2E_PASSWORD || 'AnrufixDemo123!');
  await page.locator('.auth-submit').click();
  await page.locator('.hero-cta').waitFor();
  await check('desktop-home', true);
  await page.locator('.hero-swipe').click();
  await page.locator('.swipe-page :is(.empty-state, article)').first().waitFor();
  await check('swipe-empty', true);
  await page.goBack();
  await page.locator('.hero-cta').waitFor();
  assert.equal(await page.getByText('Sohbet konusu').count(), 0);
  const drawer = page.locator('dialog.drawer[open]');
  const openMenu = async () => {
    await page.getByRole('button', { name: 'Menüyü aç' }).click();
    await drawer.waitFor();
  };
  for (const tab of ['Arkadaşlar', 'Geçmiş', 'Kredi yükle', 'Gold']) {
    await page.locator('.sidebar nav').getByRole('button', { name: tab }).click();
    await check(tab, tab === 'Arkadaşlar' || tab === 'Gold');
  }
  await openMenu();
  await check('drawer');
  const names = await drawer.locator('.menu-item strong').allTextContents();
  for (const label of names.filter((name) => name !== 'Çıkış yap')) {
    if (!(await drawer.isVisible())) await openMenu();
    await drawer.getByRole('button', { name: label, exact: true }).click();
    await drawer.waitFor({ state: 'hidden' });
    await check(label);
  }
  console.log(`${count} layout checks, ${issues.length} issues`);
  assert.deepEqual(issues, []);
} finally {
  await browser.close();
}
