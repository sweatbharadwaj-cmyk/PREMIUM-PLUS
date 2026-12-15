import test from 'node:test';
import assert from 'node:assert/strict';
import type { VideoItem } from '../data/videos';
import {
  appendUniqueStable,
  consumeBufferedItems,
  filterStableVideos,
  shouldTriggerScrollAppend,
} from './feedBuffer';

function makeVideo(id: string, channel = 'Channel A', publishedAt = '1 day ago'): VideoItem {
  return {
    id,
    title: `Video ${id}`,
    channel,
    channelInitials: 'CA',
    channelAccent: '#0284C7',
    views: '10K views',
    publishedAt,
    duration: '10:00',
    category: 'For You',
    thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    fallbackThumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
    description: '',
    kind: 'video',
  };
}

test('appendUniqueStable strictly preserves existing card order without re-sorting', () => {
  const existing = [
    makeVideo('old1', 'Ch1', '2 months ago'),
    makeVideo('old2', 'Ch2', '1 year ago'),
  ];
  const incoming = [
    makeVideo('old2', 'Ch2', '1 year ago'), // duplicate
    makeVideo('new1', 'Ch3', '2 hours ago'), // newer than existing — MUST stay appended at end!
    makeVideo('new2', 'Ch4', '5 minutes ago'),
  ];

  const result = appendUniqueStable(existing, incoming);
  assert.deepEqual(
    result.map((v) => v.id),
    ['old1', 'old2', 'new1', 'new2']
  );
});

test('appendUniqueStable returns exact same array reference when no new items arrive', () => {
  const existing = [makeVideo('a1'), makeVideo('a2')];
  const result = appendUniqueStable(existing, [makeVideo('a1')]);
  assert.equal(result, existing);
});

test('filterStableVideos removes blocked channels and hidden IDs while keeping order intact', () => {
  const list = [
    makeVideo('v1', 'Good Channel'),
    makeVideo('v2', 'Spam Channel'),
    makeVideo('v3', 'Another Good'),
    makeVideo('v4', 'Good Channel'),
  ];
  const filtered = filterStableVideos(list, ['v3'], ['spam channel']);
  assert.deepEqual(
    filtered.map((v) => v.id),
    ['v1', 'v4']
  );
});

test('shouldTriggerScrollAppend fires early enough for fast fling scrolling', () => {
  assert.equal(
    shouldTriggerScrollAppend({
      scrollTop: 1200,
      viewportHeight: 900,
      scrollHeight: 4000,
      thresholdPx: 2200,
    }),
    true
  );
  assert.equal(
    shouldTriggerScrollAppend({
      scrollTop: 100,
      viewportHeight: 900,
      scrollHeight: 6000,
      thresholdPx: 2200,
    }),
    false
  );
});

test('consumeBufferedItems reports exact added count for prefetch flushing', () => {
  const existing = [makeVideo('id1'), makeVideo('id2')];
  const buffered = [makeVideo('id2'), makeVideo('id3'), makeVideo('id4')];
  const { merged, addedCount } = consumeBufferedItems(existing, buffered);
  assert.equal(addedCount, 2);
  assert.deepEqual(
    merged.map((v) => v.id),
    ['id1', 'id2', 'id3', 'id4']
  );
});
