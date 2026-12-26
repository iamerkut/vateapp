import calling from './sounds/calling.mp3';
import ended from './sounds/ended.mp3';
import heart from './sounds/heart.mp3';
import incoming from './sounds/incoming.mp3';
import matched from './sounds/matched.mp3';
import tap from './sounds/tap.mp3';
import whoosh from './sounds/whoosh.mp3';

const files = { calling, ended, heart, incoming, matched, tap, whoosh };
const volume = {
  calling: 1,
  ended: 0.4,
  heart: 0.8,
  incoming: 0.5,
  matched: 0.5,
  tap: 0.6,
  whoosh: 0.5,
};
export type Sound = keyof typeof files;
type Loop = 'calling' | 'incoming';

const FADE = 0.12;
// A long search stays audible in the background instead of ringing at full volume.
const QUIET_AFTER = 30;
const buffers = new Map<Sound, Promise<AudioBuffer>>();
let context: AudioContext | null = null;
let enabled = true;
let wanted: Loop | null = null;
let playing: { name: Loop; source: AudioBufferSourceNode; gain: GainNode } | null = null;

function load(ctx: AudioContext, name: Sound) {
  let buffer = buffers.get(name);
  if (!buffer) {
    buffer = fetch(files[name])
      .then((r) => {
        if (!r.ok) throw new Error('sound ' + r.status);
        return r.arrayBuffer();
      })
      .then((data) => ctx.decodeAudioData(data));
    buffers.set(name, buffer);
    // Offline for a moment: try again the next time it is needed.
    buffer.catch(() => buffers.delete(name));
  }
  return buffer;
}

function start(ctx: AudioContext, name: Sound, buffer: AudioBuffer, loop: boolean) {
  const source = ctx.createBufferSource();
  const gain = ctx.createGain();
  source.buffer = buffer;
  source.loop = loop;
  gain.gain.value = volume[name];
  source.connect(gain).connect(ctx.destination);
  source.start();
  return { source, gain };
}

/** Sounds are decoration: a missing or blocked sound never interrupts the app. */
export function playSound(name: Sound) {
  const ctx = context;
  if (!enabled || ctx?.state !== 'running') return;
  void load(ctx, name)
    .then((buffer) => enabled && start(ctx, name, buffer, false))
    .catch(() => {});
}

function sync() {
  const target = enabled ? wanted : null;
  const ctx = context;
  if (playing && playing.name !== target) {
    const { source, gain } = playing;
    playing = null;
    const now = source.context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, FADE / 3);
    source.stop(now + FADE);
  }
  if (!target || playing || ctx?.state !== 'running') return;
  void load(ctx, target)
    .then((buffer) => {
      if (playing || !enabled || wanted !== target) return;
      const node = start(ctx, target, buffer, true);
      if (target === 'calling')
        node.gain.gain.setTargetAtTime(volume.calling * 0.3, ctx.currentTime + QUIET_AFTER, 1);
      playing = { name: target, ...node };
    })
    .catch(() => {});
}

/** The ring that should be heard now; null stops it. */
export function setRing(name: Loop | null) {
  wanted = name;
  sync();
}

export function setSoundsEnabled(value: boolean) {
  enabled = value;
  sync();
}

/** Browsers allow audio only after a gesture; phones may also suspend it later. */
export function unlockSounds() {
  const unlock = () => {
    if (typeof AudioContext === 'undefined') return;
    context ??= new AudioContext();
    if (context.state === 'running') return;
    const ctx = context;
    void ctx
      .resume()
      .then(() => {
        for (const name of Object.keys(files) as Sound[]) void load(ctx, name).catch(() => {});
        sync();
      })
      .catch(() => {});
  };
  const events = ['pointerup', 'click', 'keydown'] as const;
  for (const event of events) window.addEventListener(event, unlock, true);
  return () => {
    for (const event of events) window.removeEventListener(event, unlock, true);
  };
}
