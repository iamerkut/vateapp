// Local only: exercise useVoice with LiveKit's real LocalAudioTrack and Edge's
// synthetic microphone. Simulate the room transport, not the mute implementation.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const bundle = await build({
  absWorkingDir: root,
  bundle: true,
  write: false,
  format: 'iife',
  define: { 'process.env.NODE_ENV': '"production"' },
  stdin: {
    resolveDir: root,
    contents: `
      import { createElement } from 'react';
      import { createRoot } from 'react-dom/client';
      import { useVoice } from './src/hooks/useVoice';
      function Harness({id}) {
        window.voice = useVoice(id);
        return null;
      }
      const root = createRoot(document.getElementById('root'));
      window.call = id => root.render(createElement(Harness, {key:id, id}));
      window.call('first');
    `,
  },
  plugins: [
    {
      name: 'local-room-transport',
      setup(b) {
        b.onResolve({ filter: /^livekit-client$/ }, (args) => {
          if (args.importer.endsWith('useVoice.ts')) return { path: 'room', namespace: 'test' };
        });
        b.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
          resolveDir: root,
          contents: `
          import { Room as SDKRoom, RoomEvent, Track, TrackEvent, createLocalAudioTrack } from 'livekit-client';
          export { RoomEvent, Track, createLocalAudioTrack };
          window.events = RoomEvent;
          window.rooms = [];
          window.published = [];
          export class Room extends SDKRoom {
            constructor(options) {
              super(options);
              window.rooms.push(this);
              this.connect = async () => {};
              this.startAudio = async () => {};
              this.disconnect = async () => this.emit(RoomEvent.Disconnected);
              this.localParticipant.publishTrack = async track => {
                window.published.push([track.isMuted,track.mediaStreamTrack.enabled]);
                const pub = {source:track.source, track, audioTrack:track};
                this.track = track;
                this.localParticipant.getTrackPublication = () => pub;
                track.on(TrackEvent.Muted,()=>this.emit(RoomEvent.TrackMuted,pub,this.localParticipant));
                track.on(TrackEvent.Unmuted,()=>this.emit(RoomEvent.TrackUnmuted,pub,this.localParticipant));
                this.emit(RoomEvent.LocalTrackPublished,pub,this.localParticipant);
                return pub;
              };
            }
          }
        `,
        }));
      },
    },
  ],
});

const browser = await chromium.launch({
  channel: process.env.E2E_BROWSER_CHANNEL || 'msedge',
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});
try {
  const page = await browser.newPage({ permissions: ['microphone'] });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  let ready = 0;
  await page.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/')
      return route.fulfill({ contentType: 'text/html', body: '<div id="root"></div>' });
    if (path.endsWith('/token')) return route.fulfill({ json: { driver: 'livekit' } });
    if (path.endsWith('/ready')) {
      ready++;
      return route.fulfill({ json: {} });
    }
    return route.abort();
  });
  await page.goto('http://localhost/');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.waitForFunction(() => !!window.voice);
  const connect = async (muted) => {
    await page.evaluate(() => window.voice.connect());
    await page.waitForFunction(() => window.voice.connected || window.voice.error);
    assert.equal(await page.evaluate(() => window.voice.error), '');
    assert.equal(await page.evaluate(() => window.voice.muted), muted);
    assert.deepEqual(await page.evaluate(() => window.published.at(-1)), [muted, !muted]);
  };
  await connect(false);
  // The bars between the ghosts follow whoever speaks, and stop with the room.
  await page.evaluate(() => {
    const r = window.rooms[0];
    r.emit(window.events.ActiveSpeakersChanged, [r.localParticipant]);
  });
  await page.waitForFunction(() => window.voice.speaking.me && !window.voice.speaking.them);
  await page.evaluate(() => window.rooms[0].emit(window.events.ActiveSpeakersChanged, [{}]));
  await page.waitForFunction(() => !window.voice.speaking.me && window.voice.speaking.them);
  await page.evaluate(() => window.voice.toggle());
  await page.waitForFunction(() => window.voice.muted);
  await page.evaluate(() => {
    const r = window.rooms[0];
    r.emit(window.events.Reconnecting);
    r.emit(window.events.Reconnected);
  });
  assert.deepEqual(
    await page.evaluate(() => [
      window.voice.connected,
      window.voice.muted,
      window.rooms[0].track.mediaStreamTrack.enabled,
    ]),
    [true, true, false],
  );
  await page.evaluate(() => window.rooms[0].disconnect());
  await page.waitForFunction(() => !window.voice.connected && window.voice.muted);
  assert.equal(await page.evaluate(() => window.voice.speaking.them), false);
  // Simulate output discovery failing after the microphone has been published.
  await page.evaluate(() => {
    const devices = navigator.mediaDevices;
    const enumerate = devices.enumerateDevices.bind(devices);
    devices.enumerateDevices = async () => {
      if (window.published.length < 2) return enumerate();
      devices.enumerateDevices = enumerate;
      window.discoveryFailed = true;
      throw new DOMException('Unavailable', 'NotReadableError');
    };
  });
  await connect(true);
  assert.equal(await page.evaluate(() => window.discoveryFailed && window.voice.connected), true);
  await page.evaluate(() => {
    window.rooms[0].emit(window.events.Disconnected);
    window.rooms[0].emit(window.events.Reconnected);
  });
  await page.evaluate(() => window.voice.toggle());
  await page.waitForFunction(() => window.voice.connected && !window.voice.muted);
  assert.equal(await page.evaluate(() => window.rooms[1].track.mediaStreamTrack.enabled), true);
  await page.evaluate(() => window.voice.toggle());
  await page.waitForFunction(() => window.voice.muted);
  // A restored transport with a different native state must not stay connected.
  await page.evaluate(() => {
    const r = window.rooms[1];
    r.track.mediaStreamTrack.enabled = true;
    r.emit(window.events.Reconnected);
  });
  await page.waitForFunction(
    () => !window.voice.connected && window.voice.muted && window.voice.error,
  );
  assert.equal(
    await page.evaluate(() => window.rooms[1].track.mediaStreamTrack.readyState),
    'ended',
  );
  await connect(true);
  await page.evaluate(() => window.rooms[2].track.unmute());
  await page.waitForFunction(() => !window.voice.connected && window.voice.muted);
  await page.evaluate(() => window.call('second'));
  await page.waitForFunction(() => !window.voice.muted && !window.voice.error);
  await connect(false);
  assert.equal(ready, 4);
  assert.deepEqual(errors, []);
  console.log(
    'PASS: LiveKit local track, muted publication, automatic/manual reconnect, stale events, unsafe unmute, call isolation.',
  );
} finally {
  await browser.close();
}
