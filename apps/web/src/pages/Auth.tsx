import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Eye,
  EyeOff,
  Globe2,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Timer,
  UserRoundPlus,
} from 'lucide-react';
import { api } from '../api';
import { useApp } from '../state/AppContext';
import { Button, IconButton, Modal } from '../components/ui';
import { Resonance } from '../components/Resonance';
import { getLocale, LOCALES, setLocale, t, type Locale } from '../i18n';
import { native } from '../native';
import './auth.css';
function adultCutoff() {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 18);
  return d.toISOString().slice(0, 10);
}
const MAIL_TEST =
  'Test dönemindeyiz: e-postalar henüz gerçek adreslere gönderilmiyor. E-postayla gelen bağlantı sana ulaşmaz.';
const REFERRAL_KEY = 'anrufix.ref';
function referralCode() {
  const fromLink = new URLSearchParams(location.search).get('ref')?.toUpperCase();
  if (fromLink && /^[A-HJ-NP-Z2-9]{8}$/.test(fromLink))
    sessionStorage.setItem(REFERRAL_KEY, fromLink);
  return sessionStorage.getItem(REFERRAL_KEY) || undefined;
}
export function Auth() {
  const { refresh, config, page, navigate } = useApp();
  const query = new URLSearchParams(location.search);
  const initial = query.get('auth');
  const [referral] = useState(referralCode);
  const [mode, setMode] = useState(
    initial === 'verify' || initial === 'reset' || initial === 'email'
      ? initial
      : initial === 'oauth-signup'
        ? 'oauth'
        : initial === 'mfa' && query.get('challenge')
          ? 'mfa'
          : query.get('ref') || page === 'signup'
            ? 'register'
            : 'login',
  );
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [code, setCode] = useState(''),
    [challenge, setChallenge] = useState(query.get('challenge') || ''),
    [recovery, setRecovery] = useState(false),
    [name, setName] = useState(initial === 'oauth-signup' ? query.get('name') || '' : ''),
    [gender, setGender] = useState(''),
    [birthDate, setBirthDate] = useState(''),
    [language, setLanguage] = useState(
      { tr: 'Türkçe', de: 'Almanca', en: 'İngilizce' }[getLocale()],
    ),
    [country, setCountry] = useState(''),
    [message, setMessage] = useState(
      initial === 'oauth-error' ? t('Google ile giriş tamamlanamadı. Yeniden dene.') : '',
    ),
    [busy, setBusy] = useState(false);
  const signup = mode === 'register' || mode === 'oauth';
  const [visible, setVisible] = useState(false);
  const [legal, setLegal] = useState<'terms' | 'privacy' | null>(null);
  const [failed, setFailed] = useState(initial === 'oauth-error');
  // Back and Forward move between the two addressable forms.
  useEffect(() => {
    setMode((current) =>
      page === 'signup' && current === 'login'
        ? 'register'
        : page === 'login' && current === 'register'
          ? 'login'
          : current,
    );
  }, [page]);
  function switchMode(next: string) {
    if (page === 'login' && next === 'register') navigate('signup');
    if (page === 'signup' && next !== 'register') navigate('login');
    setMessage('');
    setFailed(false);
    setVisible(false);
    setPassword('');
    setRecovery(false);
    setCode('');
    setMode(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      const body =
        mode === 'verify' || mode === 'email'
          ? { token: query.get('token') }
          : mode === 'reset'
            ? { token: query.get('token'), password }
            : mode === 'register'
              ? {
                  email,
                  password,
                  name,
                  gender,
                  birthDate,
                  keepBirthYear: true,
                  language,
                  country,
                  adultConsent: true,
                  referralCode: referral,
                }
              : mode === 'oauth'
                ? {
                    token: query.get('token'),
                    name,
                    gender,
                    birthDate,
                    keepBirthYear: true,
                    language,
                    country,
                    adultConsent: true,
                    referralCode: referral,
                  }
                : mode === 'mfa'
                  ? { challenge, code }
                  : ['forgot', 'resend'].includes(mode)
                    ? { email }
                    : { email, password };
      const result = await api(
        mode === 'oauth' ? '/auth/oauth/complete' : '/auth/' + mode,
        'POST',
        body,
      );
      if (mode === 'login' && result.mfaRequired) {
        setChallenge(result.challenge);
        switchMode('mfa');
      } else if (mode === 'login' || mode === 'mfa' || mode === 'oauth') {
        if (initial) history.replaceState(null, '', location.pathname);
        if (mode === 'oauth') sessionStorage.removeItem(REFERRAL_KEY);
        await refresh();
      } else {
        if (mode === 'register') sessionStorage.removeItem(REFERRAL_KEY);
        if (initial || query.has('ref')) history.replaceState(null, '', location.pathname);
        // Without the query this address is the landing page; keep the form and its message.
        if (page === 'home') navigate('login');
        switchMode('login');
        setMessage(
          !config?.mailTest
            ? result.message
            : mode === 'register'
              ? t(
                  'Hesabın oluşturuldu. Test döneminde doğrulama e-postası gönderilmediği için şimdilik giriş yapamazsın.',
                )
              : ['forgot', 'resend'].includes(mode)
                ? t(MAIL_TEST)
                : result.message,
        );
      }
    } catch (e) {
      setFailed(true);
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className={'auth-shell ' + (mode === 'login' ? 'login-view' : 'compact-view')}>
      <section className="auth-story night-stage">
        <a className="brand" href="/" aria-label={t('Vateapp ana sayfa')}>
          <img src="/icons/vateapp-inverse.svg" alt="Vateapp" />
        </a>
        <div className="story-body">
          <Resonance />
          <div className="story-copy">
            <p>
              {t('Bir merhaba,')} <span>{t('bir kıvılcım.')}</span>
            </p>
            <div>{t('Bir sesle tanış. Belki yeni bir arkadaşlık, belki daha fazlası.')}</div>
          </div>
        </div>
        <div className="story-notes flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
          <span>
            <Timer size={17} />
            {t('İlk 2 dk ücretsiz')}
          </span>
          <span>
            <ShieldCheck size={17} />
            {t('Kontrol sende.')}
          </span>
        </div>
      </section>
      <div className="auth-content">
        <label className="language-picker">
          <Globe2 size={17} aria-hidden="true" />
          <span className="sr-only">{t('Dil')}</span>
          <select value={getLocale()} onChange={(e) => setLocale(e.target.value as Locale)}>
            {LOCALES.map((locale) => (
              <option key={locale.id} value={locale.id}>
                {locale.label}
              </option>
            ))}
          </select>
          <ChevronDown size={15} aria-hidden="true" />
        </label>
        <section className="auth-card">
          <h1>
            {
              (
                {
                  login: t('Tekrar hoş geldin'),
                  register: t('Aramıza katıl.'),
                  resend: t('Doğrulama bağlantısı.'),
                  forgot: t('Parolanı yenile.'),
                  verify: t('E-postanı doğrula.'),
                  reset: t('Yeni parolan.'),
                  email: t('Yeni e-posta adresin.'),
                  mfa: t('Doğrulama kodu.'),
                  oauth: t('Kaydını tamamla.'),
                } as any
              )[mode]
            }
          </h1>
          {mode === 'login' && (
            <p className="auth-intro">{t('Sohbete devam etmek için giriş yap.')}</p>
          )}
          {mode === 'forgot' && (
            <p className="auth-intro">
              {t('Parola yenileme bağlantısını e-posta adresine göndereceğiz.')}
            </p>
          )}
          {signup && referral && (
            <p className="info-note">
              {t(
                'Davetle geldin. Davet koşullarını sağladığında ikiniz de kredi kazanabilirsiniz.',
              )}
            </p>
          )}
          {config?.mailTest && ['register', 'forgot', 'resend'].includes(mode) && (
            <p className="info-note">{t(MAIL_TEST)}</p>
          )}
          <form onSubmit={submit}>
            {signup && (
              <>
                <label className="field">
                  {t('Görünen ad')}
                  <input
                    required
                    autoComplete="nickname"
                    minLength={2}
                    maxLength={30}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <label className="field">
                  {t('Cinsiyet')}
                  <select required value={gender} onChange={(e) => setGender(e.target.value)}>
                    <option value="" disabled>
                      {t('Seç')}
                    </option>
                    <option value="Kadın">{t('Kadın')}</option>
                    <option value="Erkek">{t('Erkek')}</option>
                    <option value="Belirtmek istemiyorum">{t('Belirtmek istemiyorum')}</option>
                  </select>
                </label>
                <label className="field">
                  {t('Konuştuğun dil')}
                  <select value={language} onChange={(e) => setLanguage(e.target.value)}>
                    <option value="Türkçe">{t('Türkçe')}</option>
                    <option value="Almanca">{t('Almanca')}</option>
                    <option value="İngilizce">{t('İngilizce')}</option>
                  </select>
                </label>
                <label className="field">
                  {t('Ülke')}
                  <select required value={country} onChange={(e) => setCountry(e.target.value)}>
                    <option value="" disabled>
                      {t('Seç')}
                    </option>
                    <option value="Türkiye">{t('Türkiye')}</option>
                    <option value="Almanya">{t('Almanya')}</option>
                    <option value="Diğer">{t('Diğer')}</option>
                  </select>
                </label>
                <label className="field">
                  {t('Doğum tarihi')}
                  <input
                    type="date"
                    required
                    autoComplete="bday"
                    max={adultCutoff()}
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                  />
                  <small>
                    {t(
                      '18 yaş kontrolü için. Yalnız yılı saklanır; kartında yaşın görünür, profilinden kaldırabilirsin.',
                    )}
                  </small>
                </label>
              </>
            )}
            {mode === 'mfa' && (
              <label className="field">
                {recovery ? t('Kurtarma kodu') : t('Doğrulayıcı uygulamadaki 6 haneli kod')}
                <input
                  required
                  autoFocus
                  inputMode={recovery ? 'text' : 'numeric'}
                  autoComplete="one-time-code"
                  autoCapitalize="characters"
                  maxLength={recovery ? 20 : 7}
                  placeholder={recovery ? 'XXXXX-XXXXX' : undefined}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </label>
            )}
            {mode === 'mfa' && (
              <button
                type="button"
                className="text-link"
                onClick={() => {
                  setRecovery(!recovery);
                  setCode('');
                }}
              >
                {recovery
                  ? t('Doğrulayıcı kodu kullan')
                  : t('Telefonuma erişemiyorum (kurtarma kodu)')}
              </button>
            )}
            {!['verify', 'reset', 'email', 'mfa', 'oauth'].includes(mode) && (
              <label className="field">
                {t('E-posta')}
                <span className="auth-input">
                  <Mail size={19} aria-hidden="true" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    placeholder={t('E-posta adresin')}
                    autoCapitalize="none"
                    spellCheck={false}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </span>
              </label>
            )}
            {['login', 'register', 'reset'].includes(mode) && (
              <div className="field">
                <div className="password-caption flex items-center justify-between gap-2">
                  <label htmlFor="auth-password">{t('Parola')}</label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      disabled={busy}
                      className="text-link"
                      onClick={() => switchMode('forgot')}
                    >
                      {t('Parolamı unuttum')}
                    </button>
                  )}
                </div>
                <div className="auth-input">
                  <LockKeyhole size={19} aria-hidden="true" />
                  <input
                    id="auth-password"
                    type={visible ? 'text' : 'password'}
                    required
                    placeholder="••••••••••"
                    minLength={mode === 'login' ? 1 : 10}
                    maxLength={128}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <IconButton
                    icon={visible ? EyeOff : Eye}
                    aria-controls="auth-password"
                    label={visible ? t('Gizle') : t('Göster')}
                    onClick={() => setVisible(!visible)}
                  />
                </div>
                {mode !== 'login' && <small>{t('En az 10 karakter.')}</small>}
              </div>
            )}
            {signup && (
              <label className="check-row">
                <input type="checkbox" required />
                <span>
                  {t('18 yaşından büyüğüm ve doğum tarihimi doğru girdim.')}{' '}
                  <a
                    href="#terms"
                    onClick={(e) => {
                      e.preventDefault();
                      setLegal('terms');
                    }}
                  >
                    {t('Kullanım koşullarını')}
                  </a>{' '}
                  {t('kabul ediyorum;')}{' '}
                  <a
                    href="#privacy"
                    onClick={(e) => {
                      e.preventDefault();
                      setLegal('privacy');
                    }}
                  >
                    {t('gizlilik metnini')}
                  </a>{' '}
                  {t('okudum.')}
                </span>
              </label>
            )}
            {message && (
              <p
                className={'info-note ' + (failed ? 'auth-error' : '')}
                role={failed ? 'alert' : 'status'}
              >
                {message}
              </p>
            )}
            <Button type="submit" className="full-width auth-submit" disabled={busy}>
              {busy
                ? t('Bekle…')
                : mode === 'login'
                  ? t('Giriş yap')
                  : signup
                    ? t('Hesap oluştur')
                    : mode === 'verify'
                      ? t('Doğrulamayı tamamla')
                      : mode === 'email'
                        ? t('Yeni adresi onayla')
                        : mode === 'mfa'
                          ? t('Doğrula ve giriş yap')
                          : t('Devam et')}
              {!busy && <ArrowRight size={19} aria-hidden="true" />}
            </Button>
          </form>
          {config?.googleSignIn && !native && (mode === 'login' || mode === 'register') && (
            <a className="button button-secondary full-width google-button" href="/api/auth/google">
              {t('Google ile devam et')}
            </a>
          )}
          <div className="auth-links">
            {mode === 'login' ? (
              <>
                <p className="auth-divider">{t('Henüz hesabın yok mu?')}</p>
                <Button
                  className="full-width"
                  icon={UserRoundPlus}
                  variant="secondary"
                  disabled={busy}
                  onClick={() => switchMode('register')}
                >
                  {t('Yeni hesap oluştur')}
                </Button>
                <button className="text-link" disabled={busy} onClick={() => switchMode('resend')}>
                  {t('Doğrulama bağlantısını yeniden gönder')}
                </button>
              </>
            ) : (
              <button className="text-link" disabled={busy} onClick={() => switchMode('login')}>
                {t('Girişe dön')}
              </button>
            )}
          </div>
        </section>
        {config && (config.mediaDriver === 'mock' || config.paymentDriver === 'mock') && (
          <p className="auth-environment text-center text-quiet">
            <strong>{t('Deneme ortamı')}</strong> ·{' '}
            {config.mediaDriver === 'mock' ? t('Ses simülasyonu.') + ' ' : ''}
            {config.paymentDriver === 'mock' ? t('Gerçek ödeme alınmaz.') : ''}
          </p>
        )}
      </div>
      <Modal
        open={!!legal}
        onClose={() => setLegal(null)}
        title={legal === 'terms' ? t('Kullanım koşulları') : t('Gizlilik politikası')}
      >
        <p className="whitespace-pre-wrap text-sm leading-relaxed">
          {legal && (config?.[legal] || t('Metin yükleniyor.'))}
        </p>
      </Modal>
    </main>
  );
}
