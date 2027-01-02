// The daily hour on the home screen against the local demo stack: countdown in the visitor's own
// time zone, running state, and the reminder switch. The browser's push service is replaced by a
// stand-in, so no real notification is delivered. Restores the account afterwards.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const BASE = 'http://localhost:8080';
const headers = { origin: BASE };
const shots = fileURLToPath(new URL('./screenshots/', import.meta.url));
await mkdir(shots, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.E2E_BROWSER_CHANNEL || 'msedge',
});
let restore = async () => {};
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
  });
  const send = (method, path, data) =>
    context.request.fetch(BASE + '/api/' + path, { method, headers, data });
  const login = await send('POST', 'auth/login', {
    email: process.env.E2E_USER_A || 'load-905@load.test',
    password: process.env.E2E_PASSWORD || 'AnrufixLoad123!',
  });
  assert.ok(login.ok(), 'login');
  const first = await (await send('GET', 'bootstrap')).json();
  const endpoint = 'https://push.example.test/' + first.userId;
  restore = async () => {
    await send('DELETE', 'push/subscriptions', { endpoint });
    await send('PATCH', 'preferences', { vateHour: false, ...first.data.preferences });
  };
  await send('PATCH', 'preferences', { onboarded: true, vateHour: false, theme: 'light' });
  const clock = (at) =>
    new Date(at).toLocaleTimeString('tr-TR', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Istanbul',
    });

  await context.addInitScript((url) => {
    let subscription = null;
    const made = {
      endpoint: url,
      toJSON: () => ({ endpoint: url, keys: { p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) } }),
      unsubscribe: async () => !(subscription = null),
    };
    PushManager.prototype.getSubscription = async () => subscription;
    PushManager.prototype.subscribe = async () => (subscription = made);
    Notification.requestPermission = async () => 'granted';
    Object.defineProperty(Notification, 'permission', { get: () => 'default' });
  }, endpoint);
  // The server decides the time; the test only moves its answer.
  let startsIn = null;
  await context.route('**/api/bootstrap', async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    if (startsIn !== null) {
      const startsAt = json.serverNow + startsIn;
      json.vateHour = { startsAt, endsAt: startsAt + 3600000 };
    }
    await route.fulfill({ response, json });
  });
  await context.route('**/api/config', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), pushPublicKey: 'BAAA' } });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const card = page.locator('.vate-hour');
  await page.goto(BASE);
  if (Date.now() < first.vateHour.startsAt)
    await card.getByText(clock(first.vateHour.startsAt)).waitFor();
  console.log('PASS: real server time in the visitor’s zone: ' + (await card.innerText()));

  startsIn = 192 * 60000 - 20000;
  await page.reload();
  await card.getByText('3 sa 12 dk sonra').waitFor();
  const overflow = () =>
    page.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 1);
  const sizes = async (name) => {
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(200);
      assert.ok(await overflow(), name + ' overflow at ' + width);
      if (width !== 768) await page.screenshot({ path: shots + `vate-${name}-${width}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 });
  };
  await sizes('before');
  const reminder = card.getByRole('button');
  assert.equal(await reminder.getAttribute('aria-pressed'), 'false');
  await reminder.click();
  await card.getByRole('button', { name: 'Hatırlatılacak' }).waitFor();
  const saved = async () =>
    (await (await send('GET', 'bootstrap')).json()).data.preferences.vateHour;
  assert.equal(await saved(), true);
  await card.getByRole('button', { name: 'Hatırlatılacak' }).click();
  await card.getByRole('button', { name: 'Hatırlat', exact: true }).waitFor();
  assert.equal(await saved(), false);
  console.log('PASS: countdown and reminder switch');

  startsIn = -600000;
  await send('PATCH', 'preferences', { locale: 'de' });
  await page.evaluate(() => localStorage.setItem('anrufix.locale', 'de'));
  await page.reload();
  await page.getByText('Die Vate-Stunde läuft!').waitFor();
  await sizes('live');
  await card.click();
  await page.locator('.matching-page').waitFor();
  await page.locator('.matching-page > .button').click();
  await card.waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS: running hour leads straight to the search');
} finally {
  await restore().catch(() => {});
  await browser.close();
}
