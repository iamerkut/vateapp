// Signed APK (install on a phone) and AAB (upload to Google Play) into mobile/out.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const local = join(process.env.LOCALAPPDATA || homedir(), 'Android');
const env = { ...process.env };
env.ANDROID_HOME ||= join(local, 'Sdk');
if (!env.JAVA_HOME && existsSync(join(local, 'jdk')))
  env.JAVA_HOME = join(local, 'jdk', readdirSync(join(local, 'jdk')).sort().at(-1));
if (!existsSync(env.VATEAPP_SIGNING || join(homedir(), '.vateapp', 'signing.properties')))
  console.warn('No signing key: the result cannot be installed or uploaded.');

const windows = process.platform === 'win32';
const { status } = spawnSync(
  windows ? '.\\gradlew.bat' : './gradlew',
  ['assembleRelease', 'bundleRelease', '--console=plain', '-q'],
  { cwd: join(root, 'android'), env, stdio: 'inherit', shell: windows },
);
if (status) process.exit(status);

const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const outputs = join(root, 'android/app/build/outputs');
mkdirSync(join(root, 'out'), { recursive: true });
copyFileSync(
  join(outputs, 'apk/release/app-release.apk'),
  join(root, `out/vateapp-${version}.apk`),
);
copyFileSync(
  join(outputs, 'bundle/release/app-release.aab'),
  join(root, `out/vateapp-${version}.aab`),
);
console.log(`Ready: mobile/out/vateapp-${version}.apk and .aab`);
