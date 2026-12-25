// Real-browser mobile check against a running local stack (docker compose, mock providers).
// Uses the locally installed Microsoft Edge; no browser download.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.E2E_BASE_URL || 'http://localhost:8080';
const PASSWORD = process.env.E2E_PASSWORD || 'AnrufixDemo123!';
const SHOTS = fileURLToPath(new URL('./screenshots/', import.meta.url));
const viewport = { width: 390, height: 844 };
await mkdir(SHOTS, { recursive: true });

const config = await (await fetch(BASE + '/api/config')).json();
assert.equal(config.mediaDriver, 'mock', 'E2E expects the local mock media stack.');

const browser = await chromium.launch({
  channel: process.env.E2E_BROWSER_CHANNEL || 'msedge',
  headless: process.env.E2E_HEADED !== '1',
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
});
const results = [];
const step = async (label, fn) => {
  try {
    await fn();
    results.push('OK   ' + label);
  } catch (e) {
    results.push('FAIL ' + label + ' | ' + e.message.split('\n')[0]);
    process.exitCode = 1;
  }
  await writeFile(join(SHOTS, 'results.txt'), results.join('\n'));
};

async function user(email, colorScheme) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    locale: 'tr-TR',
    colorScheme,
    permissions: ['microphone'],
  });
  const headers = { origin: BASE };
  const login = await context.request.post(BASE + '/api/auth/login', {
    headers,
    data: { email, password: PASSWORD },
  });
  assert.ok(login.ok(), 'login ' + email + ' ' + login.status());
  const state = await (await context.request.get(BASE + '/api/bootstrap')).json();
  if (state.call)
    await context.request.post(BASE + '/api/calls/' + state.call.id + '/end', { headers });
  await context.request.delete(BASE + '/api/matching', { headers });
  const patch = async (path, data) => {
    const result = await context.request.patch(BASE + '/api/' + path, { headers, data });
    assert.ok(result.ok(), `${email} ${path} ${result.status()}`);
  };
  const restore = async () => {
    await patch('matching-preferences', state.data.matching);
    await patch('preferences', state.data.preferences);
  };
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await patch('preferences', { theme: 'system', onboarded: true });
    // Local demo users can have mutually exclusive filters from previous manual runs.
    await patch('matching-preferences', {
      language: 'Tümü',
      country: 'Tümü',
      gender: 'Karışık',
    });
    await page.goto(BASE);
    await page.getByRole('button', { name: 'Konuşmaya başla' }).waitFor();
  } catch (error) {
    await restore();
    await context.close();
    throw error;
  }
  return {
    name: email.split('@')[0],
    email,
    page,
    context,
    errors,
    originalLocale: state.data.preferences.locale || 'tr',
    restore,
  };
}

async function layout(u, label) {
  const { page } = u;
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  assert.ok(overflow <= 1, `${label}: yatay taşma ${overflow}px`);
  const tooSmall = await page.evaluate(() =>
    [...document.querySelectorAll('button, a, input, select')]
      .filter((el) => el.offsetParent && !el.closest('.legal-copy, .microcopy, .auth-links'))
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && r.height > 0 && (r.width < 24 || r.height < 24))
      .map(({ el }) => el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 30)),
  );
  assert.deepEqual(tooSmall, [], `${label}: 24px altı dokunma hedefi`);
  await page.screenshot({ path: join(SHOTS, `${u.name}-${label}.png`), animations: 'disabled' });
}

const inViewport = async (locator) => {
  const box = await locator.boundingBox();
  return !!box && box.y >= 0 && box.y + box.height <= viewport.height && box.x >= 0;
};

