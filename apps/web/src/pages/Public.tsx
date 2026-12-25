import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Crown,
  Download,
  EllipsisVertical,
  MicOff,
  Share,
  ShieldCheck,
  Smartphone,
  SquarePlus,
  Timer,
  Zap,
} from 'lucide-react';
import { api } from '../api';
import { money } from '../config';
import { useApp } from '../state/AppContext';
import { Badge, Button, PageHeading } from '../components/ui';
import { Ghosts, type GhostMode } from '../components/Ghosts';
import { getLocale, LOCALES, localeTag, setLocale, t, type Locale } from '../i18n';
import { isInstalled, platform, useInstallPrompt } from '../install';
import { pathFor } from '../router';
import type { PageId } from '../types';
import { useProducts, type Product } from './Wallet';
import { faq } from './Help';
import './settings.css';
import './public.css';

/** A real link (new tab, copy address) that stays inside the app on a normal click. */
function PageLink({
  to,
  className,
  children,
}: {
  to: PageId;
  className?: string;
  children: ReactNode;
}) {
  const { navigate } = useApp();
  return (
    <a
      className={className}
      href={pathFor(to)}
      onClick={(e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigate(to);
      }}
    >
      {children}
    </a>
  );
}

const sections = [
  { id: 'how', label: 'Nasıl çalışır?' },
  { id: 'pricing', label: 'Fiyatlar' },
  { id: 'download', label: 'Uygulamayı yükle' },
];
const legalLinks: { id: PageId; label: string }[] = [
  { id: 'imprint', label: 'Yasal bildirim' },
  { id: 'privacy', label: 'Gizlilik politikası' },
  { id: 'terms', label: 'Kullanım koşulları' },
  { id: 'payments', label: 'Ödeme ve iade' },
  { id: 'cookies', label: 'Çerez politikası' },
  { id: 'community', label: 'Topluluk ve güvenlik' },
  { id: 'security', label: 'Güvenlik bildirimi' },
];

export function PublicShell({ children }: { children: ReactNode }) {
  const { page, config, navigate } = useApp();
  const main = useRef<HTMLElement>(null);
  const opened = useRef(page);
  useEffect(() => {
    if (opened.current === page) return;
    opened.current = page;
    main.current?.focus({ preventScroll: true });
  }, [page]);
  const mock = config && (config.mediaDriver === 'mock' || config.paymentDriver === 'mock');
  return (
    <div className="site">
      <a className="skip-link" href="#main-content">
        {t('İçeriğe geç')}
      </a>
      <header className="site-header">
        <PageLink to="home" className="brand">
          <img src="/icons/vateapp.svg" alt={t('Vateapp ana sayfa')} />
        </PageLink>
        <nav aria-label={t('Sayfa bölümleri')}>
          {sections.map((s) => (
            <a key={s.id} href={'/#' + s.id}>
              {t(s.label)}
            </a>
          ))}
        </nav>
        <label className="site-language">
          <span className="sr-only">{t('Dil')}</span>
          <select value={getLocale()} onChange={(e) => setLocale(e.target.value as Locale)}>
            {LOCALES.map((l) => (
              <option key={l.id} value={l.id} aria-label={l.label}>
                {l.id.toUpperCase()}
              </option>
            ))}
          </select>
          <ChevronDown size={14} aria-hidden />
        </label>
        <Button variant="secondary" onClick={() => navigate('login')}>
          {t('Giriş yap')}
        </Button>
      </header>
      <main id="main-content" ref={main} tabIndex={-1} key={page}>
        {mock && (
          <p className="environment-banner">
            <span>
              <strong>{t('Deneme ortamı')}</strong> · {t('Gerçek ödeme alınmaz.')}
            </span>
          </p>
        )}
        {children}
      </main>
      <footer className="site-footer">
        <nav aria-label={t('Sözleşme işlemleri')} className="site-contracts">
          <PageLink to="cancel">{t('Sözleşmeleri buradan feshet')}</PageLink>
          <PageLink to="withdraw">{t('Sözleşmeden cay')}</PageLink>
        </nav>
        <nav aria-label={t('Yasal belgeler')}>
          {legalLinks.map((l) => (
            <PageLink key={l.id} to={l.id}>
              {t(l.label)}
            </PageLink>
          ))}
        </nav>
        <p>
          © {new Date().getFullYear()} Vateapp · {t('Yalnız 18 yaş ve üzeri için.')}
          {config?.contactEmail && (
            <>
              {' '}
              · <a href={'mailto:' + config.contactEmail}>{config.contactEmail}</a>
            </>
          )}
        </p>
      </footer>
    </div>
  );
}

