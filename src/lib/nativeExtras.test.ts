import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanTrackSearchTitle,
  computeLikeRatioPercent,
  formatCompactCount,
  formatSleepTimerRemaining,
  getActiveLyricIndex,
  parseLrcLyrics,
} from './nativeExtras';

test('parseLrcLyrics parses single and multi-timestamp LRC lines in ascending order', () => {
  const sample = `
[00:12.50] Tum hi ho bandhu
[00:05.00] Intro chorus line
[00:20.00][01:05.25] Repeated refrain
[00:15.00]
`;
  const parsed = parseLrcLyrics(sample);
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].text, 'Intro chorus line');
  assert.equal(parsed[0].timeSec, 5);
  assert.equal(parsed[1].text, 'Tum hi ho bandhu');
  assert.equal(parsed[1].timeSec, 12.5);
  assert.equal(parsed[2].text, 'Repeated refrain');
  assert.equal(parsed[2].timeSec, 20);
  assert.equal(parsed[3].timeSec, 65.25);
});

test('getActiveLyricIndex tracks active synced line accurately during playback', () => {
  const lines = parseLrcLyrics('[00:10.00] Line 1\n[00:20.00] Line 2\n[00:35.00] Line 3');
  assert.equal(getActiveLyricIndex(lines, 2), -1);
  assert.equal(getActiveLyricIndex(lines, 10.1), 0);
  assert.equal(getActiveLyricIndex(lines, 24.8), 1);
  assert.equal(getActiveLyricIndex(lines, 90), 2);
});

test('formatCompactCount and computeLikeRatioPercent format RYD statistics cleanly', () => {
  assert.equal(formatCompactCount(842), '842');
  assert.equal(formatCompactCount(14500), '14.5K');
  assert.equal(formatCompactCount(2_000_000), '2M');
  assert.equal(computeLikeRatioPercent(950, 50), 95);
  assert.equal(computeLikeRatioPercent(0, 0), 100);
});

test('formatSleepTimerRemaining formats MM:SS and H:MM:SS cleanly', () => {
  assert.equal(formatSleepTimerRemaining(905), '15:05');
  assert.equal(formatSleepTimerRemaining(3661), '1:01:01');
  assert.equal(formatSleepTimerRemaining(-5), '0:00');
});

test('cleanTrackSearchTitle removes YouTube video fluff tags for better LRCLIB matching', () => {
  assert.equal(
    cleanTrackSearchTitle('Kesariya (Official Video) [4K] | Brahmastra | Arijit Singh'),
    'Kesariya'
  );
});
