import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatRelativeDateFromIso,
  getSubscriptionsStorageKey,
  isChannelSubscribed,
  parseSubscriptionImportText,
  parseYouTubeChannelAtomXml,
  removeSubscribedChannel,
  upsertSubscribedChannel,
} from './subscriptionsStore';

test('getSubscriptionsStorageKey isolates subscriptions per Gmail account and guest', () => {
  assert.equal(getSubscriptionsStorageKey(null), 'pp_yt_subscriptions_v1::guest');
  assert.equal(
    getSubscriptionsStorageKey('UserA@Gmail.com'),
    'pp_yt_subscriptions_v1::usera@gmail.com'
  );
  assert.notEqual(
    getSubscriptionsStorageKey('user1@gmail.com'),
    getSubscriptionsStorageKey('user2@gmail.com')
  );
});

test('upsertSubscribedChannel and removeSubscribedChannel maintain unique channels cleanly', () => {
  let list = upsertSubscribedChannel([], {
    channelId: 'UCq-Fj5jknLsUf-MWSy4_brA',
    title: 'T-Series',
    avatarUrl: 'https://yt3.ggpht.com/tseries',
  });
  assert.equal(list.length, 1);
  assert.equal(isChannelSubscribed(list, 'UCq-Fj5jknLsUf-MWSy4_brA'), true);
  assert.equal(isChannelSubscribed(list, undefined, 't-series'), true);

  // Deduplicates by title and preserves real UC channelId
  list = upsertSubscribedChannel(list, {
    channelId: '',
    title: 'T-Series',
    subscriberCount: '280M subscribers',
  });
  assert.equal(list.length, 1);
  assert.equal(list[0].channelId, 'UCq-Fj5jknLsUf-MWSy4_brA');
  assert.equal(list[0].subscriberCount, '280M subscribers');

  list = removeSubscribedChannel(list, 'UCq-Fj5jknLsUf-MWSy4_brA');
  assert.equal(list.length, 0);
});

test('parseSubscriptionImportText parses Google Takeout subscriptions.csv, NewPipe JSON, and handles', () => {
  const takeoutCsv = [
    'Channel Id,Channel Url,Channel Title',
    'UCq-Fj5jknLsUf-MWSy4_brA,http://www.youtube.com/channel/UCq-Fj5jknLsUf-MWSy4_brA,T-Series',
    'UCBJycsmduvYEL83R_U4JriQ,http://www.youtube.com/channel/UCBJycsmduvYEL83R_U4JriQ,"Marques Brownlee, MKBHD"',
  ].join('\n');

  const csvSubs = parseSubscriptionImportText(takeoutCsv);
  assert.equal(csvSubs.length, 2);
  assert.equal(csvSubs[0].channelId, 'UCq-Fj5jknLsUf-MWSy4_brA');
  assert.equal(csvSubs[0].title, 'T-Series');
  assert.equal(csvSubs[1].channelId, 'UCBJycsmduvYEL83R_U4JriQ');
  assert.equal(csvSubs[1].title, 'Marques Brownlee, MKBHD');

  const newPipeJson = JSON.stringify({
    app_version: '0.27.0',
    subscriptions: [
      {
        service_id: 0,
        url: 'https://www.youtube.com/channel/UCX6OQ3DkcsbYNE6H8uQQuVA',
        name: 'MrBeast',
      },
    ],
  });
  const jsonSubs = parseSubscriptionImportText(newPipeJson);
  assert.equal(jsonSubs.length, 1);
  assert.equal(jsonSubs[0].channelId, 'UCX6OQ3DkcsbYNE6H8uQQuVA');
  assert.equal(jsonSubs[0].title, 'MrBeast');

  const handleSubs = parseSubscriptionImportText(
    'https://www.youtube.com/@BhajanMarg\n@CodeWithHarry'
  );
  assert.equal(handleSubs.length, 2);
  assert.equal(handleSubs[0].handle, '@BhajanMarg');
  assert.equal(handleSubs[1].handle, '@CodeWithHarry');
});

test('parseYouTubeChannelAtomXml extracts real videos, skips Shorts, and formats views/dates', () => {
  const nowMs = Date.parse('2026-12-15T12:00:00Z');
  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
  <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
    <yt:channelId>UCBJycsmduvYEL83R_U4JriQ</yt:channelId>
    <title>Marques Brownlee</title>
    <entry>
      <yt:videoId>abc123XYZ01</yt:videoId>
      <yt:channelId>UCBJycsmduvYEL83R_U4JriQ</yt:channelId>
      <title>Testing the New Phone &amp; Camera!</title>
      <link rel="alternate" href="https://www.youtube.com/watch?v=abc123XYZ01"/>
      <author><name>Marques Brownlee</name></author>
      <published>2026-12-15T09:00:00Z</published>
      <media:group>
        <media:thumbnail url="https://i2.ytimg.com/vi/abc123XYZ01/hqdefault.jpg" width="480" height="360"/>
        <media:community><media:statistics views="1250000"/></media:community>
      </media:group>
    </entry>
    <entry>
      <yt:videoId>short999999</yt:videoId>
      <title>Quick Short</title>
      <link rel="alternate" href="https://www.youtube.com/shorts/short999999"/>
      <published>2026-12-15T11:00:00Z</published>
    </entry>
  </feed>`;

  const videos = parseYouTubeChannelAtomXml(sampleXml, 'Fallback', nowMs);
  assert.equal(videos.length, 1);
  assert.equal(videos[0].id, 'abc123XYZ01');
  assert.equal(videos[0].title, 'Testing the New Phone & Camera!');
  assert.equal(videos[0].channel, 'Marques Brownlee');
  assert.equal(videos[0].channelId, 'UCBJycsmduvYEL83R_U4JriQ');
  assert.equal(videos[0].views, '1.3M views');
  assert.equal(videos[0].publishedAt, '3 hours ago');
  assert.equal(formatRelativeDateFromIso('2026-12-13T12:00:00Z', nowMs), '2 days ago');
});
