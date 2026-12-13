import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyRadioCategories,
  convertGithubM3uToAudioStations,
  detectChannelLanguage,
  filterAndSortRadioStations,
  formatCleanRadioSourceLabel,
  getHindiPreferenceRank,
  isAllIndiaRadioChannel,
  isBlockedMislabeledStream,
  moveFavoriteStation,
  parseM3uPlaylist,
  pickLowestBitrateHlsLevel,
  promoteFavoriteToTop,
  reorderFavoriteStations,
  sortStationsWithFavorites,
  type RadioDirectoryRecord,
} from './radioDirectory';

const SAMPLE_M3U = `#EXTM3U
#EXTINF:-1 tvg-id="9XM.in@SD" tvg-logo="https://example.com/9xm.png" group-title="Music",9XM (1080p)
https://wiselp.wiseplayout.com/9XM/master.m3u8
#EXTINF:-1 tvg-id="9XJalwa.in@SD" tvg-logo="https://example.com/jalwa.png" group-title="Music",9X Jalwa (1080p)
https://wiselp.wiseplayout.com/9X_Jalwa/master.m3u8
#EXTINF:-1 tvg-id="Aastha.in@HD" tvg-logo="https://example.com/aastha.png" group-title="Religious",Aastha HD (720p)
https://aasthaott.akamaized.net/110923/smil:aasthatv.smil/index.m3u8
#EXTINF:-1 tvg-id="Shraddha.in@SD" tvg-logo="https://example.com/shraddha.png" group-title="Religious",Shraddha MH One (720p)
https://example.com/shraddha/index.m3u8
#EXTINF:-1 tvg-id="SVBC.in@SD" tvg-logo="https://example.com/svbc.png" group-title="Religious",SVBC Telugu (720p)
https://example.com/svbc/index.m3u8
#EXTINF:-1 tvg-id="AajTak.in@HD" tvg-logo="https://example.com/aajtak.png" group-title="News",Aaj Tak HD (1080p)
#EXTVLCOPT:http-user-agent=Mozilla/5.0
https://feeds.intoday.in/aajtak/api/aajtakhd/master.m3u8
#EXTINF:-1 tvg-id="NDTV24x7.in@SD" tvg-logo="https://example.com/ndtv.png" group-title="News",NDTV 24x7 (720p)
https://example.com/ndtv24x7/master.m3u8
#EXTINF:-1 tvg-id="B4UBhojpuri.in@SD" tvg-logo="https://example.com/bhojpuri.png" group-title="Movies",B4U Bhojpuri (1080p)
https://cdnb4u.wiseplayout.com/B4U_Bhojpuri/master.m3u8
#EXTINF:-1 tvg-id="Blocked.in@SD" group-title="Music",Blocked Channel [Geo-blocked]
https://example.com/blocked.m3u8
`;

test('parseM3uPlaylist parses EXTINF entries, handles EXTVLCOPT, strips quality tags, and flags geo-blocked', () => {
  const parsed = parseM3uPlaylist(SAMPLE_M3U);
  assert.equal(parsed.length, 9);
  assert.equal(parsed[0].name, '9XM');
  assert.equal(parsed[5].name, 'Aaj Tak HD');
  assert.equal(parsed[5].userAgent, 'Mozilla/5.0');
  assert.equal(parsed[8].geoBlocked, true);
});

test('convertGithubM3uToAudioStations routes Music TV, Bhakti, News, and Bhojpuri as audio-only channels', () => {
  const parsed = parseM3uPlaylist(SAMPLE_M3U);
  const stations = convertGithubM3uToAudioStations(parsed, 'India');

  // Geo-blocked channel excluded
  assert.equal(stations.some((s) => s.name.includes('Blocked')), false);

  const nineXm = stations.find((s) => s.name === '9XM');
  assert.ok(nineXm);
  assert.equal(nineXm.sourceType, 'github-tv-audio');
  assert.ok(nineXm.categories?.includes('Hindi Music'));
  assert.ok(nineXm.categories?.includes('Music TV'));

  const aastha = stations.find((s) => s.name === 'Aastha HD');
  assert.ok(aastha);
  assert.equal(aastha.category, 'Bhakti');

  const shraddha = stations.find((s) => s.name === 'Shraddha MH One');
  assert.ok(shraddha);
  assert.equal(shraddha.category, 'Bhakti');

  const aajTak = stations.find((s) => s.name === 'Aaj Tak HD');
  assert.ok(aajTak);
  assert.equal(aajTak.category, 'News & Sports');

  const b4uBhojpuri = stations.find((s) => s.name === 'B4U Bhojpuri');
  assert.ok(b4uBhojpuri);
  assert.equal(b4uBhojpuri.category, 'Bhojpuri');
});

