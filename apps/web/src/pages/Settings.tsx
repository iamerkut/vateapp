import { api } from '../api';
import { photoToJpeg } from '../photo';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Bell,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Crown,
  Download,
  FileText,
  KeyRound,
  List,
  Mail,
  Globe2,
  Heart,
  MapPin,
  MapPinOff,
  Monitor,
  Moon,
  RotateCcw,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trash2,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import { Avatar, Badge, Button, Modal, PageHeading, Toggle } from '../components/ui';
import { native, saveFile } from '../native';
import { disablePush, enablePush, pushStatus, type PushStatus } from '../push';
import { LOCALES, getLocale, localeTag, setLocale, t, tc, type Locale } from '../i18n';
import type { MatchPreferences as MatchPreferencesType, Profile as ProfileType } from '../types';
import './settings.css';

function jumpTo(id: string) {
  const target = document.getElementById(id);
  target?.focus({ preventScroll: true });
  target?.scrollIntoView?.({ block: 'start' });
}

export function Profile() {
  const { state, dispatch, notify, navigate, busy } = useApp();
  const [edits, setEdits] = useState<
    Partial<Omit<ProfileType, 'email' | 'avatar' | 'photoInSwipe'>>
  >({});
  const form = { ...state.data.profile, ...edits };
  const name = form.name.trim();
  const bioField = useRef<HTMLTextAreaElement>(null);
  const region = [form.city.trim(), t(form.country)].filter(Boolean).join(', ');
  const change = (key: keyof typeof edits, value: string | boolean) =>
    setEdits((f) => ({ ...f, [key]: value }));
  return (
    <div className="settings-page">
      <PageHeading
        eyebrow={t('HESABIM')}
        title={t('Seni biraz tanıyalım.')}
        description={t('Diğer insanların gördüğü profilini düzenle.')}
      />
      <div className="settings-stack grid gap-section">
        <section className="panel profile-form">
          <div className="profile-intro">
            <span className="romance-portrait">
              <Avatar
                person={{ name: name || '?', color: 'coral', avatar: form.avatar }}
                size="lg"
              />
              <Heart size={21} fill="currentColor" aria-hidden />
            </span>
            <div className="min-w-0">
              <h2 dir="auto">{name || t('Profilin')}</h2>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={state.data.gold ? 'gold' : 'neutral'}>
                  {state.data.gold ? t('Gold üye') : t('Standart üye')}
                </Badge>
                <span className="profile-region inline-flex items-center gap-1">
                  {form.showRegion ? (
                    <MapPin size={15} aria-hidden />
                  ) : (
                    <MapPinOff size={15} aria-hidden />
                  )}
                  {form.showRegion ? region : t('Bölgen gizli')}
                </span>
              </div>
            </div>
            <div className="profile-jumps flex flex-wrap">
              <button
                type="button"
                className="text-link"
                onClick={() => jumpTo('profile-security')}
              >
                <ShieldCheck size={17} aria-hidden />
                {t('Hesap güvenliği')}
              </button>
              <button type="button" className="text-link" onClick={() => jumpTo('profile-data')}>
                <Download size={17} aria-hidden />
                {t('Verilerim')}
              </button>
            </div>
          </div>
          <ProfilePhoto />
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy || name.length < 2) return;
              const patch = { ...edits, name, city: form.city.trim() };
              if (await dispatch({ type: 'PROFILE', patch })) {
                setEdits((current) => (current === edits ? {} : current));
                notify(t('Profilin kaydedildi.'));
              }
            }}
          >
            <div className="settings-fields">
              <label className="field">
                {t('Görünen ad')}
                <input
                  required
                  minLength={2}
                  maxLength={30}
                  autoComplete="nickname"
                  value={form.name}
                  aria-invalid={name.length < 2}
                  aria-describedby={name.length < 2 ? 'profile-name-error' : undefined}
                  onChange={(e) => change('name', e.target.value)}
                />
                {name.length < 2 && (
                  <small className="text-danger" id="profile-name-error">
                    {t('En az 2 karakter gir.')}
                  </small>
                )}
              </label>
              <label className="field">
                {t('Cinsiyet')}
                <select value={form.gender} onChange={(e) => change('gender', e.target.value)}>
                  <option value="Kadın">{t('Kadın')}</option>
                  <option value="Erkek">{t('Erkek')}</option>
                  <option value="Belirtmek istemiyorum">{t('Belirtmek istemiyorum')}</option>
                </select>
              </label>
              <label className="field">
                {t('Konuştuğun dil')}
                <select
                  value={form.language || 'Türkçe'}
                  onChange={(e) => change('language', e.target.value)}
                >
                  <option value="Türkçe">{t('Türkçe')}</option>
                  <option value="Almanca">{t('Almanca')}</option>
                  <option value="İngilizce">{t('İngilizce')}</option>
                </select>
              </label>
              <label className="field">
                {t('Ülke')}
                <select value={form.country} onChange={(e) => change('country', e.target.value)}>
                  <option value="Türkiye">{t('Türkiye')}</option>
                  <option value="Almanya">{t('Almanya')}</option>
                  <option value="Diğer">{t('Diğer')}</option>
                </select>
              </label>
              <label className="field">
                {t('Şehir (isteğe bağlı)')}
                <input
                  autoComplete="address-level2"
                  maxLength={60}
                  value={form.city}
                  onChange={(e) => change('city', e.target.value)}
                />
              </label>
            </div>
            <label className="field">
              <span className="flex flex-wrap items-center justify-between gap-2">
                {t('Hakkında')}
                <span className="field-counter tabular-nums" aria-hidden>
                  {form.bio.length}/160
                </span>
              </span>
              <textarea
                ref={bioField}
                rows={3}
                maxLength={160}
                value={form.bio}
                onChange={(e) => change('bio', e.target.value)}
                placeholder={t('Sohbeti başlatacak birkaç kelime…')}
              />
              <small>
                {t('Bu yazı otomatik paylaşılmaz. Kalp gönderirken özel notuna kopyalayabilirsin.')}
              </small>
            </label>
            {!form.bio && (
              <div className="bio-prompts flex flex-wrap gap-2">
                {['İlk buluşmada', 'Beni güldüren şey', 'En sevdiğim şarkı'].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => {
                      change('bio', t(prompt) + ' ');
                      bioField.current?.focus();
                    }}
                  >
                    {t(prompt)}…
                  </button>
                ))}
              </div>
            )}
            <Toggle
              label={t('Bölgemi göster')}
              description={t('Görüşme sırasında şehir ve ülken görünsün.')}
              checked={form.showRegion}
              onChange={(v) => change('showRegion', v)}
            />
            <div className="settings-actions">
              <Button type="submit" icon={Check} disabled={busy || name.length < 2}>
                {t('Değişiklikleri kaydet')}
              </Button>
            </div>
          </form>
        </section>
        <AccountSecurity />
        <DataExport />
        <nav aria-label={t('HESABIM')} className="settings-links grid gap-3">
          <button
            type="button"
            className="settings-shortcut"
            onClick={() => navigate('preferences')}
          >
            <Settings2 size={19} aria-hidden />
            {t('Uygulama tercihleri')}
            <ChevronRight size={18} aria-hidden />
          </button>
          <button
            type="button"
            className="settings-shortcut"
            onClick={() => navigate('matching-preferences')}
          >
            <Globe2 size={19} aria-hidden />
            {t('Eşleşme tercihleri')}
            <ChevronRight size={18} aria-hidden />
          </button>
        </nav>
      </div>
    </div>
  );
}
function ProfilePhoto() {
  const { state, refresh, notify } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const hasPhoto = !!state.data.profile.avatar;
  async function run(action: () => Promise<unknown>, message: string) {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      await action();
      await refresh();
      notify(message);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="profile-photo">
      <input
        ref={input}
        hidden
        type="file"
        accept="image/*"
        aria-label={t('Profil fotoğrafı')}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file)
            void run(
              async () => api('/profile/avatar', 'PUT', { image: await photoToJpeg(file) }),
              t('Fotoğrafın kaydedildi.'),
            );
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          icon={Camera}
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          {busy ? t('Yükleniyor…') : hasPhoto ? t('Fotoğrafı değiştir') : t('Fotoğraf ekle')}
        </Button>
        {hasPhoto && (
          <Button
            variant="ghost"
            icon={Trash2}
            disabled={busy}
            onClick={() =>
              void run(() => api('/profile/avatar', 'DELETE'), t('Fotoğrafın kaldırıldı.'))
            }
          >
            {t('Fotoğrafı kaldır')}
          </Button>
        )}
      </div>
      {hasPhoto && (
        <Toggle
          label={t('Swipe kartımda göster')}
          description={t('Yalnız sen konuşmaya hazırken görünür.')}
          checked={!!state.data.profile.photoInSwipe}
          disabled={busy}
          onChange={(swipeVisible) =>
            void run(
              () => api('/profile/avatar', 'PATCH', { swipeVisible }),
              swipeVisible
                ? t('Fotoğrafın Swipe kartında görünecek.')
                : t('Fotoğrafın Swipe kartında gizlendi.'),
            )
          }
        />
      )}
      <small>
        {hasPhoto
          ? t('Arkadaşların ve karşılıklı beğendiğin kişiler fotoğrafını her zaman görür.')
          : t(
              'Eklediğin fotoğraf arkadaşlarına ve Swipe kartında görünür. Swipe’ta göstermeyi sonra kapatabilirsin.',
            )}
      </small>
      {error && (
        <p className="settings-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
function AccountSecurity() {
  const { state, refresh, notify } = useApp();
  const [dialog, setDialog] = useState<
      'email' | 'mfa-setup' | 'mfa-disable' | 'mfa-recovery' | null
    >(null),
    [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null),
    [codes, setCodes] = useState<string[] | null>(null),
    [copied, setCopied] = useState(false),
    [newEmail, setNewEmail] = useState(''),
    [password, setPassword] = useState(''),
    [code, setCode] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const mfa = !!state.data.mfaEnabled;
  const recoveryLeft = state.data.mfaRecoveryRemaining ?? 0;
  const codesText = () =>
    t('Vateapp kurtarma kodları ({email})', { email: state.data.profile.email }) +
    '\n' +
    t('Her kod yalnız bir kez kullanılabilir.') +
    '\n\n' +
    (codes || []).join('\n');
  function downloadCodes() {
    void saveFile(t('vateapp-kurtarma-kodlari.txt'), codesText(), 'text/plain').catch((e) =>
      setError((e as Error).message),
    );
  }
  async function showCodes(path: string, body: unknown, message: string) {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const result = await api(path, 'POST', body);
      close();
      setCopied(false);
      setCodes(result.recoveryCodes);
      notify(message);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function close() {
    setDialog(null);
    setError('');
    setSetup(null);
    setPassword('');
    setCode('');
    setNewEmail('');
  }
  async function run(action: () => Promise<string>) {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      notify(await action());
      await refresh();
      close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function startSetup() {
    setBusy(true);
    try {
      setSetup(await api('/account/mfa/setup', 'POST'));
      setDialog('mfa-setup');
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const failure = error && (
    <p className="settings-error" role="alert">
      {error}
    </p>
  );
  const codeField = (allowRecovery = false) => (
    <label className="field">
      {allowRecovery
        ? t('Doğrulayıcı kodu veya kurtarma kodu')
        : t('Doğrulayıcı uygulamadaki 6 haneli kod')}
      <input
        required
        inputMode={allowRecovery ? 'text' : 'numeric'}
        autoComplete="one-time-code"
        autoCapitalize="characters"
        maxLength={allowRecovery ? 20 : 7}
        value={code}
        onChange={(e) => setCode(e.target.value)}
      />
    </label>
  );
  const passwordField = (
    <label className="field">
      {t('Mevcut parolan')}
      <input
        type="password"
        required
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
    </label>
  );
  return (
    <section className="panel settings-panel account-security">
      <h2 className="settings-heading" tabIndex={-1} id="profile-security">
        <ShieldCheck size={21} aria-hidden />
        {t('Hesap güvenliği')}
      </h2>
      <div className="setting-row">
        <span>
          <strong>{t('İki adımlı doğrulama')}</strong>
          <small>
            {mfa
              ? t('Açık. Girişte doğrulayıcı uygulamadaki kod istenir.')
              : t('Kapalı. Authenticator, 1Password gibi bir uygulama ile aç.')}
          </small>
        </span>
        <Button
          variant="secondary"
          icon={KeyRound}
          disabled={busy}
          onClick={() => (mfa ? setDialog('mfa-disable') : void startSetup())}
        >
          {mfa ? tc('toggle', 'Kapat') : t('Aç')}
        </Button>
      </div>
      {mfa && (
        <div className="setting-row">
          <span>
            <strong>{t('Kurtarma kodları')}</strong>
            <small className={recoveryLeft <= 2 ? 'text-danger' : undefined}>
              {recoveryLeft
                ? t('{count} kullanılmamış kod kaldı. Telefonunu kaybedersen bunlarla girersin.', {
                    count: recoveryLeft,
                  })
                : t('Hiç kod kalmadı. Yeni kodlar oluştur.')}
            </small>
          </span>
          <Button variant="secondary" disabled={busy} onClick={() => setDialog('mfa-recovery')}>
            {t('Yenile')}
          </Button>
        </div>
      )}
      <div className="setting-row">
        <span>
          <strong>{t('E-posta adresi')}</strong>
          <small>{state.data.profile.email}</small>
        </span>
        <Button variant="secondary" icon={Mail} disabled={busy} onClick={() => setDialog('email')}>
          {t('Değiştir')}
        </Button>
      </div>
      <Modal
        open={dialog === 'mfa-setup'}
        dismissible={!busy}
        onClose={close}
        title={t('İki adımlı doğrulamayı aç')}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void showCodes('/account/mfa/enable', { code }, t('İki adımlı doğrulama açıldı.'));
          }}
        >
          <p className="subtle">
            {t('Doğrulayıcı uygulamana bu anahtarı ekle, ardından gösterilen kodu yaz.')}
          </p>
          <p className="mfa-secret" aria-label={t('Kurulum anahtarı')}>
            {setup?.secret.match(/.{1,4}/g)?.join(' ')}
          </p>
          {setup && (
            <p className="small">
              <a href={setup.uri}>{t('Bu cihazdaki doğrulayıcı uygulamada aç')}</a>
            </p>
          )}
          {codeField()}
          {failure}
          <div className="dialog-actions">
            <Button variant="secondary" disabled={busy} onClick={close}>
              {t('Vazgeç')}
            </Button>
            <Button type="submit" disabled={busy}>
              {t('Etkinleştir')}
            </Button>
          </div>
        </form>
      </Modal>
      <Modal
        open={dialog === 'mfa-recovery'}
        dismissible={!busy}
        onClose={close}
        title={t('Yeni kurtarma kodları')}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void showCodes(
              '/account/mfa/recovery-codes',
              { password, code },
              t('Yeni kurtarma kodları oluşturuldu.'),
            );
          }}
        >
          <p className="subtle">{t('Eski kodların hepsi geçersiz olur.')}</p>
          {passwordField}
          {codeField()}
          {failure}
          <div className="dialog-actions">
            <Button variant="secondary" disabled={busy} onClick={close}>
              {t('Vazgeç')}
            </Button>
            <Button type="submit" disabled={busy}>
              {t('Oluştur')}
            </Button>
          </div>
        </form>
      </Modal>
      <Modal
        open={!!codes}
        onClose={() => setCodes(null)}
        title={t('Kurtarma kodlarını sakla')}
        dismissible={false}
      >
        <p className="subtle">
          {t(
            'Telefonuna erişemezsen bu kodlardan biriyle giriş yapabilirsin. Her kod bir kez kullanılır. Bu kodlar bir daha gösterilmez; güvenli bir yere kaydet.',
          )}
        </p>
        <ul className="recovery-codes" aria-label={t('Kurtarma kodları')}>
          {codes?.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        {failure}
        {copied && (
          <p role="status" className="positive">
            {t('Kodlar kopyalandı.')}
          </p>
        )}
        <div className="dialog-actions">
          <Button
            variant="secondary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(codesText());
                setError('');
                setCopied(true);
              } catch {
                setCopied(false);
                setError(t('Kopyalanamadı; kodları indir.'));
              }
            }}
          >
            {t('Kopyala')}
          </Button>
          <Button variant="secondary" icon={Download} onClick={downloadCodes}>
            {t('İndir')}
          </Button>
          <Button
            onClick={() => {
              setCodes(null);
              setError('');
            }}
          >
            {t('Kaydettim')}
          </Button>
        </div>
      </Modal>
      <Modal
        open={dialog === 'mfa-disable'}
        dismissible={!busy}
        onClose={close}
        title={t('İki adımlı doğrulamayı kapat')}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await api('/account/mfa/disable', 'POST', { password, code });
              return t('İki adımlı doğrulama kapatıldı.');
            });
          }}
        >
          {passwordField}
          {codeField(true)}
          {failure}
          <div className="dialog-actions">
            <Button variant="secondary" disabled={busy} onClick={close}>
              {t('Vazgeç')}
            </Button>
            <Button type="submit" variant="danger" disabled={busy}>
              {tc('toggle', 'Kapat')}
            </Button>
          </div>
        </form>
      </Modal>
      <Modal
        open={dialog === 'email'}
        dismissible={!busy}
        onClose={close}
        title={t('E-posta adresini değiştir')}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run(
              async () =>
                (await api('/account/email', 'POST', { email: newEmail, password })).message,
            );
          }}
        >
          <label className="field">
            {t('Yeni e-posta')}
            <input
              type="email"
              required
              maxLength={254}
              autoComplete="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
            />
          </label>
          {passwordField}
          <p className="subtle">
            {t(
              'Yeni adrese onay bağlantısı gönderilir. Onaylanana kadar mevcut adresin geçerli kalır.',
            )}
          </p>
          {failure}
          <div className="dialog-actions">
            <Button variant="secondary" disabled={busy} onClick={close}>
              {t('Vazgeç')}
            </Button>
            <Button type="submit" disabled={busy}>
              {t('Bağlantı gönder')}
            </Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
