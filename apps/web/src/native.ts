import { useEffect, useState } from 'react';
import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Preferences } from '@capacitor/preferences';
import { Share } from '@capacitor/share';
import { t } from './i18n';

/** True inside the installed Android or iOS app (folder /mobile), false on the website. */
export const native = Capacitor.isNativePlatform();
/** The website talks to its own address; the app carries its screens and needs the server's. */
export const server = native ? import.meta.env.VITE_API_ORIGIN || '' : '';

const KEY = 'session';
let session: string | null = null;
export const appSession = () => session;
export async function keepSession(token: string | null) {
  session = token;
  if (token) await Preferences.set({ key: KEY, value: token });
  else {
    await Preferences.remove({ key: KEY });
    clearPhotos();
  }
}
/** Extra request headers of the app. The site password only exists in builds for the test site. */
export function appHeaders(): Record<string, string> {
  if (!native) return {};
  const site = import.meta.env.VITE_SITE_AUTH;
  return {
    ...(session ? { 'X-Vate-Session': session } : {}),
    ...(site ? { Authorization: 'Basic ' + btoa(site) } : {}),
  };
}

/** Keeps the microphone alive while Android has the app in the background during a call. */
const CallService = registerPlugin<{
  start(options: { title: string; text: string; channel: string }): Promise<void>;
  stop(): Promise<void>;
}>('CallService');
export function callRunning(running: boolean) {
  if (Capacitor.getPlatform() !== 'android') return;
  void (
    running
      ? CallService.start({
          title: t('Görüşme sürüyor'),
          text: t('Dönmek için dokun.'),
          channel: t('Görüşmeler'),
        })
      : CallService.stop()
  ).catch(() => {});
}

const Theme = registerPlugin<{ setBackground(options: { color: string }): Promise<void> }>('Theme');
/** Whether pages reach behind the clock; older Android web views stop below it. */
function edgeToEdge() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;height:env(safe-area-inset-top)';
  document.body.append(probe);
  const height = probe.offsetHeight;
  probe.remove();
  return height > 0;
}
/** `darkTop`: the page starts with a dark picture in either theme, so the clock must be light. */
export function matchSystemBars(theme: 'light' | 'dark', darkTop: boolean) {
  if (!native) return;
  const style =
    theme === 'dark' || (darkTop && edgeToEdge()) ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
  void SystemBars.setStyle({ style }).catch(() => {});
  if (Capacitor.getPlatform() === 'android')
    void Theme.setBackground({ color: theme === 'dark' ? '#181513' : '#FAF7F2' }).catch(() => {});
}

// Image tags cannot send the session, so the app loads photos itself and keeps recent ones.
const photos = new Map<string, Promise<string>>();
function clearPhotos() {
  for (const url of photos.values()) void url.then(URL.revokeObjectURL, () => {});
  photos.clear();
}
function loadPhoto(path: string) {
  let url = photos.get(path);
  if (!url) {
    url = fetch(server + '/api' + path, { headers: appHeaders(), credentials: 'omit' })
      .then((r) => {
        if (!r.ok) throw new Error('photo ' + r.status);
        return r.blob();
      })
      .then((blob) => URL.createObjectURL(blob));
    photos.set(path, url);
    url.catch(() => photos.delete(path));
  }
  return url;
}
/** Address for an image tag: at once on the website, after loading in the app. */
export function usePhoto(path: string | null, onError?: () => void) {
  const [loaded, setLoaded] = useState<{ path: string; url: string } | null>(null);
  useEffect(() => {
    if (!native || !path) return;
    let active = true;
    loadPhoto(path).then(
      (url) => active && setLoaded({ path, url }),
      () => active && onError?.(),
    );
    return () => {
      active = false;
    };
  }, [path]);
  if (!path) return undefined;
  if (!native) return '/api' + path;
  return loaded?.path === path ? loaded.url : undefined;
}

export const canShare = native || typeof navigator.share === 'function';
export async function share(data: { title: string; text: string; url: string }) {
  if (!native) return navigator.share(data);
  try {
    await Share.share(data);
  } catch (e) {
    if (!/cancel/i.test(String((e as Error)?.message))) throw e;
  }
}

/** The website downloads the file; the app opens the share sheet to save or send it. */
export async function saveFile(name: string, text: string, type: string) {
  if (native) {
    const { uri } = await Filesystem.writeFile({
      path: name,
      data: text,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    try {
      await Share.share({ files: [uri] });
    } catch (e) {
      if (!/cancel/i.test(String((e as Error)?.message))) throw e;
    }
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

let currentPage = '';
/** Screens without an address share one history entry, so the back button needs the real page. */
export const showsPage = (page: string) => {
  currentPage = page;
};

/** Restores the session and wires the phone's back button before the first screen. */
export async function startNative() {
  if (!native) return;
  session = (await Preferences.get({ key: KEY }).catch(() => null))?.value ?? null;
  void App.addListener('backButton', ({ canGoBack }) => {
    const dialog = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1);
    if (dialog) dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    else if (canGoBack && currentPage !== 'home') history.back();
    else void App.minimizeApp();
  });
}