test('isAllIndiaRadioChannel and classifyRadioCategories place AIR channels in AIR and fitting categories', () => {
  assert.equal(isAllIndiaRadioChannel('AIR FM Gold Delhi'), true);
  assert.equal(isAllIndiaRadioChannel('Vividh Bharati National'), true);
  assert.equal(isAllIndiaRadioChannel('Akashvani Aradhana Bhakti'), true);

  const fmGold = classifyRadioCategories('AIR FM Gold Delhi', '', 'Hindi', 'fm', true, false);
  assert.ok(fmGold.categories.includes('All India Radio'));
  assert.ok(fmGold.categories.includes('Music FM'));
  assert.ok(fmGold.categories.includes('Hindi Music'));

  const airBhakti = classifyRadioCategories('AIR Aradhana Bhakti', '', 'Hindi', 'devotional', true, false);
  assert.ok(airBhakti.categories.includes('All India Radio'));
  assert.ok(airBhakti.categories.includes('Bhakti'));
});

test('filterAndSortRadioStations enforces Hindi-only Bhakti and ranks Hindi first in other categories', () => {
  const bhaktiStations: RadioDirectoryRecord[] = [
    {
      id: 'svbc',
      name: 'SVBC Devotional',
      frequency: 'TV AUDIO',
      category: 'Bhakti',
      categories: ['Bhakti'],
      language: 'Telugu',
      tagline: 'Telugu Bhakti',
      streamUrl: 'https://example.com/svbc.m3u8',
      accentFrom: '#111',
      accentTo: '#222',
    },
    {
      id: 'english-gospel',
      name: 'Peace Spiritual',
      frequency: 'TV AUDIO',
      category: 'Bhakti',
      categories: ['Bhakti'],
      language: 'English',
      tagline: 'English Devotional',
      streamUrl: 'https://example.com/eng.m3u8',
      accentFrom: '#111',
      accentTo: '#222',
    },
    {
      id: 'aastha',
      name: 'Aastha HD',
      frequency: 'TV AUDIO',
      category: 'Bhakti',
      categories: ['Bhakti'],
      language: 'Hindi',
      tagline: 'Hindi Bhakti',
      streamUrl: 'https://example.com/aastha.m3u8',
      accentFrom: '#111',
      accentTo: '#222',
    },
  ];

  assert.ok(getHindiPreferenceRank('Hindi', 'Aastha HD') < getHindiPreferenceRank('Telugu', 'SVBC'));
  const bhaktiSorted = filterAndSortRadioStations(bhaktiStations, 'Bhakti');
  assert.equal(bhaktiSorted.length, 1);
  assert.equal(bhaktiSorted[0].id, 'aastha');

  const newsStations: RadioDirectoryRecord[] = [
    {
      id: 'telugu-news',
      name: 'TV9 Telugu',
      frequency: 'TV AUDIO',
      category: 'News & Sports',
      categories: ['News & Sports'],
      language: 'Telugu',
      tagline: 'Telugu News',
      streamUrl: 'https://example.com/tv9.m3u8',
      accentFrom: '#111',
      accentTo: '#222',
    },
    {
      id: 'eng-news',
      name: 'NDTV 24x7',
      frequency: 'TV AUDIO',
      category: 'News & Sports',
      categories: ['News & Sports'],
      language: 'English',
      tagline: 'English News',
      streamUrl: 'https://example.com/ndtv.m3u8',
      accentFrom: '#111',
      accentTo: '#222',
    },
    {
      id: 'aajtak',
      name: 'Aaj Tak HD',
      frequency: 'TV AUDIO',
      category: 'News & Sports',
      categories: ['News & Sports'],
      language: 'Hindi',
      tagline: 'Hindi News',
      streamUrl: 'https://example.com/aajtak.m3u8',
      accentFrom: '#111',
      accentTo: '#222',
    },
  ];
  const newsSorted = filterAndSortRadioStations(newsStations, 'News & Sports');
  assert.equal(newsSorted[0].id, 'aajtak');
  assert.equal(newsSorted[1].id, 'eng-news');
  assert.equal(newsSorted[2].id, 'telugu-news');
});

