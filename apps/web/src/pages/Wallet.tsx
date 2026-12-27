import { useEffect, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  Crown,
  History,
  Infinity as InfinityIcon,
  ShieldCheck,
  SlidersHorizontal,
  Zap,
} from 'lucide-react';
import { api } from '../api';
import { money, type PackageId } from '../config';
import { useApp } from '../state/AppContext';
import { Badge, Button, Modal, PageHeading } from '../components/ui';
import { localeTag, t } from '../i18n';
import { native } from '../native';
import './finance.css';

export interface Product {
  id: PackageId | 'gold';
  kind: 'credits' | 'gold';
  credits: number;
  amount: number;
  currency: string;
  label: string;
}
type CreditPack = Product & { id: PackageId };
type BillingResponse = { url?: string; complete?: boolean };
/**
 * App Store and Google Play only allow their own payment for credits and subscriptions. Until that
 * exists the app sells nothing; simulated purchases stay available for testing.
 */
const closed = (config: { paymentDriver: string } | null) =>
  native && !!config && config.paymentDriver !== 'mock';
function StoreClosed() {
  return (
    <p className="finance-note">
      <ShieldCheck size={18} aria-hidden="true" />
      {t('Satın alma bu uygulamada henüz açık değil. Mevcut kredilerini kullanabilirsin.')}
    </p>
  );
}
const price = (product: Product) => money(product.amount / 100, product.currency);