const price = (p: Product) => money(p.amount / 100, p.currency);
const steps: { ghosts: GhostMode; title: string; text: string }[] = [
  {
    ghosts: 'solo',
    title: 'Merhaba de',
    text: 'Dilini ve ülkeni seç, konuşmaya başla. Fotoğraf yarışı yok; önce ses var.',
  },
  {
    ghosts: 'talk',
    title: '2 dakika ücretsiz konuş',
    text: 'İki mikrofon da bağlanınca süre başlar. Devam etmek istersen uzatırsın.',
  },
  {
    ghosts: 'join',
    title: 'Kalpler buluşsun',
    text: 'Karşılıklı beğenirseniz özel kart açılır; arkadaş olup yeniden konuşabilirsiniz.',
  },
];
const landingFaq = [
  'Görüşmelerim kaydediliyor mu?',
  'Kredi ne işe yarar?',
  'Aboneliğimi nasıl iptal ederim?',
  'Rahatsız edici biriyle karşılaştım.',
];

export function Landing() {
  const { navigate } = useApp();
  useEffect(() => {
    const id = location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView?.();
  }, []);
  const start = () => navigate('signup');
  return (
    <div className="landing">
      <section className="landing-hero night-stage">
        <div className="landing-hero-copy">
          <h1>
            {t('Bir merhaba,')} <span>{t('bir kıvılcım.')}</span>
          </h1>
          <p>{t('Bir sesle tanış. Belki yeni bir arkadaşlık, belki daha fazlası.')}</p>
          <div className="landing-cta">
            <Button onClick={start}>
              {t('Ücretsiz başla')} <ArrowRight size={19} aria-hidden />
            </Button>
            <PageLink to="install" className="button button-secondary">
              <Download size={18} aria-hidden />
              {t('Uygulamayı yükle')}
            </PageLink>
          </div>
        </div>
        <div className="landing-ghosts">
          <Ghosts />
        </div>
        <ul>
          <li>
            <Timer size={17} aria-hidden /> {t('İlk 2 dk ücretsiz')}
          </li>
          <li>
            <MicOff size={17} aria-hidden /> {t('Görüşmeler kaydedilmez')}
          </li>
          <li>
            <ShieldCheck size={17} aria-hidden /> {t('Görüşmede engelle ve bildir')}
          </li>
        </ul>
      </section>

      <section id="how">
        <h2>{t('Nasıl çalışır?')}</h2>
        <ol className="landing-steps">
          {steps.map((s) => (
            <li key={s.title} className="panel">
              <div className="landing-step-ghosts">
                <Ghosts mode={s.ghosts} />
              </div>
              <h3>{t(s.title)}</h3>
              <p>{t(s.text)}</p>
            </li>
          ))}
        </ol>
      </section>

      <Pricing onStart={start} />

      <section id="download">
        <h2>{t('Telefonuna yükle')}</h2>
        <InstallCards />
      </section>

      <section className="settings-page landing-faq">
        <h2>{t('Sık sorulan sorular')}</h2>
        <div className="panel">
          {faq
            .filter((f) => landingFaq.includes(f.q))
            .map((f) => (
              <details className="faq-item" key={f.q}>
                <summary>
                  {t(f.q)}
                  <ChevronDown size={18} aria-hidden />
                </summary>
                <p>{t(f.a)}</p>
              </details>
            ))}
        </div>
      </section>

      <section className="landing-end night-stage">
        <div className="landing-ghosts">
          <Ghosts mode="talk" />
        </div>
        <h2>{t('Sesini bekleyen biri var.')}</h2>
        <Button onClick={start}>{t('Ücretsiz başla')}</Button>
      </section>
    </div>
  );
}