function DataExport() {
  return (
    <section className="panel settings-panel settings-data">
      <div>
        <h2 className="settings-heading" tabIndex={-1} id="profile-data">
          <FileText size={21} aria-hidden />
          {t('Verilerim')}
        </h2>
        <p className="settings-description">
          {t(
            'Hesabına ait profil, kredi hareketleri, görüşme geçmişi, arkadaşlar ve siparişlerin JSON kopyasını indir.',
          )}
        </p>
      </div>
      <ExportButton />
    </section>
  );
}
function ExportButton() {
  const { notify } = useApp();
  const [busy, setBusy] = useState(false);
  async function download() {
    setBusy(true);
    try {
      const data = await api('/account/export');
      const name = t('vateapp-verilerim-{date}.json', {
        date: new Date().toISOString().slice(0, 10),
      });
      await saveFile(name, JSON.stringify(data, null, 2), 'application/json');
      if (!native) notify(t('Verilerin indirildi.'));
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button variant="secondary" icon={Download} disabled={busy} onClick={() => void download()}>
      {busy ? t('Hazırlanıyor…') : t('Verilerimi indir')}
    </Button>
  );
}
export function Preferences() {
  const { state, dispatch, notify, config, busy } = useApp();
  const [push, setPush] = useState<PushStatus | null>(null);
  const [pushBusy, setPushBusy] = useState(false);
  const p = state.data.preferences;
  const saving = busy || pushBusy;
  const pushMessages: Record<PushStatus, string> = {
    active: p.notifications
      ? t('Bu cihaz Web Push bildirimlerine abone.')
      : t('Bu cihaz abone, ancak bildirimler kapalı. Bildirim almak için yukarıdaki seçeneği aç.'),
    denied: t('Tarayıcı bildirim iznini engellemiş. Site ayarlarından izin vermelisin.'),
    app: t('Uygulama kapalıyken bildirim henüz yok. Aramaları görmek için uygulamayı açık tut.'),
    unsupported: t('Bu tarayıcı Web Push bildirimlerini desteklemiyor.'),
    'ios-install': t(
      'iPhone ve iPad’de bildirimler için Safari’de Paylaş > Ana Ekrana Ekle ile Vateapp’i ekle ve oradan aç.',
    ),
    inactive: config?.pushPublicKey
      ? t('Bir arkadaşın aradığında veya arkadaşlık isteği geldiğinde cihazında bildirim göster.')
      : t('Push bildirimleri sunucuda yapılandırılmadı.'),
  };
  useEffect(() => {
    void pushStatus()
      .then(setPush)
      .catch(() => setPush('unsupported'));
  }, []);
  const managePush = async () => {
    setPushBusy(true);
    try {
      if (push === 'active') {
        await disablePush();
        setPush('inactive');
        notify(t('Bu cihazdaki push bildirimleri kapatıldı.'));
      } else {
        await enablePush(config?.pushPublicKey || '');
        setPush('active');
        if (
          !p.notifications &&
          !(await dispatch({ type: 'PREFERENCES', patch: { notifications: true } }))
        )
          return;
        notify(t('Push bildirimleri bu cihazda açıldı.'));
      }
    } catch (error) {
      notify((error as Error).message);
      setPush(await pushStatus().catch((): PushStatus => 'unsupported'));
    } finally {
      setPushBusy(false);
    }
  };
  return (
    <div className="settings-page">
      <PageHeading
        eyebrow={t('HESABIM')}
        title={t('Tam senin gibi.')}
        description={t('Görünümü ve sohbet deneyimini kendine göre ayarla.')}
      />
      <div className="settings-stack grid gap-section">
        <section className="panel settings-panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="theme-heading" className="settings-heading">
              <Monitor size={21} aria-hidden />
              {t('Görünüm')}
            </h2>
            <Badge>{t('Otomatik kaydedilir')}</Badge>
          </div>
          <div className="theme-options" role="group" aria-labelledby="theme-heading">
            {(
              [
                { id: 'light', label: 'Açık', icon: Sun },
                { id: 'dark', label: 'Koyu', icon: Moon },
                { id: 'system', label: 'Sistem', icon: Monitor },
              ] as const
            ).map((option) => (
              <button
                key={option.id}
                type="button"
                disabled={saving}
                aria-pressed={p.theme === option.id}
                className={'theme-option ' + (p.theme === option.id ? 'selected' : '')}
                onClick={() => dispatch({ type: 'PREFERENCES', patch: { theme: option.id } })}
              >
                <span className={'theme-mini theme-mini-' + option.id} aria-hidden>
                  <span />
                  <span />
                  <span />
                  {p.theme === option.id && <Check className="theme-check" size={18} />}
                </span>
                <span>
                  <option.icon size={16} aria-hidden />
                  {t(option.label)}
                </span>
              </button>
            ))}
          </div>
          <label className="field locale-field">
            {t('Uygulama dili')}
            <select
              disabled={saving}
              value={getLocale()}
              onChange={(e) => setLocale(e.target.value as Locale)}
            >
              {LOCALES.map((locale) => (
                <option key={locale.id} value={locale.id} lang={locale.id}>
                  {locale.label}
                </option>
              ))}
            </select>
          </label>
          <Toggle
            label={t('Hareketleri azalt')}
            description={t('Tepki animasyonlarını ve görsel geçişleri sadeleştir.')}
            checked={p.reduceMotion}
            disabled={saving}
            onChange={(reduceMotion) => dispatch({ type: 'PREFERENCES', patch: { reduceMotion } })}
          />
        </section>
        <section className="panel settings-panel">
          <h2 className="settings-heading">
            <Settings2 size={21} aria-hidden />
            {t('Görüşme tercihleri')}
          </h2>
          <Toggle
            label={t('Uygulama sesleri')}
            description={t('Arama zili, eşleşme ve kaydırma sesleri.')}
            checked={p.sounds !== false}
            disabled={saving}
            onChange={(sounds) => dispatch({ type: 'PREFERENCES', patch: { sounds } })}
          />
          <Toggle
            label={t('Bildirimler')}
            description={t('Arkadaşlık istekleri ve tepkiler için bildirim göster.')}
            checked={p.notifications}
            disabled={saving}
            onChange={(notifications) =>
              dispatch({ type: 'PREFERENCES', patch: { notifications } })
            }
          />
          <div className="settings-note">
            <div>
              <strong>{t('Uygulama kapalıyken bildir')}</strong>
              <p role="status" id="push-status">
                {push ? pushMessages[push] : t('Yükleniyor…')}
              </p>
            </div>
            <Button
              icon={Bell}
              variant="secondary"
              aria-describedby="push-status"
              disabled={
                saving || (push !== 'active' && (push !== 'inactive' || !config?.pushPublicKey))
              }
              onClick={() => void managePush()}
            >
              {pushBusy
                ? t('Bekle…')
                : push === 'active'
                  ? t('Bu cihazda kapat')
                  : t('Push bildirimlerini aç')}
            </Button>
          </div>
          <Toggle
            label={t('Gold ile otomatik uzatma')}
            description={
              state.data.gold
                ? t('Görüşme, sen bitirene kadar devam etsin.')
                : t('Bu tercih Gold üyeliğinde kullanılabilir.')
            }
            checked={state.data.gold && p.goldAutoExtend}
            disabled={saving || !state.data.gold}
            onChange={(goldAutoExtend) => {
              void dispatch({ type: 'PREFERENCES', patch: { goldAutoExtend } });
            }}
          />
        </section>
      </div>
    </div>
  );
}
const openFilters: MatchPreferencesType = {
  language: 'Tümü',
  country: 'Tümü',
  gender: 'Karışık',
};
export function MatchPreferences() {
  const { state, dispatch, notify, navigate, busy } = useApp();
  const [form, setForm] = useState(state.data.matching);
  const gender = state.data.gold ? form.gender : 'Karışık';
  return (
    <div className="settings-page">
      <PageHeading
        eyebrow={t('HESABIM')}
        title={t('Kiminle merhabalaşalım?')}
        description={t(
          'Dil, bölge ve cinsiyet tercihini belirle. Uygun kişiler arasından rastgele eşleşirsin.',
        )}
      />
      <form
        className="panel settings-panel match-filters"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!busy && (await dispatch({ type: 'MATCHING', patch: { ...form, gender } }))) {
            notify(t('Eşleşme tercihleri kaydedildi.'));
            navigate('home');
          }
        }}
      >
        <div className="settings-fields">
          <label className="field">
            {t('Konuşma dili')}
            <select
              value={form.language}
              onChange={(e) => setForm({ ...form, language: e.target.value })}
            >
              <option value="Tümü">{t('Tümü')}</option>
              <option value="Türkçe">{t('Türkçe')}</option>
              <option value="Almanca">{t('Almanca')}</option>
              <option value="İngilizce">{t('İngilizce')}</option>
            </select>
          </label>
          <label className="field">
            {t('Bölge')}
            <select
              value={form.country}
              onChange={(e) => setForm({ ...form, country: e.target.value })}
            >
              <option value="Tümü">{t('Tümü')}</option>
              <option value="Türkiye">{t('Türkiye')}</option>
              <option value="Almanya">{t('Almanya')}</option>
            </select>
          </label>
          <label className="field">
            {t('Cinsiyet tercihi')}
            <select
              value={gender}
              aria-describedby="gender-help"
              onChange={(e) =>
                setForm({
                  ...form,
                  gender: e.target.value as MatchPreferencesType['gender'],
                })
              }
            >
              <option value="Karışık">{t('Karışık')}</option>
              <option value="Kadın" disabled={!state.data.gold}>
                {t('Kadın')}
                {!state.data.gold ? ' · Gold' : ''}
              </option>
              <option value="Erkek" disabled={!state.data.gold}>
                {t('Erkek')}
                {!state.data.gold ? ' · Gold' : ''}
              </option>
            </select>
          </label>
        </div>
        <div className="settings-note">
          <div className="flex items-start gap-2">
            {state.data.gold ? <Globe2 size={19} aria-hidden /> : <Crown size={19} aria-hidden />}
            <p id="gender-help">
              {state.data.gold
                ? t(
                    'Tercihler iki taraf için de uygulanır. Karışık seçim daha fazla eşleşme sunar.',
                  )
                : t('Kadın veya Erkek filtresi Gold üyelerine özeldir.')}
            </p>
          </div>
          {!state.data.gold && (
            <Button type="button" variant="secondary" onClick={() => navigate('gold')}>
              {t('Gold’u incele')}
            </Button>
          )}
        </div>
        <div className="settings-actions">
          <Button
            variant="ghost"
            icon={RotateCcw}
            disabled={busy}
            onClick={() => setForm(openFilters)}
          >
            {t('Filtreleri sıfırla')}
          </Button>
          <Button type="submit" icon={Check} disabled={busy}>
            {t('Tercihleri kaydet')}
          </Button>
        </div>
      </form>
    </div>
  );
}
const legalPages = [
  { id: 'privacy', label: 'Gizlilik' },
  { id: 'terms', label: 'Koşullar' },
  { id: 'community', label: 'Topluluk' },
  { id: 'cookies', label: 'Çerezler' },
  { id: 'payments', label: 'Ödeme' },
  { id: 'security', label: 'Güvenlik' },
  { id: 'imprint', label: 'Impressum' },
] as const;
type LegalKind = (typeof legalPages)[number]['id'];
const legalTitles: Record<LegalKind, string> = {
  privacy: 'Gizlilik ve veri koruma politikası',
  terms: 'Kullanım koşulları',
  community: 'Topluluk ve güvenlik kuralları',
  cookies: 'Çerez politikası',
  payments: 'Ödeme, abonelik, cayma ve iade',
  security: 'Güvenlik bildirimi',
  imprint: 'Yasal bildirim / Impressum',
};
export function Legal({ kind }: { kind: LegalKind }) {
  const { config, navigate } = useApp();
  const body = config?.[kind];
  // Keep all source text, including line breaks. Only the captured numbered lines are headings.
  const parts = body?.split(/(^\d+\.[ \t]+[^\r\n]+$)/m) ?? [];
  return (
    <div className="settings-page">
      <PageHeading
        eyebrow={t('GÜVENLİK VE YASAL')}
        title={t(legalTitles[kind])}
        description={t('AB/AEA ve Almanya için hazırlanmış yasal bilgi merkezi.')}
      />
      {config?.legalDraft && (
        <div className="info-note legal-warning" role="alert">
          <ShieldAlert size={20} aria-hidden />
          <p>
            <strong>{t('Hukuki inceleme bekleyen taslak.')}</strong>{' '}
            {t(
              'İşletme bilgileri, saklama süreleri ve cayma akışı tamamlanmadan canlı hizmette kullanılmamalıdır.',
            )}
          </p>
        </div>
      )}
      <div className="legal-layout">
        <nav
          className="legal-index"
          tabIndex={-1}
          id="legal-documents"
          aria-label={t('Yasal belgeler')}
        >
          {legalPages.map((item) => (
            <button
              key={item.id}
              type="button"
              className={kind === item.id ? 'selected' : ''}
              aria-current={kind === item.id ? 'page' : undefined}
              onClick={() => navigate(item.id)}
            >
              {t(item.label)}
            </button>
          ))}
        </nav>
        <section key={kind} className="panel legal-panel">
          <div className="legal-meta">
            {body && typeof config?.legalDraft === 'boolean' && (
              <Badge tone={config?.legalDraft ? 'danger' : 'success'}>
                {config?.legalDraft ? t('Taslak') : t('Yayıma hazır')}
              </Badge>
            )}
            <span>{t('Sürüm: {version}', { version: config?.legalVersion || '—' })}</span>
          </div>
          {parts.length > 1 && (
            <details className="legal-contents">
              <summary>
                <List size={18} aria-hidden />
                {t('İçindekiler')}
                <ChevronDown size={18} aria-hidden />
              </summary>
              <div className="grid" lang="tr">
                {parts.map(
                  (part, index) =>
                    index % 2 === 1 && (
                      <button
                        type="button"
                        key={index}
                        className="text-link"
                        onClick={() => jumpTo(`legal-section-${index}`)}
                      >
                        {part}
                      </button>
                    ),
                )}
              </div>
            </details>
          )}
          {body ? (
            <article className="legal-copy" lang="tr">
              {parts.map((part, index) =>
                index % 2 === 1 ? (
                  <h2 key={index} id={`legal-section-${index}`} tabIndex={-1}>
                    {part}
                  </h2>
                ) : (
                  part
                ),
              )}
            </article>
          ) : (
            <p role="status">{t('Yükleniyor…')}</p>
          )}
          <button
            type="button"
            className="text-link legal-top"
            onClick={() => {
              document.getElementById('legal-documents')?.focus({ preventScroll: true });
              window.scrollTo({ top: 0 });
            }}
          >
            <ArrowUp size={17} aria-hidden />
            {t('Yasal belgelere dön')}
          </button>
        </section>
      </div>
    </div>
  );
}
export function DeleteAccount() {
  const { refresh, notify, state, navigate } = useApp();
  const [confirm, setConfirm] = useState(false),
    [text, setText] = useState(''),
    [password, setPassword] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const confirmWord = t('SİL');
  const canDelete =
    !busy && !!password && text.trim().toLocaleUpperCase(localeTag()) === confirmWord;
  function close() {
    setConfirm(false);
    setText('');
    setPassword('');
    setError('');
  }
  async function remove() {
    if (!canDelete) return;
    setBusy(true);
    setError('');
    try {
      await api('/account', 'DELETE', { password });
      close();
      await refresh();
      notify(t('Hesabın kapatıldı.'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="settings-page">
      <PageHeading eyebrow={t('HESAP İŞLEMLERİ')} title={t('Hesabını sil')} />
      <section className="panel delete-panel">
        <div className="flex items-center gap-3">
          <span className="danger-emblem" aria-hidden>
            <Trash2 size={23} />
          </span>
          <h2>{t('Bu adım geri alınamaz.')}</h2>
        </div>
        <p className="settings-description">
          {t(
            'Profilin anonimleştirilir, arkadaş bağlantıların kaldırılır ve aktif aboneliklerin iptal edilir.',
          )}
        </p>
        <div className="delete-privacy">
          <p>
            {t(
              'Ödeme ve güvenlik kayıtlarının saklanma koşulları gizlilik politikasında belirtilir. Kalan krediler için otomatik iade uygulanmaz.',
            )}
          </p>
          <button type="button" className="text-link" onClick={() => navigate('privacy')}>
            {t('Gizlilik politikası')}
            <ChevronRight size={16} aria-hidden />
          </button>
        </div>
        <div className="settings-actions">
          <ExportButton />
          <Button variant="danger" aria-haspopup="dialog" onClick={() => setConfirm(true)}>
            {t('Hesabımı sil')}
          </Button>
        </div>
      </section>
      <Modal open={confirm} dismissible={!busy} onClose={close} title={t('Silme işlemini onayla')}>
        <p className="subtle">{state.data.profile.email}</p>
        <label className="field">
          {t('Mevcut parolan')}
          <input
            required
            disabled={busy}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <label className="field">
          {t('Onaylamak için {word} yaz', { word: confirmWord })}
          <input
            required
            disabled={busy}
            autoComplete="off"
            spellCheck={false}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        {error && (
          <p className="settings-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <Button variant="secondary" disabled={busy} onClick={close}>
            {t('Vazgeç')}
          </Button>
          <Button variant="danger" disabled={!canDelete} onClick={() => void remove()}>
            {busy ? t('Bekle…') : t('Hesabımı kalıcı olarak sil')}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
