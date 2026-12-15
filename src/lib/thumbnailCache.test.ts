import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildThumbCandidates,
  getVerifiedThumbUrl,
  isThumbUrlLoaded,
  markThumbFailed,
  markThumbLoaded,
  needsYouTubeLetterboxCrop,
  resetThumbnailCacheForTests,
} from './thumbnailCache';

test('buildThumbCandidates prioritizes locked verified URL so downloaded thumbnails never reset', () => {
  resetThumbnailCacheForTests();
  const video = {
    id: 'dQw4w9WgXcQ',
    thumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg',
    fallbackThumbnail: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
  };

  const initial = buildThumbCandidates(video);
  assert.equal(initial[0], 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg');
  assert.equal(initial[1], 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');

  // Simulate hq720 failing and hqdefault succeeding
  markThumbFailed(video.id, initial[0]);
  markThumbLoaded(video.id, initial[1]);

  assert.equal(getVerifiedThumbUrl(video.id), initial[1]);
  assert.equal(isThumbUrlLoaded(initial[1]), true);

  // Subsequent renders / scroll re-entries immediately start at the verified URL (zero blink!)
  const after = buildThumbCandidates(video);
  assert.equal(after[0], 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  assert.equal(after.includes('https://i.ytimg.com/vi/dQw4w9WgXcQ/hq720.jpg'), false);
});

test('needsYouTubeLetterboxCrop detects 4:3 YouTube thumbnails accurately', () => {
  assert.equal(needsYouTubeLetterboxCrop('https://i.ytimg.com/vi/abc12345678/hqdefault.jpg'), true);
  assert.equal(needsYouTubeLetterboxCrop('https://i.ytimg.com/vi/abc12345678/sddefault.jpg'), true);
  assert.equal(needsYouTubeLetterboxCrop('https://i.ytimg.com/vi/abc12345678/hq720.jpg'), false);
  assert.equal(needsYouTubeLetterboxCrop('https://i.ytimg.com/vi/abc12345678/mqdefault.jpg'), false);
});