function Feature({ children }: { children: ReactNode }) {
  return (
    <li>
      <Check size={17} aria-hidden /> <span>{children}</span>
    </li>
  );
}

function Pricing({ onStart }: { onStart: () => void }) {
  const { config } = useApp();
  const { products, status } = useProducts();
  const packs = products.filter((p) => p.kind === 'credits');
  const gold = products.find((p) => p.kind === 'gold');
  const trial = config?.goldTrialDays;
  return (
    <section id="pricing">
      <h2>{t('Fiyatlar')}</h2>
      <p className="lead">{t('Ücretsiz başla. Yalnız daha uzun konuşmak istersen öde.')}</p>
      {status || (
        <div className="landing-plans">
          <article className="panel">
            <h3>{t('Ücretsiz')}</h3>
            <p className="plan-price">{money(0, gold?.currency ?? packs[0]?.currency)}</p>
            <ul>
              <Feature>{t('Her görüşmenin ilk 2 dakikası')}</Feature>
              <Feature>{t('Kalp, arkadaş ekleme ve arama')}</Feature>
              <Feature>{t('Kart bilgisi gerekmez')}</Feature>
            </ul>
            <Button variant="secondary" onClick={onStart}>
              {t('Hesap oluştur')}
            </Button>
          </article>
          <article className="panel">
            <h3>
              <Zap size={18} aria-hidden /> {t('Kredi')}
            </h3>
            <p className="subtle">{t('1 kredi = 1 dakika. Tek seferlik ödeme, abonelik değil.')}</p>
            <ul className="plan-packs">
              {packs.map((p) => (
                <li key={p.id}>
                  <span>
                    <strong>{t('{count} kredi', { count: p.credits })}</strong>
                    <small>
                      {t('dakikası {price}', {
                        price: money(p.amount / 100 / p.credits, p.currency),
                      })}
                    </small>
                  </span>
                  <strong className="plan-pack-price">{price(p)}</strong>
                </li>
              ))}
            </ul>
            <Button variant="secondary" onClick={onStart}>
              {t('Hesap oluştur')}
            </Button>
          </article>
          {gold && (
            <article className="panel plan-gold">
              <h3>
                <Crown size={18} aria-hidden /> Gold Plus
              </h3>
              <p className="plan-price">
                {price(gold)} <small>{t('/ ay')}</small>
              </p>
              <ul>
                <Feature>{t('Sınırsız uzatma')}</Feature>
                <Feature>{t('Her ücretli ay {count} kredi', { count: gold.credits })}</Feature>
                <Feature>{t('Cinsiyet filtresi')}</Feature>
                <Feature>{t('Her ay iptal edilebilir')}</Feature>
              </ul>
              <Button variant="gold" onClick={onStart}>
                {trial ? t('{days} gün ücretsiz dene', { days: trial }) : t('Gold Plus’a geç')}
              </Button>
              <small className="subtle">
                {trial
                  ? t(
                      'Yeni üyelere bir kez. Kart gerekir; {days} gün sonra, iptal etmezsen aylık {price} olarak otomatik yenilenir.',
                      { days: trial, price: price(gold) },
                    )
                  : t('Abonelik hemen başlar ve her ay {price} karşılığında otomatik yenilenir.', {
                      price: price(gold),
                    })}
              </small>
            </article>
          )}
        </div>
      )}
      <p className="plan-note">
        {t('Gösterilen fiyatlar ödeyeceğin toplam tutardır; ek ücret yoktur.')}{' '}
        <PageLink to="payments">{t('Ödeme, cayma ve iade')}</PageLink>
      </p>
    </section>
  );
}

