import { useEffect, useRef, useState } from 'react';
import {
  FlaskConical,
  ChevronRight,
  Crown,
  LifeBuoy,
  LogOut,
  Menu,
  Moon,
  Phone,
  PhoneOff,
  Settings2,
  ShieldCheck,
  Sun,
  Zap,
} from 'lucide-react';
import { useApp } from './state/AppContext';
import { useSounds } from './hooks/useSounds';
import { Ghosts } from './components/Ghosts';
import { Avatar, Button, IconButton, Modal } from './components/ui';
import { Home, Matching } from './pages/Home';
import { Swipe } from './pages/Swipe';
import { Call, Summary } from './pages/Call';
import { Credits, Gold } from './pages/Wallet';
import { Friends, History, Blocked } from './pages/People';
import { Profile, Preferences, Legal, DeleteAccount } from './pages/Settings';
import { MatchPreferences } from './pages/MatchPreferences';
import { Auth } from './pages/Auth';
import { ContractForm, Install, Landing, PublicShell } from './pages/Public';
import { isInstalled } from './install';
import { publicPages } from './router';
import { Admin } from './pages/Admin';
import { Help } from './pages/Help';
import { Invite } from './pages/Invite';
import { Onboarding } from './components/Onboarding';
import type { PageId } from './types';
import { getLocale, t } from './i18n';
import { destinationFor, mainNav, menuGroups, mobileNav } from './navigation';

