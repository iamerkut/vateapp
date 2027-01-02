// Two real browsers against the local demo stack: the "about" text is shown only with permission,
// on the Swipe card, the invitation and the call; both callers start at the same question card.
// Leaves one short demo call in the history of the demo accounts.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const BASE = 'http://localhost:8080';
const headers = { origin: BASE };
const COUNTRY = 'Almanya';
const BIO =
  'Hafta sonları sahilde yürürüm, akşamları gitar çalarım. Yeni tarifler denemeyi ve uzun sohbetleri severim; en çok da iyi bir kahve eşliğinde.';
assert.equal((await (await fetch(BASE + '/api/config')).json()).mediaDriver, 'mock');
const shots = fileURLToPath(new URL('./screenshots/', import.meta.url));
await mkdir(shots, { recursive: true });
const browser = await chromium.launch({
  channel: process.env.E2E_BROWSER_CHANNEL || 'msedge',
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
});
const restores = [];
async function user(name) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'tr-TR',
    permissions: ['microphone'],
  });
  const send = (method, path, data) =>
    context.request.fetch(BASE + '/api/' + path, { method, headers, data });
  const login = await send('POST', 'auth/login', {
    email: name + '@example.test',
    password: 'AnrufixDemo123!',
  });
  assert.ok(login.ok(), 'login ' + name);
  const { data } = await (await send('GET', 'bootstrap')).json();
  const { bio, showBio = false, country } = data.profile;
  restores.push(async () => {
    await send('DELETE', 'swipe');
    await send('PATCH', 'profile', { bio, showBio, country });
    await send('PATCH', 'matching-preferences', data.matching);
    await send('PATCH', 'preferences', data.preferences);
  });
  await send('PATCH', 'preferences', { onboarded: true });
  await send('PATCH', 'profile', { country: COUNTRY });
  await send('PATCH', 'matching-preferences', {
    language: 'Tümü',
    country: COUNTRY,
    gender: 'Karışık',
    distance: null,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  return { page, send, name: data.profile.name };
}
try {
  const ada = await user('ada');
  const mert = await user('mert');
  // A text saved by an older app version stays private.
  assert.ok((await mert.send('PATCH', 'profile', { bio: BIO })).ok());
  const card = async () => {
    await mert.send('POST', 'swipe');
    const { people } = await (await ada.send('POST', 'swipe')).json();
    return people.find((p) => p.name === mert.name);
  };
  assert.equal((await card()).bio, '');

  await mert.page.goto(BASE + '/profile');
  const toggle = mert.page.getByRole('checkbox', { name: /Hakkında yazımı göster/ });
  assert.equal(await toggle.isChecked(), false);
  await toggle.check();
  await toggle.scrollIntoViewIfNeeded();
  await mert.page.screenshot({ path: shots + 'bio-profile.png' });
  await mert.page.getByRole('button', { name: 'Değişiklikleri kaydet' }).click();
  await mert.page.getByText('Profilin kaydedildi.').waitFor();
  assert.equal((await card()).bio, BIO);
  console.log('PASS: private until switched on');

  await mert.page.goto(BASE + '/swipe');
  await ada.page.goto(BASE + '/swipe');
  await ada.page.locator('article .swipe-bio').waitFor();
  const fits = () =>
    ada.page.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect();
      const deck = box('.swipe-deck');
      return (
        document.documentElement.scrollWidth <= innerWidth + 1 &&
        box('article .swipe-bio').bottom <= deck.bottom &&
        box('article .badge').top >= box('.swipe-report').bottom - 44 &&
        box('article .badge').top >= deck.top
      );
    });
  for (const [width, height] of [
    [320, 568],
    [360, 640],
    [390, 844],
    [1280, 800],
  ]) {
    await ada.page.setViewportSize({ width, height });
    await ada.page.waitForTimeout(150);
    await ada.page.screenshot({ path: shots + `bio-swipe-${width}.png` });
    assert.ok(await fits(), 'card fits at ' + width);
  }
  await ada.page.setViewportSize({ width: 390, height: 844 });
  console.log('PASS: card shows the text at every size');

  // The same text on a card without a photo.
  await ada.send('PATCH', 'profile', { bio: BIO.toUpperCase(), showBio: true });
  await mert.page.setViewportSize({ width: 320, height: 568 });
  await mert.page.reload();
  await mert.page.locator('article .swipe-bio').waitFor();
  await mert.page.screenshot({ path: shots + 'bio-swipe-plain.png' });
  await ada.send('PATCH', 'profile', { showBio: false });

  // Ada has no text, so Mert sees none when she calls; Ada sees his while it rings.
  await ada.page.getByRole('button', { name: 'Ara', exact: true }).click();
  await ada.page.locator('.invite-bio').waitFor();
  await ada.page.screenshot({ path: shots + 'bio-invite.png' });
  await mert.page.getByRole('button', { name: 'Kabul et' }).click();
  const question = (u) => u.page.locator('.talk-card p');
  await question(ada).waitFor();
  await question(mert).waitFor();
  const first = await question(ada).innerText();
  assert.equal(await question(mert).innerText(), first);
  await ada.page.locator('.room-bio', { hasText: BIO }).waitFor();
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [1280, 800],
  ]) {
    await ada.page.setViewportSize({ width, height });
    await ada.page.waitForTimeout(400);
    await ada.page.screenshot({ path: shots + `bio-call-${width}.png` });
    assert.ok(
      await ada.page.evaluate(() => {
        const end = document.querySelector('.room-end').getBoundingClientRect();
        const clock = document.querySelector('.room-clock').getBoundingClientRect();
        return (
          document.documentElement.scrollWidth <= innerWidth + 1 &&
          end.bottom <= innerHeight &&
          clock.bottom <= end.top
        );
      }),
      'clock and hang-up stay visible at ' + width,
    );
  }
  await ada.page.getByRole('button', { name: 'Başka soru' }).click();
  assert.notEqual(await question(ada).innerText(), first);
  const { call, data } = await (await ada.send('GET', 'bootstrap')).json();
  assert.equal(call.person.bio, BIO);
  await ada.send('POST', 'calls/' + call.id + '/end');
  const after = await (await ada.send('GET', 'bootstrap')).json();
  assert.equal(JSON.stringify(after).includes(BIO), false, 'history does not keep the text');
  assert.equal(JSON.stringify(data).includes(BIO), false);
  console.log('PASS: call shows the text and the same first question; history does not');
} finally {
  for (const restore of restores) await restore().catch(() => {});
  await browser.close();
}