function InstallCards() {
  const { config } = useApp();
  const prompt = useInstallPrompt();
  const device = platform();
  const cards = [
    {
      id: 'ios',
      name: 'iPhone / iPad',
      store: config?.appStoreUrl && { url: config.appStoreUrl, name: 'App Store' },
      steps: [
        { icon: Smartphone, text: t('Bu sayfayı Safari’de aç.') },
        { icon: Share, text: t('Paylaş düğmesine dokun.') },
        { icon: SquarePlus, text: t('“Ana Ekrana Ekle”yi seç.') },
      ],
    },
    {
      id: 'android',
      name: 'Android',
      store: config?.playStoreUrl && { url: config.playStoreUrl, name: 'Google Play' },
      steps: [
        { icon: Smartphone, text: t('Bu sayfayı Chrome’da aç.') },
        { icon: EllipsisVertical, text: t('Sağ üstteki menüye dokun.') },
        { icon: SquarePlus, text: t('“Ana ekrana ekle” veya “Uygulamayı yükle”yi seç.') },
      ],
    },
  ];
  // The visitor's own phone comes first.
  if (device === 'android') cards.reverse();
  return (
    <>
      <div className="install-cards">
        {cards.map((c) => (
          <article className="panel" key={c.id}>
            <h3>
              {c.name} {device === c.id && <Badge>{t('Senin cihazın')}</Badge>}
            </h3>
            {c.store && (
              <a className="button button-primary" href={c.store.url} rel="noopener">
                <Download size={18} aria-hidden />
                {t('{store} üzerinden indir', { store: c.store.name })}
              </a>
            )}
            {c.id === 'android' && prompt && !c.store ? (
              <Button icon={Download} onClick={() => void prompt()}>
                {t('Şimdi yükle')}
              </Button>
            ) : (
              !c.store && (
                <ol>
                  {c.steps.map((s) => (
                    <li key={s.text}>
                      <s.icon size={20} aria-hidden /> {s.text}
                    </li>
                  ))}
                </ol>
              )
            )}
          </article>
        ))}
      </div>
      {config && !config.appStoreUrl && !config.playStoreUrl && (
        <p className="plan-note">
          {t(
            'Vateapp henüz App Store ve Google Play’de değil. Bu yöntemle doğrudan web’den yüklenir, kendi simgesiyle tam ekran açılır.',
          )}
        </p>
      )}
    </>
  );
}

export function Install() {
  return (
    <div className="public-page">
      <PageHeading
        title={t('Uygulamayı yükle')}
        description={t('iPhone ve Android’de birkaç saniye sürer.')}
      />
      {isInstalled() && (
        <p className="info-note" role="status">
          <CheckCircle2 size={19} aria-hidden /> {t('Vateapp bu cihazda zaten yüklü.')}
        </p>
      )}
      <InstallCards />
    </div>
  );
}

