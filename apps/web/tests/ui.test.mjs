import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { JSDOM, VirtualConsole } from 'jsdom';
import { randomUUID } from 'node:crypto';
const bundle = await build({
  entryPoints: ['src/main.tsx'],
  bundle: true,
  write: false,
  format: 'iife',
  define: { 'import.meta.env': '{"PROD":false}' },
  target: 'es2022',
  loader: { '.css': 'empty', '.mp3': 'dataurl' },
  plugins: [
    {
      name: 'test-socket',
      setup(b) {
        b.onResolve({ filter: /^socket.io-client$/ }, () => ({
          path: 'socket',
          namespace: 'fixture',
        }));
        b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
          contents: `export function io(){const listeners={};window.__socketEvent=(name,payload)=>listeners[name]?.(payload);return {on(name,fn){listeners[name]=fn;return this},disconnect(){}}}`,
        }));
      },
    },
  ],
});
const peer = {
  id: randomUUID(),
  name: 'Mert',
  city: 'İzmir',
  country: 'Türkiye',
  language: 'Türkçe',
  rating: 0,
  reviews: 0,
  gold: false,
  color: 'coral',
};
const fixture = {
  data: {
    version: 1,
    profile: {
      name: 'Ada',
      email: 'ada@test.invalid',
      city: 'İstanbul',
      country: 'Türkiye',
      bio: '',
      showRegion: true,
      gender: 'Kadın',
    },
    preferences: {
      theme: 'light',
      notifications: true,
      reduceMotion: false,
      goldAutoExtend: false,
      onboarded: true,
    },
    matching: { language: 'Tümü', country: 'Tümü', gender: 'Karışık' },
    credits: 25,
    gold: false,
    goldStatus: null,
    goldUntil: null,
    goldTrialAvailable: true,
    friends: [peer],
    requests: [],
    blocked: [],
    history: [],
    transactions: [],
  },
  call: null,
  lastCall: null,
  callInvite: null,
  userId: randomUUID(),
  role: 'admin',
  serverNow: Date.now(),
};
const products = [
  {
    id: 'small',
    kind: 'credits',
    credits: 20,
    amount: 3990,
    currency: 'try',
    label: 'Kısa sohbet',
  },
  {
    id: 'medium',
    kind: 'credits',
    credits: 60,
    amount: 9990,
    currency: 'try',
    label: 'Sohbete yer aç',
  },
  {
    id: 'gold',
    kind: 'gold',
    credits: 10,
    amount: 1400,
    currency: 'eur',
    label: 'Gold Plus aylık',
  },
];
const requests = [],
  errors = [],
  checkoutBodies = [];