const users = [];
try {
  const ada = await user('ada@example.test', 'light');
  users.push(ada);
  const mert = await user('mert@example.test', 'dark');
  users.push(mert);
  await step('Tema sistemden gelir (açık/koyu)', async () => {
    assert.equal(await ada.page.evaluate(() => document.documentElement.dataset.theme), 'light');
    assert.equal(await mert.page.evaluate(() => document.documentElement.dataset.theme), 'dark');
    for (const { page } of users) {
      assert.match(await page.title(), /^Vateapp/);
      const logo = page.getByRole('button', { name: 'Vateapp ana sayfa' }).locator('img');
      await logo.evaluate((img) => img.decode());
      assert.ok(await inViewport(logo), 'Vateapp logosu görünür alanda değil');
    }
  });
  for (const u of [ada, mert]) {
    await step(`${u.name}: ana sayfa CTA ve alt menü görünür`, async () => {
      assert.ok(await inViewport(u.page.getByRole('button', { name: 'Konuşmaya başla' })));
      assert.ok(await inViewport(u.page.getByRole('navigation', { name: 'Alt menü' })));
      await layout(u, 'home');
    });
    for (const [tab, label] of [
      ['Arkadaşlar', 'friends'],
      ['Geçmiş', 'history'],
      ['Profil', 'profile'],
    ])
      await step(`${u.name}: ${tab} sayfası mobil düzen`, async () => {
        await u.page
          .getByRole('navigation', { name: 'Alt menü' })
          .getByRole('button', { name: tab })
          .click();
        await u.page.waitForTimeout(300);
        await layout(u, label);
      });
    await u.page
      .getByRole('navigation', { name: 'Alt menü' })
      .getByRole('button', { name: 'Keşfet' })
      .click();
  }
  await step('İki kullanıcı eşleşir; sayaç ve bitir butonu görünür', async () => {
    await ada.page.getByRole('button', { name: 'Konuşmaya başla' }).click();
    await ada.page.getByText('Sesine bir ses arıyoruz.').waitFor();
    await layout(ada, 'matching');
    await mert.page.getByRole('button', { name: 'Konuşmaya başla' }).click();
    await mert.page.getByText('Sesine bir ses arıyoruz.').waitFor();
    for (const u of [ada, mert]) {
      const timer = u.page.getByRole('timer');
      await timer.waitFor({ timeout: 25000 });
      const connect = u.page.getByRole('button', { name: 'Mikrofonu bağla' });
      if (await connect.isVisible().catch(() => false)) await connect.click();
    }
    for (const u of [ada, mert]) {
      // A connecting call also displays 02:00. Only accept the server-started timer.
      const timer = u.page.getByRole('timer', { name: 'KALAN SÜRE' });
      await timer.waitFor({ timeout: 15000 });
      await u.page.waitForFunction(
        () =>
          /^01:[0-5]\d$/.test(document.querySelector('[role="timer"]')?.textContent?.trim() || ''),
        undefined,
        { timeout: 15000 },
      );
      await layout(u, 'call');
      assert.ok(await inViewport(timer), 'sayaç görünür alanda değil');
      const end = u.page.getByRole('button', { name: 'Görüşmeyi bitir' }).first();
      const box = await end.boundingBox();
      assert.ok(await inViewport(end), 'bitir butonu görünür alanda değil: ' + JSON.stringify(box));
    }
    await ada.page.locator('.room-reactions .heart-trigger').click();
    await ada.page.locator('dialog[open] .heart-sheet').waitFor();
    await ada.page.keyboard.press('Escape');
  });
  await step('Görüşme bitirilir ve özet açılır', async () => {
    await ada.page.getByRole('button', { name: 'Görüşmeyi bitir' }).first().click();
    await ada.page.locator('dialog[open]').getByRole('button', { name: 'Görüşmeyi bitir' }).click();
    await ada.page.getByText('Sohbet nasıldı').waitFor({ timeout: 15000 });
    await layout(ada, 'summary');
  });
  await step(
    'Kalpler gizli kalır, iki kart birlikte açılır ve geri çekilince kapanır',
    async () => {
      const bootstrap = async (u) => (await u.context.request.get(BASE + '/api/bootstrap')).json();
      const [a, b] = await Promise.all([bootstrap(ada), bootstrap(mert)]);
      const id = a.lastCall.id;
      assert.ok(id && id === b.lastCall.id && a.lastCall.person.id === b.userId);
      assert.ok(!a.data.hearts.some((h) => h.person.id === b.userId), 'Ada zaten kalp göndermiş');
      assert.ok(!b.data.hearts.some((h) => h.person.id === a.userId), 'Mert zaten kalp göndermiş');
      const sheet = (u) => u.page.locator('dialog[open]:has(.heart-sheet)');
      const send = async (u, note) => {
        await u.page
          .locator('.room-recap .heart-trigger[data-state="new"]')
          .click({ timeout: 8000 });
        await sheet(u).locator('textarea').fill(note);
        await sheet(u).getByRole('button', { name: 'Kalp gönder', exact: true }).click();
        await sheet(u)
          .locator('.heart-own')
          .getByText(note, { exact: true })
          .waitFor({ timeout: 8000 });
      };
      const card = (u) => sheet(u).locator('.heart-profile[data-mutual="true"] blockquote');
      const first = 'Sıradaki şarkıyı sen seçer misin?';
      const second = 'Bir kahve ve biraz caz, ne dersin?';
      try {
        await send(ada, first);
        assert.equal(await card(ada).count(), 0);
        const before = await bootstrap(mert);
        assert.ok(!before.data.hearts.some((h) => h.person.id === a.userId));
        assert.ok(!JSON.stringify(before).includes(first));
        await send(mert, second);
        assert.equal(await card(ada).innerText({ timeout: 8000 }), second);
        assert.equal(await card(mert).innerText({ timeout: 8000 }), first);
        await layout(ada, 'mutual-card');
        await sheet(ada).getByRole('button', { name: 'Kalbi geri çek' }).click();
        await sheet(mert).locator('.heart-hint').waitFor({ timeout: 8000 });
        assert.equal(await card(mert).count(), 0);
        assert.ok(!JSON.stringify(await bootstrap(mert)).includes(first));
        await mert.page.keyboard.press('Escape');
      } finally {
        for (const u of [ada, mert]) {
          const state = await bootstrap(u);
          if (state.data.hearts.some((h) => h.callId === id)) {
            const resp = await u.context.request.delete(`${BASE}/api/calls/${id}/heart`, {
              headers: { origin: BASE },
            });
            assert.ok(resp.ok(), 'Test kalbi geri çekilemedi');
          }
        }
      }
    },
  );
  await step('PWA: manifest, service worker ve çevrimdışı sayfa', async () => {
    const { page, context } = mert;
    const manifest = await (await context.request.get(BASE + '/manifest.webmanifest')).json();
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.short_name, 'Vateapp');
    for (const icon of manifest.icons)
      assert.ok((await context.request.get(BASE + icon.src)).ok(), icon.src);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    try {
      await page.reload();
      await page.getByText('İnternet bağlantısı yok.').waitFor({ timeout: 10000 });
      await page.getByAltText('Vateapp').evaluate((img) => img.decode());
      await layout(mert, 'offline');
    } finally {
      await context.setOffline(false);
    }
    const api = await page.evaluate(async () => {
      const r = await fetch('/api/bootstrap');
      return r.headers.get('content-type');
    });
    assert.match(api || '', /json/);
  });
  await step('Tarayıcı hatası yok', async () => {
    assert.deepEqual([...ada.errors, ...mert.errors], []);
  });
  // Close the call contexts before the localized login scenarios.
  for (const u of users) {
    await u.restore();
    await u.context.close().catch(() => {});
  }
  users.length = 0;
  const catalogs = await Promise.all(
    ['app', 'auth-home', 'call-people', 'settings', 'wallet-admin', 'help', 'social', 'public'].map(
      (name) => import(`../src/i18n/${name}.ts`),
    ),
  );
  const messages = {
    de: Object.assign({}, ...catalogs.map((c) => c.default.de)),
    en: Object.assign({}, ...catalogs.map((c) => c.default.en)),
  };
  for (const locale of ['de', 'en']) {
    const account = locale === 'de' ? ada : mert;
    const tr = (text) => messages[locale][text] ?? text;
    await step(
      `${locale}: giriş, ana sayfa ve sekmeler çevrili, mobil düzen bozulmuyor`,
      async () => {
        const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
        await context.addInitScript((l) => localStorage.setItem('anrufix.locale', l), locale);
        const page = await context.newPage();
        const errors = [];
        let localeUpdates = 0;
        page.on('request', (request) => {
          if (
            request.method() === 'PATCH' &&
            request.url() === BASE + '/api/preferences' &&
            request.postDataJSON()?.locale
          )
            localeUpdates++;
        });
        page.on('pageerror', (e) => errors.push(e.message));
        const u = { name: 'guest-' + locale, page };
        try {
          await page.goto(BASE);
          await page.locator('.landing-plans').waitFor();
          await layout(u, 'landing');
          await page.goto(BASE + '/login');
          await page.getByRole('button', { name: tr('Giriş yap'), exact: true }).waitFor();
          assert.equal(await page.evaluate(() => document.documentElement.lang), locale);
          await layout(u, 'auth');
          const wrong = await page.evaluate(async () => {
            const r = await fetch('/api/auth/login', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Locale': document.documentElement.lang,
              },
              body: JSON.stringify({ email: 'nobody@example.test', password: 'wrong-password' }),
            });
            return (await r.json()).message;
          });
          assert.doesNotMatch(wrong, /parola|hatalı/, 'API mesajı çevrilmedi: ' + wrong);
          await page.getByLabel(tr('E-posta')).fill(account.email);
          await page.getByLabel(tr('Parola')).fill(PASSWORD);
          await page.getByRole('button', { name: tr('Giriş yap'), exact: true }).click();
          const start = page.getByRole('button', { name: tr('Konuşmaya başla') });
          await start.waitFor();
          await layout({ ...u, name: account.name + '-' + locale }, 'home');
          const nav = page.getByRole('navigation', { name: tr('Alt menü') });
          for (const tab of ['Arkadaşlar', 'Geçmiş', 'Profil', 'Keşfet']) {
            await nav.getByRole('button', { name: tr(tab) }).click();
            await page.waitForTimeout(300);
            if (tab !== 'Keşfet') await layout({ ...u, name: account.name + '-' + locale }, tab);
          }
          assert.ok(localeUpdates <= 1, 'Dil tercihi tekrar tekrar yazıldı');
          assert.deepEqual(errors, []);
        } finally {
          if (await page.locator('.app-shell').count()) {
            const restored = await context.request.patch(BASE + '/api/preferences', {
              headers: { origin: BASE },
              data: { locale: account.originalLocale },
            });
            assert.ok(restored.ok(), 'Dil tercihi geri yüklenemedi');
          }
          await context.close();
        }
      },
    );
  }
} finally {
  for (const u of users) {
    await u.restore().catch((error) => console.error(error.message));
    await u.context.close().catch(() => {});
  }
  await browser.close();
}
console.log(results.join('\n'));
console.log('Ekran görüntüleri: ' + SHOTS);
