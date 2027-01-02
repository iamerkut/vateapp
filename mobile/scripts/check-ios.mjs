// CI only: starts the built app in the simulator, takes screenshots and checks what calls need.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const app = 'ios/App/build/Build/Products/Debug-iphonesimulator/App.app';
const id = 'com.vateapp.app';
const simctl = (...args) =>
  execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', maxBuffer: 1e8 });

const { devices } = JSON.parse(simctl('list', 'devices', 'available', '--json'));
const phone = Object.entries(devices)
  .filter(([runtime]) => runtime.includes('iOS'))
  .flatMap(([, list]) => list)
  .filter((d) => d.name.startsWith('iPhone'))
  .at(-1);
console.log('Simulator: ' + phone.name);
mkdirSync('out', { recursive: true });
simctl('bootstatus', phone.udid, '-b');
simctl('privacy', phone.udid, 'grant', 'microphone', id);
simctl('privacy', phone.udid, 'grant', 'location', id);
simctl('location', phone.udid, 'set', '52.52,13.40');
simctl('install', phone.udid, app);
simctl('launch', phone.udid, id);
await sleep(12000);
simctl('io', phone.udid, 'screenshot', 'out/ios-light.png');
simctl('ui', phone.udid, 'appearance', 'dark');
await sleep(3000);
simctl('io', phone.udid, 'screenshot', 'out/ios-dark.png');
simctl('terminate', phone.udid, id);

// The same app with a page that prints what the phone's web view offers.
const page = app + '/public/index.html';
const original = readFileSync(page, 'utf8');
writeFileSync(
  page,
  `<!doctype html><script type="module">
  const result = { origin: location.origin, secure: isSecureContext, uuid: typeof crypto.randomUUID, rtc: typeof RTCPeerConnection };
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    result.microphone = stream.getAudioTracks()[0].readyState;
  } catch (e) { result.microphone = e.name + ': ' + e.message; }
  // Informational. The location timeout only starts after the permission question is answered,
  // and nobody answers it here, so this waits no longer than its own timer.
  result.location = await new Promise((done) => {
    setTimeout(() => done('no answer'), 10000);
    navigator.geolocation.getCurrentPosition(() => done('ok'), (e) => done(e.code + ': ' + e.message), { timeout: 8000 });
  });
  console.log('VATE_CHECK ' + JSON.stringify(result));
  </script>`,
);
simctl('install', phone.udid, app);
writeFileSync(page, original);
const run = spawn('xcrun', ['simctl', 'launch', '--console-pty', phone.udid, id]);
let log = '';
run.stdout.on('data', (part) => (log += part));
let result = {};
for (let second = 0; second < 40; second++) {
  await sleep(1000);
  const found = log.match(/VATE_CHECK (\{.*?\})/);
  if (found) {
    result = JSON.parse(found[1]);
    break;
  }
}
run.kill();
writeFileSync('out/ios-log.txt', log);
console.log(result);
writeFileSync('out/ios-check.json', JSON.stringify(result, null, 2));
const ok =
  result.origin === 'capacitor://localhost' &&
  result.secure &&
  result.uuid === 'function' &&
  result.rtc === 'function' &&
  result.microphone === 'live';
process.exit(ok ? 0 : 1);