let authed = true;
const vc = new VirtualConsole();
vc.on('jsdomError', (e) => errors.push(e.message));
const dom = new JSDOM('<div id="root"></div>', {
  url: 'http://localhost:8080',
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  virtualConsole: vc,
  beforeParse(w) {
    w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
    w.scrollTo = () => {};
    w.crypto.randomUUID = randomUUID;
    w.HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute('open', '');
    };
    w.HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open');
    };
    w.fetch = async (path, options = {}) => {
      const method = options.method || 'GET',
        body = options.body ? JSON.parse(options.body) : {};
      requests.push({ path, method, body });
      let value = {};
      let status = 200;
      if (path === '/api/config')
        value = {
          mediaDriver: 'mock',
          paymentDriver: 'mock',
          goldTrialDays: 7,
          goldMonthlyCredits: 10,
          pushPublicKey: '',
          legalDraft: true,
          legalVersion: 'test-draft',
          privacy: 'Gizlilik örnek metni',
          terms: 'Koşullar örnek metni',
          community: 'Topluluk örnek metni',
          cookies: 'Çerez örnek metni',
          payments: 'Ödeme örnek metni',
          security: 'Güvenlik örnek metni',
          imprint: 'Impressum örnek metni',
        };
      else if (path === '/api/bootstrap') {
        value = structuredClone({ ...fixture, serverNow: Date.now() });
        if (!authed) {
          status = 401;
          value = { message: 'Giriş yapmalısın.' };
        }
      } else if (path === '/api/products') value = products;
      else if (path === '/api/referral')
        value = {
          code: 'ABCDEFGH',
          link: 'http://localhost/?ref=ABCDEFGH',
          credits: 3,
          monthlyCap: 10,
          pending: 0,
          rewarded: 0,
        };
      else if (path === '/api/preferences') Object.assign(fixture.data.preferences, body);
      else if (path === '/api/matching-preferences') Object.assign(fixture.data.matching, body);
      else if (path === `/api/friends/${peer.id}/request` && method === 'POST')
        fixture.data.requests.push({ id: randomUUID(), person: peer, direction: 'outgoing' });
      else if (path === '/api/profile') Object.assign(fixture.data.profile, body);
      else if (path === '/api/matching' && method === 'POST')
        fixture.call = {
          id: randomUUID(),
          person: peer,
          status: 'connecting',
          startedAt: 0,
          expiresAt: 0,
          addedMinutes: 0,
        };
      else if (path.endsWith('/token')) value = { driver: 'mock' };
      else if (path.endsWith('/ready')) {
        Object.assign(fixture.call, {
          status: 'active',
          startedAt: Date.now(),
          expiresAt: Date.now() + 120000,
        });
        queueMicrotask(() => w.__socketEvent?.('refresh', {}));
      } else if (path.endsWith('/extend')) {
        fixture.call.expiresAt += 60000;
        fixture.call.addedMinutes++;
        fixture.data.credits--;
      } else if (path.endsWith('/end')) {
        fixture.lastCall = {
          id: fixture.call.id,
          person: peer,
          duration: 30,
          connected: fixture.call.status === 'active',
          date: new Date().toISOString(),
          addedMinutes: fixture.call.addedMinutes,
        };
        fixture.data.history.unshift(fixture.lastCall);
        fixture.call = null;
      } else if (path.endsWith('/rating')) fixture.lastCall.rating = body.rating;
      else if (path.endsWith('/call') && method === 'POST') {
        fixture.callInvite = {
          id: randomUUID(),
          person: peer,
          direction: 'outgoing',
          expiresAt: Date.now() + 30000,
        };
      } else if (path.startsWith('/api/call-invites/') && method === 'DELETE')
        fixture.callInvite = null;
      else if (path === '/api/billing/checkout') {
        checkoutBodies.push(body);
        const p = products.find((p) => p.id === body.productId);
        fixture.data.credits += p.credits;
        value = { complete: true };
      } else if (path.startsWith('/api/admin/metrics'))
        value = { metrics: ['signups'], days: [{ day: '2026-09-24', signups: 4 }] };
      else if (path.startsWith('/api/admin/')) value = [];
      else if (path === '/api/contracts')
        value = { id: 'test-reference', receivedAt: new Date().toISOString() };
      else if (path === '/api/auth/logout') authed = false;
      return { ok: status < 400, status, text: async () => JSON.stringify(value) };
    };
  },
});
const w = dom.window,
  d = w.document;