test('classifyRadioCategories routes Pakistani music and ghazal channels into Pakistani Music', () => {
  const pk = classifyRadioCategories('Mast FM 103 Lahore', 'Pakistan', 'Urdu', 'pakistan music', false, false);
  assert.ok(pk.categories.includes('Pakistani Music'));
});

test('filterAndSortRadioStations preserves multiple YouTube Live channels with distinct video IDs', () => {
  const ytLive: RadioDirectoryRecord[] = [
    {
      id: 'ytlive-abc111',
      name: 'Hindi Bhakti Live 24/7',
      frequency: 'YT LIVE',
      category: 'YouTube Live',
      categories: ['YouTube Live', 'Bhakti'],
      language: 'Hindi',
      tagline: 'T-Series Bhakti · Audio-Only',
      streamUrl: 'https://www.youtube.com/watch?v=abc111',
      youtubeVideoId: 'abc111',
      viewsLabel: '12K watching',
      accentFrom: '#EA580C',
      accentTo: '#F59E0B',
      sourceType: 'youtube-live',
    },
    {
      id: 'ytlive-xyz222',
      name: 'Aaj Tak Hindi News Live',
      frequency: 'YT LIVE',
      category: 'YouTube Live',
      categories: ['YouTube Live', 'News & Sports'],
      language: 'Hindi',
      tagline: 'Aaj Tak · Audio-Only',
      streamUrl: 'https://www.youtube.com/watch?v=xyz222',
      youtubeVideoId: 'xyz222',
      viewsLabel: '48K watching',
      accentFrom: '#DC2626',
      accentTo: '#2563EB',
      sourceType: 'youtube-live',
    },
  ];
  const out = filterAndSortRadioStations(ytLive, 'YouTube Live');
  assert.equal(out.length, 2);
  assert.equal(out[0].youtubeVideoId, 'xyz222');
  assert.equal(out[1].youtubeVideoId, 'abc111');
  assert.equal(out[0].viewsLabel, '48K watching');
});

test('isBlockedMislabeledStream blocks proven Telugu Mastiii and mislabeled E24/Zeno/DASH streams', () => {
  assert.equal(
    isBlockedMislabeledStream('https://mumbai-edge.smartplaytv.in/MastiMusic/index.m3u8', 'Mastiii'),
    true
  );
  assert.equal(
    isBlockedMislabeledStream(
      'https://amg13643-amg13643c2-amgplt0016.playout.now3.amagi.tv/ts-eu-w1-n2/playlist/amg13643-amg13643c2-amgplt0016/playlist.m3u8',
      'E24 Bollywood Music'
    ),
    true
  );
  assert.equal(
    isBlockedMislabeledStream(
      'https://amg13643-amg13643c2-amgplt0016.playout.now3.amagi.tv/ts-eu-w1-n2/playlist/amg13643-amg13643c2-amgplt0016/playlist.m3u8',
      'News 24 Hindi Audio'
    ),
    false
  );
  assert.equal(isBlockedMislabeledStream('https://wiselp.wiseplayout.com/9XM/master.m3u8', '9XM'), false);
  assert.equal(isBlockedMislabeledStream('https://example.com/live/manifest.mpd', 'Vijay Takkar'), true);
});

