import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampBrightness,
  clampVolume,
  computeBrightnessPercent,
  resolveTargetQuality,
  shouldRestoreAudioOnPlay,
  shouldTriggerAdShield,
} from './videoPlayerLogic';

test('resolveTargetQuality selects 4K when hd2160 or highres is available', () => {
  const plan = resolveTargetQuality('hd2160', ['hd2160', 'hd1440', 'hd1080', 'hd720']);
  assert.equal(plan.effectiveQuality, 'hd2160');
  assert.equal(plan.minQuality, 'hd2160');
  assert.equal(plan.maxQuality, 'highres');
  assert.equal(plan.exactMatch, true);

  const highresPlan = resolveTargetQuality('hd2160', ['highres', 'hd1440', 'hd1080']);
  assert.equal(highresPlan.effectiveQuality, 'highres');
  assert.equal(highresPlan.exactMatch, true);
});

test('resolveTargetQuality selects 2K (hd1440) when available and gracefully falls back when unavailable', () => {
  const exact = resolveTargetQuality('hd1440', ['hd2160', 'hd1440', 'hd1080', 'hd720']);
  assert.equal(exact.effectiveQuality, 'hd1440');
  assert.equal(exact.minQuality, 'hd1440');
  assert.equal(exact.maxQuality, 'hd1440');
  assert.equal(exact.exactMatch, true);

  const fallback = resolveTargetQuality('hd2160', ['hd1080', 'hd720', 'large']);
  assert.equal(fallback.effectiveQuality, 'hd1080');
  assert.equal(fallback.exactMatch, false);
  assert.equal(fallback.maxAvailable, 'hd1080');
});

test('resolveTargetQuality eagerly targets 4K/2K before YouTube populates available levels', () => {
  const plan4k = resolveTargetQuality('hd2160', []);
  assert.equal(plan4k.effectiveQuality, 'hd2160');
  assert.equal(plan4k.maxQuality, 'highres');

  const plan2k = resolveTargetQuality('hd1440', []);
  assert.equal(plan2k.effectiveQuality, 'hd1440');
  assert.equal(plan2k.maxQuality, 'hd1440');
});

test('shouldTriggerAdShield never falsely fires during video switch grace window or on previous video id', () => {
  assert.equal(
    shouldTriggerAdShield({
      activeId: 'ad_xyz',
      expectedId: 'vid_new',
      previousId: 'vid_old',
      nowMs: 1500,
      switchGraceUntilMs: 3000,
      lastAdSkipMs: 0,
    }),
    false
  );

  assert.equal(
    shouldTriggerAdShield({
      activeId: 'vid_old',
      expectedId: 'vid_new',
      previousId: 'vid_old',
      nowMs: 5000,
      switchGraceUntilMs: 3000,
      lastAdSkipMs: 0,
    }),
    false
  );

  assert.equal(
    shouldTriggerAdShield({
      activeId: 'ad_xyz',
      expectedId: 'vid_new',
      previousId: 'vid_old',
      nowMs: 5000,
      switchGraceUntilMs: 3000,
      lastAdSkipMs: 0,
    }),
    true
  );
});

test('shouldRestoreAudioOnPlay restores audio whenever user volume > 0 and player is muted', () => {
  assert.equal(shouldRestoreAudioOnPlay(85, true), true);
  assert.equal(shouldRestoreAudioOnPlay(0, true), false);
  assert.equal(shouldRestoreAudioOnPlay(85, false), false);
});

test('brightness and volume math clamps cleanly', () => {
  assert.equal(clampBrightness(10), 30);
  assert.equal(clampBrightness(200), 150);
  assert.equal(computeBrightnessPercent(30), 0);
  assert.equal(computeBrightnessPercent(150), 100);
  assert.equal(clampVolume(-5), 0);
  assert.equal(clampVolume(140), 100);
});
