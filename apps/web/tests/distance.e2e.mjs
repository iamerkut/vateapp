// Real browsers against the local demo stack: sharing a location, the distance slider, and its
// effect on who appears in Swipe. Restores both demo accounts afterwards.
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
const restores = [];
const everyone = { language: 'Tümü', country: 'Tümü', gender: 'Karışık', distance: null };
async function user(name, geolocation, colorScheme) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'tr-TR',
    colorScheme,
    geolocation,
    permissions: geolocation ? ['geolocation'] : [],
  });
  const send = (method, path, data) =>
    context.request.fetch(BASE + '/api/' + path, { method, headers, data });
  const login = await send('POST', 'auth/login', {
    email: name.includes('@') ? name : name + '@example.test',
    password: process.env.E2E_PASSWORD || 'AnrufixDemo123!',
  });
  assert.ok(login.ok(), 'login ' + name);
  const bootstrap = async () => (await (await send('GET', 'bootstrap')).json()).data;
  const before = await bootstrap();
  assert.equal(before.locatedAt, null, name + ' already shares a location');
  restores.push(async () => {
    await send('DELETE', 'swipe');
    await send('DELETE', 'location');
    await send('PATCH', 'matching-preferences', { ...before.matching, distance: null });
    await send('PATCH', 'preferences', before.preferences);
  });
  await send('PATCH', 'preferences', { theme: 'system', onboarded: true });
  await send('PATCH', 'matching-preferences', everyone);
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { context, page, send, bootstrap, errors, name: before.profile.name };
}
const slide = async (page, km) => {
  await page.locator('#distance').fill(String(km));
  await page
    .locator('.match-distance output', { hasText: km > 50 ? '50+ km' : km + ' km' })
    .waitFor();
};
const save = (page) => page.getByRole('button', { name: 'Tercihleri kaydet' }).click();
const names = async (who) =>
  (await (await who.send('POST', 'swipe')).json()).people.map((p) => p.name);

try {
  // Berlin centre and Potsdam, about 27 km apart.
  const ada = await user(
    process.env.E2E_USER_A || 'ada',
    { latitude: 52.516274, longitude: 13.377704 },
    'light',
  );
  const mert = await user(
    process.env.E2E_USER_B || 'mert',
    { latitude: 52.3989, longitude: 13.0366 },
    'dark',
  );
  await mert.send('POST', 'swipe');
  assert.ok((await names(ada)).includes(mert.name), 'no limit: visible');

  await ada.page.goto(BASE + '/app/matching-preferences').catch(() => {});
  if (
    !(await ada.page
      .locator('#distance')
      .isVisible()
      .catch(() => false))
  ) {
    await ada.page.goto(BASE);
    await ada.page.locator('.matching-note').click();
  }
  await ada.page.locator('#distance').waitFor();
  await ada.page.screenshot({ path: shots + 'distance-any.png', fullPage: true });
  await slide(ada.page, 5);
  await ada.page.waitForTimeout(400);
  await ada.page.screenshot({ path: shots + 'distance-5.png', fullPage: true });
  await slide(ada.page, 30);
  await save(ada.page);
  await ada.page.locator('.matching-note', { hasText: '30 km içinde' }).waitFor();
  const data = await ada.bootstrap();
  assert.equal(data.matching.distance, 30);
  assert.ok(data.locatedAt);
  assert.equal((await names(ada)).includes(mert.name), false, 'no location: hidden');

  await mert.page.goto(BASE);
  await mert.page.locator('.matching-note').click();
  await mert.page.getByRole('button', { name: 'Konumumu paylaş' }).click();
  await mert.page.getByText('Konumun paylaşılıyor').waitFor();
  await mert.page.waitForTimeout(400);
  await mert.page.screenshot({ path: shots + 'distance-shared-dark.png', fullPage: true });
  await mert.send('POST', 'swipe');
  assert.ok((await names(ada)).includes(mert.name), '27 km within 30 km');
  await ada.send('PATCH', 'matching-preferences', { ...everyone, distance: 25 });
  assert.equal((await names(ada)).includes(mert.name), false, '27 km is beyond 25 km');
  const body = await (await mert.send('POST', 'swipe')).text();
  assert.doesNotMatch(body, /"(lat|lon|located_at|distance)"/, 'locations never leave the server');

  await slide(mert.page, 10);
  await mert.page.getByRole('button', { name: 'Konumumu kaldır' }).click();
  await mert.page.getByText('Konumun kapalı').waitFor();
  assert.equal(await mert.page.locator('.match-distance output').textContent(), '50+ km');

  for (const width of [320, 390, 768, 1280]) {
    await ada.page.setViewportSize({ width, height: 844 });
    await ada.page.goto(BASE);
    await ada.page.locator('.matching-note').click();
    await ada.page.locator('#distance').waitFor();
    const overflow = await ada.page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    assert.ok(overflow <= 0, width + ' px overflows by ' + overflow);
    await ada.page.waitForTimeout(400);
    await ada.page.screenshot({ path: shots + `distance-${width}w.png`, fullPage: true });
  }
  // Refused permission: a clear message, nothing saved.
  await ada.send('DELETE', 'location');
  await ada.context.clearPermissions();
  await ada.page.goto(BASE);
  await ada.page.locator('.matching-note').click();
  await slide(ada.page, 15);
  await save(ada.page);
  await ada.page.locator('.distance-error').waitFor({ timeout: 25000 });
  assert.equal((await ada.bootstrap()).matching.distance, null);
  assert.deepEqual([...ada.errors, ...mert.errors], []);
  console.log('PASS: distance slider, location sharing, removal, refusal and Swipe filtering.');
} finally {
  for (const restore of restores) await restore();
  await browser.close();
}
