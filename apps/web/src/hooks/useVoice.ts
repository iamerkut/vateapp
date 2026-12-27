import { useEffect, useRef, useState } from 'react';
import type { LocalAudioTrack, Room, RemoteTrack } from 'livekit-client';
import { api, ApiError } from '../api';
import { t } from '../i18n';
import { callRunning, native } from '../native';

function microphoneMatches(track: LocalAudioTrack, muted: boolean) {
  const media = track.mediaStreamTrack;
  return media.readyState === 'live' && track.isMuted === muted && media.enabled === !muted;
}

function voiceError(e: unknown) {
  if (e instanceof ApiError) return e.message;
  const name = (e as Error)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return native
      ? t('Mikrofon izni verilmedi. Telefonun ayarlarında Vateapp için mikrofonu açıp tekrar dene.')
      : t(
          'Mikrofon izni verilmedi. Tarayıcının site ayarlarından mikrofona izin verip tekrar dene.',
        );
  if (name === 'NotFoundError' || name === 'OverconstrainedError')
    return t('Mikrofon bulunamadı. Bir mikrofon bağlayıp tekrar dene.');
  if (name === 'NotReadableError')
    return t('Mikrofon başka bir uygulama tarafından kullanılıyor. Onu kapatıp tekrar dene.');
  if (!window.isSecureContext) return t('Mikrofon için güvenli bağlantı (HTTPS) gerekir.');
  return t('Ses bağlantısı kurulamadı. İnternet bağlantını kontrol edip tekrar dene.');
}
const SILENT = { me: false, them: false };
export function useVoice(callId: string) {
  const room = useRef<Room | null>(null),
    microphone = useRef<LocalAudioTrack | null>(null),
    // CallRoom is keyed by callId. Keep the user's choice across rooms in this call only.
    muteRequested = useRef(false),
    audio = useRef(new Set<HTMLMediaElement>()),
    live = useRef(true),
    joining = useRef(false);
  const [status, setStatus] = useState(t('Mikrofon bağlantısı bekleniyor')),
    [connected, setConnected] = useState(false),
    [muted, setMuted] = useState(false),
    [error, setError] = useState(''),
    [mock, setMock] = useState(false),
    [outputs, setOutputs] = useState<MediaDeviceInfo[]>([]),
    [output, setOutput] = useState('default'),
    [speaking, setSpeaking] = useState(SILENT);
  function releaseRoom() {
    const r = room.current;
    room.current = null;
    microphone.current?.stop();
    microphone.current = null;
    for (const el of audio.current) el.remove();
    audio.current.clear();
    if (live.current) setSpeaking(SILENT);
    return r;
  }
  function stopUnsafeAudio() {
    muteRequested.current = true;
    void releaseRoom()?.disconnect();
    setConnected(false);
    setMuted(true);
    setStatus(t('Bağlantı kurulamadı.'));
    setError(t('Mikrofon durumu doğrulanamadı. Ses bağlantısı kapatıldı.'));
  }
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      void releaseRoom()?.disconnect();
    };
  }, [callId]);
  useEffect(() => {
    if (!connected || mock) return;
    callRunning(true);
    return () => callRunning(false);
  }, [connected, mock]);
  async function connect() {
    if (joining.current || connected) return;
    joining.current = true;
    setError('');
    setStatus(t('Bağlanıyor…'));
    try {
      const credentials = await api('/calls/' + callId + '/token', 'POST');
      if (!live.current) return;
      if (credentials.driver === 'mock') {
        setMock(true);
        await api('/calls/' + callId + '/ready', 'POST');
        if (live.current) {
          setConnected(true);
          setStatus(t('Ses simülasyonu hazır'));
        }
        return;
      }
      const { Room, RoomEvent, Track, createLocalAudioTrack } = await import('livekit-client');
      if (!live.current) return;
      const r = new Room({ adaptiveStream: false, dynacast: false });
      room.current = r;
      const current = () => live.current && room.current === r;
      const checkPublication = () => {
        if (!current()) return false;
        const track = r.localParticipant.getTrackPublication(Track.Source.Microphone)?.audioTrack;
        if (
          !track ||
          track !== microphone.current ||
          !microphoneMatches(track, muteRequested.current)
        ) {
          if (track && track !== microphone.current) track.stop();
          stopUnsafeAudio();
          return false;
        }
        return true;
      };
      r.on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
        if (!current() || track.kind !== Track.Kind.Audio) return;
        const el = track.attach();
        el.dataset.anrufixAudio = 'true';
        document.body.appendChild(el);
        audio.current.add(el);
        void el.play().catch(() => {
          if (current()) setStatus(t('Sesi duymak için “Sesi başlat” düğmesine dokun.'));
        });
      });
      r.on(RoomEvent.TrackUnsubscribed, (track) => {
        track.detach().forEach((el) => {
          audio.current.delete(el);
          el.remove();
        });
      });
      r.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
        if (!current()) return;
        setSpeaking({
          me: speakers.includes(r.localParticipant),
          them: speakers.some((p) => p !== r.localParticipant),
        });
      });
      r.on(RoomEvent.Reconnecting, () => {
        if (current()) setStatus(t('Yeniden bağlanıyor…'));
      });
      r.on(RoomEvent.Reconnected, () => {
        if (!joining.current && checkPublication()) setStatus(t('Ses bağlı'));
      });
      r.on(RoomEvent.LocalTrackPublished, (publication) => {
        if (current() && publication.source === Track.Source.Microphone && muteRequested.current)
          checkPublication();
      });
      r.on(RoomEvent.TrackMuted, (publication, participant) => {
        if (
          !current() ||
          participant !== r.localParticipant ||
          publication.track !== microphone.current
        )
          return;
        muteRequested.current = true;
        setMuted(true);
      });
      r.on(RoomEvent.TrackUnmuted, (publication, participant) => {
        if (
          current() &&
          participant === r.localParticipant &&
          publication.source === Track.Source.Microphone &&
          muteRequested.current
        )
          stopUnsafeAudio();
      });
      r.on(RoomEvent.Disconnected, () => {
        if (!current()) return;
        releaseRoom();
        setConnected(false);
        setMuted(muteRequested.current);
        setStatus(
          muteRequested.current
            ? t('Ses bağlantısı kesildi. Mikrofonun kapalı kalacak.')
            : t('Ses bağlantısı kesildi. Yeniden bağlanmak için “Mikrofonu bağla”ya dokun.'),
        );
      });
      await r.connect(credentials.url, credentials.token);
      if (!current()) {
        await r.disconnect();
        return;
      }
      // setMicrophoneEnabled(true) would publish live audio before we could mute it.
      const track = await createLocalAudioTrack();
      if (!current()) {
        track.stop();
        return;
      }
      microphone.current = track;
      if (muteRequested.current) {
        await track.mute();
        if (!current()) return;
        if (!microphoneMatches(track, true)) return stopUnsafeAudio();
      }
      await r.localParticipant.publishTrack(track);
      if (!checkPublication()) return;
      await r.startAudio();
      let ready = false;
      for (let attempt = 0; attempt < 5 && !ready; attempt++) {
        if (!current()) return;
        try {
          await api('/calls/' + callId + '/ready', 'POST');
          ready = true;
        } catch (e) {
          if (attempt === 4) throw e;
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
      }
      if (checkPublication()) {
        setMuted(muteRequested.current);
        setConnected(true);
        setStatus(t('Ses bağlı'));
        // Output selection is optional; discovery failure must not tear down a live call.
        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        if (current()) setOutputs(devices.filter((d) => d.kind === 'audiooutput'));
      }
    } catch (e) {
      if (live.current) setConnected(false);
      await releaseRoom()?.disconnect();
      if (live.current) {
        setError(voiceError(e));
        setStatus(t('Bağlantı kurulamadı.'));
      }
    } finally {
      joining.current = false;
    }
  }
  async function toggle() {
    if (!connected) return;
    if (mock) {
      setMuted(!muted);
      return;
    }
    const track = microphone.current;
    if (!track) return;
    const mute = !muted;
    muteRequested.current = mute;
    try {
      if (mute) await track.mute();
      else await track.unmute();
      if (microphone.current !== track) return;
      if (!microphoneMatches(track, mute)) return stopUnsafeAudio();
      setMuted(mute);
    } catch {
      if (microphone.current === track) stopUnsafeAudio();
    }
  }
  async function changeOutput(value: string) {
    try {
      await room.current?.switchActiveDevice('audiooutput', value);
      setOutput(value);
    } catch {
      setError(
        t('Tarayıcın ses çıkışı değiştirmeyi desteklemiyor. Cihazın ses ayarlarını kullan.'),
      );
    }
  }
  async function startAudio() {
    const r = room.current;
    if (!r) return;
    try {
      await r.startAudio();
      for (const el of audio.current) await el.play();
      if (room.current === r) setStatus(t('Ses bağlı'));
    } catch {
      setError(t('Tarayıcının ses iznini kontrol et.'));
    }
  }
  return {
    connect,
    toggle,
    startAudio,
    status,
    connected,
    muted,
    error,
    mock,
    outputs,
    output,
    speaking,
    changeOutput,
  };
}
