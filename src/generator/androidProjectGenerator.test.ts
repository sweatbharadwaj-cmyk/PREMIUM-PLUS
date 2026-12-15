import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROJECT_CONFIG } from '../data/presets';
import { generateAndroidProject } from './androidProjectGenerator';

const FORBIDDEN_WEB_PATTERNS = [
  /android\.webkit/i,
  /androidx\.webkit/i,
  /\bWebView\b/,
  /\bWebViewClient\b/,
  /\bWebChromeClient\b/,
  /JavascriptInterface/,
  /\.loadUrl\(/,
  /OfflineMusic/i,
];

test('library mode generates 100% pure native Android library module with ZERO WebView or Offline Player', () => {
  const files = generateAndroidProject({
    ...DEFAULT_PROJECT_CONFIG,
    targetType: 'library',
    moduleName: 'youtube-native',
  });

  assert.ok(files.length >= 10, 'Expected full multi-file native Gradle module');

  const combined = files.map((f) => `${f.path}\n${f.content}`).join('\n---\n');
  for (const forbidden of FORBIDDEN_WEB_PATTERNS) {
    assert.equal(
      forbidden.test(combined),
      false,
      `Generated native library must NEVER match ${forbidden}`
    );
  }

  const moduleGradle = files.find((f) => f.path === 'youtube-native/build.gradle.kts');
  assert.ok(moduleGradle, 'Expected youtube-native/build.gradle.kts');
  assert.match(moduleGradle.content, /com\.android\.library/);
  assert.match(moduleGradle.content, /androidx\.media3:media3-exoplayer/);
  assert.match(moduleGradle.content, /TeamNewPipe:NewPipeExtractor/);
  assert.match(moduleGradle.content, /androidx\.compose:compose-bom/);

  const settingsGradle = files.find((f) => f.path === 'settings.gradle.kts');
  assert.ok(settingsGradle, 'Expected settings.gradle.kts');
  assert.match(settingsGradle.content, /jitpack\.io/);

  const newPipeFile = files.find((f) => f.path.endsWith('NewPipeStreamExtractor.kt'));
  assert.ok(newPipeFile, 'Expected NewPipeStreamExtractor.kt');
  assert.match(newPipeFile.content, /org\.schabi\.newpipe\.extractor/);

  const revancedFile = files.find((f) => f.path.endsWith('ReVancedExtrasRepository.kt'));
  assert.ok(revancedFile, 'Expected ReVancedExtrasRepository.kt');
  assert.match(revancedFile.content, /returnyoutubedislikeapi\.com/);
  assert.match(revancedFile.content, /sponsor\.ajay\.app\/api\/branding/);
  assert.match(revancedFile.content, /OledPitchBlackColorScheme/);

  const musicFile = files.find((f) => f.path.endsWith('OuterTuneMusicRepository.kt'));
  assert.ok(musicFile, 'Expected OuterTuneMusicRepository.kt');
  assert.match(musicFile.content, /lrclib\.net\/api\/search/);
  assert.match(musicFile.content, /PlaybackParameters/);

  const radioFile = files.find((f) => f.path.endsWith('RadioBrowserRepository.kt'));
  assert.ok(radioFile, 'Expected RadioBrowserRepository.kt');
  assert.match(radioFile.content, /countrycode=IN&language=hindi/);
  assert.match(radioFile.content, /junguler\/m3u-radio-music-playlists/);

  const apiClient = files.find((f) => f.path.endsWith('NativeYouTubeClient.kt'));
  assert.ok(apiClient, 'Expected NativeYouTubeClient.kt');
  assert.match(apiClient.content, /youtubei\/v1\/search/);
  assert.match(apiClient.content, /youtubei\/v1\/player/);

  const hostUi = files.find((f) => f.path.endsWith('NativeYouTubeHost.kt'));
  assert.ok(hostUi, 'Expected NativeYouTubeHost.kt');
  assert.match(hostUi.content, /LazyColumn/);
  assert.match(hostUi.content, /key = \{ it\.videoId \}/);
});

test('application mode generates standalone pure native Android app with ZERO WebView', () => {
  const files = generateAndroidProject({
    ...DEFAULT_PROJECT_CONFIG,
    targetType: 'application',
  });

  const combined = files.map((f) => `${f.path}\n${f.content}`).join('\n---\n');
  for (const forbidden of FORBIDDEN_WEB_PATTERNS) {
    assert.equal(
      forbidden.test(combined),
      false,
      `Generated native app must NEVER match ${forbidden}`
    );
  }

  const appGradle = files.find((f) => f.path === 'app/build.gradle.kts');
  assert.ok(appGradle, 'Expected app/build.gradle.kts');
  assert.match(appGradle.content, /com\.android\.application/);

  const manifest = files.find((f) => f.path === 'app/src/main/AndroidManifest.xml');
  assert.ok(manifest, 'Expected app/src/main/AndroidManifest.xml');
  assert.match(manifest.content, /android\.intent\.action\.MAIN/);
});