test('parseM3uPlaylist ignores commas inside quoted http-user-agent attributes', () => {
  const m3u = `#EXTM3U
#EXTINF:-1 tvg-id="DDNews.in@HD" http-user-agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36" group-title="News",DD News HD (1080p)
https://fta.ektv.in/live/117/117_0.m3u8
`;
  const parsed = parseM3uPlaylist(m3u);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].name, 'DD News HD');
});

test('detectChannelLanguage keeps South Indian music channels out of Hindi Music', () => {
  assert.equal(detectChannelLanguage('ETV Beats', 'Music', '', 'India'), 'Telugu');
  assert.equal(detectChannelLanguage('Peppers TV', 'Music', '', 'India'), 'Tamil');
  assert.equal(detectChannelLanguage('Public Music', 'Music', '', 'India'), 'Kannada');
  assert.equal(detectChannelLanguage('9XM', 'Music', '', 'India'), 'Hindi');
  assert.equal(detectChannelLanguage('YRF Music', 'Music', '', 'India'), 'Hindi');
});

test('pickLowestBitrateHlsLevel chooses true lowest bitrate even when 1080p is listed first', () => {
  const levels = [
    { bitrate: 4000000 },
    { bitrate: 1000000 },
    { bitrate: 2500000 },
    { bitrate: 934000 },
    { bitrate: 502000 },
  ];
  assert.equal(pickLowestBitrateHlsLevel(levels), 4);
});

test('isBlockedMislabeledStream filters dead B4U :9981, 401 Zeno, Al-Duri, and Radio Pakistan Hyderabad', () => {
  assert.equal(
    isBlockedMislabeledStream('http://163.61.226.31:9981/stream/channelid/494430938?profile=pass', 'B4U Music'),
    true
  );
  assert.equal(
    isBlockedMislabeledStream('https://example.com/stream', 'Reading of Al-Duri from Abu Umar by Abdul Rashid'),
    true
  );
  assert.equal(
    isBlockedMislabeledStream('https://whmsonic.radio.gov.pk:8000/stream', 'Radio Pakistan Hyderabad'),
    true
  );
  assert.equal(isBlockedMislabeledStream('https://stream.zeno.fm/143d7gty24zuv', 'Bollywood Dil Se HD'), true);
});

test('favorite ordering puts favorites strictly on top and supports push-to-top, move up/down, and drag reorder', () => {
  const stations = [
    { id: 'st-1', name: 'A' },
    { id: 'st-2', name: 'B' },
    { id: 'air-fm-gold-delhi', name: 'AIR FM Gold Delhi' },
    { id: 'st-4', name: 'D' },
  ];

  let favs = ['st-4', 'air-fm-gold-delhi'];
  const sorted1 = sortStationsWithFavorites(stations, favs);
  assert.deepEqual(
    sorted1.map((s) => s.id),
    ['st-4', 'air-fm-gold-delhi', 'st-1', 'st-2']
  );

  favs = promoteFavoriteToTop(favs, 'air-fm-gold-delhi');
  assert.deepEqual(favs, ['air-fm-gold-delhi', 'st-4']);

  favs = moveFavoriteStation(favs, 'st-4', 'up');
  assert.deepEqual(favs, ['st-4', 'air-fm-gold-delhi']);

  favs = reorderFavoriteStations(['st-4', 'air-fm-gold-delhi', 'st-2'], 'st-2', 'st-4');
  assert.deepEqual(favs, ['st-2', 'st-4', 'air-fm-gold-delhi']);
});

test('formatCleanRadioSourceLabel outputs clean badges without raw YTTV or TV AUDIO jargon', () => {
  assert.equal(formatCleanRadioSourceLabel({ sourceType: 'air', frequency: '100.1 AIR' }), 'Akashvani');
  assert.equal(formatCleanRadioSourceLabel({ sourceType: 'youtube-live', frequency: 'YT LIVE' }), 'Live 24×7');
  assert.equal(formatCleanRadioSourceLabel({ sourceType: 'github-tv-audio', frequency: 'TV AUDIO' }), 'Live Audio');
  assert.equal(formatCleanRadioSourceLabel({ sourceType: 'radio', frequency: '98.3 FM' }), '98.3 FM');
});