w.eval(bundle.outputFiles[0].text);
const wait = () => new Promise((r) => setTimeout(r, 70));
const waitFor = async (predicate) => {
  for (let attempt = 0; attempt < 20; attempt++) {
    if (predicate()) return;
    await wait();
  }
  assert.fail('Timed out waiting for UI state');
};
const visible = (el) => !el.closest('dialog') || el.closest('dialog').open;
async function button(text, scope = d) {
  const find = () =>
    [...scope.querySelectorAll('button')].find((e) => visible(e) && e.textContent.trim() === text);
  for (let attempt = 0; attempt < 20 && !find(); attempt++) await wait();
  const el = find();
  assert.ok(el, 'Button ' + text);
  return el;
}
async function click(text, scope = d) {
  const el = await button(text, scope);
  await waitFor(() => !el.disabled);
  el.click();
  await wait();
}
async function menu(label) {
  d.querySelector('[aria-label="Menüyü aç"]').click();
  await waitFor(() => !!d.querySelector('dialog[open]'));
  const dialog = d.querySelector('dialog[open]');
  const b = [...dialog.querySelectorAll('button')].find((b) => b.textContent.includes(label));
  assert.ok(b, label);
  b.click();
  await wait();
}
try {
  await waitFor(() => !!d.querySelector('.discovery .hero-cta'));
  assert.match(d.body.textContent, /Bir merhaba/);
  assert.ok(d.querySelector('.discovery .ghosts'));
  assert.ok(d.querySelector('.desktop-greeting').textContent.includes(fixture.data.profile.name));
  assert.equal(d.querySelectorAll('.brand img[alt="Vateapp"]').length, 2);
  await waitFor(() => typeof w.__socketEvent === 'function');
  const localeWrites = () => requests.filter((r) => r.path === '/api/preferences' && r.body.locale);
  assert.equal(localeWrites().length, 1);
  fixture.data.preferences.locale = 'de';
  w.__socketEvent('refresh', {});
  await wait();
  assert.equal(
    localeWrites().length,
    1,
    'A refresh from another device must not overwrite its language',
  );
  w.__socketEvent('friend-request', {});
  await wait();
  assert.match(d.body.textContent, /Yeni bir arkadaşlık isteğin var/);
  d.querySelector('[aria-label="Koyu temaya geç"]').click();
  await waitFor(() => d.documentElement.dataset.theme === 'dark');
  assert.ok(requests.some((r) => r.path === '/api/preferences' && r.body.theme === 'dark'));
  assert.equal(d.querySelector('.topic-options'), null);
  assert.doesNotMatch(d.body.textContent, /Sohbet konusu/);
  await click('Konuşmaya başla');
  await click('Eşleşmeyi iptal et');
  const cancels = requests.filter((r) => r.path === '/api/matching' && r.method === 'DELETE');
  assert.equal(cancels.length, 1);
  assert.ok(cancels[0].body.searchId);
  await click('Konuşmaya başla');
  assert.match(d.body.textContent, /Sesine bir ses arıyoruz/);
  // The microphone connects without another tap.
  await waitFor(() => d.body.textContent.includes('Ses simülasyonu hazır'));
  assert.match(d.body.textContent, /Ses simülasyonu hazır/);
  await click('1 dakika uzat · 1 kredi');
  assert.equal(fixture.data.credits, 24);
  assert.ok(requests.find((r) => r.path.endsWith('/extend')).body.key);
  await click('Mikrofon açık');
  assert.match(d.body.textContent, /Mikrofon kapalı/);
  await click('Görüşmeyi bitir');
  await click('Görüşmeyi bitir', d.querySelector('dialog[open]'));
  assert.match(d.body.textContent, /Sohbet nasıldı/);
  assert.doesNotMatch(d.querySelector('main').textContent, /Arkadaş ekle/);
  fixture.data.friends = [];
  w.__socketEvent('refresh', {});
  await waitFor(() => d.querySelector('main').textContent.includes('Arkadaş ekle'));
  await click('Arkadaş ekle');
  assert.equal((await button('İstek gönderildi')).disabled, true);
  fixture.data.friends = [peer];
  fixture.data.requests = [];
  d.querySelector('[aria-label="4 yıldız"]').click();
  await wait();
  await click('Değerlendirmeyi kaydet');
  assert.equal(fixture.lastCall.rating, 4);
  await click('Konuşmaya başla');
  await waitFor(() => !!d.querySelector('.room'));
  fixture.lastCall = {
    id: fixture.call.id,
    person: peer,
    duration: 0,
    connected: false,
    date: new Date().toISOString(),
    addedMinutes: 0,
  };
  fixture.data.history.unshift(fixture.lastCall);
  fixture.call = null;
  w.__socketEvent('refresh', {});
  await waitFor(() => d.body.textContent.includes('Bağlantı kurulamadı'));
  assert.doesNotMatch(d.body.textContent, /Sohbet nasıldı/);
  d.querySelector('.wallet-chip').click();
  await wait();
  await click('Seçili paketi yükle');
  await waitFor(() => !!d.querySelector('dialog[open]'));
  const purchase = d.querySelector('dialog[open]');
  const payButton = [...purchase.querySelectorAll('button')].find((b) =>
    b.textContent.includes('Deneme yüklemesini tamamla'),
  );
  assert.equal(payButton.disabled, true);
  purchase.querySelector('.check-row input').click();
  await wait();
  await click('Deneme yüklemesini tamamla', purchase);
  await waitFor(() => fixture.data.credits === 84);
  assert.equal(fixture.data.credits, 84);
  assert.equal(checkoutBodies.at(-1).withdrawalConsent, true);
  await click('Arkadaşlar');
  assert.match(d.querySelector('.friend-last').textContent, /00:30/);
  d.querySelector(`[aria-label="${peer.name} kişisini ara"]`).click();
  await waitFor(() => !!d.querySelector('dialog[open]'));
  assert.match(d.querySelector('dialog[open]').textContent, /Mert aranıyor/);
  await click('İptal et', d.querySelector('dialog[open]'));
  for (const [label, content] of [
    ['Profil ve hesap', 'Seni biraz tanıyalım'],
    ['Uygulama tercihleri', 'Tam senin gibi'],
    ['Eşleşme tercihleri', 'Kiminle merhabalaşalım'],
    ['Gizlilik politikası', 'Gizlilik örnek metni'],
    ['Kullanım koşulları', 'Koşullar örnek metni'],
    ['Topluluk ve güvenlik', 'Topluluk örnek metni'],
    ['Çerez politikası', 'Çerez örnek metni'],
    ['Ödeme ve iade', 'Ödeme örnek metni'],
    ['Güvenlik bildirimi', 'Güvenlik örnek metni'],
    ['Yasal bildirim', 'Impressum örnek metni'],
    ['Engellenen kullanıcılar', 'Engellenen kullanıcılar'],
    ['Hesabı sil', 'Hesabını sil'],
    ['Yönetim paneli', 'Topluluk ve hesaplar'],
    ['Arkadaşını davet et', 'Davet bağlantını paylaş'],
  ]) {
    await menu(label);
    assert.ok(d.querySelector('main').textContent.includes(content), label);
    if (label === 'Profil ve hesap') {
      assert.match(d.querySelector('.profile-region').textContent, /İstanbul/);
      [...d.querySelectorAll('.profile-form .setting-row')]
        .find((row) => row.textContent.includes('Bölgemi göster'))
        .querySelector('.switch')
        .click();
      await waitFor(() => d.querySelector('.profile-region').textContent === 'Bölgen gizli');
      await click('İlk buluşmada…');
      assert.equal(d.querySelector('.profile-form textarea').value, 'İlk buluşmada ');
      assert.equal(d.querySelector('.bio-prompts'), null);
      assert.equal(requests.filter((r) => r.path === '/api/profile').length, 0);
    }
    if (label === 'Eşleşme tercihleri') {
      const gender = (value) => d.querySelector(`input[name="gender"][value="${value}"]`);
      assert.equal(gender('Karışık').checked, true);
      assert.equal(gender('Kadın').disabled, true);
      assert.equal(gender('Erkek').disabled, true);
      // 50+ km is the resting position; a limit asks for the location before saving.
      const slider = d.querySelector('#distance');
      assert.equal(d.querySelector('output').textContent, '50+ km');
      Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set.call(slider, '20');
      slider.dispatchEvent(new w.Event('input', { bubbles: true }));
      await waitFor(() => d.querySelector('output').textContent === '20 km');
      await click('Tercihleri kaydet');
      await waitFor(() => !!d.querySelector('.distance-error'));
      assert.equal(requests.filter((r) => r.path === '/api/matching-preferences').length, 0);
    }
  }
  await menu('Çıkış yap');
  await waitFor(() => d.body.textContent.includes('Giriş yap'));
  // Visitors: landing with server prices, addressable public pages, Back, and the legal forms.
  await waitFor(() => !!d.querySelector('.landing-plans'));
  assert.match(d.querySelector('.landing-plans').textContent, /60 kredi/);
  assert.match(d.querySelector('.landing-plans').textContent, /14,00/);
  const link = (text) => [...d.querySelectorAll('.site a')].find((a) => a.textContent === text);
  link('Gizlilik politikası').click();
  await waitFor(() => d.body.textContent.includes('Gizlilik örnek metni'));
  assert.equal(w.location.pathname, '/privacy');
  assert.match(d.title, /Gizlilik politikası/);
  w.history.back();
  await waitFor(() => !!d.querySelector('.landing-hero'));
  link('Sözleşmeleri buradan feshet').click();
  await waitFor(() => !!d.querySelector('.contract-panel'));
  assert.equal(w.location.pathname, '/cancel');
  const type = (el, value) => {
    Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set.call(el, value);
    el.dispatchEvent(new w.Event('input', { bubbles: true }));
  };
  type(d.querySelector('.contract-panel [autocomplete="name"]'), 'Ada Test');
  type(d.querySelector('.contract-panel [type="email"]'), 'ada@test.invalid');
  await wait();
  assert.equal(d.querySelector('.contract-panel textarea'), null);
  await click('Şimdi feshet');
  await waitFor(() => d.body.textContent.includes('Fesih bildirimin alındı'));
  const declared = requests.find((r) => r.path === '/api/contracts').body;
  assert.equal(declared.kind, 'cancel');
  assert.equal(declared.email, 'ada@test.invalid');
  assert.match(d.querySelector('.contract-panel').textContent, /test-reference/);
  await click('Giriş yap');
  assert.equal(w.location.pathname, '/login');
  await click('Yeni hesap oluştur');
  assert.equal(w.location.pathname, '/signup');
  assert.match(d.body.textContent, /kabul ediyorum/);
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log(
    'PASS: connected React UI flow, theme API, match, mock media, credit extension, rating, checkout, legal screens, logout, landing, page addresses, cancellation form. No visual layout or real provider assertions.',
  );
} finally {
  dom.window.close();
}