/** Statutory forms: only what the law asks for, no offers and no reasons to stay. */
export function ContractForm({ kind }: { kind: 'cancel' | 'withdraw' }) {
  const { state, authenticated } = useApp();
  const cancel = kind === 'cancel';
  const [name, setName] = useState(''),
    [email, setEmail] = useState(authenticated ? state.data.profile.email : ''),
    [contract, setContract] = useState(cancel ? 'Vateapp Gold Plus' : ''),
    [extraordinary, setExtraordinary] = useState(false),
    [reason, setReason] = useState(''),
    [dated, setDated] = useState(false),
    [effectiveOn, setEffectiveOn] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [done, setDone] = useState<{ id: string; receivedAt: string } | null>(null);
  const result = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (done) result.current?.focus();
  }, [done]);
  const end = dated && effectiveOn ? effectiveOn : undefined;
  const title = cancel ? t('Sözleşmeleri buradan feshet') : t('Sözleşmeden cay');
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      setDone(
        await api('/contracts', 'POST', {
          kind,
          name,
          email,
          contract,
          extraordinary: cancel && extraordinary,
          reason: cancel && extraordinary ? reason : '',
          effectiveOn: cancel ? end : undefined,
        }),
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const summary: [string, string][] = done
    ? [
        [
          t('Alınma zamanı'),
          new Date(done.receivedAt).toLocaleString(localeTag(), {
            dateStyle: 'long',
            timeStyle: 'long',
          }),
        ],
        [t('Referans'), done.id],
        [t('Ad soyad'), name],
        [t('E-posta'), email],
        [t('Sözleşme veya sipariş'), contract],
        ...(cancel
          ? ([
              [
                t('Fesih türü'),
                extraordinary ? t('Haklı nedenle (olağanüstü)') : t('Olağan fesih'),
              ],
              ...(extraordinary ? [[t('Neden'), reason]] : []),
              [t('Bitiş zamanı'), end || t('Mümkün olan en erken tarih')],
            ] as [string, string][])
          : []),
      ]
    : [];
  function save() {
    const url = URL.createObjectURL(
      new Blob([[title, '', ...summary.map(([k, v]) => k + ': ' + v)].join('\r\n')], {
        type: 'text/plain;charset=utf-8',
      }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'vateapp-' + kind + '.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="public-page">
      <PageHeading
        title={title}
        description={
          cancel
            ? t('Giriş yapman gerekmez. Bildirimin e-postayla hemen teyit edilir.')
            : t('14 günlük cayma hakkını buradan kullanabilirsin. Giriş yapman gerekmez.')
        }
      />
      {done ? (
        <section className="panel contract-panel">
          <h2 ref={result} tabIndex={-1}>
            <CheckCircle2 size={22} aria-hidden />{' '}
            {cancel ? t('Fesih bildirimin alındı') : t('Cayma bildirimin alındı')}
          </h2>
          <p>{t('Bu bilgiler e-posta adresine de gönderiliyor.')}</p>
          <dl>
            {summary.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <Button variant="secondary" icon={Download} onClick={save}>
            {t('Kaydet')}
          </Button>
        </section>
      ) : (
        <form className="panel contract-panel" onSubmit={submit}>
          <label className="field">
            {t('Ad soyad')}
            <input
              required
              autoComplete="name"
              minLength={2}
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="field">
            {t('E-posta')}
            <input
              type="email"
              required
              autoComplete="email"
              autoCapitalize="none"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <small>{t('Hesabında veya siparişinde kullandığın adres. Teyit buraya gider.')}</small>
          </label>
          <label className="field">
            {t('Sözleşme veya sipariş')}
            <input
              required
              minLength={2}
              maxLength={200}
              placeholder={cancel ? undefined : t('Örn. Gold Plus, 60 kredi veya sipariş numarası')}
              value={contract}
              onChange={(e) => setContract(e.target.value)}
            />
          </label>
          {cancel && (
            <>
              <fieldset>
                <legend>{t('Fesih türü')}</legend>
                <label className="check-row">
                  <input
                    type="radio"
                    name="type"
                    checked={!extraordinary}
                    onChange={() => setExtraordinary(false)}
                  />
                  <span>{t('Olağan fesih')}</span>
                </label>
                <label className="check-row">
                  <input
                    type="radio"
                    name="type"
                    checked={extraordinary}
                    onChange={() => setExtraordinary(true)}
                  />
                  <span>{t('Haklı nedenle (olağanüstü)')}</span>
                </label>
              </fieldset>
              {extraordinary && (
                <label className="field">
                  {t('Neden')}
                  <textarea
                    required
                    rows={3}
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
              )}
              <fieldset>
                <legend>{t('Bitiş zamanı')}</legend>
                <label className="check-row">
                  <input
                    type="radio"
                    name="end"
                    checked={!dated}
                    onChange={() => setDated(false)}
                  />
                  <span>{t('Mümkün olan en erken tarih')}</span>
                </label>
                <label className="check-row">
                  <input type="radio" name="end" checked={dated} onChange={() => setDated(true)} />
                  <span>{t('Belirli bir tarih')}</span>
                </label>
              </fieldset>
              {dated && (
                <label className="field">
                  {t('Tarih')}
                  <input
                    type="date"
                    required
                    min={new Date().toISOString().slice(0, 10)}
                    value={effectiveOn}
                    onChange={(e) => setEffectiveOn(e.target.value)}
                  />
                </label>
              )}
            </>
          )}
          {error && (
            <p className="info-note contract-error" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" className="full-width" disabled={busy}>
            {busy ? t('Gönderiliyor…') : cancel ? t('Şimdi feshet') : t('Caymayı onayla')}
          </Button>
        </form>
      )}
    </div>
  );
}