export function useProducts(kind?: Product['kind']) {
  const [products, setProducts] = useState<Product[]>([]),
    [error, setError] = useState(''),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    api<Product[]>('/products')
      .then((list) => {
        if (!active) return;
        const items = list.filter((p) => !kind || p.kind === kind);
        if (!items.length) setError(t('Ürünler şu an kullanılamıyor.'));
        setProducts(items);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [kind, attempt]);
  const status = error ? (
    <div className="finance-notice">
      <p role="alert">{error}</p>
      <Button
        variant="secondary"
        onClick={() => {
          setError('');
          setAttempt((n) => n + 1);
        }}
      >
        {t('Yeniden dene')}
      </Button>
    </div>
  ) : !products.length ? (
    <p className="subtle" role="status">
      {t('Yükleniyor…')}
    </p>
  ) : null;
  return { products, status };
}

function usePacks(initial: PackageId) {
  const { products, status } = useProducts('credits');
  const [selection, select] = useState(initial);
  const packs = products.filter((p): p is CreditPack => p.id !== 'gold');
  const selected = packs.find((p) => p.id === selection) ?? packs[0];
  return { packs, selected, select, status };
}

function PackOptions({
  catalog,
  checkout = false,
  disabled = false,
  onChange,
}: {
  catalog: ReturnType<typeof usePacks>;
  checkout?: boolean;
  disabled?: boolean;
  onChange?: () => void;
}) {
  const { packs, selected, select, status } = catalog;
  if (status) return status;
  return (
    <fieldset disabled={disabled} className={`finance-packs ${checkout ? 'is-checkout' : ''}`}>
      <legend className="sr-only">{t('Paket seç')}</legend>
      {packs.map((p) => (
        <label className={`finance-pack ${selected.id === p.id ? 'selected' : ''}`} key={p.id}>
          <input
            type="radio"
            name={checkout ? 'checkout-pack' : 'pack'}
            value={p.id}
            checked={selected.id === p.id}
            onChange={() => {
              select(p.id);
              onChange?.();
            }}
          />
          <span className="min-w-0">
            <strong>{t('{count} kredi', { count: p.credits })}</strong>
            <small>{checkout ? t('+{count} dakika', { count: p.credits }) : t(p.label)}</small>
          </span>
          <span className="finance-price">{price(p)}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function PurchaseSheet({
  open,
  onClose,
  initial = 'medium',
}: {
  open: boolean;
  onClose: () => void;
  initial?: PackageId;
}) {
  const { state, refresh, notify, config } = useApp();
  const catalog = usePacks(initial);
  const { selected } = catalog;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const keys = useRef<Record<string, string>>({});
  const mock = config?.paymentDriver === 'mock';
  const inCall = !!state.call && !mock;
  const [consent, setConsent] = useState(false);
  async function pay() {
    if (!config || busy || !selected || !consent) return;
    // Popup blockers only allow a tab opened synchronously inside the click handler.
    const tab = inCall ? window.open('', '_blank') : null;
    if (inCall && !tab) {
      setError(t('Ödeme sekmesi açılamadı. Açılır pencerelere izin verip tekrar dene.'));
      return;
    }
    if (tab) tab.opener = null;
    setError('');
    setBusy(true);
    try {
      const key = (keys.current[selected.id] ||= crypto.randomUUID());
      const r = await api<BillingResponse>('/billing/checkout', 'POST', {
        productId: selected.id,
        key,
        withdrawalConsent: consent,
      });
      if (r.url) {
        if (tab) {
          if (tab.closed)
            throw new Error(
              t('Ödeme sekmesi açılamadı. Açılır pencerelere izin verip tekrar dene.'),
            );
          tab.location.href = r.url;
          notify(t('Ödeme yeni sekmede açıldı; görüşmen devam ediyor.'));
          onClose();
        } else location.assign(r.url);
        return;
      }
      if (r.complete !== true) throw new Error(t('İşlem tamamlanamadı.'));
      tab?.close();
      await refresh();
      notify(
        mock
          ? t('Deneme kredileri eklendi. Gerçek ödeme alınmadı.')
          : t('Ödeme sonucu sunucudan doğrulanıyor; bakiyen doğrulama sonrası güncellenir.'),
      );
      onClose();
    } catch (e) {
      tab?.close();
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (closed(config))
    return (
      <Modal open={open} onClose={onClose} title={t('Kredi yükle')}>
        <StoreClosed />
      </Modal>
    );
  return (
    <Modal open={open} onClose={onClose} dismissible={!busy} title={t('Kredi yükle')}>
      <div className="finance-checkout grid gap-4">
        <p className="subtle">{t('1 kredi = 1 dakika ek görüşme süresi.')}</p>
        <PackOptions
          catalog={catalog}
          checkout
          disabled={busy}
          onChange={() => {
            setConsent(false);
            setError('');
          }}
        />
        {config && (
          <p className="finance-note">
            <ShieldCheck size={18} aria-hidden="true" />
            {mock
              ? t('Deneme ödemesi: ücret alınmaz.')
              : inCall
                ? t(
                    'Stripe ödeme sayfası yeni sekmede açılır; görüşmen bu sekmede devam eder. Kredi, ödeme sunucuda doğrulanınca eklenir.',
                  )
                : t(
                    'Stripe ödeme sayfasına yönlendirileceksin. Kredi, ödeme sunucuda doğrulanınca eklenir.',
                  )}
          </p>
        )}
        {selected && config && (
          <>
            <WithdrawalConsent checked={consent} disabled={busy} onChange={setConsent} />
            <div className="finance-total" aria-live="polite" aria-atomic="true">
              <span>
                {t('Toplam')} · {t('{count} kredi', { count: selected.credits })}
              </span>
              <strong>{price(selected)}</strong>
            </div>
            {error && <p role="alert">{error}</p>}
            <Button className="full-width" disabled={busy || !consent} onClick={() => void pay()}>
              {busy ? t('İşleniyor…') : mock ? t('Deneme yüklemesini tamamla') : t('Ödemeye geç')}
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}
function WithdrawalConsent({
  service = false,
  checked,
  disabled,
  onChange,
}: {
  service?: boolean;
  checked: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="check-row finance-consent">
      <input
        type="checkbox"
        required
        disabled={disabled}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        {service
          ? t(
              'Hizmetin 14 günlük cayma süresi dolmadan başlamasını açıkça talep ediyorum. Cayma hakkımın süreceğini, süresi içinde cayarsam o ana kadar sağlanan hizmet için orantılı bedel ödeyebileceğimi biliyorum.',
            )
          : t(
              'Dijital içeriğin 14 günlük cayma süresi dolmadan hemen sağlanmasını açıkça talep ediyorum. İçerik sağlandığında cayma hakkımın sona ereceğini biliyorum.',
            )}
      </span>
    </label>
  );
}
function ContractLinks() {
  const { navigate } = useApp();
  return (
    <div className="flex flex-wrap justify-center gap-x-6">
      <button type="button" className="text-link" onClick={() => navigate('cancel')}>
        {t('Sözleşmeleri buradan feshet')}
      </button>
      <button type="button" className="text-link" onClick={() => navigate('withdraw')}>
        {t('Sözleşmeden cay')}
      </button>
    </div>
  );
}
export function Credits() {
  const { state, config } = useApp();
  const catalog = usePacks('medium');
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const { credits, transactions, gold } = state.data;
  const entries = expanded ? transactions : transactions.slice(0, 5);
  return (
    <div className="finance-wallet">
      <PageHeading
        eyebrow={t('CÜZDANIN')}
        title={t('Sohbete biraz daha zaman.')}
        description={t('Bir kredi, bir dakika daha tanışmak demek.')}
      />
      <section className="finance-balance panel">
        <div className="finance-balance-content">
          <h2 className="eyebrow">{t('MEVCUT BAKİYE')}</h2>
          <div className="finance-amount" aria-live="polite" aria-atomic="true">
            <Zap size={26} fill="currentColor" aria-hidden="true" />
            {credits.toLocaleString(localeTag())}
            <span>{t('kredi')}</span>
          </div>
        </div>
        <Badge tone={gold ? 'gold' : 'brand'}>{gold ? t('Gold aktif') : t('1 kredi = 1 dk')}</Badge>
      </section>
      {closed(config) ? (
        <StoreClosed />
      ) : (
        <>
          <div className="finance-heading">
            <h2>{t('Kredi paketleri')}</h2>
            {config && (
              <span className="subtle">
                {config?.paymentDriver === 'mock' ? t('Örnek fiyatlar') : t('Tek seferlik ödeme')}
              </span>
            )}
          </div>
          <PackOptions catalog={catalog} />
          <div className="finance-buy">
            <p className="finance-note">
              <ShieldCheck size={18} aria-hidden="true" />
              {gold
                ? t('Gold Plus aktifken uzatmalar bakiyenden düşmez.')
                : t('Kredi, yalnızca sen uzattığında kullanılır.')}
            </p>
            <Button
              disabled={!config || !catalog.selected}
              icon={CreditCard}
              onClick={() => setOpen(true)}
            >
              {t('Seçili paketi yükle')}
            </Button>
          </div>
        </>
      )}
      <section className="panel finance-history">
        <h2 className="flex items-center gap-2">
          <History size={19} aria-hidden="true" />
          {t('İşlem geçmişi')}
        </h2>
        {entries.length ? (
          <ul id="finance-ledger">
            {entries.map((tx) => (
              <li key={tx.id} className={tx.credits > 0 ? 'is-credit' : ''}>
                <span className="finance-direction" aria-hidden="true">
                  {tx.credits > 0 ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
                </span>
                <div className="min-w-0">
                  <strong>{t(tx.label)}</strong>
                  <small>
                    <time dateTime={tx.date}>
                      {new Date(tx.date).toLocaleString(localeTag(), {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </time>
                  </small>
                </div>
                <div className="min-w-0 text-right">
                  <strong className="finance-delta">
                    {tx.credits.toLocaleString(localeTag(), { signDisplay: 'exceptZero' })}
                    <span className="sr-only"> {t('kredi')}</span>
                  </strong>
                  {!!tx.amount && <small>{money(tx.amount, tx.currency)}</small>}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="subtle">{t('Henüz işlem yok.')}</p>
        )}
        {transactions.length > 5 && (
          <button
            type="button"
            className="text-link"
            aria-expanded={expanded}
            aria-controls="finance-ledger"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded
              ? t('Daha az göster')
              : t('Tüm işlemleri göster ({count})', { count: transactions.length })}
          </button>
        )}
      </section>
      <ContractLinks />
      {open && <PurchaseSheet open initial={catalog.selected.id} onClose={() => setOpen(false)} />}
    </div>
  );
}

export function Gold() {
  const { state, navigate, config } = useApp();
  const { gold, goldStatus, goldUntil, goldTrialAvailable } = state.data;
  const trialDays = config?.goldTrialDays;
  const trial = !gold && goldTrialAvailable && !!trialDays;
  const { products, status } = useProducts('gold');
  const product = products.find((p) => p.id === 'gold');
  const credits = product?.credits ?? config?.goldMonthlyCredits;
  const mock = config?.paymentDriver === 'mock';
  return (
    <div className="finance-gold">
      <PageHeading
        eyebrow="VATEAPP GOLD PLUS"
        title={
          gold
            ? goldStatus === 'trialing'
              ? t('Deneme aktif')
              : t('Gold Plus aktif')
            : trial
              ? t('İlk {days} gün ücretsiz.', { days: trialDays })
              : t('Sohbetin akışını bozma.')
        }
        description={t('Gold Plus aktifken uzatmalar bakiyenden düşmez.')}
      />
      <section className="panel finance-membership">
        <div className="finance-perks">
          <span className="finance-crown" aria-hidden="true">
            <Crown size={30} />
          </span>
          <h2>{t('Gold Plus avantajları')}</h2>
          <ul>
            <li>
              <InfinityIcon aria-hidden="true" />
              <div>
                <strong>{t('Sınırsız uzatma')}</strong>
                <small>{t('İki kişinin ortak görüşme süresi uzar.')}</small>
              </div>
            </li>
            {!!credits && (
              <li>
                <Zap aria-hidden="true" />
                <div>
                  <strong>{t('Her ay {count} kredi', { count: credits })}</strong>
                  <small>{t('İlk ücretli dönem ve her başarılı yenilemede eklenir.')}</small>
                </div>
              </li>
            )}
            <li>
              <ShieldCheck aria-hidden="true" />
              <div>
                <strong>{t('İstediğin zaman iptal')}</strong>
                <small>
                  {mock
                    ? t('Gerçek ödeme alınmaz.')
                    : t('Abonelik portalından otomatik yenilemeyi kapatabilirsin.')}
                </small>
              </div>
            </li>
          </ul>
        </div>
        <div className="finance-plan grid gap-4">
          <Badge tone="gold">
            <Crown size={14} aria-hidden="true" /> Vateapp Gold Plus
          </Badge>
          {gold && product && !closed(config) && (
            <small className="subtle">{t('Güncel liste fiyatı')}</small>
          )}
          {product && !closed(config) && (
            <div className="finance-monthly">
              {price(product)} <span>{t('/ ay')}</span>
            </div>
          )}
          {status}
          {gold && goldUntil && (
            <p>
              {t('Mevcut dönem sonu')}:{' '}
              <strong>
                <time dateTime={goldUntil}>
                  {new Date(goldUntil).toLocaleDateString(localeTag(), { dateStyle: 'long' })}
                </time>
              </strong>
            </p>
          )}
          {mock ? (
            <p className="finance-note">
              {t('Yerel test: Gerçek ödeme ve otomatik çekim yoktur.')}
            </p>
          ) : (
            !gold &&
            config &&
            !closed(config) &&
            product && (
              <p className="finance-note">
                {trial
                  ? t(
                      'Kart bilgisi gerekir. {days} gün sonra aylık {price} çekilir. Abonelik otomatik yenilenir. Yenileme öncesi e-posta gönderilir.',
                      { days: trialDays, price: price(product) },
                    )
                  : t('Abonelik hemen başlar ve her ay {price} karşılığında otomatik yenilenir.', {
                      price: price(product),
                    })}
              </p>
            )
          )}
          {closed(config) && <StoreClosed />}
          {config && !closed(config) && (gold || product) && (
            <GoldAction key={gold ? 'portal' : trial ? 'trial' : 'paid'} />
          )}
        </div>
      </section>
      <Button variant="secondary" icon={SlidersHorizontal} onClick={() => navigate('preferences')}>
        {t('Otomatik uzatma tercihleri')}
      </Button>
      <ContractLinks />
    </div>
  );
}

function GoldAction() {
  const { state, refresh, notify, config } = useApp();
  const { gold, goldTrialAvailable } = state.data;
  const [busy, setBusy] = useState(false),
    [consent, setConsent] = useState(false),
    [error, setError] = useState('');
  const key = useRef<string | null>(null);
  if (!config) return null;
  const mock = config.paymentDriver === 'mock';
  async function buy() {
    if (busy || (!gold && !consent)) return;
    setBusy(true);
    setError('');
    try {
      const r = await api<BillingResponse>(
        gold ? '/billing/portal' : '/billing/checkout',
        'POST',
        gold
          ? undefined
          : {
              productId: 'gold',
              key: (key.current ??= crypto.randomUUID()),
              withdrawalConsent: consent,
            },
      );
      if (r.url) {
        location.assign(r.url);
        return;
      }
      if (r.complete !== true) throw new Error(t('İşlem tamamlanamadı.'));
      setConsent(false);
      await refresh();
      notify(
        mock
          ? t('Gold Plus durumu güncellendi.')
          : t('Ödeme sonucu sunucudan doğrulanıyor; bakiyen doğrulama sonrası güncellenir.'),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {error && <p role="alert">{error}</p>}
      {!gold && (
        <WithdrawalConsent service checked={consent} disabled={busy} onChange={setConsent} />
      )}
      <Button variant="gold" disabled={busy || (!gold && !consent)} onClick={() => void buy()}>
        {busy
          ? t('İşleniyor…')
          : gold
            ? mock
              ? t('Test Gold Plus’ı kapat')
              : t('Aboneliği yönet')
            : goldTrialAvailable
              ? t('{days} gün ücretsiz dene', { days: config.goldTrialDays })
              : t('Gold Plus’a geç')}
      </Button>
    </>
  );
}
