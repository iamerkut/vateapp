// Which sound starts when, in two real browsers. Uses local load accounts, never real ones.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const BASE = 'http://localhost:8080';
const headers = { origin: BASE };
const config = await (await fetch(BASE + '/api/config')).json();
assert.equal(config.mediaDriver, 'mock', 'Expects the local mock media stack.');
const browser = await chromium.launch({
  channel: process.env.E2E_BROWSER_CHANNEL || 'msedge',
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--mute-audio'],
});
const undo = [];
async function user(n) {
  const context = await browser.newContext({ locale: 'tr-TR', permissions: ['microphone'] });
  const login = await context.request.post(BASE + '/api/auth/login', {
    headers,
    data: { email: `load-${n}@load.test`, password: 'AnrufixLoad123!' },
  });
  assert.ok(login.ok(), 'login ' + n);
  const patch = async (path, data) =>
    assert.ok((await context.request.patch(BASE + '/api/' + path, { headers, data })).ok(), path);
  undo.push(async () => {
    await patch('profile', { country: 'Türkiye' });
    await patch('matching-preferences', { language: 'Tümü', country: 'Tümü', gender: 'Karışık' });
    await patch('preferences', { sounds: true });
  });
  // Nobody else is in this country, so open browsers of real people are never called.
  await patch('profile', { country: 'Almanya' });
  await patch('matching-preferences', { language: 'Tümü', country: 'Almanya', gender: 'Karışık' });
  await patch('preferences', { onboarded: true, sounds: true });
  await context.addInitScript(() => {
    const urls = new WeakMap();
    window.log = [];
    const buffer = Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer = async function () {
      const data = await buffer.call(this);
      urls.set(data, this.url);
      return data;
    };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = async function (data) {
      const name = urls.get(data)?.match(/([a-z]+)-[^/]+\.mp3/)?.[1];
      const result = await decode.call(this, data);
      urls.set(result, name);
      return result;
    };
    for (const type of ['start', 'stop']) {
      const original = AudioBufferSourceNode.prototype[type];
      AudioBufferSourceNode.prototype[type] = function (...args) {
        window.log.push(`${type} ${urls.get(this.buffer)}${this.loop ? ' loop' : ''}`);
        return original.apply(this, args);
      };
    }
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  await page.goto(BASE);
  const heard = (entry) =>
    page
      .waitForFunction((e) => window.log.includes(e), entry)
      .catch(async () => {
        throw new Error(
          `${n}: "${entry}" yok: ` + (await page.evaluate(() => window.log.join(', '))),
        );
      });
  const clear = () => page.evaluate(() => void (window.log.length = 0));
  return { page, patch, heard, clear, log: () => page.evaluate(() => window.log) };
}
try {
  const [a, b] = [await user(940), await user(941)];
  await a.page.locator('.hero-cta').click();
  await a.heard('start calling loop');
  console.log('OK   Konuşmaya başla: arama zili çalar');
  await a.page
    .getByRole('button', { name: /iptal|vazgeç/i })
    .first()
    .click();
  await a.heard('stop calling loop');
  console.log('OK   aramadan çıkınca zil susar');

  await a.clear();
  for (const { page } of [a, b]) await page.locator('.hero-swipe').click();
  await a.page.locator('article.swipe-card').waitFor({ timeout: 25000 });
  await a.page.getByRole('button', { name: 'Ara', exact: true }).click();
  await a.heard('start whoosh');
  await a.heard('start calling loop');
  await b.heard('start incoming loop');
  console.log('OK   Swipe: kayma sesi, arayanda arama zili, arananda gelen arama zili');
  await b.page.getByRole('button', { name: 'Kabul et' }).click();
  for (const [u, ring] of [
    [a, 'calling'],
    [b, 'incoming'],
  ]) {
    await u.heard(`stop ${ring} loop`);
    await u.heard('start matched');
  }
  console.log('OK   kabul: ziller susar, eşleşme sesi çalar');
  const { call } = await a.page.evaluate(async () => (await fetch('/api/bootstrap')).json());
  await a.page.context().request.post(`${BASE}/api/calls/${call.id}/end`, { headers });
  await a.heard('start ended');
  await b.heard('start ended');
  console.log('OK   görüşme bitince kapanış sesi çalar');

  await a.patch('preferences', { sounds: false });
  await a.page.goto(BASE);
  await a.page.locator('.hero-cta').click();
  await a.page.waitForTimeout(2500);
  assert.deepEqual(await a.log(), []);
  console.log('OK   ayar kapalıyken hiçbir ses çalmaz');
  await a.page
    .getByRole('button', { name: /iptal|vazgeç/i })
    .first()
    .click();
} finally {
  for (const restore of undo) await restore().catch((e) => console.error('restore', e.message));
  await browser.close();
}
