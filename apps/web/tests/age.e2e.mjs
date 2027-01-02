// Real browsers against the local demo stack: the birth year question, the age range slider and
// its effect on who appears in Swipe. Restores both load accounts afterwards.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const BASE = 'http://localhost:8080';
const headers = { origin: BASE };
const shots = fileURLToPath(new URL('./screenshots/', import.meta.url));
await mkdir(shots, { recursive: true });
const browser = await chromium.launch({ channel: process.env.E2E_BROWSER_CHANNEL || 'msedge' });
const restores = [];
const errors = [];
async function user(number, colorScheme) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'tr-TR',
    colorScheme,
  });
  const send = (method, path, data) =>
    context.request.fetch(BASE + '/api/' + path, { method, headers, data });
  const login = await send('POST', 'auth/login', {
    email: `load-${number}@load.test`,
    password: 'AnrufixLoad123!',
  });
  assert.ok(login.ok(), 'login ' + number);
  const data = async () => (await (await send('GET', 'bootstrap')).json()).data;
  const before = await data();
  assert.equal(before.birthYear, null, 'starts without a birth year');
  restores.push(async () => {
    await send('DELETE', 'swipe');
    await send('DELETE', 'birth-year');
    await send('PATCH', 'profile', { country: before.profile.country });
    await send('PATCH', 'matching-preferences', { ...before.matching });
    await send('PATCH', 'preferences', { ...before.preferences, theme: 'system', ageAsked: false });
  });
  // A country nobody else uses, so open browsers are neither shown nor called.
  await send('PATCH', 'profile', { country: 'Almanya' });
  await send('PATCH', 'matching-preferences', {
    language: 'Tümü',
    country: 'Almanya',
    gender: 'Karışık',
  });
  await send('PATCH', 'preferences', { theme: 'system', ageAsked: false });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => errors.push(e.message));
  return { page, send, data, name: before.profile.name };
}
const [A, B] = (process.env.E2E_USERS || '906,907').split(',');
const thisYear = new Date().getFullYear();
const yearFor = (age) => thisYear - (new Date().getMonth() < 6 ? 1 : 0) - age;
try {
  const one = await user(A, 'light');
  const two = await user(B, 'dark');
  const { page } = one;

  assert.equal((await one.send('PUT', 'birth-year', { year: thisYear - 17 })).status(), 403);
  const early = { language: 'Tümü', country: 'Almanya', gender: 'Karışık' };
  const refused = async (patch) =>
    (await one.send('PATCH', 'matching-preferences', { ...early, ...patch })).status();
  assert.equal(await refused({ ageMin: 30, ageMax: 32 }), 400);
  assert.equal(await refused({ ageMin: 30, ageMax: 40 }), 400);
  console.log('PASS: server refuses minors, too narrow ranges and a range without a year');

  await page.goto(BASE);
  const question = page.locator('.age-note');
  await question.waitFor();
  await page.screenshot({ path: shots + 'age-home.png', fullPage: true });
  await question.getByRole('button', { name: /Yaşını ekle/ }).click();

  const range = page.locator('.age-group output');
  assert.equal(await range.innerText(), 'Fark etmez');
  // Drag the real thumbs, as a finger would.
  const drag = async (id, share) => {
    const box = await page.locator('.age-slider').boundingBox();
    const at = await page.locator(id).evaluate((el) => (el.value - el.min) / (el.max - el.min));
    const x = (part) => box.x + 13 + part * (box.width - 26);
    await page.mouse.move(x(at), box.y + 22);
    await page.mouse.down();
    await page.mouse.move(x(share), box.y + 22, { steps: 8 });
    await page.mouse.up();
  };
  await page.locator('.age-slider').scrollIntoViewIfNeeded();
  await drag('#age-max', (40 - 18) / 42);
  await drag('#age-min', (30 - 18) / 42);
  assert.equal(await range.innerText(), '30–40');
  await page.locator('#age-min').focus();
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
  assert.equal(await range.innerText(), '36–40', 'the thumbs keep their distance');
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft');

  await page.getByRole('button', { name: 'Tercihleri kaydet' }).click();
  await page.getByRole('alert').getByText('Yaş aralığı için önce doğum yılını seç.').waitFor();
  await page.locator('[name="birth-year"]').selectOption(String(yearFor(28)));
  assert.equal(await page.locator('.age-error').count(), 0);
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.locator('.age-group').scrollIntoViewIfNeeded();
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'overflow at ' + width,
    );
    await page.locator('.age-group').screenshot({ path: shots + `age-range-${width}.png` });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Tercihleri kaydet' }).click();
  await page.locator('.matching-note', { hasText: '30–40 yaş' }).waitFor();
  assert.equal(await question.count(), 0, 'answered, so not asked again');
  const saved = await one.data();
  assert.deepEqual(
    [saved.birthYear, saved.matching.ageMin, saved.matching.ageMax],
    [yearFor(28), 30, 40],
  );
  console.log('PASS: question, slider and saving');

  const sees = async (from, to) => {
    await to.send('POST', 'swipe');
    const { people } = await (await from.send('POST', 'swipe')).json();
    return people.find((p) => p.name === to.name);
  };
  assert.equal(await sees(one, two), undefined, 'no age, no match with a range');
  await two.send('PUT', 'birth-year', { year: yearFor(29) });
  assert.equal(await sees(one, two), undefined);
  assert.equal(await sees(two, one), undefined, 'applies in both directions');
  await two.send('PUT', 'birth-year', { year: yearFor(30) });
  const card = await sees(one, two);
  assert.equal(card.age, 30);
  assert.equal(JSON.stringify(card).includes(String(yearFor(30))), false);
  await two.page.goto(BASE + '/swipe');
  await two.page.locator('article h2', { hasText: one.name + ', 28' }).waitFor();
  await two.page.screenshot({ path: shots + 'age-swipe.png' });
  console.log('PASS: ages on cards and matching in both directions');

  await page.goto(BASE + '/profile');
  const year = page.locator('[name="birth-year"]');
  assert.equal(await year.inputValue(), String(yearFor(28)));
  await year.scrollIntoViewIfNeeded();
  await page.screenshot({ path: shots + 'age-profile.png' });
  await year.selectOption('');
  await page.getByRole('button', { name: 'Değişiklikleri kaydet' }).click();
  await page.getByText('Profilin kaydedildi.').waitFor();
  const cleared = await one.data();
  assert.deepEqual([cleared.birthYear, cleared.matching.ageMin], [null, null]);
  await page.goto(BASE);
  await page.getByRole('button', { name: 'Bir daha sorma' }).click();
  await question.waitFor({ state: 'detached' });
  assert.deepEqual(errors, []);
  console.log('PASS: removal and “do not ask again”');
} finally {
  for (const restore of restores) await restore().catch(() => {});
  await browser.close();
}