function LegalPage({ kind }: { kind: Parameters<typeof Legal>[0]['kind'] }) {
  return (
    <>
      {getLocale() !== 'tr' && (
        <p className="info-note">
          {t('Hukuki metinler şu an yalnız Türkçe taslak olarak mevcuttur.')}
        </p>
      )}
      <Legal kind={kind} />
    </>
  );
}
function Content() {
  const { page } = useApp();
  switch (page) {
    case 'admin':
      return <Admin />;
    case 'home':
      return <Home />;
    case 'swipe':
      return <Swipe />;
    case 'matching':
      return <Matching />;
    case 'call':
      return <Call />;
    case 'summary':
      return <Summary />;
    case 'friends':
      return <Friends />;
    case 'history':
      return <History />;
    case 'credits':
      return <Credits />;
    case 'gold':
      return <Gold />;
    case 'profile':
      return <Profile />;
    case 'preferences':
      return <Preferences />;
    case 'matching-preferences':
      return <MatchPreferences />;
    case 'privacy':
      return <LegalPage kind="privacy" />;
    case 'terms':
      return <LegalPage kind="terms" />;
    case 'community':
      return <LegalPage kind="community" />;
    case 'cookies':
      return <LegalPage kind="cookies" />;
    case 'payments':
      return <LegalPage kind="payments" />;
    case 'security':
      return <LegalPage kind="security" />;
    case 'imprint':
      return <LegalPage kind="imprint" />;
    case 'blocked':
      return <Blocked />;
    case 'delete':
      return <DeleteAccount />;
    case 'help':
      return <Help />;
    case 'invite':
      return <Invite />;
    case 'install':
      return <Install />;
    case 'cancel':
      return <ContractForm key="cancel" kind="cancel" />;
    case 'withdraw':
      return <ContractForm key="withdraw" kind="withdraw" />;
  }
}
export default function App() {
  const {
    state,
    page,
    navigate,
    dispatch,
    notify,
    toast,
    resolvedTheme,
    authenticated,
    loading,
    loadError,
    refresh,
    logout,
    config,
    role,
    busy,
  } = useApp();
  const [menu, setMenu] = useState(false);
  useSounds();
  const focused = ['matching', 'call', 'summary'].includes(page);
  const destination = destinationFor(page);
  const incoming = state.data.requests.filter((request) => request.direction === 'incoming').length;
  const requestCount = incoming > 0 && <span className="request-count">{incoming}</span>;
  useEffect(() => {
    if (focused || !authenticated) setMenu(false);
    if (authenticated) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      document.getElementById('main-content')?.focus({ preventScroll: true });
    }
  }, [page, focused, authenticated]);
  // A friend's call that ends without a conversation says so, unless the caller cancelled it.
  const calling = useRef('');
  const { callInvite, call } = state;
  useEffect(() => {
    if (callInvite?.direction === 'outgoing' && callInvite.kind !== 'swipe')
      calling.current = callInvite.person.name;
    else if (call || !authenticated) calling.current = '';
    else if (calling.current) {
      // An accepted call can arrive one refresh after its invitation is gone.
      const timer = setTimeout(() => {
        notify(t('{name} şu an yanıt vermedi.', { name: calling.current }));
        calling.current = '';
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [callInvite, call, authenticated, notify]);
  const go = (id: PageId) => {
    setMenu(false);
    navigate(id);
  };
  if (loading)
    return (
      <main className="loading-screen grid place-content-center justify-items-center gap-3">
        <div className="loading-ghosts">
          <Ghosts />
        </div>
        <span className="loading-name brand">
          <img src="/icons/vateapp.svg" alt="Vateapp" />
        </span>
        <p role="status">{t('Yükleniyor…')}</p>
      </main>
    );
  if (!authenticated) {
    const query = new URLSearchParams(location.search);
    const landing = page === 'home' && !isInstalled();
    const open = !query.has('auth') && !query.has('ref') && (landing || publicPages.includes(page));
    return (
      <>
        {open ? <PublicShell>{landing ? <Landing /> : <Content />}</PublicShell> : <Auth />}
        {loadError && (
          <button
            className="toast"
            style={{ pointerEvents: 'auto' }}
            onClick={() => void refresh()}
          >
            {loadError} · {t('Yeniden dene')}
          </button>
        )}
      </>
    );
  }
  return (
    <>
      <a className="skip-link" href="#main-content">
        {t('İçeriğe geç')}
      </a>
      <div className={focused ? 'app-shell focus-mode' : 'app-shell'}>
        {!focused && (
          <aside className="sidebar">
            <button
              className="brand"
              aria-label={t('Vateapp ana sayfa')}
              onClick={() => navigate('home')}
            >
              <img src="/icons/vateapp.svg" alt="Vateapp" />
            </button>
            <nav aria-label={t('Masaüstü menüsü')}>
              {mainNav.map((n) => (
                <button
                  key={n.id}
                  className={'side-link ' + (page === n.id ? 'selected' : '')}
                  aria-current={page === n.id ? 'page' : undefined}
                  onClick={() => navigate(n.id)}
                >
                  <n.icon size={21} />
                  {t(n.label)}
                  {n.id === 'friends' && requestCount}
                  {n.id === 'gold' && <span className="gold-dot" />}
                </button>
              ))}
            </nav>
            <div className="sidebar-bottom">
              <button
                className="side-link"
                aria-current={page === 'help' ? 'page' : undefined}
                onClick={() => navigate('help')}
              >
                <LifeBuoy size={20} />
                {t('Yardım ve destek')}
              </button>
              <button
                className="side-link"
                aria-haspopup="dialog"
                aria-expanded={menu}
                onClick={() => setMenu(true)}
              >
                <Settings2 size={20} />
                {t('Ayarlar ve daha fazlası')}
              </button>
              <button
                className="side-link profile-link"
                aria-current={page === 'profile' ? 'page' : undefined}
                onClick={() => navigate('profile')}
              >
                <Avatar
                  size="sm"
                  person={{
                    name: state.data.profile.name,
                    color: 'coral',
                    avatar: state.data.profile.avatar,
                  }}
                  crown={state.data.gold}
                />
                <span className="min-w-0 flex-1">
                  <strong className="block truncate">{state.data.profile.name}</strong>
                  <small>{t('Profil ve hesap')}</small>
                </span>
                <ChevronRight size={17} />
              </button>
            </div>
          </aside>
        )}
        <div className="main-shell">
          {!focused && (
            <header className="topbar">
              <button
                className="brand mobile-brand"
                onClick={() => navigate('home')}
                aria-label={t('Vateapp ana sayfa')}
              >
                <img src="/icons/vateapp.svg" alt="Vateapp" />
              </button>
              {page === 'home' || !destination ? (
                <span className="desktop-greeting">
                  {t('Merhaba, {name}', { name: state.data.profile.name })}
                  <span className="greeting-dot">.</span>
                </span>
              ) : (
                <div className="desktop-path min-w-0 items-center gap-2">
                  <button type="button" className="text-link" onClick={() => navigate('home')}>
                    {t('Keşfet')}
                  </button>
                  <ChevronRight size={16} aria-hidden="true" />
                  <strong className="truncate" aria-current="page">
                    {t(destination.label)}
                  </strong>
                </div>
              )}
              <div className="topbar-actions">
                <button
                  className="wallet-chip"
                  onClick={() => navigate('credits')}
                  aria-label={t('{credits} kredi, kredi yükle', { credits: state.data.credits })}
                >
                  <Zap size={15} />
                  <strong>{state.data.credits}</strong>
                  <span>{t('kredi')}</span>
                  <span className="wallet-plus">+</span>
                </button>
                <IconButton
                  icon={resolvedTheme === 'light' ? Moon : Sun}
                  label={resolvedTheme === 'light' ? t('Koyu temaya geç') : t('Açık temaya geç')}
                  onClick={() =>
                    dispatch({
                      type: 'PREFERENCES',
                      patch: { theme: resolvedTheme === 'light' ? 'dark' : 'light' },
                    })
                  }
                />
                <IconButton
                  icon={Menu}
                  label={t('Menüyü aç')}
                  aria-haspopup="dialog"
                  aria-expanded={menu}
                  onClick={() => setMenu(true)}
                />
              </div>
            </header>
          )}
          <main
            key={page}
            id="main-content"
            tabIndex={-1}
            className={'main-content ' + (focused ? 'focused-content' : '')}
          >
            {config && (config.mediaDriver === 'mock' || config.paymentDriver === 'mock') && (
              <div className="environment-banner">
                <FlaskConical size={15} aria-hidden="true" />
                <span>
                  <strong>{t('Deneme ortamı')}</strong> ·{' '}
                  {config.mediaDriver === 'mock' ? t('Ses simülasyonu.') + ' ' : ''}
                  {config.paymentDriver === 'mock' ? t('Gerçek ödeme alınmaz.') : ''}
                </span>
              </div>
            )}
            {loadError && (
              <p role="alert" className="info-note">
                {loadError}
              </p>
            )}
            <Content />
          </main>
          {!focused && (
            <nav className="bottom-nav" aria-label={t('Alt menü')}>
              {mobileNav.map((n) => (
                <button
                  key={n.id}
                  className={page === n.id ? 'selected' : ''}
                  aria-current={page === n.id ? 'page' : undefined}
                  onClick={() => navigate(n.id)}
                >
                  <n.icon size={21} />
                  <span>{t(n.label)}</span>
                  {n.id === 'friends' && requestCount}
                </button>
              ))}
            </nav>
          )}
        </div>
      </div>
      <Modal
        open={menu && !focused && !state.callInvite}
        onClose={() => setMenu(false)}
        title={t('Menü')}
        drawer
      >
        <div className="drawer-wallet">
          <button onClick={() => go('credits')}>
            <Zap size={20} />
            <span>
              <strong>{t('{credits} kredi', { credits: state.data.credits })}</strong>
              <small>{t('Kredi yükle')}</small>
            </span>
            <ChevronRight size={18} />
          </button>
          <button onClick={() => go('gold')}>
            <Crown size={20} />
            <span>
              <strong>Gold</strong>
              <small>{state.data.gold ? t('Aktif üyelik') : t('Sınırsız uzatma')}</small>
            </span>
            <ChevronRight size={18} />
          </button>
        </div>
        {menuGroups.map((g) => (
          <section className="menu-group" key={g.title}>
            <h3 className="eyebrow">{t(g.title)}</h3>
            {g.items.map((i) => (
              <button
                className={'menu-item ' + (i.id === 'delete' ? 'danger-text' : '')}
                aria-current={page === i.id ? 'page' : undefined}
                key={i.id}
                onClick={() => go(i.id)}
              >
                <span className="menu-item-icon">
                  <i.icon size={21} />
                </span>
                <strong>{t(i.label)}</strong>
                <ChevronRight size={18} />
              </button>
            ))}
          </section>
        ))}
        {role === 'admin' && (
          <button
            className="menu-item"
            aria-current={page === 'admin' ? 'page' : undefined}
            onClick={() => go('admin')}
          >
            <span className="menu-item-icon">
              <ShieldCheck size={21} />
            </span>
            <strong>{t('Yönetim paneli')}</strong>
            <ChevronRight size={18} />
          </button>
        )}
        <button
          className="menu-item"
          onClick={() => {
            setMenu(false);
            void logout();
          }}
        >
          <span className="menu-item-icon">
            <LogOut size={21} />
          </span>
          <strong>{t('Çıkış yap')}</strong>
        </button>
      </Modal>
      <Modal
        open={!!state.callInvite}
        onClose={() => {}}
        title={
          state.callInvite?.direction === 'incoming'
            ? t('{name} arıyor', { name: state.callInvite.person.name })
            : state.callInvite?.person.name
              ? t('{name} aranıyor', { name: state.callInvite.person.name })
              : t('Arkadaşın aranıyor')
        }
        dismissible={false}
      >
        {state.callInvite && (
          <>
            <div className="profile-intro">
              <Avatar person={state.callInvite.person} size="lg" />
              <div>
                <strong>
                  {state.callInvite.person.name}
                  {state.callInvite.person.age && `, ${state.callInvite.person.age}`}
                </strong>
                <p className="subtle">
                  {state.callInvite.direction === 'incoming'
                    ? t('Sesli görüşme davetini kabul etmek ister misin?')
                    : state.callInvite.kind === 'swipe'
                      ? t('Yanıt bekleniyor.')
                      : t('Arkadaşının yanıtı bekleniyor.')}
                </p>
                <p className="subtle">{t('Kabul edilince mikrofonun açılır.')}</p>
                {state.callInvite.person.bio && (
                  <p className="invite-bio" dir="auto">
                    {state.callInvite.person.bio}
                  </p>
                )}
              </div>
            </div>
            <div className="dialog-actions">
              <Button
                variant="danger"
                icon={PhoneOff}
                disabled={busy}
                onClick={() => {
                  calling.current = '';
                  void dispatch({ type: 'DECLINE_CALL', id: state.callInvite!.id });
                }}
              >
                {state.callInvite.direction === 'incoming' ? t('Reddet') : t('İptal et')}
              </Button>
              {state.callInvite.direction === 'incoming' && (
                <Button
                  icon={Phone}
                  disabled={busy}
                  onClick={() => void dispatch({ type: 'ACCEPT_CALL', id: state.callInvite!.id })}
                >
                  {t('Kabul et')}
                </Button>
              )}
            </div>
          </>
        )}
      </Modal>
      {!state.data.preferences.onboarded && (
        <Onboarding open={!focused && !state.callInvite && !menu} />
      )}
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span>{toast}</span>
        </div>
      )}
    </>
  );
}
