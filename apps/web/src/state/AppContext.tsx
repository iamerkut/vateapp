import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  useCallback,
  type ReactNode,
} from 'react';
import { io, type Socket } from 'socket.io-client';
import { api, ApiError } from '../api';
import { cancelBody } from '../matching';
import type { AppState, PageId } from '../types';
import { getLocale, t } from '../i18n';
import { appSession, keepSession, matchSystemBars, native, server, showsPage } from '../native';
import { playSound } from '../sound';
import { pageFromPath, pathFor, publicPages, titleFor } from '../router';
const empty: AppState = {
  data: {
    version: 1,
    profile: {
      name: '',
      email: '',
      city: '',
      country: 'Türkiye',
      bio: '',
      showRegion: true,
      gender: 'Belirtmek istemiyorum',
    },
    preferences: {
      theme: 'system',
      notifications: true,
      reduceMotion: false,
      goldAutoExtend: false,
    },
    matching: { language: 'Tümü', country: 'Tümü', gender: 'Karışık' },
    credits: 0,
    gold: false,
    goldStatus: null,
    goldUntil: null,
    goldTrialAvailable: false,
    friends: [],
    hearts: [],
    requests: [],
    blocked: [],
    history: [],
    transactions: [],
  },
  call: null,
  lastCall: null,
  callInvite: null,
};
type Action = { type: string; [key: string]: any };
interface ContextValue {
  state: AppState;
  dispatch: (action: Action) => Promise<boolean>;
  page: PageId;
  navigate: (page: PageId) => boolean;
  notify: (message: string) => void;
  toast: string;
  resolvedTheme: 'light' | 'dark';
  authenticated: boolean;
  loading: boolean;
  loadError: string;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
  config: {
    mediaDriver: string;
    paymentDriver: string;
    goldTrialDays: number;
    goldMonthlyCredits: number;
    pushPublicKey: string;
    googleSignIn?: boolean;
    /** Mails only reach the test mailbox. */
    mailTest?: boolean;
    contactEmail?: string;
    appStoreUrl?: string;
    playStoreUrl?: string;
    legalDraft: boolean;
    legalVersion: string;
    privacy: string;
    terms: string;
    community: string;
    cookies: string;
    payments: string;
    imprint: string;
    security: string;
  } | null;
  userId: string;
  role: string;
  offset: number;
  reaction: string;
  busy: boolean;
}
const Context = createContext<ContextValue | null>(null);
export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(empty),
    [page, setPage] = useState<PageId>(() => pageFromPath()),
    [toast, setToast] = useState(''),
    [authenticated, setAuthenticated] = useState(false),
    [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState(''),
    [config, setConfig] = useState<ContextValue['config']>(null),
    [userId, setUserId] = useState(''),
    [role, setRole] = useState('user'),
    [offset, setOffset] = useState(0),
    [reaction, setReaction] = useState(''),
    [busy, setBusy] = useState(false);
  const [systemDark, setSystemDark] = useState(
    () => matchMedia('(prefers-color-scheme: dark)').matches,
  );
  const socket = useRef<Socket | null>(null),
    activeCall = useRef<string | null>(null),
    lastCallId = useRef<string | null>(null),
    sequence = useRef(0),
    actionBusy = useRef(false),
    extensionKeys = useRef<Record<string, string>>({}),
    matches = useRef(new Set<string>()),
    notifications = useRef(true),
    userIdRef = useRef(''),
    // The next address change is a correction or redirect, not a step the user can go back to.
    replaceUrl = useRef(true);
  const refresh = useCallback(async () => {
    const seq = ++sequence.current;
    try {
      const value = await api('/bootstrap');
      if (seq !== sequence.current) return;
      notifications.current = value.data.preferences.notifications;
      value.data.hearts ??= [];
      const mutual = (value.data as AppState['data']).hearts.filter((h) => h.card);
      if (
        notifications.current &&
        userIdRef.current === value.userId &&
        mutual.some((h) => !matches.current.has(h.person.id))
      ) {
        playSound('heart');
        setToast(t('Karşılıklı beğeni! Kartın Arkadaşlar → Kalpler bölümünde.'));
      }
      matches.current = new Set(mutual.map((h) => h.person.id));
      // A preference write broadcasts a refresh to every device. Sync the browser's
      // locale only on login/page load, never in response to another device's write.
      if (value.userId !== userIdRef.current && value.data.preferences.locale !== getLocale())
        void api('/preferences', 'PATCH', { locale: getLocale() }).catch(() => {});
      activeCall.current = value.call?.id || null;
      setState(value);
      setUserId(value.userId);
      userIdRef.current = value.userId;
      setRole(value.role);
      setOffset(value.serverNow - Date.now());
      setAuthenticated(true);
      setLoadError('');
      setPage((current) => {
        if (current !== 'login' && current !== 'signup') return current;
        replaceUrl.current = true;
        return 'home';
      });
      if (value.call) {
        lastCallId.current = value.call.id;
        setPage('call');
      } else if (lastCallId.current) {
        const ended = value.lastCall?.id === lastCallId.current ? value.lastCall : null;
        lastCallId.current = null;
        if (ended?.connected) setPage('summary');
        else {
          setPage('home');
          setToast(
            t('Bağlantı kurulamadı; görüşme başlamadan kapandı. Süre ve kredi kullanılmadı.'),
          );
        }
      }
    } catch (e) {
      if (seq !== sequence.current) return;
      if (e instanceof ApiError && e.status === 401) {
        // A visitor keeps the public page they opened; only a lost session goes home.
        if (userIdRef.current) setPage('home');
        userIdRef.current = '';
        setAuthenticated(false);
        setState(empty);
        lastCallId.current = null;
        activeCall.current = null;
      } else setLoadError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    api('/config')
      .then(setConfig)
      .catch((e) => setLoadError(e.message));
    void refresh();
  }, [refresh]);
  useEffect(() => {
    if (!authenticated) return;
    const options = { path: '/socket.io', transports: ['websocket'], withCredentials: !native };
    const s = native ? io(server, { ...options, auth: { token: appSession() } }) : io(options);
    socket.current = s;
    s.on('refresh', () => void refresh());
    s.on('signed-out', () => void refresh());
    s.on('presence', () => void refresh());
    s.on('friend-request', () => {
      if (notifications.current) setToast(t('Yeni bir arkadaşlık isteğin var.'));
    });
    s.on('incoming-call', (p?: { kind?: string }) => {
      if (notifications.current)
        setToast(
          p?.kind === 'swipe'
            ? t('Biri seninle konuşmak istiyor.')
            : t('Bir arkadaşın seni arıyor.'),
        );
      void refresh();
    });
    s.on('reaction', (p: any) => {
      setReaction(p.emoji);
      if (notifications.current && p.userId !== userIdRef.current)
        setToast(t('{emoji} tepkisi geldi.', { emoji: p.emoji }));
    });
    s.on('connect', () => void refresh());
    const poll = setInterval(() => void refresh(), 10000);
    // The phone may have paused the app; show the current state as soon as it is back.
    const resume = () => {
      if (native && !document.hidden) void refresh();
    };
    document.addEventListener('visibilitychange', resume);
    return () => {
      document.removeEventListener('visibilitychange', resume);
      s.disconnect();
      socket.current = null;
      clearInterval(poll);
    };
  }, [authenticated, refresh]);
  useEffect(() => {
    if (!authenticated) return;
    const q = new URLSearchParams(location.search);
    if (q.get('open') === 'friends') setPage('friends');
    if (q.has('payment')) {
      setToast(
        q.get('payment') === 'success'
          ? t('Ödeme sonucu sunucudan doğrulanıyor; bakiyen doğrulama sonrası güncellenir.')
          : t('Ödeme tamamlanmadı.'),
      );
    }
    if (q.get('auth') === 'email' && q.get('token'))
      void api('/auth/email', 'POST', { token: q.get('token') })
        .then((r) => {
          setToast(r.message);
          return refresh();
        })
        .catch((e) => setToast(e.message));
    if (q.has('payment') || q.has('open') || q.has('auth'))
      history.replaceState(null, '', location.pathname);
  }, [authenticated]);
  useEffect(() => {
    const q = matchMedia('(prefers-color-scheme: dark)');
    const update = () => setSystemDark(q.matches);
    q.addEventListener('change', update);
    return () => q.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (loading) return;
    const path = pathFor(page);
    const entry = { page };
    if (replaceUrl.current)
      history.replaceState(
        entry,
        '',
        path + (location.pathname === path || path === '/' ? location.search + location.hash : ''),
      );
    // Searching has no address, but Back should still cancel it instead of leaving.
    else if (location.pathname !== path || page === 'matching') history.pushState(entry, '', path);
    replaceUrl.current = false;
    showsPage(page);
    document.title = titleFor(page);
  }, [page, loading]);
  const onBack = useRef(() => {});
  onBack.current = () => {
    // In-page anchors also fire popstate, without the entry written above.
    if (location.hash && !history.state) return;
    let next = pageFromPath();
    if (authenticated && (next === 'login' || next === 'signup')) next = 'home';
    if (next !== page && !navigate(next)) history.pushState({ page }, '', pathFor(page));
  };
  useEffect(() => {
    const listener = () => onBack.current();
    window.addEventListener('popstate', listener);
    return () => window.removeEventListener('popstate', listener);
  }, []);
  const resolvedTheme =
    state.data.preferences.theme === 'system'
      ? systemDark
        ? 'dark'
        : 'light'
      : state.data.preferences.theme;
  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.dataset.motion = state.data.preferences.reduceMotion
      ? 'reduced'
      : 'normal';
  }, [resolvedTheme, state.data.preferences.reduceMotion]);
  const signIn = !loading && !authenticated && !publicPages.includes(page);
  useEffect(() => matchSystemBars(resolvedTheme, signIn), [resolvedTheme, signIn]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (!reaction) return;
    const timer = setTimeout(() => setReaction(''), 1800);
    return () => clearTimeout(timer);
  }, [reaction]);
  async function dispatch(a: Action) {
    if (actionBusy.current) return false;
    actionBusy.current = true;
    setBusy(true);
    try {
      switch (a.type) {
        case 'PROFILE':
          await api('/profile', 'PATCH', a.patch);
          break;
        case 'PREFERENCES':
          await api('/preferences', 'PATCH', a.patch);
          break;
        case 'MATCHING':
          await api('/matching-preferences', 'PATCH', a.patch);
          break;
        case 'ACCEPT':
          await api('/requests/' + a.id + '/accept', 'POST');
          break;
        case 'DECLINE':
          await api('/requests/' + a.id, 'DELETE');
          break;
        case 'REMOVE_FRIEND':
          await api('/friends/' + a.id, 'DELETE');
          break;
        case 'CALL_FRIEND':
          await api('/friends/' + a.id + '/call', 'POST');
          break;
        case 'CALL_SWIPE':
          await api('/swipe/' + a.id + '/call', 'POST');
          break;
        case 'ACCEPT_CALL':
          await api('/call-invites/' + a.id + '/accept', 'POST');
          break;
        case 'DECLINE_CALL':
          await api('/call-invites/' + a.id, 'DELETE');
          break;
        case 'UNBLOCK':
          await api('/blocks/' + a.id, 'DELETE');
          break;
        case 'REQUEST':
          await api('/friends/' + a.person.id + '/request', 'POST');
          break;
        case 'RATE':
          await api('/calls/' + a.id + '/rating', 'POST', { rating: a.rating });
          break;
        case 'EXTEND':
          if (state.call) {
            const id = state.call.id;
            const key = (extensionKeys.current[id] ||= crypto.randomUUID());
            await api('/calls/' + id + '/extend', 'POST', { key });
            delete extensionKeys.current[id];
          }
          break;
        case 'END':
          if (state.call) {
            await api('/calls/' + state.call.id + '/end', 'POST');
            lastCallId.current = null;
          }
          break;
        default:
          throw new Error(t('Bilinmeyen işlem.'));
      }
      await refresh();
      return true;
    } catch (e) {
      setToast((e as Error).message);
      return false;
    } finally {
      actionBusy.current = false;
      setBusy(false);
    }
  }
  function navigate(next: PageId) {
    if (page === 'matching' && next !== 'matching' && next !== 'call') {
      const body = cancelBody();
      if (body.searchId) void api('/matching', 'DELETE', body).catch((e) => setToast(e.message));
    }
    if (activeCall.current && !['call', 'summary'].includes(next)) {
      setToast(t('Önce görüşmeyi sonlandır.'));
      return false;
    }
    setPage(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
    return true;
  }
  async function logout() {
    try {
      if (state.call) await api('/calls/' + state.call.id + '/end', 'POST');
      await api('/matching', 'DELETE', cancelBody());
      await api('/auth/logout', 'POST');
      if (native) await keepSession(null);
      userIdRef.current = '';
      setAuthenticated(false);
      setState(empty);
      setPage('home');
      lastCallId.current = null;
    } catch (e) {
      setToast((e as Error).message);
    }
  }
  return (
    <Context.Provider
      value={{
        state,
        dispatch,
        page,
        navigate,
        notify: setToast,
        toast,
        resolvedTheme,
        authenticated,
        loading,
        loadError,
        refresh,
        logout,
        config,
        userId,
        role,
        offset,
        reaction,
        busy,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useApp() {
  const c = useContext(Context);
  if (!c) throw new Error('Missing AppProvider');
  return c;
}
