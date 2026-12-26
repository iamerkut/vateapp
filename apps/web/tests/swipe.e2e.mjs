// Two real browsers against the local demo stack: left never rings, right rings and connects.
// Leaves one short demo call in the history of the demo accounts.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const BASE = 'http://localhost:8080';
const headers = { origin: BASE };
// Set to a country nobody else uses, so real open browsers are neither shown nor called.
const COUNTRY = process.env.E2E_COUNTRY;
const config = await (await fetch(BASE + '/api/config')).json();
assert.equal(config.mediaDriver, 'mock', 'Expects the local mock media stack.');
const shots = fileURLToPath(new URL('./screenshots/', import.meta.url));
await mkdir(shots, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.E2E_BROWSER_CHANNEL || 'msedge',
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
});
const sessions = [];
async function user(name, colorScheme) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: 'tr-TR',
    colorScheme,
    permissions: ['microphone'],
  });
  const login = await context.request.post(BASE + '/api/auth/login', {
    headers,
    data: {
      email: name.includes('@') ? name : name + '@example.test',
      password: process.env.E2E_PASSWORD || 'AnrufixDemo123!',
    },
  });
  assert.ok(login.ok(), 'login ' + name);
  const { data } = await (await context.request.get(BASE + '/api/bootstrap')).json();
  const patch = (path, body) =>
    context.request.patch(BASE + '/api/' + path, { headers, data: body });
  const restore = async () => {
    await patch('matching-preferences', data.matching);
    await patch('preferences', data.preferences);
    if (COUNTRY) await patch('profile', { country: data.profile.country });
  };
  sessions.push(restore);
  if (COUNTRY) assert.ok((await patch('profile', { country: COUNTRY })).ok(), 'country');
  await patch('matching-preferences', {
    language: 'Tümü',
    country: COUNTRY || 'Tümü',
    gender: 'Karışık',
  });
  await patch('preferences', { theme: 'system', onboarded: true });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const calls = [];
  const errors = [];
  page.on('request', (r) => /swipe\/.+\/call$/.test(r.url()) && calls.push(r.url()));
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE);
  const card = page.locator('article.swipe-card');
  const touch = await context.newCDPSession(page);
  async function swipe(dx, shot) {
    const box = await card.boundingBox();
    const y = box.y + box.height / 2;
    const x = box.x + box.width / 2;
    const send = (type, touchPoints) =>
      touch.send('Input.dispatchTouchEvent', { type, touchPoints });
    await send('touchStart', [{ x, y }]);
    for (let i = 1; i <= 10; i++) {
      await send('touchMove', [{ x: x + (dx * i) / 10, y }]);
      await page.waitForTimeout(25);
    }
    if (shot) await page.screenshot({ path: shots + shot + '.png' });
    await send('touchEnd', []);
  }
  return { page, card, swipe, calls, errors };
}
try {
  const ada = await user(process.env.E2E_USER_A || 'ada', 'light');
  const mert = await user(process.env.E2E_USER_B || 'mert', 'dark');
  for (const { page } of [ada, mert]) await page.screenshot({ path: shots + 'swipe-home.png' });
  await ada.page.getByRole('button', { name: 'Swipe' }).click();
  await ada.page.getByText('Şu an hazır başka kimse yok.').waitFor();
  console.log('OK   yalnız çevrimiçi olan biri kart olarak çıkmaz');

  await mert.page.getByRole('button', { name: 'Swipe' }).click();
  await mert.card.waitFor();
  await ada.card.waitFor();
  await ada.page.screenshot({ path: shots + 'swipe-light.png' });
  await mert.page.screenshot({ path: shots + 'swipe-dark.png' });
  console.log('OK   iki hazır kişi birbirini görür');

  // Blocking also removes friendships and hearts, so never do it to the shared demo accounts.
  if (process.env.E2E_USER_A && process.env.E2E_USER_B) {
    await ada.page.getByRole('button', { name: /^Şikâyet et/ }).click();
    const form = ada.page.locator('dialog[open]');
    await form.getByLabel('Bildirim nedeni').selectOption('Uygunsuz içerik');
    await form.getByLabel(/Açıklama/).fill('swipe.e2e otomatik test');
    await ada.page.screenshot({ path: shots + 'swipe-report.png' });
    await form.getByRole('button', { name: 'Bildir ve engelle' }).click();
    for (const { page, card } of [ada, mert]) {
      await card.waitFor({ state: 'detached' });
      await page.getByText('Şu an hazır başka kimse yok.').waitFor();
    }
    assert.equal(ada.calls.length, 0);
    const boot = () => ada.page.evaluate(async () => (await fetch('/api/bootstrap')).json());
    const { blocked } = (await boot()).data;
    assert.equal(blocked.length, 1);
    const undo = await ada.page
      .context()
      .request.delete(`${BASE}/api/blocks/${blocked[0].id}`, { headers });
    assert.ok(undo.ok());
    console.log('OK   karttan bildirilen kişi engellenir, iki taraf birbirini görmez, arama olmaz');
    await ada.page.getByRole('button', { name: 'Geçtiklerimi yeniden göster' }).click();
    for (const { card } of [ada, mert]) await card.waitFor();
  }

  await ada.swipe(40);
  await ada.page.waitForTimeout(500);
  assert.equal(await ada.card.count(), 1);
  assert.equal(ada.calls.length, 0);
  console.log('OK   kısa sürükleme geri döner, arama olmaz');

  await ada.swipe(-150, 'swipe-left');
  await ada.page.getByRole('button', { name: 'Geçtiklerimi yeniden göster' }).waitFor();
  assert.equal(ada.calls.length, 0);
  assert.equal(await mert.page.locator('dialog[open]').count(), 0);
  console.log('OK   sola kaydırma arama başlatmaz');

  await ada.page.getByRole('button', { name: 'Geçtiklerimi yeniden göster' }).click();
  await ada.card.waitFor();
  await ada.swipe(150, 'swipe-right');
  await ada.page.getByText('Yanıt bekleniyor.').waitFor();
  assert.equal(ada.calls.length, 1);
  await mert.page.locator('dialog[open]').getByText('arıyor').waitFor();
  await mert.page.screenshot({ path: shots + 'swipe-incoming.png' });
  console.log('OK   sağa kaydırma karşı tarafı arar');

  await mert.page.locator('dialog[open]').getByRole('button', { name: 'Kabul et' }).click();
  for (const { page } of [ada, mert])
    await page.waitForFunction(async () => {
      const { call } = await (await fetch('/api/bootstrap')).json();
      return call?.status === 'active';
    });
  console.log('OK   kabul edilince görüşme iki tarafta başlar');
  assert.deepEqual([...ada.errors, ...mert.errors], []);
  const { call } = await ada.page.evaluate(async () => (await fetch('/api/bootstrap')).json());
  await ada.page.context().request.post(`${BASE}/api/calls/${call.id}/end`, { headers });
} finally {
  for (const restore of sessions) await restore().catch(() => {});
  await browser.close();
}
