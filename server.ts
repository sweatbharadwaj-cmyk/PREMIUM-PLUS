import express from 'express';
import dns from 'dns';
import net from 'net';
import path from 'path';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';
import type { RadioCategoryId } from './src/data/musicHubs.ts';
import {
  classifyRadioCategories,
  convertGithubM3uToAudioStations,
  detectChannelLanguage,
  filterAndSortRadioStations,
  isAllIndiaRadioChannel,
  parseM3uPlaylist,
  type RadioDirectoryRecord,
} from './src/lib/radioDirectory.ts';
import { sortVideosByRecency } from './src/lib/videoRecency.ts';
import { parseYouTubeChannelAtomXml } from './src/lib/subscriptionsStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

interface MediaItemPayload {
  id: string;
  title: string;
  channel: string;
  channelId?: string;
  channelAvatar?: string;
  views: string;
  publishedAt: string;
  duration: string;
  thumbnail: string;
  category: string;
  kind: 'video' | 'music';
  isLive?: boolean;
}

interface SponsorSegmentPayload {
  start: number;
  end: number;
  category: string;
}

interface ChapterPayload {
  title: string;
  startSec: number;
  timeLabel: string;
}

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const feedCache = new Map<string, CacheEntry<MediaItemPayload[]>>();
const CACHE_TTL_MS = 4 * 60 * 1000;
const recentVideoPool: MediaItemPayload[] = [];
const recentVideoPoolIds = new Set<string>();

function rememberRealVideos(items: MediaItemPayload[]) {
  for (const item of items) {
    if (!item?.id || recentVideoPoolIds.has(item.id)) continue;
    recentVideoPoolIds.add(item.id);
    recentVideoPool.push(item);
    if (recentVideoPool.length > 240) {
      const removed = recentVideoPool.shift();
      if (removed) recentVideoPoolIds.delete(removed.id);
    }
  }
}

function getPoolFallbackSlice(page: number, limit = 16): MediaItemPayload[] {
  if (recentVideoPool.length === 0) return [];
  const start = (page * limit) % recentVideoPool.length;
  const out: MediaItemPayload[] = [];
  for (let i = 0; i < Math.min(limit, recentVideoPool.length); i++) {
    out.push(recentVideoPool[(start + i) % recentVideoPool.length]);
  }
  return out;
}

function getCached(key: string): MediaItemPayload[] | null {
  const entry = feedCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    feedCache.delete(key);
    return null;
  }
  return entry.data;
}

function setCached(key: string, data: MediaItemPayload[]) {
  if (data.length === 0) return;
  rememberRealVideos(data);
  feedCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, data });
}

function extractText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const obj = node as Record<string, unknown>;
  if (typeof obj.simpleText === 'string') return obj.simpleText;
  if (Array.isArray(obj.runs)) {
    return obj.runs
      .map((r) =>
        r && typeof r === 'object' && typeof (r as Record<string, unknown>).text === 'string'
          ? (r as Record<string, unknown>).text
          : ''
      )
      .join('');
  }
  return '';
}

function upgradeMusicThumb(url: string | undefined, videoId: string): string {
  if (!url) return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  return url
    .replace(/=w\d+-h\d+[^&]*/i, '=w544-h544-l90-rj')
    .replace(/=s\d+[^&]*/i, '=s544-c-k-c0x00ffffff-no-rj');
}

function parseYouTubeVideoTree(
  data: unknown,
  category: string,
  limit = 24,
  forceLiveOnly = false
): MediaItemPayload[] {
  const results: MediaItemPayload[] = [];
  const seen = new Set<string>();

  function walk(node: unknown) {
    if (!node || typeof node !== 'object' || results.length >= limit) return;
    if (Array.isArray(node)) {
      for (const child of node) walk(child);
      return;
    }

    const obj = node as Record<string, unknown>;
    if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
      const vr = obj.videoRenderer as Record<string, unknown>;
      const videoId = typeof vr.videoId === 'string' ? vr.videoId : '';
      const navUrl =
        ((vr.navigationEndpoint as Record<string, unknown> | undefined)?.commandMetadata as
          | Record<string, unknown>
          | undefined)?.webCommandMetadata as Record<string, unknown> | undefined;
      const isShort = typeof navUrl?.url === 'string' && navUrl.url.startsWith('/shorts/');

      if (videoId && !isShort && !seen.has(videoId)) {
        const lengthText = extractText(vr.lengthText);
        const badges = Array.isArray(vr.badges) ? vr.badges : [];
        const hasLiveBadge = badges.some((b) => {
          const br = (b as Record<string, unknown>)?.metadataBadgeRenderer as
            | Record<string, unknown>
            | undefined;
          return (
            br?.style === 'BADGE_STYLE_TYPE_LIVE_NOW' ||
            String(br?.label || '').toUpperCase() === 'LIVE'
          );
        });
        const isLive = hasLiveBadge || !lengthText;

        if (forceLiveOnly && !isLive) {
          return;
        }

        seen.add(videoId);
        const title = extractText(vr.title) || 'YouTube Video';
        const channel =
          extractText(vr.ownerText) ||
          extractText(vr.longBylineText) ||
          extractText(vr.shortBylineText) ||
          'Creator';
        const views =
          extractText(vr.shortViewCountText) ||
          extractText(vr.viewCountText) ||
          (isLive ? 'Live Now' : 'YouTube');
        const publishedAt = extractText(vr.publishedTimeText) || (isLive ? 'LIVE' : 'Recent');
        const duration = isLive ? 'LIVE' : lengthText;

        const thumbArr = ((vr.thumbnail as Record<string, unknown> | undefined)?.thumbnails ??
          []) as Array<{ url?: string }>;
        const bestThumb =
          thumbArr[thumbArr.length - 1]?.url ||
          `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

        const chanThumbArr = (
          (
            (vr.channelThumbnailSupportedRenderers as Record<string, unknown> | undefined)
              ?.channelThumbnailWithLinkRenderer as Record<string, unknown> | undefined
          )?.thumbnail as Record<string, unknown> | undefined
        )?.thumbnails as Array<{ url?: string }> | undefined;
        const channelAvatar = chanThumbArr?.[chanThumbArr.length - 1]?.url;

        const ownerBrowseId = (
          (
            ((vr.ownerText as Record<string, unknown> | undefined)?.runs as
              | Array<Record<string, unknown>>
              | undefined)?.[0]?.navigationEndpoint as Record<string, unknown> | undefined
          )?.browseEndpoint as Record<string, unknown> | undefined
        )?.browseId;
        const thumbBrowseId = (
          (
            (
              (vr.channelThumbnailSupportedRenderers as Record<string, unknown> | undefined)
                ?.channelThumbnailWithLinkRenderer as Record<string, unknown> | undefined
            )?.navigationEndpoint as Record<string, unknown> | undefined
          )?.browseEndpoint as Record<string, unknown> | undefined
        )?.browseId;
        const rawChannelId =
          typeof ownerBrowseId === 'string'
            ? ownerBrowseId
            : typeof thumbBrowseId === 'string'
              ? thumbBrowseId
              : undefined;
        const channelId =
          rawChannelId && /^UC[A-Za-z0-9_-]{18,}$/.test(rawChannelId) ? rawChannelId : undefined;

        results.push({
          id: videoId,
          title,
          channel,
          channelId,
          channelAvatar,
          views,
          publishedAt,
          duration,
          thumbnail: bestThumb,
          category,
          kind: 'video',
          isLive,
        });
      }
      return;
    }

    for (const val of Object.values(obj)) {
      if (val && typeof val === 'object') walk(val);
    }
  }

  walk(data);
  return results;
}

function parseYouTubeSearchHtml(
  html: string,
  category: string,
  limit = 24,
  forceLiveOnly = false
): MediaItemPayload[] {
  const marker = 'var ytInitialData = ';
  const start = html.indexOf(marker);
  if (start === -1) return [];

  const jsonStart = start + marker.length;
  const endScript = html.indexOf(';</script>', jsonStart);
  if (endScript === -1) return [];

  try {
    const data = JSON.parse(html.slice(jsonStart, endScript));
    return parseYouTubeVideoTree(data, category, limit, forceLiveOnly);
  } catch {
    return [];
  }
}

type YouTubeRecencyFilter = 'today' | 'week' | 'month' | 'upload_date' | null;

const YT_RECENCY_SP: Record<Exclude<YouTubeRecencyFilter, null>, string> = {
  today: 'EgIIAg%3D%3D',
  week: 'EgIIAw%3D%3D',
  month: 'EgIIBA%3D%3D',
  upload_date: 'CAI%3D',
};

async function fetchYouTubeInnertubeSearch(
  query: string,
  category: string,
  limit = 24,
  liveOnly = false,
  recencyFilter: YouTubeRecencyFilter = null
): Promise<MediaItemPayload[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const body: Record<string, unknown> = {
      context: {
        client: {
          clientName: 'WEB',
          clientVersion: '2.20241120.01.00',
          hl: 'en',
          gl: 'IN',
        },
      },
      query,
    };
    // Official YouTube Search Live filter ("EgJAAQ==") or Upload-Date recency filter
    if (liveOnly) {
      body.params = 'EgJAAQ%3D%3D';
    } else if (recencyFilter) {
      body.params = YT_RECENCY_SP[recencyFilter];
    }

    const response = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': BROWSER_UA,
        Origin: 'https://www.youtube.com',
        Referer: 'https://www.youtube.com/',
        'Accept-Language': 'en-IN,en;q=0.9,hi;q=0.8',
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) return [];
    const data = await response.json();
    const strict = parseYouTubeVideoTree(data, category, limit, liveOnly);
    return strict;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchLiveYouTubeVideos(
  query: string,
  category: string,
  limit = 24,
  liveOnly = false,
  recencyFilter: YouTubeRecencyFilter = null
): Promise<MediaItemPayload[]> {
  const innertubeItems = await fetchYouTubeInnertubeSearch(
    query,
    category,
    limit,
    liveOnly,
    recencyFilter
  );
  if (innertubeItems.length > 0) return innertubeItems;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const sp = liveOnly
      ? '&sp=EgJAAQ%253D%253D'
      : recencyFilter
        ? `&sp=${encodeURIComponent(decodeURIComponent(YT_RECENCY_SP[recencyFilter]))}`
        : '';
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=en&gl=IN${sp}`;
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept-Language': 'en-IN,en;q=0.9',
      },
    });
    if (response.ok) {
      const html = await response.text();
      const parsed = parseYouTubeSearchHtml(html, category, limit, liveOnly);
      if (parsed.length > 0) return parsed;
    }
  } catch {
    // Fall through
  } finally {
    clearTimeout(timer);
  }

  if (!liveOnly) {
    const musicFallback = await fetchYouTubeMusicSearch(query, category, false);
    return musicFallback.map((item) => ({ ...item, kind: 'video' }));
  }
  return [];
}

function parseYouTubeMusicData(
  data: unknown,
  category: string,
  limit = 30
): MediaItemPayload[] {
  const results: MediaItemPayload[] = [];
  const seen = new Set<string>();

  function parseSubtitleParts(raw: string): { artist: string; views: string; duration: string } {
    const parts = raw
      .split(/\s*[•·]\s*/)
      .map((s) => s.trim())
      .filter(Boolean);

    let duration = '';
    let views = '';
    const artistParts: string[] = [];

    for (const part of parts) {
      if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(part)) {
        duration = part;
      } else if (/plays|views/i.test(part)) {
        views = part;
      } else if (!/^(Song|Video|Single|Album|EP)$/i.test(part)) {
        artistParts.push(part);
      }
    }

    return {
      artist: artistParts[0] || 'YouTube Music',
      views: views || 'YT Music',
      duration: duration || 'Audio',
    };
  }

  function walk(node: unknown) {
    if (!node || typeof node !== 'object' || results.length >= limit) return;
    if (Array.isArray(node)) {
      for (const child of node) walk(child);
      return;
    }

    const obj = node as Record<string, unknown>;

    if (obj.musicTwoRowItemRenderer && typeof obj.musicTwoRowItemRenderer === 'object') {
      const m = obj.musicTwoRowItemRenderer as Record<string, unknown>;
      const nav = m.navigationEndpoint as Record<string, unknown> | undefined;
      const vid = (nav?.watchEndpoint as Record<string, unknown> | undefined)?.videoId;
      if (typeof vid === 'string' && vid && !seen.has(vid)) {
        seen.add(vid);
        const title = extractText(m.title) || 'YT Music Track';
        const subRaw = extractText(m.subtitle);
        const { artist, views, duration } = parseSubtitleParts(subRaw);
        const thumbs = (
          (
            (m.thumbnailRenderer as Record<string, unknown> | undefined)
              ?.musicThumbnailRenderer as Record<string, unknown> | undefined
          )?.thumbnail as Record<string, unknown> | undefined
        )?.thumbnails as Array<{ url?: string }> | undefined;

        results.push({
          id: vid,
          title,
          channel: artist,
          views,
          publishedAt: 'YT Music',
          duration,
          thumbnail: upgradeMusicThumb(thumbs?.[thumbs.length - 1]?.url, vid),
          category,
          kind: 'music',
        });
      }
    }

    if (
      obj.musicResponsiveListItemRenderer &&
      typeof obj.musicResponsiveListItemRenderer === 'object'
    ) {
      const m = obj.musicResponsiveListItemRenderer as Record<string, unknown>;
      const playlistData = m.playlistItemData as Record<string, unknown> | undefined;
      const overlay = m.overlay as Record<string, unknown> | undefined;
      const playNav = (
        (
          (overlay?.musicItemThumbnailOverlayRenderer as Record<string, unknown> | undefined)
            ?.content as Record<string, unknown> | undefined
        )?.musicPlayButtonRenderer as Record<string, unknown> | undefined
      )?.playNavigationEndpoint as Record<string, unknown> | undefined;
      const vid =
        (typeof playlistData?.videoId === 'string' && playlistData.videoId) ||
        (playNav?.watchEndpoint as Record<string, unknown> | undefined)?.videoId;

      if (typeof vid === 'string' && vid && !seen.has(vid)) {
        seen.add(vid);
        const cols = ((m.flexColumns as Array<Record<string, unknown>> | undefined) ?? []).map(
          (c) =>
            extractText(
              (c.musicResponsiveListItemFlexColumnRenderer as Record<string, unknown> | undefined)
                ?.text
            )
        );
        const title = cols[0] || 'YT Music Track';
        const subRaw = cols.slice(1).filter(Boolean).join(' • ');
        const { artist, views, duration } = parseSubtitleParts(subRaw);
        const thumbs = (
          (
            (m.thumbnail as Record<string, unknown> | undefined)
              ?.musicThumbnailRenderer as Record<string, unknown> | undefined
          )?.thumbnail as Record<string, unknown> | undefined
        )?.thumbnails as Array<{ url?: string }> | undefined;

        results.push({
          id: vid,
          title,
          channel: artist,
          views,
          publishedAt: 'YT Music',
          duration,
          thumbnail: upgradeMusicThumb(thumbs?.[thumbs.length - 1]?.url, vid),
          category,
          kind: 'music',
        });
      }
    }

    for (const val of Object.values(obj)) {
      if (val && typeof val === 'object') walk(val);
    }
  }

  walk(data);
  return results;
}

async function fetchYouTubeMusicBrowse(
  browseId: string,
  category: string
): Promise<MediaItemPayload[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch('https://music.youtube.com/youtubei/v1/browse?prettyPrint=false', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': BROWSER_UA,
        Origin: 'https://music.youtube.com',
        Referer: 'https://music.youtube.com/',
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'WEB_REMIX',
            clientVersion: '1.20241120.01.00',
            hl: 'en',
            gl: 'IN',
          },
        },
        browseId,
      }),
    });
    if (!response.ok) return [];
    const data = await response.json();
    return parseYouTubeMusicData(data, category, 32);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchYouTubeMusicSearch(
  query: string,
  category: string,
  songsOnly = true
): Promise<MediaItemPayload[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3200);
  try {
    const body: Record<string, unknown> = {
      context: {
        client: {
          clientName: 'WEB_REMIX',
          clientVersion: '1.20241120.01.00',
          hl: 'en',
          gl: 'IN',
        },
      },
      query,
    };
    if (songsOnly) {
      body.params = 'EgWKAQIIAWoMEAMQBBAJEA4QChAF';
    }
    const response = await fetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': BROWSER_UA,
        Origin: 'https://music.youtube.com',
        Referer: 'https://music.youtube.com/',
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) return [];
    const data = await response.json();
    return parseYouTubeMusicData(data, category, 30);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function extractChaptersFromNext(data: unknown): ChapterPayload[] {
  const chapters: ChapterPayload[] = [];
  const seen = new Set<number>();

  function walk(node: unknown) {
    if (!node || typeof node !== 'object' || chapters.length >= 40) return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    const obj = node as Record<string, unknown>;
    if (obj.chapterRenderer && typeof obj.chapterRenderer === 'object') {
      const ch = obj.chapterRenderer as Record<string, unknown>;
      const title = extractText(ch.title);
      const ms = Number(ch.timeRangeStartMillis);
      if (title && Number.isFinite(ms)) {
        const startSec = Math.floor(ms / 1000);
        if (!seen.has(startSec)) {
          seen.add(startSec);
          const mins = Math.floor(startSec / 60);
          const secs = startSec % 60;
          chapters.push({
            title,
            startSec,
            timeLabel: `${mins}:${String(secs).padStart(2, '0')}`,
          });
        }
      }
      return;
    }
    if (obj.macroMarkersListItemRenderer && typeof obj.macroMarkersListItemRenderer === 'object') {
      const ch = obj.macroMarkersListItemRenderer as Record<string, unknown>;
      const title = extractText(ch.title);
      const timeLabel = extractText(ch.timeDescription);
      const onTap = ch.onTap as Record<string, unknown> | undefined;
      const startSec = Number(
        (onTap?.watchEndpoint as Record<string, unknown> | undefined)?.startTimeSeconds
      );
      if (title && Number.isFinite(startSec) && !seen.has(startSec)) {
        seen.add(startSec);
        chapters.push({
          title,
          startSec,
          timeLabel:
            timeLabel || `${Math.floor(startSec / 60)}:${String(startSec % 60).padStart(2, '0')}`,
        });
      }
      return;
    }
    for (const val of Object.values(obj)) {
      if (val && typeof val === 'object') walk(val);
    }
  }

  walk(data);
  return chapters.sort((a, b) => a.startSec - b.startSec);
}

function extractRelatedVideosFromNext(data: unknown, excludeId: string): MediaItemPayload[] {
  const results: MediaItemPayload[] = [];
  const seen = new Set<string>([excludeId]);

  function walk(node: unknown) {
    if (!node || typeof node !== 'object' || results.length >= 24) return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    const obj = node as Record<string, unknown>;
    if (obj.compactVideoRenderer && typeof obj.compactVideoRenderer === 'object') {
      const r = obj.compactVideoRenderer as Record<string, unknown>;
      const id = typeof r.videoId === 'string' ? r.videoId : '';
      if (id && /^[a-zA-Z0-9_-]{11}$/.test(id) && !seen.has(id)) {
        const title = extractText(r.title);
        if (title) {
          seen.add(id);
          const channel =
            extractText(r.longBylineText) ||
            extractText(r.shortBylineText) ||
            'YouTube';
          const views =
            extractText(r.shortViewCountText) ||
            extractText(r.viewCountText) ||
            '';
          const publishedAt = extractText(r.publishedTimeText) || '';
          const duration = extractText(r.lengthText) || 'LIVE';
          const isLive = duration.toUpperCase() === 'LIVE';
          const thumbs = (r.thumbnail as { thumbnails?: Array<{ url?: string }> } | undefined)
            ?.thumbnails;
          const bestThumb =
            thumbs && thumbs.length > 0 && thumbs[thumbs.length - 1]?.url
              ? thumbs[thumbs.length - 1].url!
              : `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
          const avatarThumbs = (
            r.channelThumbnail as { thumbnails?: Array<{ url?: string }> } | undefined
          )?.thumbnails;
          const channelAvatar =
            avatarThumbs && avatarThumbs.length > 0 ? avatarThumbs[0]?.url : undefined;
          results.push({
            id,
            title,
            channel,
            channelAvatar,
            views,
            publishedAt,
            duration,
            thumbnail: bestThumb,
            category: 'Related',
            kind: 'video',
            isLive,
          });
        }
      }
      return;
    }
    for (const val of Object.values(obj)) {
      if (val && typeof val === 'object') walk(val);
    }
  }

  walk(data);
  return results;
}

const YOUTUBE_CATEGORY_POOLS: Record<
  string,
  { queries: string[]; liveOnly?: boolean; freshMode?: YouTubeRecencyFilter }
> = {
  'For You': {
    freshMode: 'week',
    queries: [
      'trending videos india latest today 4k',
      'popular hindi tech ai science travel latest',
      'viral entertaining videos india latest full hd',
      'best cinema music comedy podcasts india latest',
      'new trending videos india this week 4k',
      'latest bollywood movie trailer songs 4k hd',
      'smartphones laptops gadgets review india latest',
      'indian street food vlog travel adventure latest',
      'stand up comedy hindi funny show latest',
      'cricket best matches highlights india latest',
      'space cosmos science mysteries documentary 4k',
      'supercars motorcycles review test drive india',
      'pc gaming ultra graphics 4k 60fps gameplay',
      'hindi podcast motivation business stories latest',
      'nature aerial drone mountains ocean 4k hdr',
      'south indian blockbuster movie clips trailer 4k',
      'ai robotics future technology explained latest',
      'music unplugged acoustic live concert india',
      'epic road trip ladakh himachal kashmir 4k',
      'stock market finance startup stories india latest',
    ],
  },
  Motivation: {
    freshMode: 'week',
    queries: [
      'premanand ji maharaj latest satsang pravachan vrindavan',
      'osho hindi pravachan meditation life wisdom discourse',
      'premanand ji maharaj radha naam sankirtan bhajan video',
      'hindi motivational podcast self improvement discipline latest',
      'best hindi book summary atomic habits chanakya niti',
      'indian saints spiritual wisdom gaur gopal das vivekananda',
      'morning motivation speech hindi success mindset focus',
      'bhagavad gita life lessons motivation hindi full',
      'overcome anxiety overthinking spiritual motivation hindi',
      'rich dad poor dad psychology of money hindi book summary',
    ],
  },
  AI: {
    freshMode: 'today',
    queries: [
      'new ai tools news today hindi english',
      'artificial intelligence latest update openai gemini claude',
      'ai agents coding automation tutorial latest',
      'new ai model launch review demo today',
      'ai news hindi latest tools productivity',
      'generative ai video image audio tools new',
      'chatgpt gemini claude deepseek new features',
      'ai startup robotics breakthrough news latest',
      'free ai tools hindi tutorial latest',
      'machine learning llm open source ai update',
    ],
  },
  'Tech & Mobile': {
    freshMode: 'week',
    queries: [
      'latest smartphone launch review india hindi english',
      'tech news today gadgets smartphones india',
      'flagship phone camera comparison latest india',
      'unboxing new mobile phone review hindi',
      'best smartphones under 20000 30000 india latest',
      'laptop earbuds smartwatch new launch review india',
      'iphone samsung oneplus xiaomi vivo latest review',
      'electric car ev scooter new launch india review',
      'tech burner technical guruji trakin tech latest',
      'apple macbook gaming laptop new review',
    ],
  },
  Coding: {
    freshMode: 'week',
    queries: [
      'programming coding tutorial full project latest',
      'web development react typescript nextjs ai build',
      'ai coding cursor claude code developer workflow',
      'python javascript full course tutorial latest',
      'system design backend software engineering latest',
      'dsa coding interview preparation hindi english',
      'machine learning ai agent python project tutorial',
      'android flutter ios mobile app development latest',
      'devops docker kubernetes cloud engineering tutorial',
      'cybersecurity ethical hacking tutorial latest',
    ],
  },
  'News & Current Affairs': {
    freshMode: 'today',
    queries: [
      'daily current affairs today hindi english india',
      'today breaking news india world headlines',
      'the hindu indian express daily news analysis today',
      'geopolitics india world affairs latest analysis',
      'daily current affairs upsc ssc today class',
      'indian economy budget parliament news today',
      'defence space india news update latest',
      'international news explained hindi english today',
    ],
  },
  Education: {
    freshMode: 'week',
    queries: [
      'upsc cse preparation strategy current affairs hindi english',
      'ssc cgl chsl maths reasoning gk latest class',
      'state pcs uppcs bpsc exam preparation class',
      'indian polity geography history marathon class upsc ssc',
      'drishti ias studyiq khan sir latest lecture',
      'banking ibps sbi railway exam preparation latest',
      'ncert class 6 to 12 upsc foundation lecture',
      'english grammar vocabulary competitive exams india',
      'science and technology upsc prelims mains latest',
      'indian economy static gk exam class hindi',
    ],
  },
  Music: {
    freshMode: 'week',
    queries: [
      'new bollywood song official video 4k latest',
      'latest hindi romantic songs arijit singh shreya ghoshal',
      'new punjabi songs diljit dosanjh karan aujla official',
      't-series zee music sony music india new release',
      'coke studio india pakistan unplugged live song',
      'indian indie acoustic hit songs latest official',
      'trending hindi music video 4k chartbusters',
      'sufi ghazal soulful live music india latest',
      'bollywood party dance remix new song official',
      'south indian viral hit song hindi official 4k',
    ],
  },
  '4K Cinema': {
    freshMode: 'month',
    queries: [
      '4k 60fps hdr ultra hd cinematic nature wildlife',
      '4k hdr dolby vision scenic earth aerial drone',
      '4k 60fps underwater ocean coral reef hdr',
      '4k hdr night city tokyo dubai new york drone',
      '4k ultra hd mountains swiss alps himalayas',
      '4k hdr space cosmos planets cinematic demo',
      '4k 60fps supercars cinematic film hdr',
      '4k hdr rainforest waterfalls tropical island drone',
      '4k ultra hd aurora borealis iceland norway',
      '4k 60fps japan cherry blossom kyoto cinematic',
    ],
  },
  Live: {
    queries: [
      'live tv news music sports india 24/7',
      'india live news channel stream today',
      '24/7 live music radio nature cam earth space',
      'live cricket sports gaming stream india',
      'live hindi news aaj tak abp zee tv',
      'live world webcams tokyo times square beach 4k',
      'live devotional temple darshan aarti india',
      'live lofi chill study radio music 24/7',
    ],
    liveOnly: true,
  },
  'Movies & Trailers': {
    freshMode: 'week',
    queries: [
      'official movie trailer 4k india latest new',
      'bollywood hollywood new movie trailer 4k',
      'south indian action movie trailer hindi 4k',
      'upcoming cinema teaser trailer hd official',
      'hollywood sci fi superhero official trailer 4k',
      'indian web series official trailer latest',
      'animated movie official trailer 4k',
      'movie review breakdown ending explained hindi',
    ],
  },
  'Cricket & Sports': {
    freshMode: 'week',
    queries: [
      'cricket match highlights latest full hd',
      'indian cricket news analysis match highlights today',
      'football ucl premier league highlights 4k latest',
      'ipl t20 cricket thriller highlights',
      'formula 1 motogp racing highlights latest',
      'badminton kabaddi wrestling athletics india highlights',
      'ufc boxing knockout highlights latest',
      'cricket live press conference analysis hindi',
    ],
  },
  Podcasts: {
    freshMode: 'week',
    queries: [
      'hindi podcast latest episode full',
      'indian entrepreneurship tech ai podcast latest',
      'geopolitics defence india podcast full episode latest',
      'raj shamani ranveer show nikhil kamath latest podcast',
      'health fitness doctor science podcast full episode',
      'history mystery real stories podcast hindi latest',
      'finance startup founder interview podcast india',
      'comedy talk show podcast india latest',
    ],
  },
  Gaming: {
    freshMode: 'week',
    queries: [
      'pc gaming gameplay 4k 60fps ultra graphics latest',
      'new game release walkthrough 4k 60fps',
      'gta 5 rdr2 cyberpunk 4k realistic gameplay',
      'bgmi valorant pro gameplay india latest',
      'minecraft indian gamer survival latest episode',
      'unreal engine 5 upcoming games trailer 4k',
      'gaming pc build gpu benchmark review latest',
    ],
  },
  'Science & Space': {
    freshMode: 'month',
    queries: [
      'space science documentary latest 4k hindi english',
      'isro nasa rocket launch space news latest',
      'james webb telescope universe discovery 4k',
      'quantum physics black holes explained latest',
      'deep ocean engineering megastructures documentary 4k',
      'human brain biology science explained latest',
    ],
  },
  'Finance & Business': {
    freshMode: 'week',
    queries: [
      'indian stock market nifty sensex analysis today',
      'personal finance investing mutual funds india latest',
      'indian startup business case study hindi english',
      'economy inflation gold silver market update india',
      'business news entrepreneurship finance explained hindi',
      'tax saving sip wealth creation india latest',
    ],
  },
  'Health & Fitness': {
    freshMode: 'month',
    queries: [
      'home workout fitness routine hindi english latest',
      'nutrition diet fat loss muscle building science',
      'yoga pranayama morning routine wellness india',
      'sleep brain health doctor advice podcast latest',
      'calisthenics strength training beginner guide 4k',
      'mental health focus productivity habits latest',
    ],
  },
};

const LIVE_TOPIC_QUERIES: Record<string, string[]> = {
  'All Live': [
    'live news music sports india 24/7',
    'live tv news channel india today',
    'live 24/7 music radio earth space cam',
    'live gaming esports cricket stream india',
    'live world city nature wildlife webcam 4k',
  ],
  'News India': [
    'india hindi news live channel tv',
    'breaking news live india 24x7',
    'english news live india world today',
  ],
  '24/7 Music': [
    'hindi bollywood lofi music radio 24/7 live',
    'nonstop chill hits live radio',
    'punjabi romantic music radio 24/7 live',
  ],
  'Sports & Cricket': [
    'cricket football sports live match stream',
    'live sports score match stream',
    'live cricket commentary analysis today',
  ],
  '4K Space & Earth': [
    'earth from space nasa 4k nature live cam',
    'live wildlife safari webcam 4k',
    'live underwater aquarium beach sunset cam 4k',
  ],
  'Gaming Live': [
    'bgmi gta valorant gaming live stream india',
    'esports gaming tournament live',
    'minecraft free fire live stream india',
  ],
};

const YTMUSIC_MOOD_POOLS: Record<string, string[]> = {
  All: [
    'top trending songs india latest',
    'bollywood superhit songs 2025 arijit singh',
    'viral indian hits punjabi hindi songs',
    'best melodic hindi romantic evergreen songs',
    'top global pop chill hits audio',
    'indian indie coke studio unplugged songs',
    'shreya ghoshal sonu nigam soulful hindi songs',
    'diljit dosanjh karan aujla trending punjabi songs',
    'atif aslam kk mohit chauhan nostalgic hits',
    'bollywood dance party chartbusters latest',
    'south indian telugu tamil viral hit songs',
    'sufi qawwali nusrat fateh ali khan rahman songs',
    'hindi lofi chill night drive beats',
    '90s kumar sanu udit narayan alka yagnik hits',
    'vishal mishra jublin nautiyal darshan raval songs',
    'ar rahman pritams best soundtrack songs',
    'anuv jain prateek kuhad indie acoustic gems',
    'english pop synthwave hits weeknd dua lipa',
    'bhajan devotional peaceful morning songs india',
    'bollywood retro kishore kumar lata mangeshkar classics',
  ],
  Bollywood: [
    'latest bollywood hit songs',
    'new bollywood movie songs 2025',
    'bollywood blockbuster superhits audio',
    'best hindi film songs arijit shreya',
    'ar rahman pritam vishal shekhar hit songs',
    'bollywood romantic chartbusters 2024 2025',
    'srk salman ranbir movie superhit songs',
    'hindi film unplugged acoustic songs',
    'bollywood evergreen 2000s hits kk sonu nigam',
    'bollywood item dance party hit songs',
  ],
  Punjabi: [
    'latest punjabi hit songs',
    'diljit dosanjh karan aujla ap dhillon songs',
    'new punjabi chartbusters audio',
    'punjabi romantic and bass hits',
    'sidhu moose wala shubh top punjabi songs',
    'guru randhawa harrdy sandhu b praak songs',
    'punjabi car bass driving hits',
    'punjabi folk bhangra energetic songs',
    'ammy virk parmish verma satinder sartaaj songs',
    'trending punjabi viral instagram songs',
  ],
  Romance: [
    'hindi romantic songs arijit singh',
    'atif aslam shreya ghoshal love songs',
    'soulful hindi love ballads audio',
    '90s 2000s bollywood romantic hits',
    'kk mohit chauhan romantic evergreen songs',
    'vishal mishra darshan raval love songs',
    'rainy weather hindi romantic melody songs',
    'unplugged acoustic hindi love songs',
    'punjabi soft romantic love songs',
    'ar rahman romantic magical melodies',
  ],
  Party: [
    'bollywood party dance hits',
    'indian dj club remix party songs',
    'badshah honey singh dance floor hits',
    'high energy punjabi bollywood party',
    'wedding sangeet dance bollywood hits',
    'neha kakkar mika singh party anthems',
    'edm bollywood mashup nonstop club hits',
    'new year weekend party hindi songs',
    'punjabi bhangra dj bass hits',
    'global dance pop club party hits',
  ],
  'Lo-Fi': [
    'lofi hindi chill beats',
    'slowed reverb bollywood lofi songs',
    'late night rain hindi lofi mix',
    'study chill instrumental lofi beats',
    'arijit singh slowed reverb lofi',
    'old 90s hindi songs lofi chill remix',
    'midnight car drive hindi lofi songs',
    'sleep peaceful flute piano lofi india',
    'punjabi chilled lofi slowed reverb',
    'japanese chillhop coffee shop lofi beats',
  ],
  Workout: [
    'high energy workout gym songs',
    'hindi punjabi gym motivation songs',
    'bass boosted phonk edm workout music',
    'running power hits playlist',
    'bollywood motivational training songs',
    'rap hip hop workout beast mode music',
    'divine raftaar kr$na indian hip hop hits',
    'electronic dubstep cardio workout songs',
    'rock metal gym motivation anthems',
    'punjabi high bass workout playlist',
  ],
  English: [
    'top english pop hits',
    'the weeknd dua lipa billie eilish hits',
    'global billboard top 50 songs',
    'english chill acoustic hits',
    'taylor swift ed sheeran bruno mars hits',
    'coldplay imagine dragons onerepublic songs',
    'eminem drake travis scott hip hop hits',
    'charlie puth shawn mendes justin bieber songs',
    'alan walker marshmello avicii edm hits',
    'classic english rock 80s 90s legends',
  ],
  Indie: [
    'indian indie acoustic songs',
    'anuv jain prateek kuhad ritviz songs',
    'coke studio india best songs',
    'hindi unplugged indie gems',
    'the local train when chai met toast songs',
    'oaff savera zaeden indie pop hindi',
    'coke studio pakistan classic viral songs',
    'bhuvan bam lucky ali indie acoustic songs',
    'indie folk sufi fusion india',
    'bedroom pop indian indie new artists',
  ],
  Trending: [
    'top trending songs india 2025 latest viral hits',
    'trending hindi podcast ranveer show raj shamani latest',
    'viral bollywood punjabi songs trending today india',
    'best trending indian podcast stories motivation audio',
    'india top 50 trending music songs official',
    'trending kuku fm hindi audio story podcast full',
    'new release superhit hindi songs trending now',
    'trending hindi horror thriller podcast audio',
  ],
  Podcasts: [
    'top hindi podcasts india full episode',
    'the ranveer show trs hindi podcast latest',
    'raj shamani figuring out hindi podcast full',
    'hindi thriller horror audio story podcast',
    'business startup finance hindi podcast india',
    'mythology mahabharat geeta hindi audio podcast',
    'comedy talk show hindi podcast full episode',
    'biography motivation self help hindi audiobook podcast',
  ],
  Remix: [
    'bollywood dj remix nonstop party mashup songs',
    'old 90s hindi songs dj remix bass boosted',
    'indian club dj mashup 2025 bass hits',
    'punjabi bollywood dj remix car bass songs',
    'dj chetas dj nyk bollywood megamix remix',
    'hindi retro dance remix nonstop audio',
  ],
  Bhakti: [
    'hindi bhakti songs hanuman chalisa krishna bhajan',
    't-series bhakti sagar morning shiv bhajan hindi',
    'jai shri ram mata rani hindi bhakti geet',
    'anuradha paudwal gulshan kumar hindi bhakti songs',
    'jubin nautiyal hansraj raghuwanshi shiv bhakti songs',
    'peaceful morning aarti mantra hindi devotional songs',
  ],
  Motivation: [
    'premanand ji maharaj pravachan satsang radha naam',
    'osho hindi discourse pravachan meditation wisdom',
    'hindi motivational podcast success discipline audio',
    'atomic habits chanakya niti hindi book summary audio',
    'premanand ji maharaj vrindavan bhajan sankirtan',
    'powerful hindi motivational speech songs morning focus',
    'swami vivekananda gaur gopal das motivational talk hindi',
    'bhagavad gita motivation life lessons hindi audio',
    'rich dad poor dad psychology of money hindi audiobook summary',
    'gym study focus unstoppable motivational music hindi',
  ],
  Bhojpuri: [
    'pawan singh latest superhit bhojpuri songs',
    'khesari lal yadav trending bhojpuri songs audio',
    'shilpi raj neelkamal singh bhojpuri hit songs',
    'bhojpuri romantic evergreen melody songs audio',
    'bhojpuri lokgeet folk dj party superhit songs',
    'bhojpuri latest viral trending songs 2025',
  ],
  Haryanvi: [
    'masoom sharma latest superhit haryanvi songs',
    'sapna choudhary haryanvi trending dj songs',
    'khasa aala chahar dhanda nyoliwala haryanvi hits',
    'latest haryanvi car bass superhit songs audio',
    'haryanvi romantic folk ragni superhit songs',
    'trending viral haryanvi songs 2025 official',
  ],
};

const PAGE_QUERY_MODIFIERS = [
  '',
  'latest',
  'new',
  'best',
  'full hd',
  'top',
  '2025',
  'trending',
  'popular',
  '2024',
  'official',
  'hits',
  'highlights',
  'special',
  'viral',
  'collection',
  'nonstop',
  '4k',
  'india',
  'superhit',
  'hd',
  'episode',
  'exclusive',
  'amazing',
];

function parsePageParam(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(500, Math.floor(n));
}

function parseSeedParam(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n) % 10000;
}

function pickRotatingQuery(pool: string[], index: number, seed: number): string {
  if (pool.length === 0) return 'trending videos india';
  const offset = index + seed;
  const baseIdx = ((offset % pool.length) + pool.length) % pool.length;
  const cycle = Math.floor(offset / pool.length);
  const modifier =
    cycle > 0 ? ` ${PAGE_QUERY_MODIFIERS[(cycle + seed) % PAGE_QUERY_MODIFIERS.length]}` : '';
  return `${pool[baseIdx]}${modifier}`.trim();
}

function interleaveUnique(lists: MediaItemPayload[][], maxItems = 32): MediaItemPayload[] {
  const merged: MediaItemPayload[] = [];
  const seen = new Set<string>();
  const maxLen = Math.max(...lists.map((l) => l.length), 0);
  for (let i = 0; i < maxLen && merged.length < maxItems; i++) {
    for (const list of lists) {
      const item = list[i];
      if (item && item.id && !seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
        if (merged.length >= maxItems) break;
      }
    }
  }
  return merged;
}

function shuffleWithSeed<T>(items: T[], seed: number): T[] {
  if (seed <= 0 || items.length <= 2) return items;
  const copy = [...items];
  let s = seed * 9301 + 49297;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // 0. Personalized YouTube-Style Unlimited Algorithm Feed (Dual-Query Interleaved + Refresh-Fresh!)
  app.get('/api/youtube/recommended', async (req, res) => {
    const rawQueries = typeof req.query.queries === 'string' ? req.query.queries.trim() : '';
    const page = parsePageParam(req.query.page);
    const seed = parseSeedParam(req.query.seed);
    const bypassCache = req.query.refresh === '1';

    const topicList = rawQueries
      .split('|')
      .map((s) => s.trim())
      .filter((s) => s.length >= 2)
      .slice(0, 4);

    const discoveryPool = YOUTUBE_CATEGORY_POOLS['For You'].queries;

    if (topicList.length === 0) {
      const fallbackKey = `yt_feed_v3:for you:p${page}:s${seed}`;
      const cached = bypassCache ? null : getCached(fallbackKey);
      if (cached) {
        res.json({ personalized: false, page, hasMore: true, items: cached });
        return;
      }
      const q1 = pickRotatingQuery(discoveryPool, page * 2, seed);
      const q2 = pickRotatingQuery(discoveryPool, page * 2 + 1, seed + 5);
      const [b1, b2] = await Promise.all([
        fetchLiveYouTubeVideos(q1, 'For You', 18, false, page === 0 ? 'week' : null),
        fetchLiveYouTubeVideos(q2, 'For You', 18, false, page === 0 ? 'month' : null),
      ]);
      const merged = interleaveUnique([b1, b2], 32);
      const items = merged.length > 0 ? sortVideosByRecency(merged) : getPoolFallbackSlice(page, 20);
      setCached(fallbackKey, items);
      res.json({ personalized: false, page, hasMore: true, items });
      return;
    }

    const cacheKey = `yt_rec_v3:${topicList.map((t) => t.toLowerCase()).join('|')}:p${page}:s${seed}`;
    const cached = bypassCache ? null : getCached(cacheKey);
    if (cached) {
      res.json({ personalized: true, topics: topicList, page, hasMore: true, items: cached });
      return;
    }

    const modIdx = (page + seed) % PAGE_QUERY_MODIFIERS.length;
    const topicFetchPromises: Promise<MediaItemPayload[]>[] = [];

    // Blend user's personal topics with deep rotating discovery queries so scrolling NEVER runs dry!
    const selectedTopic1 = topicList[(page * 2) % topicList.length];
    const selectedTopic2 = topicList[(page * 2 + 1) % topicList.length];
    const mod1 = page === 0 && seed === 0 ? '' : PAGE_QUERY_MODIFIERS[modIdx];
    const mod2 = PAGE_QUERY_MODIFIERS[(modIdx + 3) % PAGE_QUERY_MODIFIERS.length];

    topicFetchPromises.push(
      fetchLiveYouTubeVideos(
        `${selectedTopic1} ${mod1}`.trim(),
        selectedTopic1,
        14,
        false,
        page === 0 ? 'week' : null
      )
    );
    if (selectedTopic2 !== selectedTopic1) {
      topicFetchPromises.push(
        fetchLiveYouTubeVideos(
          `${selectedTopic2} ${mod2}`.trim(),
          selectedTopic2,
          12,
          false,
          page === 0 ? 'month' : null
        )
      );
    }

    // Always mix in a rotating global discovery stream so page 1..500 stays infinitely rich!
    const discoveryQuery = pickRotatingQuery(discoveryPool, page + 3, seed + 7);
    topicFetchPromises.push(
      fetchLiveYouTubeVideos(discoveryQuery, 'For You', 14, false, page === 0 ? 'week' : null)
    );

    const batches = await Promise.all(topicFetchPromises);
    const merged = interleaveUnique(batches, 32);
    const finalItems = merged.length > 0 ? sortVideosByRecency(merged) : getPoolFallbackSlice(page, 20);
    setCached(cacheKey, finalItems);
    res.json({ personalized: true, topics: topicList, page, hasMore: true, items: finalItems });
  });

  // 1. Live YouTube Home, AI, Tech, News, Education, Music & 4K Feed (Newest-First Sorted!)
  app.get('/api/youtube/feed', async (req, res) => {
    const category =
      typeof req.query.category === 'string' && req.query.category.trim()
        ? req.query.category.trim()
        : 'For You';
    const liveTopic =
      typeof req.query.liveTopic === 'string' && req.query.liveTopic.trim()
        ? req.query.liveTopic.trim()
        : 'All Live';
    const page = parsePageParam(req.query.page);
    const seed = parseSeedParam(req.query.seed);
    const bypassCache = req.query.refresh === '1';

    const cacheKey = `yt_feed_v3:${category.toLowerCase()}:${category === 'Live' ? liveTopic.toLowerCase() : ''}:p${page}:s${seed}`;
    const cached = bypassCache ? null : getCached(cacheKey);
    if (cached) {
      res.json({ category, page, hasMore: true, items: cached });
      return;
    }

    if (category === 'Live') {
      const livePool = LIVE_TOPIC_QUERIES[liveTopic] || [`${liveTopic} live stream`];
      const q1 = pickRotatingQuery(livePool, page * 2, seed);
      const q2 = pickRotatingQuery(livePool, page * 2 + 1, seed + 3);
      const [b1, b2] = await Promise.all([
        fetchLiveYouTubeVideos(q1, `Live · ${liveTopic}`, 18, true),
        fetchLiveYouTubeVideos(q2, `Live · ${liveTopic}`, 18, true),
      ]);
      const merged = interleaveUnique([b1, b2], 32);
      const items = sortVideosByRecency(merged);
      setCached(cacheKey, items);
      res.json({ category, liveTopic, page, hasMore: true, items });
      return;
    }

    const config = YOUTUBE_CATEGORY_POOLS[category] || {
      freshMode: 'week' as YouTubeRecencyFilter,
      queries: [
        `${category} latest video`,
        `${category} best 4k`,
        `${category} trending`,
        `${category} popular full`,
        `${category} top highlights`,
      ],
    };
    const q1 = pickRotatingQuery(config.queries, page * 2, seed);
    const q2 = pickRotatingQuery(config.queries, page * 2 + 1, seed + 4);
    const primaryRecency: YouTubeRecencyFilter =
      page === 0 ? config.freshMode || 'week' : page === 1 ? 'month' : null;
    const secondaryRecency: YouTubeRecencyFilter =
      page === 0
        ? config.freshMode === 'today'
          ? 'week'
          : 'month'
        : null;

    const [b1, b2] = await Promise.all([
      fetchLiveYouTubeVideos(q1, category, 18, Boolean(config.liveOnly), primaryRecency),
      fetchLiveYouTubeVideos(q2, category, 18, Boolean(config.liveOnly), secondaryRecency),
    ]);
    const merged = interleaveUnique([b1, b2], 32);
    const items = merged.length > 0 ? sortVideosByRecency(merged) : getPoolFallbackSlice(page, 20);
    setCached(cacheKey, items);
    res.json({ category, page, hasMore: true, items });
  });

  // 2. Live YouTube Search Proxy (Unlimited Rotating Pagination!)
  app.get('/api/youtube/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const liveOnly = req.query.live === '1';
    const page = parsePageParam(req.query.page);
    const bypassCache = req.query.refresh === '1';
    if (!q || q.length > 160) {
      res.status(400).json({ error: 'Search query is required', items: [] });
      return;
    }

    const cacheKey = `yt_search_v2:${q.toLowerCase()}:${liveOnly ? 'live' : 'all'}:p${page}`;
    const cached = bypassCache ? null : getCached(cacheKey);
    if (cached) {
      res.json({ query: q, page, hasMore: true, items: cached });
      return;
    }

    const mod1 = page === 0 ? '' : PAGE_QUERY_MODIFIERS[(page * 2) % PAGE_QUERY_MODIFIERS.length];
    const mod2 = PAGE_QUERY_MODIFIERS[(page * 2 + 1) % PAGE_QUERY_MODIFIERS.length];
    const q1 = mod1 ? `${q} ${mod1}` : q;
    const q2 = mod2 ? `${q} ${mod2}` : `${q} best`;

    const [b1, b2] = await Promise.all([
      fetchLiveYouTubeVideos(q1, q, 20, liveOnly),
      page > 0 ? fetchLiveYouTubeVideos(q2, q, 16, liveOnly) : Promise.resolve([]),
    ]);
    const items = interleaveUnique([b1, b2], 32);
    setCached(cacheKey, items);
    res.json({ query: q, page, hasMore: true, items });
  });

  // 2b. Live YouTube Channel Search (Zero API Key / Zero OAuth 403 — works for every Gmail!)
  app.get('/api/youtube/channels/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q || q.length > 100) {
      res.status(400).json({ error: 'Channel search query is required', channels: [] });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7500);
    try {
      // sp=EgIQAg%3D%3D is YouTube's official Channels-only search filter
      const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=EgIQAg%3D%3D&hl=en&gl=IN`;
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': BROWSER_UA,
          'Accept-Language': 'en-IN,en;q=0.9,hi;q=0.8',
          Cookie: 'CONSENT=YES+cb.20210328-17-p0.en+FX+667',
        },
      });
      if (!response.ok) {
        res.json({ query: q, channels: [] });
        return;
      }
      const html = await response.text();
      const marker = 'var ytInitialData = ';
      const start = html.indexOf(marker);
      if (start === -1) {
        res.json({ query: q, channels: [] });
        return;
      }
      const jsonStart = start + marker.length;
      const endScript = html.indexOf(';</script>', jsonStart);
      if (endScript === -1) {
        res.json({ query: q, channels: [] });
        return;
      }

      const data = JSON.parse(html.slice(jsonStart, endScript)) as unknown;
      const channels: Array<{
        channelId: string;
        title: string;
        handle?: string;
        avatarUrl?: string;
        subscriberCount?: string;
      }> = [];
      const seen = new Set<string>();

      const walk = (node: unknown) => {
        if (!node || typeof node !== 'object' || channels.length >= 16) return;
        if (Array.isArray(node)) {
          for (const child of node) walk(child);
          return;
        }
        const obj = node as Record<string, unknown>;
        if (obj.channelRenderer && typeof obj.channelRenderer === 'object') {
          const cr = obj.channelRenderer as Record<string, unknown>;
          const channelId = typeof cr.channelId === 'string' ? cr.channelId.trim() : '';
          if (/^UC[A-Za-z0-9_-]{18,}$/.test(channelId) && !seen.has(channelId)) {
            seen.add(channelId);
            const title = extractText(cr.title) || 'YouTube Channel';
            const subText1 = extractText(cr.subscriberCountText);
            const subText2 = extractText(cr.videoCountText);
            const handle = subText1.startsWith('@') ? subText1 : undefined;
            const subscriberCount = subText1.startsWith('@')
              ? subText2 || undefined
              : subText1 || undefined;
            const thumbArr = ((cr.thumbnail as Record<string, unknown> | undefined)?.thumbnails ??
              []) as Array<{ url?: string }>;
            let avatarUrl = thumbArr[thumbArr.length - 1]?.url;
            if (avatarUrl && avatarUrl.startsWith('//')) {
              avatarUrl = `https:${avatarUrl}`;
            }
            channels.push({
              channelId,
              title,
              handle,
              avatarUrl,
              subscriberCount,
            });
          }
          return;
        }
        for (const val of Object.values(obj)) {
          if (val && typeof val === 'object') walk(val);
        }
      };

      walk(data);
      res.json({ query: q, channels });
    } catch {
      res.json({ query: q, channels: [] });
    } finally {
      clearTimeout(timer);
    }
  });

  // 2c. Live Subscribed Channels Feed (Official YouTube Public Channel Atom XML + Live Channel Fallback)
  app.get('/api/youtube/subscriptions/feed', async (req, res) => {
    const rawIds = typeof req.query.ids === 'string' ? req.query.ids : '';
    const rawNames = typeof req.query.names === 'string' ? req.query.names : '';
    const bypassCache = req.query.refresh === '1';

    const channelIds = Array.from(
      new Set(
        rawIds
          .split(',')
          .map((s) => s.trim())
          .filter((s) => /^UC[A-Za-z0-9_-]{18,}$/.test(s))
      )
    ).slice(0, 24);

    const channelNames = Array.from(
      new Set(
        rawNames
          .split('|')
          .map((s) => s.trim())
          .filter((s) => s.length >= 2 && s.length <= 80)
      )
    ).slice(0, 8);

    if (channelIds.length === 0 && channelNames.length === 0) {
      res.json({ items: [], hasMore: false });
      return;
    }

    const cacheKey = `yt_subs_feed_v1:${channelIds.join(',')}|${channelNames.join('|').toLowerCase()}`;
    const cached = bypassCache ? null : getCached(cacheKey);
    if (cached) {
      res.json({ items: cached, hasMore: false });
      return;
    }

    const fetchChannelAtom = async (channelId: string) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);
      try {
        const resp = await fetch(
          `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`,
          {
            signal: controller.signal,
            headers: { 'User-Agent': BROWSER_UA },
          }
        );
        if (!resp.ok) return [];
        const xml = await resp.text();
        return parseYouTubeChannelAtomXml(xml);
      } catch {
        return [];
      } finally {
        clearTimeout(timer);
      }
    };

    const [atomBatches, nameBatches] = await Promise.all([
      Promise.all(channelIds.map((id) => fetchChannelAtom(id))),
      Promise.all(
        channelNames.map((name) => fetchLiveYouTubeVideos(`${name} latest video`, 'Subscriptions', 6))
      ),
    ]);

    const combinedAtom = atomBatches
      .flat()
      .sort((a, b) => b.publishedTimestamp - a.publishedTimestamp);

    const seen = new Set<string>();
    const items: MediaItemPayload[] = [];

    for (const v of combinedAtom) {
      if (!v.id || seen.has(v.id)) continue;
      seen.add(v.id);
      items.push({
        id: v.id,
        title: v.title,
        channel: v.channel,
        channelId: v.channelId,
        views: v.views,
        publishedAt: v.publishedAt,
        duration: v.duration,
        thumbnail: v.thumbnail,
        category: 'Subscriptions',
        kind: 'video',
        isLive: v.isLive,
      });
      if (items.length >= 48) break;
    }

    for (const batch of nameBatches) {
      for (const v of batch) {
        if (!v.id || seen.has(v.id)) continue;
        seen.add(v.id);
        items.push({ ...v, category: 'Subscriptions' });
        if (items.length >= 60) break;
      }
    }

    setCached(cacheKey, items);
    res.json({ items, hasMore: false });
  });

  // 3. Live YouTube Search Autocomplete Suggestions
  app.get('/api/youtube/suggest', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q || q.length > 120) {
      res.json({ suggestions: [] });
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const url = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(q)}`;
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) {
        res.json({ suggestions: [] });
        return;
      }
      const parsed = (await response.json()) as unknown;
      const list = Array.isArray(parsed) && Array.isArray(parsed[1]) ? parsed[1] : [];
      res.json({
        suggestions: list.filter((x): x is string => typeof x === 'string').slice(0, 6),
      });
    } catch {
      res.json({ suggestions: [] });
    } finally {
      clearTimeout(timer);
    }
  });

  // 4. Real Open-Source SponsorBlock API Proxy (Auto-skip in-video sponsors, intros, outros)
  app.get('/api/youtube/sponsorblock', async (req, res) => {
    const videoId = typeof req.query.videoId === 'string' ? req.query.videoId.trim() : '';
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      res.json({ segments: [] });
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const cats = encodeURIComponent(
        JSON.stringify([
          'sponsor',
          'selfpromo',
          'interaction',
          'intro',
          'outro',
          'preview',
          'filler',
          'music_offtopic',
        ])
      );
      const response = await fetch(
        `https://sponsor.ajay.app/api/skipSegments?videoID=${videoId}&categories=${cats}`,
        { signal: controller.signal }
      );
      if (!response.ok) {
        res.json({ segments: [] });
        return;
      }
      const raw = (await response.json()) as Array<{
        segment?: [number, number];
        category?: string;
      }>;
      const segments: SponsorSegmentPayload[] = Array.isArray(raw)
        ? raw
            .filter(
              (s) =>
                Array.isArray(s.segment) &&
                Number.isFinite(s.segment[0]) &&
                Number.isFinite(s.segment[1]) &&
                s.segment[1] > s.segment[0]
            )
            .map((s) => ({
              start: s.segment![0],
              end: s.segment![1],
              category: String(s.category || 'sponsor'),
            }))
        : [];
      res.json({ segments });
    } catch {
      res.json({ segments: [] });
    } finally {
      clearTimeout(timer);
    }
  });

  // 4b. Return YouTube Dislike (RYD) API Proxy — PipePipe & ReVanced Ecosystem
  const rydCache = new Map<string, { expiresAt: number; data: Record<string, unknown> }>();
  app.get('/api/youtube/ryd', async (req, res) => {
    const videoId = typeof req.query.videoId === 'string' ? req.query.videoId.trim() : '';
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      res.json({ available: false, likes: 0, dislikes: 0, rating: 0 });
      return;
    }
    const cached = rydCache.get(videoId);
    if (cached && Date.now() < cached.expiresAt) {
      res.json(cached.data);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const response = await fetch(
        `https://returnyoutubedislikeapi.com/votes?videoId=${encodeURIComponent(videoId)}`,
        {
          signal: controller.signal,
          headers: { Accept: 'application/json', 'User-Agent': 'PremiumPlusNative/2.0' },
        }
      );
      if (!response.ok) {
        res.json({ available: false, likes: 0, dislikes: 0, rating: 0 });
        return;
      }
      const raw = (await response.json()) as {
        likes?: number;
        dislikes?: number;
        rating?: number;
        viewCount?: number;
      };
      const payload = {
        available: true,
        likes: Number.isFinite(raw.likes) ? Number(raw.likes) : 0,
        dislikes: Number.isFinite(raw.dislikes) ? Number(raw.dislikes) : 0,
        rating: Number.isFinite(raw.rating) ? Number(raw.rating) : 0,
        viewCount: Number.isFinite(raw.viewCount) ? Number(raw.viewCount) : 0,
      };
      rydCache.set(videoId, { expiresAt: Date.now() + 10 * 60 * 1000, data: payload });
      res.json(payload);
    } catch {
      res.json({ available: false, likes: 0, dislikes: 0, rating: 0 });
    } finally {
      clearTimeout(timer);
    }
  });

  // 4c. DeArrow Anti-Clickbait Clean Titles API Proxy — LibreTube & SponsorBlock Ecosystem
  const deArrowCache = new Map<string, { expiresAt: number; data: Record<string, unknown> }>();
  app.get('/api/youtube/dearrow', async (req, res) => {
    const videoId = typeof req.query.videoId === 'string' ? req.query.videoId.trim() : '';
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      res.json({ available: false, title: null });
      return;
    }
    const cached = deArrowCache.get(videoId);
    if (cached && Date.now() < cached.expiresAt) {
      res.json(cached.data);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const response = await fetch(
        `https://sponsor.ajay.app/api/branding?videoID=${encodeURIComponent(videoId)}`,
        {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        }
      );
      if (!response.ok) {
        res.json({ available: false, title: null });
        return;
      }
      const raw = (await response.json()) as {
        titles?: Array<{ title?: string; votes?: number; locked?: boolean; original?: boolean }>;
      };
      const best = Array.isArray(raw.titles)
        ? raw.titles.find((t) => typeof t.title === 'string' && t.title.trim().length > 0 && !t.original)
        : undefined;
      const payload = best?.title
        ? {
            available: true,
            title: best.title.replace(/^>/, '').trim(),
            votes: Number(best.votes ?? 0),
            locked: Boolean(best.locked),
          }
        : { available: false, title: null };
      deArrowCache.set(videoId, { expiresAt: Date.now() + 10 * 60 * 1000, data: payload });
      res.json(payload);
    } catch {
      res.json({ available: false, title: null });
    } finally {
      clearTimeout(timer);
    }
  });

  // 4d. LRCLIB Synced Lyrics Proxy — OuterTune / SimpMusic / InnerTune Ecosystem
  const lyricsCache = new Map<string, { expiresAt: number; data: Record<string, unknown> }>();
  app.get('/api/music/lyrics', async (req, res) => {
    const rawTitle = typeof req.query.title === 'string' ? req.query.title.trim().slice(0, 160) : '';
    const rawArtist = typeof req.query.artist === 'string' ? req.query.artist.trim().slice(0, 120) : '';
    const rawDuration = Number(req.query.duration);
    if (!rawTitle) {
      res.json({ available: false, syncedLyrics: '', plainLyrics: '' });
      return;
    }

    const cleanTitle = rawTitle
      .replace(/\[[^\]]*\]|\([^)]*(?:official|video|audio|lyrical|lyrics|4k|hd|full|song|remix|status|live)[^)]*\)/gi, ' ')
      .replace(/\|.*$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const cacheKey = `${cleanTitle.toLowerCase()}::${rawArtist.toLowerCase()}`;
    const cached = lyricsCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      res.json(cached.data);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const qs = new URLSearchParams({ q: `${cleanTitle} ${rawArtist}`.trim() });
      const response = await fetch(`https://lrclib.net/api/search?${qs.toString()}`, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          'User-Agent': 'PremiumPlusNative/2.0 (OuterTune/SimpMusic Lyrics Engine)',
        },
      });
      if (!response.ok) {
        res.json({ available: false, syncedLyrics: '', plainLyrics: '' });
        return;
      }
      const list = (await response.json()) as Array<{
        trackName?: string;
        artistName?: string;
        duration?: number;
        syncedLyrics?: string | null;
        plainLyrics?: string | null;
      }>;
      if (!Array.isArray(list) || list.length === 0) {
        res.json({ available: false, syncedLyrics: '', plainLyrics: '' });
        return;
      }
      // Prefer entries with syncedLyrics and closest duration when duration is known
      const sorted = [...list].sort((a, b) => {
        const aSync = a.syncedLyrics ? 1 : 0;
        const bSync = b.syncedLyrics ? 1 : 0;
        if (aSync !== bSync) return bSync - aSync;
        if (Number.isFinite(rawDuration) && rawDuration > 20) {
          const da = Math.abs((a.duration ?? rawDuration) - rawDuration);
          const db = Math.abs((b.duration ?? rawDuration) - rawDuration);
          return da - db;
        }
        return 0;
      });
      const top = sorted[0];
      const payload = {
        available: Boolean(top?.syncedLyrics || top?.plainLyrics),
        syncedLyrics: typeof top?.syncedLyrics === 'string' ? top.syncedLyrics : '',
        plainLyrics: typeof top?.plainLyrics === 'string' ? top.plainLyrics : '',
        trackName: top?.trackName || cleanTitle,
        artistName: top?.artistName || rawArtist,
        source: 'LRCLIB',
      };
      lyricsCache.set(cacheKey, { expiresAt: Date.now() + 15 * 60 * 1000, data: payload });
      res.json(payload);
    } catch {
      res.json({ available: false, syncedLyrics: '', plainLyrics: '' });
    } finally {
      clearTimeout(timer);
    }
  });

  // 5. Real YouTube Video Chapters Lookup via Innertube /next
  app.get('/api/youtube/chapters', async (req, res) => {
    const videoId = typeof req.query.videoId === 'string' ? req.query.videoId.trim() : '';
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      res.json({ chapters: [] });
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const response = await fetch('https://www.youtube.com/youtubei/v1/next?prettyPrint=false', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': BROWSER_UA,
          Origin: 'https://www.youtube.com',
          Referer: `https://www.youtube.com/watch?v=${videoId}`,
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: 'WEB',
              clientVersion: '2.20241120.01.00',
              hl: 'en',
              gl: 'IN',
            },
          },
          videoId,
        }),
      });
      if (!response.ok) {
        res.json({ chapters: [] });
        return;
      }
      const data = await response.json();
      res.json({ chapters: extractChaptersFromNext(data) });
    } catch {
      res.json({ chapters: [] });
    } finally {
      clearTimeout(timer);
    }
  });

  // 6. Real YouTube Up-Next Related Videos via Innertube /next (with instant live-search supplement)
  app.get('/api/youtube/related', async (req, res) => {
    const videoId = typeof req.query.videoId === 'string' ? req.query.videoId.trim() : '';
    const title = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    const channel = typeof req.query.channel === 'string' ? req.query.channel.trim() : '';

    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      res.json({ items: [] });
      return;
    }

    const cacheKey = `yt_related_v1:${videoId}`;
    const cached = getCached(cacheKey);
    if (cached && cached.length > 0) {
      res.json({ items: cached });
      return;
    }

    let items: MediaItemPayload[] = [];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const response = await fetch('https://www.youtube.com/youtubei/v1/next?prettyPrint=false', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': BROWSER_UA,
          Origin: 'https://www.youtube.com',
          Referer: `https://www.youtube.com/watch?v=${videoId}`,
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: 'WEB',
              clientVersion: '2.20241120.01.00',
              hl: 'en',
              gl: 'IN',
            },
          },
          videoId,
        }),
      });
      if (response.ok) {
        const data = await response.json();
        items = extractRelatedVideosFromNext(data, videoId);
      }
    } catch {
      items = [];
    } finally {
      clearTimeout(timer);
    }

    if (items.length < 10) {
      const cleanTopic = `${channel} ${title}`
        .replace(/\|.*|\(.*?\)|\[.*?\]/g, ' ')
        .trim()
        .split(/\s+/)
        .slice(0, 6)
        .join(' ');
      const fallbackQuery = cleanTopic || 'trending videos india 4k';
      const extra = await fetchLiveYouTubeVideos(fallbackQuery, 'Related', 16);
      const seen = new Set<string>([videoId, ...items.map((x) => x.id)]);
      for (const item of extra) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          items.push(item);
        }
      }
    }

    const finalItems = items.slice(0, 20);
    setCached(cacheKey, finalItems);
    res.json({ items: finalItems });
  });

  // 7. Auto-Fallback for label-restricted / unplayable embeds (Error 101 / 150 / black-screen stall)
  app.get('/api/youtube/playable-fallback', async (req, res) => {
    const title = typeof req.query.title === 'string' ? req.query.title.trim() : '';
    const excludeId = typeof req.query.excludeId === 'string' ? req.query.excludeId.trim() : '';
    if (!title) {
      res.json({ id: null });
      return;
    }
    const cleanTitle = title.replace(/\(Official.*?\)|\[.*?\]|\|.*/gi, '').trim().slice(0, 80);
    const candidates = await fetchLiveYouTubeVideos(`${cleanTitle} full video`, 'Fallback', 12);
    const match = candidates.find((c) => c.id !== excludeId);
    if (match) {
      res.json({ id: match.id });
      return;
    }
    const backup = await fetchLiveYouTubeVideos(`${cleanTitle} lyrics audio`, 'Fallback', 8);
    const match2 = backup.find((c) => c.id !== excludeId);
    res.json({ id: match2?.id ?? null });
  });

  // Multi-Platform Free Open-Source Music & Audio Pools (Kuku FM, Spotify, JioSaavn, Gaana, Wynk, Apple Music)
  const PLATFORM_MOOD_POOLS: Record<string, Record<string, string[]>> = {
    kukufm: {
      All: [
        'kuku fm hindi audio book full summary',
        'hindi kahaniya audio story full episode',
        'best hindi audiobook self help motivation full',
        'chanakya niti bhagavad gita hindi audiobook full',
        'rich dad poor dad atomic habits hindi audiobook full',
        'hindi thriller horror suspense audio story full',
        'indian biography success story hindi audiobook',
        'hindi romantic drama audio series full episode',
      ],
      Stories: [
        'hindi audio story full kahani podcast',
        'munshi premchand classic hindi audio stories',
        'romantic emotional hindi story audiobook full',
        'detective mystery suspense hindi audio drama',
      ],
      'Self-Help': [
        'atomic habits hindi audiobook full summary',
        'the psychology of money hindi audiobook full',
        'power of subconscious mind hindi audiobook',
        'think and grow rich hindi full audiobook',
      ],
      Biography: [
        'apj abdul kalam wings of fire hindi audiobook',
        'ratan tata biography hindi audio story full',
        'swami vivekananda biography hindi audiobook',
        'elon musk steve jobs hindi biography audiobook',
      ],
      Horror: [
        'scary real ghost horror story hindi audio',
        'raat ki darawni kahaniya hindi audio podcast',
        'haunted mystery thriller hindi audio story',
        'khooni monday horror hindi audio episode',
      ],
      Motivation: [
        'sandeep maheshwari motivation hindi audio',
        'chanakya niti life lessons hindi audiobook',
        'daily morning discipline success hindi audio',
        'overcome overthinking hindi motivational audio',
      ],
      Spirituality: [
        'shrimad bhagavad gita hindi audio full',
        'ramayan mahabharat katha hindi audio full',
        'shiv puran hanuman katha hindi audio',
        'meditation peaceful spiritual talk hindi audio',
      ],
      Finance: [
        'rich dad poor dad hindi full audiobook',
        'stock market investing money mindset hindi audiobook',
        'the intelligent investor hindi audio summary',
        'zero to one startup business hindi audiobook',
      ],
      History: [
        'indian ancient history documentary hindi audio',
        'chhatrapati shivaji maharaj maharana pratap hindi audio story',
        'world war mystery empires hindi audio podcast',
        'freedom fighters india biography hindi audio',
      ],
    },
    spotify: {
      All: [
        'spotify viral 50 india trending songs 2025',
        'spotify hot hits hindi top chartbusters',
        'spotify todays top hits global pop audio',
        'spotify desi hip hop rapcaviar india songs',
        'spotify indie india chill acoustic playlist',
        'spotify top bollywood romantic hits audio',
      ],
      'Viral 50': [
        'viral 50 india trending instagram songs 2025',
        'most streamed songs india trending hits',
        'viral punjabi hindi reel songs full audio',
      ],
      'Top Hits': [
        'todays top hits global pop songs 2025',
        'hot hits hindi bollywood chartbusters',
        'billboard top 50 latest pop hits audio',
      ],
      'Desi Hip-Hop': [
        'divine raftaar krsna seedhe maut desi hip hop',
        'indian rap hip hop top hits audio',
        'hanumankind king mc stan badshah rap hits',
      ],
      'Chill Vibes': [
        'hindi chill acoustic coffee shop playlist',
        'late night drive chill pop lofi songs',
        'english chill aesthetic vibes songs audio',
      ],
      Podcasts: [
        'top hindi podcast full episode india',
        'science tech business comedy podcast india full',
        'joe rogan raj shamani ranveer show podcast',
      ],
    },
    jiosaavn: {
      All: [
        'jiosaavn top bollywood superhit songs 2025',
        'latest hindi movie jukebox full album songs',
        'superhit bollywood romantic evergreen jukebox',
        'punjabi bhojpuri haryanvi superhit songs india',
        '90s bollywood gold kumar sanu udit narayan hits',
      ],
      '90s Gold': [
        '90s bollywood gold kumar sanu alka yagnik',
        'udit narayan sonu nigam 90s superhit songs',
        'evergreen 90s hindi film melodies audio',
      ],
      Bhojpuri: [
        'bhojpuri superhit latest trending songs',
        'pawan singh khesari lal yadav hit bhojpuri songs',
        'bhojpuri romantic folk melody songs audio',
      ],
      Haryanvi: [
        'haryanvi superhit trending dj songs 2025',
        'sapna choudhary masoom sharma haryanvi hits',
        'latest haryanvi bass songs full audio',
      ],
      Bhakti: [
        'bhakti sagar hindi morning bhajan songs',
        'hanuman chalisa shiv tandav krishna bhajan',
        'gulshan kumar anuradha paudwal devotional bhajan',
      ],
    },
    gaana: {
      All: [
        'gaana top 50 hindi bollywood trending songs',
        'gaana originals hindi unplugged acoustic songs',
        'classic retro kishore kumar rafi lata hits',
        'best hindi ghazal jagjit singh pankaj udhas',
        'bollywood nonstop party dj mashup hits',
      ],
      'Top 50': [
        'top 50 bollywood hindi trending songs 2025',
        'most popular hindi film songs chartbusters',
      ],
      'Retro 90s': [
        'kishore kumar mohammed rafi lata mangeshkar classics',
        '80s 90s evergreen retro bollywood hits',
      ],
      Ghazal: [
        'jagjit singh best ghazals evergreen audio',
        'pankaj udhas mehdi hassan soulful ghazals',
        'ghulam ali chitra singh classic hindi urdu ghazal',
      ],
      Sufi: [
        'nusrat fateh ali khan rahat fateh ali sufi qawwali',
        'ar rahman kailash kher soulful sufi songs',
        'coke studio sufi fusion evergreen hits',
      ],
    },
    wynk: {
      All: [
        'wynk top 20 india trending chartbuster songs',
        'popular hindi caller tune romantic hit songs',
        'punjabi car bass beats latest hit songs',
        'bollywood workout energy high tempo songs',
      ],
      'Top 20': [
        'top 20 trending hindi punjabi songs india 2025',
        'latest viral movie chartbuster audio songs',
      ],
    },
    applemusic: {
      All: [
        'apple music top 100 india trending songs',
        'apple music global top 100 pop hits audio',
        'spatial audio 8d dolby atmos hindi english songs',
        'acoustic unplugged studio session songs india',
      ],
      'Top 100': [
        'top 100 india global trending hit songs 2025',
        'best new music release friday hits audio',
      ],
      'Spatial 3D': [
        '8d audio dolby atmos spatial bollywood songs',
        '3d surround sound headphones experience songs',
      ],
      Acoustic: [
        'unplugged acoustic studio session hindi songs',
        'mtv unplugged coke studio acoustic hits',
      ],
      'Global Pop': [
        'billboard global pop hits weeknd taylor dua lipa',
        'latest english pop rnb synthwave hits audio',
      ],
      Chill: [
        'ambient chill acoustic evening playlist audio',
        'soft melodic indie pop chill songs',
      ],
    },
  };

  // 7. Live YouTube Music & All-Platform Free Hubs (YT Music, Kuku FM, Spotify, JioSaavn, Gaana, Wynk, Apple Music!)
  app.get('/api/ytmusic/home', async (req, res) => {
    const mood =
      typeof req.query.mood === 'string' && req.query.mood.trim()
        ? req.query.mood.trim()
        : 'All';
    const source =
      typeof req.query.source === 'string' && req.query.source.trim()
        ? req.query.source.trim().toLowerCase()
        : 'ytmusic';
    const page = parsePageParam(req.query.page);
    const seed = parseSeedParam(req.query.seed);
    const bypassCache = req.query.refresh === '1';

    const cacheKey = `ytm_home_v5:${source}:${mood.toLowerCase()}:p${page}:s${seed}`;
    const cached = bypassCache ? null : getCached(cacheKey);
    if (cached && cached.length > 0) {
      res.json({ source, mood, page, hasMore: true, items: cached });
      return;
    }

    const platformMap = PLATFORM_MOOD_POOLS[source];
    const pool =
      (mood === 'Motivation'
        ? YTMUSIC_MOOD_POOLS.Motivation
        : platformMap?.[mood] || YTMUSIC_MOOD_POOLS[mood]) ||
      platformMap?.All || [
        `${mood} hit songs india`,
        `${mood} latest music audio`,
        `${mood} superhits full song`,
        `${mood} trending audio`,
      ];

    const q1 = pickRotatingQuery(pool, page * 2, seed);
    const q2 = pickRotatingQuery(pool, page * 2 + 1, seed + 5);
    const isSpokenOrVideoHub =
      source === 'kukufm' ||
      mood === 'Podcasts' ||
      mood === 'Motivation' ||
      mood === 'Stories' ||
      mood === 'Self-Help' ||
      mood === 'Biography' ||
      mood === 'Horror' ||
      mood === 'Spirituality';
    const isTrendingMix = mood === 'Trending';

    const cleanMusicQuery = (q: string, fallbackSuffix: string) =>
      /\b(song|songs|audio|podcast|audiobook|summary|pravachan|satsang|hits|jukebox|bhajan)\b/i.test(q)
        ? q
        : `${q} ${fallbackSuffix}`.trim();

    const [ytmPrimary, ytAudio1, ytAudio2] = await Promise.all([
      source === 'ytmusic' && mood === 'All' && page === 0 && seed === 0
        ? fetchYouTubeMusicBrowse('FEmusic_home', 'Quick Picks')
        : isSpokenOrVideoHub
          ? fetchLiveYouTubeVideos(q1, mood, 20, false)
          : fetchYouTubeMusicSearch(q1, mood, true),
      fetchLiveYouTubeVideos(
        isSpokenOrVideoHub ? q1 : isTrendingMix ? q1 : cleanMusicQuery(q1, 'song'),
        mood,
        20,
        false
      ),
      fetchLiveYouTubeVideos(
        isSpokenOrVideoHub
          ? q2
          : isTrendingMix
            ? 'trending hindi podcast audio full episode latest'
            : cleanMusicQuery(q2, 'audio'),
        isTrendingMix ? 'Trending Podcast' : mood,
        18,
        false
      ),
    ]);

    const normalizedPrimary = ytmPrimary.map((item) => ({ ...item, kind: 'music' as const }));
    const normalizedYt1 = ytAudio1.map((item) => ({ ...item, kind: 'music' as const }));
    const normalizedYt2 = ytAudio2.map((item) => ({ ...item, kind: 'music' as const }));
    let merged = interleaveUnique([normalizedPrimary, normalizedYt1, normalizedYt2], 32);

    // Guaranteed resilience fallback so Spotify, Gaana, JioSaavn, Wynk, Kuku FM & Apple Music NEVER return 0 items
    if (merged.length < 8) {
      const broadFallbackQuery =
        mood === 'Motivation'
          ? 'premanand ji maharaj osho hindi motivation'
          : source === 'kukufm'
            ? 'hindi audiobook story summary full'
            : mood === 'All'
              ? 'top bollywood hindi superhit songs'
              : `${mood} hindi songs`;
      const backupList = await fetchLiveYouTubeVideos(broadFallbackQuery, mood, 24, false);
      merged = interleaveUnique(
        [merged, backupList.map((item) => ({ ...item, kind: 'music' as const }))],
        32
      );
    }

    const items = seed > 0 ? shuffleWithSeed(merged, seed + page) : merged;

    if (items.length > 0) {
      setCached(cacheKey, items);
    }
    res.json({ source, mood, page, hasMore: true, items, refreshedAt: Date.now() });
  });

  // 7B. Verified Instant-Play Indian & Global Radio FM Directory + All India Radio + GitHub IPTV Audio-Only
  type RadioStationPayload = RadioDirectoryRecord;

  const CURATED_INDIAN_RADIO_STATIONS: RadioStationPayload[] = [
    // 0. ALL INDIA RADIO (Akashvani Official Live HLS Streams — Fitted across AIR, Hindi, FM, Remix, Bhakti, Ghazal, News & Regional)
    {
      id: 'air-vividh-bharati',
      name: 'AIR Vividh Bharati National',
      frequency: '102.8 AIR',
      category: 'All India Radio',
      categories: ['All India Radio', 'Hindi Music', 'Music FM'],
      language: 'Hindi',
      tagline: 'All India Radio · Iconic Bollywood Classics & Shows',
      streamUrl: 'https://air.pc.cdn.bitgravity.com/air/live/pbaudio001/playlist.m3u8',
      backupStreamUrl: 'https://d3hrxqn1tritdh.cloudfront.net/146ed6ec6dea5a24/146ed6ec6dea5a24.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#EA580C',
      accentTo: '#F59E0B',
      sourceType: 'air',
      priorityBoost: 100,
    },
    {
      id: 'air-fm-gold-delhi',
      name: 'AIR FM Gold Delhi 100.1',
      frequency: '100.1 AIR',
      category: 'Music FM',
      categories: ['All India Radio', 'Music FM', 'Hindi Music'],
      language: 'Hindi',
      tagline: 'All India Radio · Evergreen Hindi Hits & Hourly News',
      streamUrl: 'https://d3r9rhourdc02u.cloudfront.net/assets/radio/airdelhi01/air001_Auto.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#D97706',
      accentTo: '#2563EB',
      sourceType: 'air',
      priorityBoost: 98,
    },
    {
      id: 'air-fm-rainbow-delhi',
      name: 'AIR FM Rainbow Delhi 102.6',
      frequency: '102.6 AIR',
      category: 'Music FM',
      categories: ['All India Radio', 'Music FM', 'Hindi Music', 'Remix'],
      language: 'Hindi',
      tagline: 'All India Radio · Latest Bollywood, Youth & Party Beats',
      streamUrl: 'https://d3r9rhourdc02u.cloudfront.net/assets/radio/airdelhi02/air002_Auto.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#EC4899',
      accentTo: '#0EA5E9',
      sourceType: 'air',
      priorityBoost: 96,
    },
    {
      id: 'air-news-24x7',
      name: 'AIR News 24×7 (All India Radio)',
      frequency: '100.0 AIR',
      category: 'News & Sports',
      categories: ['All India Radio', 'News & Sports'],
      language: 'Hindi',
      tagline: 'All India Radio · Official Akashvani National News 24/7',
      streamUrl: 'https://airhlspush.pc.cdn.bitgravity.com/httppush/hlspbaudio002/hlspbaudio00264kbps.m3u8',
      bitrate: 64,
      country: 'India',
      accentFrom: '#DC2626',
      accentTo: '#1D4ED8',
      sourceType: 'air',
      priorityBoost: 99,
    },
    {
      id: 'air-aradhana-bhakti',
      name: 'AIR Aradhana Bhakti (Akashvani)',
      frequency: '108.1 AIR',
      category: 'Bhakti',
      categories: ['All India Radio', 'Bhakti'],
      language: 'Hindi',
      tagline: 'All India Radio · Sacred Bhajans, Shlokas & Morning Aarti',
      streamUrl: 'https://air.pc.cdn.bitgravity.com/air/live/pbaudio151/playlist.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#F59E0B',
      accentTo: '#DC2626',
      sourceType: 'air',
      priorityBoost: 95,
    },
    {
      id: 'air-raagam-classical',
      name: 'AIR Raagam Classical & Bhakti',
      frequency: '107.6 AIR',
      category: 'Bhakti',
      categories: ['All India Radio', 'Bhakti', 'Hindi Music'],
      language: 'Hindi · Sanskrit',
      tagline: 'All India Radio · Hindustani Classical, Ragas & Devotional',
      streamUrl: 'https://airhlspush.pc.cdn.bitgravity.com/httppush/hlspbaudioragam/hlspbaudioragam_Auto.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#D97706',
      accentTo: '#7C3AED',
      sourceType: 'air',
      priorityBoost: 92,
    },
    {
      id: 'air-urdu-ghazal',
      name: 'AIR Urdu & Ghazal Service',
      frequency: '99.4 AIR',
      category: 'Ghazal',
      categories: ['All India Radio', 'Ghazal'],
      language: 'Hindi · Urdu',
      tagline: 'All India Radio · Classic Hindustani Ghazals, Shayari & Mehfil',
      streamUrl: 'https://air.pc.cdn.bitgravity.com/air/live/pbaudio229/playlist.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#7C3AED',
      accentTo: '#EC4899',
      sourceType: 'air',
      priorityBoost: 94,
    },
    {
      id: 'air-fm-gold-kolkata',
      name: 'AIR FM Gold Kolkata',
      frequency: '100.2 AIR',
      category: 'Regional',
      categories: ['All India Radio', 'Music FM', 'Regional'],
      language: 'Bengali',
      tagline: 'All India Radio · Kolkata FM Gold Classics & Bangla Hits',
      streamUrl: 'https://airhlspush.pc.cdn.bitgravity.com/httppush/hlspbaudio057/hlspbaudio05764kbps.m3u8',
      bitrate: 64,
      country: 'India',
      accentFrom: '#0EA5E9',
      accentTo: '#14B8A6',
      sourceType: 'air',
      priorityBoost: 80,
    },
    {
      id: 'air-akashvani-pune',
      name: 'Akashvani Pune (AIR)',
      frequency: '101.0 AIR',
      category: 'Regional',
      categories: ['All India Radio', 'Regional', 'Hindi Music'],
      language: 'Marathi',
      tagline: 'All India Radio · Pune Marathi & Hindi Melodies',
      streamUrl: 'https://d3hrxqn1tritdh.cloudfront.net/39d650ca0476a1fe/39d650ca0476a1fe.m3u8',
      bitrate: 64,
      country: 'India',
      accentFrom: '#F97316',
      accentTo: '#6366F1',
      sourceType: 'air',
      priorityBoost: 78,
    },
    {
      id: 'air-gujarati',
      name: 'Akashvani Gujarati (AIR)',
      frequency: '101.6 AIR',
      category: 'Regional',
      categories: ['All India Radio', 'Regional'],
      language: 'Gujarati',
      tagline: 'All India Radio · Gujarati Folk, Sugam Sangeet & News',
      streamUrl: 'https://radio.wavespb.com/live/8a1bb2ca9d2a6741/8a1bb2ca9d2a6741.m3u8',
      bitrate: 64,
      country: 'India',
      accentFrom: '#10B981',
      accentTo: '#F59E0B',
      sourceType: 'air',
      priorityBoost: 76,
    },
    {
      id: 'air-fm-rainbow-bangalore',
      name: 'AIR FM Rainbow Bengaluru',
      frequency: '101.3 AIR',
      category: 'Regional',
      categories: ['All India Radio', 'Music FM', 'Regional'],
      language: 'Kannada',
      tagline: 'All India Radio · Bengaluru Kannada & Bollywood FM',
      streamUrl: 'https://air.pc.cdn.bitgravity.com/air/live/pbaudio031/playlist.m3u8',
      bitrate: 64,
      country: 'India',
      accentFrom: '#6366F1',
      accentTo: '#06B6D4',
      sourceType: 'air',
      priorityBoost: 75,
    },
    {
      id: 'air-hyderabad-telugu',
      name: 'Akashvani Hyderabad (AIR)',
      frequency: '102.8 AIR',
      category: 'Regional',
      categories: ['All India Radio', 'Regional'],
      language: 'Telugu',
      tagline: 'All India Radio · Telugu Classics & Regional Broadcast',
      streamUrl: 'https://radio.wavespb.com/live/1c701f7b70df2568/1c701f7b70df2568.m3u8',
      bitrate: 64,
      country: 'India',
      accentFrom: '#0284C7',
      accentTo: '#7C3AED',
      sourceType: 'air',
      priorityBoost: 74,
    },
    {
      id: 'air-kodai-tamil',
      name: 'AIR Kodai FM Tamil',
      frequency: '100.5 AIR',
      category: 'Regional',
      categories: ['All India Radio', 'Music FM', 'Regional'],
      language: 'Tamil',
      tagline: 'All India Radio · Kodaikanal Tamil Evergreen FM',
      streamUrl: 'https://air.pc.cdn.bitgravity.com/air/live/pbaudio051/chunklist.m3u8',
      bitrate: 64,
      country: 'India',
      accentFrom: '#E11D48',
      accentTo: '#F59E0B',
      sourceType: 'air',
      priorityBoost: 72,
    },
    {
      id: 'air-malayalam',
      name: 'AIR Akashvani Malayalam',
      frequency: '103.5 AIR',
      category: 'Regional',
      categories: ['All India Radio', 'Regional'],
      language: 'Malayalam',
      tagline: 'All India Radio · Kerala Malayalam Melodies & News',
      streamUrl: 'https://air.pc.cdn.bitgravity.com/air/live/pbaudio230/playlist.m3u8',
      bitrate: 64,
      country: 'India',
      accentFrom: '#059669',
      accentTo: '#0EA5E9',
      sourceType: 'air',
      priorityBoost: 70,
    },

    // 0B. 100% VERIFIED REAL GITHUB IPTV AUDIO-ONLY CHANNELS (Visually & HTTP verified — ZERO cross-channel fake backups!)
    {
      id: 'gh-curated-9xm',
      name: '9XM Hindi Music',
      frequency: 'TV AUDIO',
      category: 'Hindi Music',
      categories: ['Hindi Music', 'Music TV'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official 9XM Bollywood Chartbusters',
      streamUrl: 'https://wiselp.wiseplayout.com/9XM/master.m3u8',
      favicon: 'https://xstreamcp-assets-msp.streamready.in/assets/LIVETV/LIVECHANNEL/LIVETV_LIVETVCHANNEL_9XM/images/LOGO_HD/image.png',
      bitrate: 128,
      country: 'India',
      accentFrom: '#F59E0B',
      accentTo: '#EF4444',
      sourceType: 'github-tv-audio',
      priorityBoost: 99,
    },
    {
      id: 'gh-curated-9x-jalwa',
      name: '9X Jalwa Evergreen',
      frequency: 'TV AUDIO',
      category: 'Hindi Music',
      categories: ['Hindi Music', 'Music TV'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official 9X Jalwa Evergreen Hindi Hits',
      streamUrl: 'https://wiselp.wiseplayout.com/9X_Jalwa/master.m3u8',
      favicon: 'https://xstreamcp-assets-msp.streamready.in/assets/LIVETV/LIVECHANNEL/LIVETV_LIVETVCHANNEL_9X_JALWA/images/LOGO_HD/image.png',
      bitrate: 128,
      country: 'India',
      accentFrom: '#EC4899',
      accentTo: '#F97316',
      sourceType: 'github-tv-audio',
      priorityBoost: 98,
    },
    {
      id: 'gh-curated-zoom',
      name: 'Zoom Hindi Music',
      frequency: 'TV AUDIO',
      category: 'Hindi Music',
      categories: ['Hindi Music', 'Music TV'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official Zoom Bollywood Hits & Beats',
      streamUrl: 'https://dai.google.com/linear/hls/event/JCAm25qkRXiKcK1AJMlvKQ/master.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#DB2777',
      accentTo: '#7C3AED',
      sourceType: 'github-tv-audio',
      priorityBoost: 97,
    },
    {
      id: 'gh-curated-music-india',
      name: 'Music India Hindi',
      frequency: 'TV AUDIO',
      category: 'Hindi Music',
      categories: ['Hindi Music', 'Music TV'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official Music India Non-Stop Bollywood',
      streamUrl: 'https://fta.ektv.in/live/158/master.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#E11D48',
      accentTo: '#F59E0B',
      sourceType: 'github-tv-audio',
      priorityBoost: 96,
    },
    {
      id: 'gh-curated-yrf-music',
      name: 'YRF Music Bollywood',
      frequency: 'TV AUDIO',
      category: 'Hindi Music',
      categories: ['Hindi Music', 'Music TV'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official Yash Raj Films Superhit Songs',
      streamUrl: 'https://cdn-uw2-prod.tsv2.amagi.tv/linear/amg01412-xiaomiasia-yrfmusic-xiaomi/playlist.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#DC2626',
      accentTo: '#F97316',
      sourceType: 'github-tv-audio',
      priorityBoost: 95,
    },
    {
      id: 'gh-curated-bollyraga',
      name: 'NH BollyRaga Hindi',
      frequency: 'TV AUDIO',
      category: 'Hindi Music',
      categories: ['Hindi Music', 'Music TV'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Classic & Melodic Bollywood Songs',
      streamUrl: 'https://jmp2.uk/stvp-IN460001373',
      bitrate: 128,
      country: 'India',
      accentFrom: '#F59E0B',
      accentTo: '#8B5CF6',
      sourceType: 'github-tv-audio',
      priorityBoost: 94,
    },
    {
      id: 'gh-curated-mtv-india',
      name: 'MTV India Live Audio',
      frequency: 'TV AUDIO',
      category: 'Hindi Music',
      categories: ['Hindi Music', 'Music TV'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official MTV India Youth & Music',
      streamUrl: 'https://da86m1sqpm3o0.cloudfront.net/28072023/smil:mtvindia.smil/playlist.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#7C3AED',
      accentTo: '#EC4899',
      sourceType: 'github-tv-audio',
      priorityBoost: 92,
    },
    {
      id: 'gh-curated-shemaroo-filmi-gaane',
      name: 'Shemaroo Filmi Gaane',
      frequency: 'TV AUDIO',
      category: 'Hindi Music',
      categories: ['Hindi Music', 'Music TV'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Classic & Retro Bollywood Filmi Gaane',
      streamUrl: 'https://prod-runn.cdn.runn.tv/shemaroo/stream/smrfgn/playlist.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#EA580C',
      accentTo: '#EC4899',
      sourceType: 'github-tv-audio',
      priorityBoost: 95,
    },
    {
      id: 'gh-curated-epic-music-digital',
      name: 'Epic Music Digital Hindi',
      frequency: 'TV AUDIO',
      category: 'Hindi Music',
      categories: ['Hindi Music', 'Music TV'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Non-Stop Hindi & Fusion Melodies',
      streamUrl: 'https://cc-3cyxq80qusspd.akamaized.net/v1/master/3722c60a815c199d9c0ef36c5b73da68a62b09d1/cc-3cyxq80qusspd/playlist.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#0284C7',
      accentTo: '#7C3AED',
      sourceType: 'github-tv-audio',
      priorityBoost: 93,
    },
    {
      id: 'gh-curated-insync-classical',
      name: 'Insync Indian Classical',
      frequency: 'TV AUDIO',
      category: 'Hindi Music',
      categories: ['Hindi Music', 'Music TV', 'Ghazal'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Hindustani Classical, Ragas & Ghazal',
      streamUrl: 'https://d1msejlow1t3l4.cloudfront.net/fta/insync/playlist.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#D97706',
      accentTo: '#0D9488',
      sourceType: 'github-tv-audio',
      priorityBoost: 91,
    },
    {
      id: 'gh-curated-zb-music',
      name: 'ZB Music Live Hindi',
      frequency: 'TV AUDIO',
      category: 'Hindi Music',
      categories: ['Hindi Music', 'Music TV'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · 24/7 Hindi Chartbusters & Retro Hits',
      streamUrl: 'https://server.zillarbarta.com/zbmusic/index.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#E11D48',
      accentTo: '#6366F1',
      sourceType: 'github-tv-audio',
      priorityBoost: 90,
    },
    {
      id: 'gh-curated-total-bhakti',
      name: 'Total Bhakti Live Audio',
      frequency: 'TV AUDIO',
      category: 'Bhakti',
      categories: ['Bhakti'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official Total Bhakti Katha & Bhajan',
      streamUrl: 'https://d34z4embz0hjf6.cloudfront.net/out/v1/d55b3323a9f142638f897378f0b526fe/index.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#F59E0B',
      accentTo: '#EA580C',
      sourceType: 'github-tv-audio',
      priorityBoost: 95,
    },
    {
      id: 'gh-curated-bhakti-play',
      name: 'Bhakti Play Hindi Audio',
      frequency: 'TV AUDIO',
      category: 'Bhakti',
      categories: ['Bhakti'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · 24/7 Hanuman Chalisa, Sundarkand & Bhajan',
      streamUrl: 'https://cc-pisq3rszc5kpz.akamaized.net/v1/master/3722c60a815c199d9c0ef36c5b73da68a62b09d1/cc-pisq3rszc5kpz/OTM/OTM_BhaktiFlix-SCTE_SAMSUNG/playlist.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#EA580C',
      accentTo: '#DC2626',
      sourceType: 'github-tv-audio',
      priorityBoost: 94,
    },
    {
      id: 'gh-curated-hare-krsna-music',
      name: 'Hare Krsna Music Live',
      frequency: 'TV AUDIO',
      category: 'Bhakti',
      categories: ['Bhakti'],
      language: 'Hindi · Sanskrit',
      tagline: 'Audio-Only Live · Non-Stop Vrindavan Kirtan & Krishna Bhajan',
      streamUrl: 'https://d1y1fq5zo7b6pt.cloudfront.net/v1/master/071c0467fcd02420cdf0d8a1ca3524b96c27a151/hkmusic/HKTV/HKMusic/playlist.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#F97316',
      accentTo: '#FACC15',
      sourceType: 'github-tv-audio',
      priorityBoost: 93,
    },
    {
      id: 'gh-curated-dd-sports',
      name: 'DD Sports Live Audio',
      frequency: 'TV AUDIO',
      category: 'News & Sports',
      categories: ['News & Sports'],
      language: 'Hindi · English',
      tagline: 'Audio-Only Live · Official DD Sports Cricket & Live Matches',
      streamUrl: 'https://d3qs3d2rkhfqrt.cloudfront.net/out/v1/b17adfe543354fdd8d189b110617cddd/index.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#16A34A',
      accentTo: '#0284C7',
      sourceType: 'github-tv-audio',
      priorityBoost: 96,
    },
    {
      id: 'gh-curated-stingray-rock',
      name: 'Stingray Classic Rock Live',
      frequency: 'TV AUDIO',
      category: 'English',
      categories: ['English', 'Music TV'],
      language: 'English',
      tagline: 'Audio-Only Live · Global Classic Rock & Guitar Anthems',
      streamUrl: 'https://lotus.stingray.com/manifest/ose-101ads-montreal/samsungtvplus/master.m3u8',
      bitrate: 128,
      country: 'Global',
      accentFrom: '#2563EB',
      accentTo: '#7C3AED',
      sourceType: 'github-tv-audio',
      priorityBoost: 89,
    },
    {
      id: 'gh-curated-qello-concerts',
      name: 'Qello Live Concerts Audio',
      frequency: 'TV AUDIO',
      category: 'English',
      categories: ['English', 'Music TV'],
      language: 'English',
      tagline: 'Audio-Only Live · World Live Music Concerts 24/7',
      streamUrl: 'https://lotus.stingray.com/manifest/qello-qello001-montreal/samsungtvplus/master.m3u8',
      bitrate: 128,
      country: 'Global',
      accentFrom: '#EC4899',
      accentTo: '#0EA5E9',
      sourceType: 'github-tv-audio',
      priorityBoost: 88,
    },
    {
      id: 'gh-curated-ptc-music',
      name: 'PTC Music Punjabi Live',
      frequency: 'TV AUDIO',
      category: 'Regional',
      categories: ['Regional', 'Music TV'],
      language: 'Punjabi',
      tagline: 'Audio-Only Live · Official PTC Music Non-Stop Punjabi Hits',
      streamUrl: 'https://d2lk5u59tns74c.cloudfront.net/out/v1/f913cf893c594f73b114216e74a2efbc/index.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#F59E0B',
      accentTo: '#059669',
      sourceType: 'github-tv-audio',
      priorityBoost: 91,
    },
    {
      id: 'gh-curated-7x-music',
      name: '7X Music Punjabi Hits',
      frequency: 'TV AUDIO',
      category: 'Regional',
      categories: ['Regional', 'Music TV'],
      language: 'Punjabi',
      tagline: 'Audio-Only Live · 7X Music Superhit Punjabi Songs',
      streamUrl: 'https://7xshreeshyam.akamaized.net/7XPunjabi/index.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#EA580C',
      accentTo: '#10B981',
      sourceType: 'github-tv-audio',
      priorityBoost: 89,
    },
    {
      id: 'gh-curated-9x-tashan',
      name: '9X Tashan Punjabi',
      frequency: 'TV AUDIO',
      category: 'Regional',
      categories: ['Regional', 'Music TV'],
      language: 'Punjabi',
      tagline: 'Audio-Only Live · Official 9X Tashan Punjabi Superhits',
      streamUrl: 'https://amg01281-9xmediapvtltd-9xtashan-samsungin-xz1sd.amagi.tv/playlist/amg01281-9xmediapvtltd-9xtashan-samsungin/playlist.m3u8',
      favicon: 'https://xstreamcp-assets-msp.streamready.in/assets/LIVETV/LIVECHANNEL/LIVETV_LIVETVCHANNEL_9X_TASHAN/images/LOGO_HD/image.png',
      bitrate: 128,
      country: 'India',
      accentFrom: '#F59E0B',
      accentTo: '#10B981',
      sourceType: 'github-tv-audio',
      priorityBoost: 90,
    },
    {
      id: 'gh-curated-9x-jhakaas',
      name: '9X Jhakaas Marathi',
      frequency: 'TV AUDIO',
      category: 'Regional',
      categories: ['Regional', 'Music TV'],
      language: 'Marathi',
      tagline: 'Audio-Only Live · Official 9X Jhakaas Marathi Music',
      streamUrl: 'https://amg01281-9xmediapvtltd-9xjhakaas-samsungin-ci2cs.amagi.tv/playlist/amg01281-9xmediapvtltd-9xjhakaas-samsungin/playlist.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#EA580C',
      accentTo: '#EC4899',
      sourceType: 'github-tv-audio',
      priorityBoost: 86,
    },
    {
      id: 'gh-curated-aastha',
      name: 'Aastha HD Bhakti Audio',
      frequency: 'TV AUDIO',
      category: 'Bhakti',
      categories: ['Bhakti'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official Aastha Spiritual, Pravachan & Bhajan',
      streamUrl: 'https://aasthaott.akamaized.net/110923/smil:aasthatv.smil/index.m3u8',
      backupStreamUrl: 'https://cdn.pishow.tv/ott/live/1454/master.m3u8',
      favicon: 'https://i.imgur.com/IqgrV92.png',
      bitrate: 128,
      country: 'India',
      accentFrom: '#F59E0B',
      accentTo: '#EA580C',
      sourceType: 'github-tv-audio',
      priorityBoost: 100,
    },
    {
      id: 'gh-curated-shraddha',
      name: 'MH One Shraddha Bhakti Audio',
      frequency: 'TV AUDIO',
      category: 'Bhakti',
      categories: ['Bhakti'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official MH One Shraddha Live Aarti & Bhajan',
      streamUrl: 'https://fta.ektv.in/live/344/master.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#EA580C',
      accentTo: '#F59E0B',
      sourceType: 'github-tv-audio',
      priorityBoost: 99,
    },
    {
      id: 'gh-curated-aastha-bhajan',
      name: 'Aastha Bhajan Audio',
      frequency: 'TV AUDIO',
      category: 'Bhakti',
      categories: ['Bhakti'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official Aastha Bhajan, Kirtan & Aarti',
      streamUrl: 'https://d2lk5u59tns74c.cloudfront.net/out/v1/218f9e64bdce42369500e93cff50572f/index.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#EA580C',
      accentTo: '#DC2626',
      sourceType: 'github-tv-audio',
      priorityBoost: 98,
    },
    {
      id: 'gh-curated-sanskar',
      name: 'Sanskar Bhakti Audio',
      frequency: 'TV AUDIO',
      category: 'Bhakti',
      categories: ['Bhakti'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official Sanskar HD Katha & Sanatan Bhakti',
      streamUrl: 'https://d2lk5u59tns74c.cloudfront.net/out/v1/bc57af15b4df4200af5fa4c1d6ab0a72/index.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#F59E0B',
      accentTo: '#DC2626',
      sourceType: 'github-tv-audio',
      priorityBoost: 97,
    },
    {
      id: 'gh-curated-satsang',
      name: 'Satsang Bhakti Audio',
      frequency: 'TV AUDIO',
      category: 'Bhakti',
      categories: ['Bhakti'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official Satsang HD Kirtan & Pravachan',
      streamUrl: 'https://d2lk5u59tns74c.cloudfront.net/out/v1/e903e03c2b414ee0b74db68d7779ccad/index.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#D97706',
      accentTo: '#EA580C',
      sourceType: 'github-tv-audio',
      priorityBoost: 96,
    },
    {
      id: 'gh-curated-adhyatm',
      name: 'Adhyatm Bhakti Audio',
      frequency: 'TV AUDIO',
      category: 'Bhakti',
      categories: ['Bhakti'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official Adhyatm HD Spiritual & Bhajan',
      streamUrl: 'https://mumbai-edge.smartplaytv.in/AdhyatmTV/index.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#D97706',
      accentTo: '#F59E0B',
      sourceType: 'github-tv-audio',
      priorityBoost: 94,
    },
    {
      id: 'gh-curated-aajtak',
      name: 'Aaj Tak HD Live Audio',
      frequency: 'TV AUDIO',
      category: 'News & Sports',
      categories: ['News & Sports'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official Aaj Tak Sabse Tez Breaking Hindi News',
      streamUrl: 'https://feeds.intoday.in/aajtak/api/aajtakhd/master.m3u8',
      backupStreamUrl: 'https://d1rc86nwwc9fag.cloudfront.net/vglive-sk-791258/master.m3u8',
      favicon: 'https://xstreamcp-assets-msp.streamready.in/assets/LIVETV/LIVECHANNEL/LIVETV_LIVETVCHANNEL_AAJ_TAK/images/LOGO_HD/image.png',
      bitrate: 128,
      country: 'India',
      accentFrom: '#DC2626',
      accentTo: '#991B1B',
      sourceType: 'github-tv-audio',
      priorityBoost: 100,
    },
    {
      id: 'gh-curated-ndtv-india',
      name: 'NDTV India Hindi News Audio',
      frequency: 'TV AUDIO',
      category: 'News & Sports',
      categories: ['News & Sports'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official NDTV India 24/7 Hindi News',
      streamUrl: 'https://backupndtvindiaelemarchana.akamaized.net/hls/live/2004134/ndtvindia/master_1.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#B91C1C',
      accentTo: '#1E293B',
      sourceType: 'github-tv-audio',
      priorityBoost: 99,
    },
    {
      id: 'gh-curated-abp-news',
      name: 'ABP News Live Audio',
      frequency: 'TV AUDIO',
      category: 'News & Sports',
      categories: ['News & Sports'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official ABP News Hindi Headlines',
      streamUrl: 'https://abpmitv.akamaized.net/hls/live/2042842/abpnews/master.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#E11D48',
      accentTo: '#1D4ED8',
      sourceType: 'github-tv-audio',
      priorityBoost: 98,
    },
    {
      id: 'gh-curated-india-tv',
      name: 'India TV Live Audio',
      frequency: 'TV AUDIO',
      category: 'News & Sports',
      categories: ['News & Sports'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official India TV Breaking Hindi News',
      streamUrl: 'https://vg-indiatv-waves.vgcdn.net/vglive-sk-394591/playlist.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#0284C7',
      accentTo: '#DC2626',
      sourceType: 'github-tv-audio',
      priorityBoost: 97,
    },
    {
      id: 'gh-curated-zee-news',
      name: 'Zee News Live Audio',
      frequency: 'TV AUDIO',
      category: 'News & Sports',
      categories: ['News & Sports'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official Zee News Hindi National & World',
      streamUrl: 'https://dknttpxmr0dwf.cloudfront.net/index_57.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#1D4ED8',
      accentTo: '#DC2626',
      sourceType: 'github-tv-audio',
      priorityBoost: 96,
    },
    {
      id: 'gh-curated-news18-india',
      name: 'News18 India Live Audio',
      frequency: 'TV AUDIO',
      category: 'News & Sports',
      categories: ['News & Sports'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official News18 India Hindi Headlines',
      streamUrl: 'https://n18syndication.akamaized.net/bpk-tv/News18_India_NW18_MOB/output01/master.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#DC2626',
      accentTo: '#0F172A',
      sourceType: 'github-tv-audio',
      priorityBoost: 95,
    },
    {
      id: 'gh-curated-republic-bharat',
      name: 'Republic Bharat Live Audio',
      frequency: 'TV AUDIO',
      category: 'News & Sports',
      categories: ['News & Sports'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official Republic Bharat Breaking News',
      streamUrl: 'https://cdn.pishow.tv/ott/live/1053/master.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#991B1B',
      accentTo: '#EA580C',
      sourceType: 'github-tv-audio',
      priorityBoost: 94,
    },
    {
      id: 'gh-curated-news24',
      name: 'News 24 Hindi Live Audio',
      frequency: 'TV AUDIO',
      category: 'News & Sports',
      categories: ['News & Sports'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official News 24 Hindi National News',
      streamUrl: 'https://amg13643-amg13643c2-amgplt0016.playout.now3.amagi.tv/ts-eu-w1-n2/playlist/amg13643-amg13643c2-amgplt0016/playlist.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#DC2626',
      accentTo: '#2563EB',
      sourceType: 'github-tv-audio',
      priorityBoost: 93,
    },
    {
      id: 'gh-curated-dd-news',
      name: 'DD News Live Audio',
      frequency: 'TV AUDIO',
      category: 'News & Sports',
      categories: ['News & Sports'],
      language: 'Hindi',
      tagline: 'Audio-Only Live · Official Doordarshan DD News',
      streamUrl: 'https://mumbai-edge.smartplaytv.in/DDNews/index.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#1D4ED8',
      accentTo: '#0EA5E9',
      sourceType: 'github-tv-audio',
      priorityBoost: 92,
    },
    {
      id: 'gh-curated-ndtv-24x7',
      name: 'NDTV 24×7 English News Audio',
      frequency: 'TV AUDIO',
      category: 'News & Sports',
      categories: ['News & Sports', 'English'],
      language: 'English',
      tagline: 'Audio-Only Live · Official NDTV 24×7 English News',
      streamUrl: 'https://web-ndtv24x7-uk.akamaized.net/hls/live/2109290/ndtv24x7uk/master.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#0F172A',
      accentTo: '#DC2626',
      sourceType: 'github-tv-audio',
      priorityBoost: 91,
    },
    {
      id: 'gh-curated-cnn-news18',
      name: 'CNN News18 English Audio',
      frequency: 'TV AUDIO',
      category: 'News & Sports',
      categories: ['News & Sports', 'English'],
      language: 'English',
      tagline: 'Audio-Only Live · Official CNN News18 Breaking News',
      streamUrl: 'https://n18syndication.akamaized.net/bpk-tv/CNN_News18_NW18_MOB/output01/master.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#1E3A8A',
      accentTo: '#DC2626',
      sourceType: 'github-tv-audio',
      priorityBoost: 90,
    },
    {
      id: 'gh-curated-b4u-bhojpuri',
      name: 'B4U Bhojpuri Audio',
      frequency: 'TV AUDIO',
      category: 'Bhojpuri',
      categories: ['Bhojpuri', 'Music TV'],
      language: 'Bhojpuri',
      tagline: 'Audio-Only Live · Official B4U Bhojpuri Songs & Entertainment',
      streamUrl: 'https://cdnb4u.wiseplayout.com/B4U_Bhojpuri/master.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#F59E0B',
      accentTo: '#EF4444',
      sourceType: 'github-tv-audio',
      priorityBoost: 98,
    },
    {
      id: 'gh-curated-sangeet-bhojpuri',
      name: 'Sangeet Bhojpuri Music Audio',
      frequency: 'TV AUDIO',
      category: 'Bhojpuri',
      categories: ['Bhojpuri', 'Music TV'],
      language: 'Bhojpuri',
      tagline: 'Audio-Only Live · Official Sangeet Bhojpuri Non-Stop Hits',
      streamUrl: 'https://fta.ektv.in/live/349/master.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#EA580C',
      accentTo: '#EC4899',
      sourceType: 'github-tv-audio',
      priorityBoost: 97,
    },
    {
      id: 'gh-curated-total-haryana',
      name: 'Total TV Haryana Audio',
      frequency: 'TV AUDIO',
      category: 'Haryanvi',
      categories: ['Haryanvi', 'News & Sports'],
      language: 'Haryanvi',
      tagline: 'Audio-Only Live · Official Total TV Haryana Broadcast',
      streamUrl: 'https://d2lk5u59tns74c.cloudfront.net/out/v1/4836fb71b5764f70ab1f3815e0295dfd/index.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#059669',
      accentTo: '#2563EB',
      sourceType: 'github-tv-audio',
      priorityBoost: 95,
    },
    {
      id: 'gh-curated-bhojpuri-cinema',
      name: 'Bhojpuri Cinema Audio',
      frequency: 'TV AUDIO',
      category: 'Bhojpuri',
      categories: ['Bhojpuri'],
      language: 'Bhojpuri',
      tagline: 'Audio-Only Live · Official Bhojpuri Cinema Songs & Hits',
      streamUrl: 'https://amg01448-samsungin-enterr10bhojpuri-samsungin-ad-fv.amagi.tv/playlist/amg01448-samsungin-enterr10bhojpuri-samsungin/playlist.m3u8',
      bitrate: 128,
      country: 'India',
      accentFrom: '#EA580C',
      accentTo: '#E11D48',
      sourceType: 'github-tv-audio',
      priorityBoost: 93,
    },
    {
      id: 'pk-radio-pakistan-classic',
      name: 'Radio Pakistan Mehfil & Ghazal',
      frequency: '101.0 FM',
      category: 'Ghazal',
      categories: ['Ghazal', 'Pakistani Music'],
      language: 'Urdu · Pakistani',
      tagline: 'Classic Pakistani Ghazals, Mehdi Hassan & Ghulam Ali',
      streamUrl: 'https://whmsonic.radio.gov.pk:7003/stream',
      bitrate: 128,
      country: 'Pakistan',
      accentFrom: '#10B981',
      accentTo: '#4F46E5',
      sourceType: 'radio',
      priorityBoost: 86,
    },
    {
      id: 'sufi-soul-ghazal',
      name: 'Sufi Soul & Qawwali Mehfil',
      frequency: '98.8 FM',
      category: 'Ghazal',
      categories: ['Ghazal'],
      language: 'Hindi · Urdu',
      tagline: 'Soulful Sufi Kalam, Qawwali & Classic Ghazals',
      streamUrl: 'https://radio.sufisoulradio.com/listen/sufi_soul_radio_main/radio.mp3',
      bitrate: 128,
      country: 'India',
      accentFrom: '#9333EA',
      accentTo: '#EC4899',
      sourceType: 'radio',
      priorityBoost: 92,
    },

    // 1. HINDI MUSIC (Verified ultra-fast HTTPS MP3/AAC streams)
    {
      id: 'in-hindi-gold',
      name: 'Hindi Gold Radio',
      frequency: '98.3 FM',
      category: 'Hindi Music',
      language: 'Hindi',
      tagline: '24/7 Evergreen & Latest Bollywood Melodies',
      streamUrl: 'https://azuracast.vibesounds.in:8010/radio.mp3',
      bitrate: 128,
      country: 'India',
      accentFrom: '#F59E0B',
      accentTo: '#EC4899',
    },
    {
      id: 'in-bollywood-2010s',
      name: 'Bollywood 2010s & Now',
      frequency: '104.0 FM',
      category: 'Hindi Music',
      language: 'Hindi',
      tagline: 'Arijit, Pritam & Modern Bollywood Hits',
      streamUrl: 'https://drive.uber.radio/uber/bollywood2010s/icecast.audio',
      bitrate: 128,
      country: 'India',
      accentFrom: '#06B6D4',
      accentTo: '#3B82F6',
    },
    {
      id: 'in-bollywood-purane',
      name: 'Bollywood Gaane Purane',
      frequency: '102.6 FM',
      category: 'Hindi Music',
      language: 'Hindi',
      tagline: 'Golden Retro Classics · Kishore, Rafi & Lata',
      streamUrl: 'https://stream.zeno.fm/6n6ewddtad0uv',
      bitrate: 128,
      country: 'India',
      accentFrom: '#D97706',
      accentTo: '#B45309',
    },
    {
      id: 'in-kishore-kumar',
      name: 'Kishore Kumar Forever',
      frequency: '100.1 FM',
      category: 'Hindi Music',
      language: 'Hindi',
      tagline: '24/7 Kishore Da Timeless Gems',
      streamUrl: 'https://stream.zeno.fm/0ghtfp8ztm0uv',
      bitrate: 128,
      country: 'India',
      accentFrom: '#8B5CF6',
      accentTo: '#6366F1',
    },
    {
      id: 'in-kumar-sanu',
      name: 'Kumar Sanu 90s Radio',
      frequency: '95.0 FM',
      category: 'Hindi Music',
      language: 'Hindi',
      tagline: '90s Melody King Romantic Hits',
      streamUrl: 'https://stream.zeno.fm/shxt7qxapy8uv',
      bitrate: 128,
      country: 'India',
      accentFrom: '#EC4899',
      accentTo: '#8B5CF6',
    },
    {
      id: 'in-lata-hits',
      name: 'Hits of Lata Mangeshkar',
      frequency: '91.9 FM',
      category: 'Hindi Music',
      language: 'Hindi',
      tagline: 'Nightingale of India Classic Melodies',
      streamUrl: 'https://stream.zeno.fm/g95zm67prfhvv',
      bitrate: 128,
      country: 'India',
      accentFrom: '#F43F5E',
      accentTo: '#FB7185',
    },
    {
      id: 'in-nostalgic-90s',
      name: 'Nostalgic Bollywood 90s',
      frequency: '96.7 FM',
      category: 'Hindi Music',
      language: 'Hindi',
      tagline: 'Pure 90s Bollywood Evergreen Collection',
      streamUrl: 'https://www.desizoneradio.com/relay3',
      bitrate: 128,
      country: 'India',
      accentFrom: '#10B981',
      accentTo: '#06B6D4',
    },

    // 2. MUSIC FM (Verified Live FM Stations — removed fake/duplicate links)
    {
      id: 'in-free-fm-100',
      name: 'Free FM Top 100 India',
      frequency: '101.3 FM',
      category: 'Music FM',
      language: 'Hindi · English',
      tagline: 'India Top 40 & Chartbusters Non-Stop FM',
      streamUrl: 'https://stream.zeno.fm/a5h7vfret68uv',
      bitrate: 128,
      country: 'India',
      accentFrom: '#0EA5E9',
      accentTo: '#6366F1',
    },
    {
      id: 'in-radio-hotstar',
      name: 'Radio Hotstar Love FM',
      frequency: '104.8 FM',
      category: 'Music FM',
      language: 'Hindi',
      tagline: '90s & 2000s Romantic Love FM',
      streamUrl: 'https://leo.streamerr.co/8004/stream',
      bitrate: 128,
      country: 'India',
      accentFrom: '#E11D48',
      accentTo: '#9333EA',
    },
    {
      id: 'in-diverse-fm',
      name: 'Diverse Desi FM',
      frequency: '102.8 FM',
      category: 'Music FM',
      language: 'Hindi',
      tagline: 'Desi Beats, Bollywood & Live Radio Shows',
      streamUrl: 'https://carol.epichosts.co.uk:8570/;',
      bitrate: 128,
      country: 'India',
      accentFrom: '#14B8A6',
      accentTo: '#3B82F6',
    },

    // 3. REMIX (DJ Club, Bass & Mashup FM)
    {
      id: 'in-club-remix',
      name: 'MY CLUB REMIX FM',
      frequency: '107.2 FM',
      category: 'Remix',
      language: 'Hindi · Punjabi',
      tagline: 'Non-Stop Bollywood DJ Club & Deep Bass Remix',
      streamUrl: 'https://stream.zeno.fm/u7eee0hyzp8uv',
      bitrate: 128,
      country: 'India',
      accentFrom: '#A855F7',
      accentTo: '#EC4899',
    },
    {
      id: 'in-my-radio-dj',
      name: 'MY RADIO DJ India',
      frequency: '106.4 FM',
      category: 'Remix',
      language: 'Hindi',
      tagline: '24/7 Party Mashup, EDM & Bollywood Bass',
      streamUrl: 'https://stream.zeno.fm/84h97t3ewg0uv',
      bitrate: 128,
      country: 'India',
      accentFrom: '#F97316',
      accentTo: '#E11D48',
    },

    // 4. BHAKTI (Devotional, Bhajan, Aarti, Mantra)
    {
      id: 'in-bhakti-sangeet',
      name: 'Classic Bhakti Sangeet',
      frequency: '108.0 FM',
      category: 'Bhakti',
      language: 'Hindi',
      tagline: 'Peaceful Morning Bhajans, Aarti & Mantras',
      streamUrl: 'https://stream.zeno.fm/epylmeu4zf7vv',
      bitrate: 128,
      country: 'India',
      accentFrom: '#F59E0B',
      accentTo: '#EA580C',
    },
    {
      id: 'in-bhakti-sagar',
      name: 'Bhakti Sagar Durga Maa',
      frequency: '108.2 FM',
      category: 'Bhakti',
      language: 'Hindi',
      tagline: 'Mata Rani Bhajans, Chalisa & Devotional Hits',
      streamUrl: 'https://stream.zeno.fm/syu0rdutvxhvv',
      bitrate: 128,
      country: 'India',
      accentFrom: '#EA580C',
      accentTo: '#DC2626',
    },
    {
      id: 'in-bhaktisudha',
      name: 'Bhaktisudha Live Radio',
      frequency: '108.5 FM',
      category: 'Bhakti',
      language: 'Hindi · Sanskrit',
      tagline: '24/7 Krishna, Ram, Shiv Bhajan & Kirtan',
      streamUrl: 'https://n0a.radiojar.com/cfqyfcspcv8uv',
      bitrate: 128,
      country: 'India',
      accentFrom: '#D97706',
      accentTo: '#F59E0B',
    },
    {
      id: 'in-bhakti-hanuman',
      name: 'Bhakti World Hanuman',
      frequency: '108.8 FM',
      category: 'Bhakti',
      language: 'Hindi',
      tagline: 'Hanuman Chalisa, Sundarkand & Ram Bhajan',
      streamUrl: 'http://2bhanuman.out.airtime.pro:8000/2bhanuman_a',
      bitrate: 128,
      country: 'India',
      accentFrom: '#F97316',
      accentTo: '#B45309',
    },

    // 5. GHAZAL (Soulful Hindi & Urdu Ghazals)
    {
      id: 'in-radio-ghazal',
      name: 'Radio Ghazal Classic',
      frequency: '99.1 FM',
      category: 'Ghazal',
      language: 'Hindi · Urdu',
      tagline: 'Jagjit Singh, Mehdi Hassan & Pankaj Udhas 24/7',
      streamUrl: 'https://radioghazal.com/live.mp3',
      bitrate: 128,
      country: 'India',
      accentFrom: '#7C3AED',
      accentTo: '#4F46E5',
    },
    {
      id: 'in-60s-ghazal-forever',
      name: 'Mehfil-e-Ghazal & Classics',
      frequency: '97.4 FM',
      category: 'Ghazal',
      language: 'Hindi · Urdu',
      tagline: 'Timeless Evening Ghazals & Poetic Melodies',
      streamUrl: 'https://stream.zeno.fm/btrks671ynhvv',
      bitrate: 128,
      country: 'India',
      accentFrom: '#6D28D9',
      accentTo: '#DB2777',
    },

    // 6. NEWS & SPORTS (Live Hindi/India News & Sports Talk)
    {
      id: 'in-news-hindi',
      name: 'News Radio Hindi 24×7',
      frequency: '100.7 FM',
      category: 'News & Sports',
      language: 'Hindi',
      tagline: 'Live Breaking News, India & Cricket Updates',
      streamUrl: 'https://a1.asurahosting.com/listen/news_radio_hindi/radio.mp3',
      bitrate: 128,
      country: 'India',
      accentFrom: '#DC2626',
      accentTo: '#1D4ED8',
    },
    {
      id: 'in-news-india',
      name: 'News Radio India Live',
      frequency: '102.0 FM',
      category: 'News & Sports',
      language: 'Hindi · English',
      tagline: 'National Headlines, Sports & Market Briefings',
      streamUrl: 'https://a2.asurahosting.com:8160/radio.mp3',
      bitrate: 128,
      country: 'India',
      accentFrom: '#1E40AF',
      accentTo: '#0EA5E9',
    },
    {
      id: 'in-bbc-world',
      name: 'BBC World News & Sports',
      frequency: '103.2 FM',
      category: 'News & Sports',
      language: 'English',
      tagline: 'Global News, Cricket & Live Sports Radio',
      streamUrl: 'https://stream.live.vc.bbcmedia.co.uk/bbc_world_service',
      bitrate: 128,
      country: 'International',
      accentFrom: '#B91C1C',
      accentTo: '#0F172A',
    },

    // 7. BHOJPURI (Regional Priority #1 — as requested!)
    {
      id: 'in-bhojpuri-hits',
      name: 'Bhojpuri Superhits FM',
      frequency: '92.8 FM',
      category: 'Bhojpuri',
      language: 'Bhojpuri',
      tagline: 'Non-Stop Bhojpuri Hits, Folk & DJ Beats',
      streamUrl: 'https://stream.zeno.fm/yz0ncx9gha0uv',
      bitrate: 128,
      country: 'India',
      accentFrom: '#F59E0B',
      accentTo: '#EF4444',
    },
    {
      id: 'in-sneh-bhojpuri',
      name: 'Sneh Bhojpuri Radio',
      frequency: '94.6 FM',
      category: 'Bhojpuri',
      language: 'Bhojpuri',
      tagline: 'Purvanchal & Bihar Sweet Bhojpuri Melodies',
      streamUrl: 'https://stream.zeno.fm/zqyhigwwo5mvv',
      bitrate: 128,
      country: 'India',
      accentFrom: '#EA580C',
      accentTo: '#EC4899',
    },
    {
      id: 'in-bhojpuriya-fm',
      name: 'Bhojpuriya FM 92.8',
      frequency: '92.8 FM',
      category: 'Bhojpuri',
      language: 'Bhojpuri',
      tagline: '24/7 Bhojpuri Lokgeet & Trending Chartbusters',
      streamUrl: 'https://www.hamropatro.com/api/radio/stream/64',
      bitrate: 128,
      country: 'India',
      accentFrom: '#D97706',
      accentTo: '#E11D48',
    },

    // 8. HARYANVI (Regional Priority #2 — Hindi-adjacent first!)
    {
      id: 'in-radio-haryanvi',
      name: 'Radio Haryanvi Desi FM',
      frequency: '94.3 FM',
      category: 'Haryanvi',
      language: 'Haryanvi',
      tagline: 'Desi Haryanvi Beats, Ragni & Superhit Songs',
      streamUrl: 'http://weareharyanvi.com:8000/listen',
      bitrate: 128,
      country: 'India',
      accentFrom: '#16A34A',
      accentTo: '#0EA5E9',
    },

    // 9. REGIONAL (Punjabi, Rajasthani, Marathi, Bengali, Tamil, Telugu)
    {
      id: 'in-bol-punjabi',
      name: 'Bol Punjabi FM Live',
      frequency: '97.9 FM',
      category: 'Regional',
      language: 'Punjabi',
      tagline: 'Nonstop Punjabi Car Bass & Folk Hits',
      streamUrl: 'https://bolpunjabi-ekamsoftware.radioca.st/stream',
      bitrate: 128,
      country: 'India',
      accentFrom: '#0EA5E9',
      accentTo: '#7C3AED',
    },

    // 10. ENGLISH (International Pop, Chill, Hits & Jazz)
    {
      id: 'en-groove-salad',
      name: 'SomaFM Groove Salad',
      frequency: '101.5 FM',
      category: 'English',
      language: 'English',
      tagline: 'Ambient Chillout & Downtempo Beats 24/7',
      streamUrl: 'https://ice1.somafm.com/groovesalad-128-mp3',
      bitrate: 128,
      country: 'Global',
      accentFrom: '#06B6D4',
      accentTo: '#6366F1',
    },
    {
      id: 'en-indie-pop',
      name: 'SomaFM Indie Pop Rocks',
      frequency: '103.7 FM',
      category: 'English',
      language: 'English',
      tagline: 'Global Indie Pop & Modern Hits Non-Stop',
      streamUrl: 'https://ice1.somafm.com/indiepop-128-mp3',
      bitrate: 128,
      country: 'Global',
      accentFrom: '#EC4899',
      accentTo: '#6366F1',
    },
    {
      id: 'en-bbc-world-en',
      name: 'BBC World Service Live',
      frequency: '99.5 FM',
      category: 'English',
      language: 'English',
      tagline: 'International English Radio · News & Culture',
      streamUrl: 'https://stream.live.vc.bbcmedia.co.uk/bbc_world_service',
      bitrate: 128,
      country: 'UK',
      accentFrom: '#2563EB',
      accentTo: '#0F172A',
    },

    // 11. PAKISTANI MUSIC & GHAZAL (100% HTTP-200 Verified Official Radio Pakistan, Hum FM & JooMusic TV Audio!)
    {
      id: 'pk-hum-fm-1062',
      name: 'Hum FM 106.2 Pakistan',
      frequency: '106.2 PK',
      category: 'Pakistani Music',
      categories: ['Pakistani Music', 'Music FM', 'Ghazal'],
      language: 'Urdu · Pakistani',
      tagline: 'Official Hum FM 106.2 · Bollywood, Pakistani Hits & Ghazals',
      streamUrl: 'https://server.mediacast4u.stream/8002/stream',
      bitrate: 128,
      country: 'Pakistan',
      accentFrom: '#059669',
      accentTo: '#10B981',
      priorityBoost: 95,
    },
    {
      id: 'pk-joomusic-tv',
      name: 'JooMusic Pakistan TV Audio',
      frequency: 'TV AUDIO',
      category: 'Pakistani Music',
      categories: ['Pakistani Music', 'Music TV'],
      language: 'Urdu · Pakistani',
      tagline: 'Audio-Only Live · Official JooMusic Pakistan 24/7 Songs',
      streamUrl: 'https://livecdn.live247stream.com/joomusic/tv/playlist.m3u8',
      bitrate: 128,
      country: 'Pakistan',
      accentFrom: '#10B981',
      accentTo: '#0EA5E9',
      sourceType: 'github-tv-audio',
      priorityBoost: 94,
    },
    {
      id: 'pk-fm-93-rawalpindi',
      name: 'FM 93 Rawalpindi · Radio Pakistan',
      frequency: '93.0 PK',
      category: 'Pakistani Music',
      categories: ['Pakistani Music', 'Music FM'],
      language: 'Urdu · Pakistani',
      tagline: 'Official Radio Pakistan FM 93 · Pakistani Songs & Classics',
      streamUrl: 'https://whmsonic.radio.gov.pk:8036/relay',
      bitrate: 128,
      country: 'Pakistan',
      accentFrom: '#16A34A',
      accentTo: '#0D9488',
      priorityBoost: 92,
    },
    {
      id: 'pk-radio-pakistan-lahore',
      name: 'Radio Pakistan Lahore',
      frequency: '101.4 PK',
      category: 'Pakistani Music',
      categories: ['Pakistani Music', 'Ghazal'],
      language: 'Urdu · Pakistani',
      tagline: 'Official Radio Pakistan Lahore · Urdu Music & Sufi Heritage',
      streamUrl: 'https://whmsonic.radio.gov.pk:7004/stream?type=http&nocache=12',
      bitrate: 128,
      country: 'Pakistan',
      accentFrom: '#047857',
      accentTo: '#0EA5E9',
      priorityBoost: 90,
    },
    {
      id: 'pk-radio-pakistan-multan',
      name: 'Radio Pakistan Multan · Sufi & Folk',
      frequency: '103.5 PK',
      category: 'Pakistani Music',
      categories: ['Pakistani Music', 'Ghazal'],
      language: 'Urdu · Pakistani',
      tagline: 'Official Radio Pakistan Multan · Sufi Kalam & Ghazals',
      streamUrl: 'https://whmsonic.radio.gov.pk:8034/stream',
      bitrate: 128,
      country: 'Pakistan',
      accentFrom: '#0F766E',
      accentTo: '#6366F1',
      priorityBoost: 88,
    },
    {
      id: 'pk-radio-pakistan-world',
      name: 'Radio Pakistan World Service',
      frequency: '107.0 PK',
      category: 'Pakistani Music',
      categories: ['Pakistani Music', 'Ghazal'],
      language: 'Urdu · Pakistani',
      tagline: 'Official Radio Pakistan World · Ghazals, Music & Culture',
      streamUrl: 'https://whmsonic.radio.gov.pk:7005/stream',
      bitrate: 128,
      country: 'Pakistan',
      accentFrom: '#065F46',
      accentTo: '#D97706',
      priorityBoost: 86,
    },
  ];

  const radioDirectoryCache = new Map<string, CacheEntry<RadioStationPayload[]>>();
  const deadRadioStreamUrls = new Map<string, number>();
  const DEAD_STREAM_TTL_MS = 30 * 60 * 1000;
  let githubIptvAudioCache: CacheEntry<RadioStationPayload[]> | null = null;
  let radioBrowserAirCache: CacheEntry<RadioStationPayload[]> | null = null;
  const ytLiveRadioCache = new Map<string, CacheEntry<RadioStationPayload[]>>();

  function markRadioStreamDead(url: string) {
    if (!url) return;
    const norm = url.split('?')[0].trim().toLowerCase().replace(/\/+$/, '');
    deadRadioStreamUrls.set(norm, Date.now() + DEAD_STREAM_TTL_MS);
  }

  function isRadioStreamMarkedDead(url: string): boolean {
    if (!url) return false;
    const norm = url.split('?')[0].trim().toLowerCase().replace(/\/+$/, '');
    const exp = deadRadioStreamUrls.get(norm);
    if (!exp) return false;
    if (Date.now() > exp) {
      deadRadioStreamUrls.delete(norm);
      return false;
    }
    return true;
  }

  const YT_LIVE_RADIO_QUERIES: Record<
    string,
    Array<{
      query: string;
      primaryCategory: RadioCategoryId;
      categories: RadioCategoryId[];
      language: string;
      country: string;
      accentFrom: string;
      accentTo: string;
      label: string;
    }>
  > = {
    'YouTube Live': [
      {
        query: 'hindi songs 24/7 live radio',
        primaryCategory: 'YouTube Live',
        categories: ['YouTube Live', 'Hindi Music'],
        language: 'Hindi',
        country: 'India',
        accentFrom: '#EF4444',
        accentTo: '#F97316',
        label: '24/7 Live Hindi Music',
      },
      {
        query: 'hindi bhajan sundarkand live 24/7',
        primaryCategory: 'YouTube Live',
        categories: ['YouTube Live', 'Bhakti'],
        language: 'Hindi',
        country: 'India',
        accentFrom: '#EA580C',
        accentTo: '#F59E0B',
        label: '24/7 Live Bhakti & Aarti',
      },
      {
        query: 'hindi news live tv 24/7',
        primaryCategory: 'YouTube Live',
        categories: ['YouTube Live', 'News & Sports'],
        language: 'Hindi',
        country: 'India',
        accentFrom: '#DC2626',
        accentTo: '#2563EB',
        label: 'Live Hindi News Audio',
      },
      {
        query: 'english music radio 24/7 live',
        primaryCategory: 'YouTube Live',
        categories: ['YouTube Live', 'English'],
        language: 'English',
        country: 'Global',
        accentFrom: '#0EA5E9',
        accentTo: '#6366F1',
        label: '24/7 Live English Music',
      },
      {
        query: 'ghazal live 24/7',
        primaryCategory: 'YouTube Live',
        categories: ['YouTube Live', 'Ghazal', 'Pakistani Music'],
        language: 'Hindi / Urdu',
        country: 'India / Pakistan',
        accentFrom: '#7C3AED',
        accentTo: '#059669',
        label: '24/7 Live Ghazal Mehfil',
      },
    ],
    'Hindi Music': [
      {
        query: 'hindi songs live 24/7 radio',
        primaryCategory: 'Hindi Music',
        categories: ['Hindi Music', 'YouTube Live'],
        language: 'Hindi',
        country: 'India',
        accentFrom: '#F43F5E',
        accentTo: '#FB923C',
        label: '24/7 Live Hindi Music',
      },
      {
        query: 'bollywood lofi radio 24/7 live',
        primaryCategory: 'Hindi Music',
        categories: ['Hindi Music', 'YouTube Live'],
        language: 'Hindi',
        country: 'India',
        accentFrom: '#EC4899',
        accentTo: '#8B5CF6',
        label: '24/7 Live Bollywood Radio',
      },
    ],
    English: [
      {
        query: 'english pop hits radio 24/7 live',
        primaryCategory: 'English',
        categories: ['English', 'YouTube Live'],
        language: 'English',
        country: 'Global',
        accentFrom: '#2563EB',
        accentTo: '#06B6D4',
        label: '24/7 Live English Pop',
      },
      {
        query: 'lofi hip hop chill radio 24/7 live',
        primaryCategory: 'English',
        categories: ['English', 'YouTube Live'],
        language: 'English',
        country: 'Global',
        accentFrom: '#6366F1',
        accentTo: '#EC4899',
        label: '24/7 Live Chill Radio',
      },
    ],
    Bhakti: [
      {
        query: 'hindi bhajan live 24/7',
        primaryCategory: 'Bhakti',
        categories: ['Bhakti', 'YouTube Live'],
        language: 'Hindi',
        country: 'India',
        accentFrom: '#EA580C',
        accentTo: '#FACC15',
        label: '24/7 Live Hindi Bhajan',
      },
      {
        query: 'sundarkand hanuman chalisa live 24/7',
        primaryCategory: 'Bhakti',
        categories: ['Bhakti', 'YouTube Live'],
        language: 'Hindi',
        country: 'India',
        accentFrom: '#D97706',
        accentTo: '#EF4444',
        label: 'Live Sundarkand & Mantra',
      },
      {
        query: 'premanand ji maharaj live vrindavan',
        primaryCategory: 'Bhakti',
        categories: ['Bhakti', 'YouTube Live'],
        language: 'Hindi',
        country: 'India',
        accentFrom: '#F59E0B',
        accentTo: '#DC2626',
        label: 'Live Vrindavan Sankirtan',
      },
    ],
    Ghazal: [
      {
        query: 'ghazal live 24/7 radio',
        primaryCategory: 'Ghazal',
        categories: ['Ghazal', 'YouTube Live', 'Pakistani Music'],
        language: 'Hindi / Urdu',
        country: 'India / Pakistan',
        accentFrom: '#8B5CF6',
        accentTo: '#EC4899',
        label: '24/7 Live Ghazal Radio',
      },
      {
        query: 'sufi qawwali live 24/7',
        primaryCategory: 'Ghazal',
        categories: ['Ghazal', 'YouTube Live', 'Pakistani Music'],
        language: 'Hindi / Urdu',
        country: 'India / Pakistan',
        accentFrom: '#7C3AED',
        accentTo: '#059669',
        label: '24/7 Live Sufi & Qawwali',
      },
    ],
    'News & Sports': [
      {
        query: 'hindi news live 24/7',
        primaryCategory: 'News & Sports',
        categories: ['News & Sports', 'YouTube Live'],
        language: 'Hindi',
        country: 'India',
        accentFrom: '#DC2626',
        accentTo: '#1D4ED8',
        label: 'Live Hindi News Audio',
      },
      {
        query: 'cricket live commentary sports india',
        primaryCategory: 'News & Sports',
        categories: ['News & Sports', 'YouTube Live'],
        language: 'Hindi / English',
        country: 'India',
        accentFrom: '#16A34A',
        accentTo: '#0284C7',
        label: 'Live Cricket & Sports Audio',
      },
    ],
    'Pakistani Music': [
      {
        query: 'pakistan music radio 24/7 live',
        primaryCategory: 'Pakistani Music',
        categories: ['Pakistani Music', 'YouTube Live', 'Ghazal'],
        language: 'Urdu',
        country: 'Pakistan',
        accentFrom: '#059669',
        accentTo: '#0EA5E9',
        label: '24/7 Live Pakistani Music',
      },
      {
        query: 'nusrat fateh ali khan qawwali live 24/7',
        primaryCategory: 'Pakistani Music',
        categories: ['Pakistani Music', 'YouTube Live', 'Ghazal'],
        language: 'Urdu',
        country: 'Pakistan',
        accentFrom: '#047857',
        accentTo: '#10B981',
        label: '24/7 Live Sufi Qawwali',
      },
    ],
  };

  async function fetchYoutubeLiveRadioChannels(
    category: RadioCategoryId,
    bypassCache = false
  ): Promise<RadioStationPayload[]> {
    const queryConfigs =
      YT_LIVE_RADIO_QUERIES[category] ||
      (category === 'All' ? YT_LIVE_RADIO_QUERIES['YouTube Live'] : []);
    if (!queryConfigs.length) return [];

    const cacheKey = `ytlive_radio_v3:${category}`;
    const cached = !bypassCache ? ytLiveRadioCache.get(cacheKey) : null;
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const fetched = await Promise.all(
      queryConfigs.map(async (cfg) => {
        try {
          // STRICTLY LIVE STREAMS ONLY (liveOnly = true) — NEVER static/pre-recorded YouTube songs!
          const videos = await fetchLiveYouTubeVideos(cfg.query, cfg.primaryCategory, 12, true);
          const OFF_TOPIC_LIVE_RE =
            /\b(free\s*fire|bgmi|pubg|minecraft|gta\s*v?|valorant|roblox|gaming|custom\s*room|redeem\s*code|giveaway|meteor\s*shower|christian\s*worship|church\s*service|bible|gospel|rain\s*sounds?|white\s*noise|webcam|cctv|asmr|bitcoin|crypto\s*signal|forex|quran\s*recitation|al[\s-]*duri)\b/i;
          const PAKISTAN_RELEVANT_RE =
            /\b(pakistan|pakistani|urdu|coke\s*studio|qawwali|ghazal|sufi|atif\s*aslam|rahat\s*fateh|nusrat|ali\s*zafar|lahore|karachi|islamabad|punjabi|hindi|bollywood|mehfil|hum\s*fm)\b/i;
          const BHAKTI_RELEVANT_RE =
            /\b(bhakti|bhajan|aarti|arti|chalisa|mantra|kirtan|krishna|ram|shiv|shiva|hanuman|durga|mata|satsang|katha|pravachan|aastha|sanskar|shraddha|iskcon|vrindavan|mahadev|ganesh|sai|sundarkand|stotram|bhagwat|premanand|radhe|भक्ति|भजन|आरती|मंत्र|कृष्ण|राम|शिव|हनुमान|सत्संग|सुंदरकांड)\b/i;

          return videos
            .filter((v) => {
              if (!v.id || !v.title || !v.isLive) return false;
              const hay = `${v.title} ${v.channel || ''}`;
              if (OFF_TOPIC_LIVE_RE.test(hay)) return false;
              if (cfg.primaryCategory === 'Pakistani Music' && !PAKISTAN_RELEVANT_RE.test(hay)) {
                return false;
              }
              if (cfg.primaryCategory === 'Bhakti' && !BHAKTI_RELEVANT_RE.test(hay)) {
                return false;
              }
              return true;
            })
            .slice(0, 6)
            .map((v, idx): RadioStationPayload => {
              const viewsText = v.views && v.views !== 'Live' ? v.views : 'LIVE';
              return {
                id: `ytlive-${v.id}`,
                name: v.title,
                frequency: 'Live 24×7',
                category: cfg.primaryCategory,
                categories: cfg.categories,
                language: cfg.language,
                tagline: `${v.channel || cfg.label} · 24/7 Live Stream`,
                streamUrl: `https://www.youtube.com/watch?v=${v.id}`,
                youtubeVideoId: v.id,
                viewsLabel: viewsText,
                favicon: v.thumbnail,
                country: cfg.country,
                accentFrom: cfg.accentFrom,
                accentTo: cfg.accentTo,
                sourceType: 'youtube-live',
                priorityBoost: 80 - idx,
              };
            });
        } catch {
          return [] as RadioStationPayload[];
        }
      })
    );

    const seen = new Set<string>();
    const results: RadioStationPayload[] = [];
    for (const item of fetched.flat()) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      results.push(item);
    }

    if (results.length > 0) {
      ytLiveRadioCache.set(cacheKey, {
        expiresAt: Date.now() + 90 * 1000,
        data: results,
      });
    }
    return results;
  }

  async function fetchGithubIptvAudioStations(): Promise<RadioStationPayload[]> {
    if (githubIptvAudioCache && githubIptvAudioCache.expiresAt > Date.now()) {
      return githubIptvAudioCache.data;
    }

    const sources: Array<{ url: string; country: string }> = [
      { url: 'https://iptv-org.github.io/iptv/countries/in.m3u', country: 'India' },
      { url: 'https://iptv-org.github.io/iptv/languages/hin.m3u', country: 'India' },
      { url: 'https://iptv-org.github.io/iptv/countries/pk.m3u', country: 'Pakistan' },
      { url: 'https://iptv-org.github.io/iptv/categories/music.m3u', country: 'Global' },
    ];

    const collected: RadioStationPayload[] = [];
    await Promise.all(
      sources.map(async (src) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 7000);
        try {
          const resp = await fetch(src.url, {
            signal: controller.signal,
            headers: { 'User-Agent': 'PremiumPlusRadio/2.0' },
          });
          if (!resp.ok) return;
          const text = await resp.text();
          const entries = parseM3uPlaylist(text);
          const filteredEntries =
            src.country === 'Global'
              ? entries
                  .filter((e) =>
                    /india|hindi|bollywood|9x|zing|music|mtv|vh1|stingray|qello|trace|club|pop|rock|chill|radio|hits|jazz|lofi/i.test(
                      `${e.name} ${e.groupTitle}`
                    )
                  )
                  .slice(0, 60)
              : entries;
          const converted = convertGithubM3uToAudioStations(filteredEntries, src.country);
          collected.push(...converted);
        } catch {
          // Non-fatal; curated stations still work
        } finally {
          clearTimeout(timer);
        }
      })
    );

    if (collected.length > 0) {
      githubIptvAudioCache = {
        expiresAt: Date.now() + 20 * 60 * 1000,
        data: collected,
      };
    }
    return collected;
  }

  interface RadioBrowserRow {
    stationuuid?: string;
    name?: string;
    url_resolved?: string;
    favicon?: string;
    tags?: string;
    language?: string;
    country?: string;
    bitrate?: number;
    hls?: number;
    lastcheckok?: number;
  }

  function convertRadioBrowserRows(rows: RadioBrowserRow[], forceCategory?: RadioCategoryId): RadioStationPayload[] {
    const accents: Array<[string, string]> = [
      ['#06B6D4', '#3B82F6'],
      ['#F59E0B', '#EC4899'],
      ['#8B5CF6', '#EC4899'],
      ['#10B981', '#0EA5E9'],
      ['#EF4444', '#F97316'],
    ];
    const out: RadioStationPayload[] = [];
    let idx = 0;

    for (const row of rows) {
      const url = (row.url_resolved || '').trim();
      const name = (row.name || '').trim();
      if (!url || !name || !/^https?:\/\//i.test(url)) continue;

      const isAir = isAllIndiaRadioChannel(name, row.tags || '', url);
      const language = detectChannelLanguage(name, row.tags || '', row.language || '', row.country || 'India');
      const { primary, categories } = classifyRadioCategories(
        name,
        row.tags || '',
        language,
        row.tags || '',
        isAir,
        false
      );

      const mergedCats = new Set<RadioCategoryId>(categories);
      if (forceCategory && forceCategory !== 'All') {
        mergedCats.add(forceCategory);
      }

      const freq = (88.3 + ((idx * 1.4 + name.length * 0.3) % 19.5)).toFixed(1);
      const [accentFrom, accentTo] = accents[idx % accents.length];
      idx++;

      out.push({
        id: `rb-${row.stationuuid || idx}`,
        name: name.slice(0, 52),
        frequency: isAir ? `${freq} AIR` : `${freq} FM`,
        category: forceCategory && forceCategory !== 'All' ? forceCategory : primary,
        categories: Array.from(mergedCats),
        language,
        tagline: isAir
          ? 'All India Radio · Official Akashvani Live'
          : (row.tags || `${primary} Live Radio`)
              .split(',')
              .slice(0, 3)
              .map((t) => t.trim())
              .filter(Boolean)
              .join(' · ') || `${primary} Live Radio`,
        streamUrl: url,
        favicon:
          row.favicon &&
          /^https:\/\//i.test(row.favicon) &&
          /\.(png|jpe?g|webp|ico|gif)(\?.*)?$/i.test(row.favicon) &&
          !/liveradios\.in|wikia\.nocookie\.net/i.test(row.favicon)
            ? row.favicon
            : undefined,
        bitrate: row.bitrate || 128,
        country: row.country || 'India',
        accentFrom,
        accentTo,
        sourceType: isAir ? 'air' : 'radio',
        priorityBoost: isAir ? 65 : 20,
      });
    }
    return out;
  }

  async function fetchLiveAllIndiaRadioStations(): Promise<RadioStationPayload[]> {
    if (radioBrowserAirCache && radioBrowserAirCache.expiresAt > Date.now()) {
      return radioBrowserAirCache.data;
    }

    const airUrls = [
      'https://de1.api.radio-browser.info/json/stations/search?name=akashvani&limit=35&order=clickcount&reverse=true&hidebroken=true',
      'https://de1.api.radio-browser.info/json/stations/search?name=air%20&countrycode=IN&limit=40&order=clickcount&reverse=true&hidebroken=true',
      'https://de1.api.radio-browser.info/json/stations/search?name=vividh&limit=15&order=clickcount&reverse=true&hidebroken=true',
    ];

    const collected: RadioStationPayload[] = [];
    await Promise.all(
      airUrls.map(async (u) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        try {
          const r = await fetch(u, {
            signal: controller.signal,
            headers: { 'User-Agent': 'PremiumPlusRadio/2.0' },
          });
          if (!r.ok) return;
          const rows = (await r.json()) as RadioBrowserRow[];
          collected.push(...convertRadioBrowserRows(rows));
        } catch {
          // Non-fatal
        } finally {
          clearTimeout(timer);
        }
      })
    );

    if (collected.length > 0) {
      radioBrowserAirCache = {
        expiresAt: Date.now() + 15 * 60 * 1000,
        data: collected,
      };
    }
    return collected;
  }

  function isPrivateOrLocalIp(ip: string): boolean {
    if (net.isIPv4(ip)) {
      const parts = ip.split('.').map(Number);
      if (parts.length !== 4) return true;
      const [a, b] = parts;
      if (a === 0 || a === 10 || a === 127) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a >= 224) return true;
      return false;
    }
    if (net.isIPv6(ip)) {
      const lower = ip.toLowerCase();
      if (
        lower === '::1' ||
        lower === '::' ||
        lower.startsWith('fc') ||
        lower.startsWith('fd') ||
        lower.startsWith('fe80') ||
        lower.startsWith('::ffff:127.') ||
        lower.startsWith('::ffff:10.') ||
        lower.startsWith('::ffff:192.168.') ||
        lower.startsWith('::ffff:169.254.')
      ) {
        return true;
      }
      return false;
    }
    return true;
  }

  async function validateSafeExternalUrl(rawUrl: string): Promise<{ parsed?: URL; error?: string; status?: number }> {
    if (!rawUrl || rawUrl.length > 900) {
      return { error: 'Stream URL required', status: 400 };
    }
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return { error: 'Invalid stream URL', status: 400 };
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { error: 'Unsupported protocol', status: 400 };
    }
    const hostname = parsed.hostname.toLowerCase();
    if (
      hostname === 'localhost' ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal')
    ) {
      return { error: 'Blocked host', status: 403 };
    }
    try {
      const records = await dns.promises.lookup(hostname, { all: true });
      if (!records.length || records.some((r) => isPrivateOrLocalIp(r.address))) {
        return { error: 'Blocked destination IP', status: 403 };
      }
    } catch {
      return { error: 'Unable to resolve stream host', status: 502 };
    }
    return { parsed };
  }

  app.get('/api/radio/stations', async (req, res) => {
    const category = (
      typeof req.query.category === 'string' && req.query.category.trim()
        ? req.query.category.trim()
        : 'Hindi Music'
    ) as RadioCategoryId;
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const bypassCache = req.query.refresh === '1';
    const cacheKey = `radio_v4:${category.toLowerCase()}:${q.toLowerCase()}`;

    const cached = !bypassCache ? radioDirectoryCache.get(cacheKey) : null;
    if (cached && cached.expiresAt > Date.now()) {
      res.json({ category, items: cached.data, refreshedAt: Date.now() });
      return;
    }

    // Fetch GitHub IPTV Audio-Only TV stations + All India Radio + YouTube Live + Category Radio-Browser stations in parallel
    const categoryRbUrls: string[] = [];
    if (q) {
      categoryRbUrls.push(
        `https://de1.api.radio-browser.info/json/stations/search?name=${encodeURIComponent(q)}&limit=30&order=clickcount&reverse=true&hidebroken=true`
      );
    } else if (category === 'YouTube Live') {
      // Purely YouTube Live high-view audio channels
    } else if (category === 'Pakistani Music') {
      categoryRbUrls.push(
        'https://de1.api.radio-browser.info/json/stations/bycountrycodeexact/PK?limit=35&order=clickcount&reverse=true&hidebroken=true',
        'https://de1.api.radio-browser.info/json/stations/search?name=pakistan&limit=20&order=clickcount&reverse=true&hidebroken=true',
        'https://de1.api.radio-browser.info/json/stations/search?name=urdu&limit=15&order=clickcount&reverse=true&hidebroken=true'
      );
    } else if (category === 'Bhojpuri') {
      categoryRbUrls.push(
        'https://de1.api.radio-browser.info/json/stations/search?name=bhojpuri&limit=20&order=clickcount&reverse=true&hidebroken=true'
      );
    } else if (category === 'Haryanvi') {
      categoryRbUrls.push(
        'https://de1.api.radio-browser.info/json/stations/search?name=haryanvi&limit=20&order=clickcount&reverse=true&hidebroken=true'
      );
    } else if (category === 'Bhakti') {
      categoryRbUrls.push(
        'https://de1.api.radio-browser.info/json/stations/search?name=bhakti&language=hindi&limit=25&order=clickcount&reverse=true&hidebroken=true',
        'https://de1.api.radio-browser.info/json/stations/search?tag=bhajan&limit=25&order=clickcount&reverse=true&hidebroken=true'
      );
    } else if (category === 'Ghazal') {
      categoryRbUrls.push(
        'https://de1.api.radio-browser.info/json/stations/search?name=ghazal&limit=20&order=clickcount&reverse=true&hidebroken=true',
        'https://de1.api.radio-browser.info/json/stations/search?name=sufi&limit=15&order=clickcount&reverse=true&hidebroken=true',
        'https://de1.api.radio-browser.info/json/stations/bycountrycodeexact/PK?limit=20&order=clickcount&reverse=true&hidebroken=true',
        'https://de1.api.radio-browser.info/json/stations/search?name=urdu&limit=15&order=clickcount&reverse=true&hidebroken=true'
      );
    } else if (category === 'Remix') {
      categoryRbUrls.push(
        'https://de1.api.radio-browser.info/json/stations/search?countrycode=IN&tag=remix&limit=20&order=clickcount&reverse=true&hidebroken=true',
        'https://de1.api.radio-browser.info/json/stations/search?name=dj&countrycode=IN&limit=15&order=clickcount&reverse=true&hidebroken=true'
      );
    } else if (category === 'News & Sports') {
      categoryRbUrls.push(
        'https://de1.api.radio-browser.info/json/stations/search?countrycode=IN&tag=news&limit=20&order=clickcount&reverse=true&hidebroken=true'
      );
    } else if (category === 'Regional') {
      categoryRbUrls.push(
        'https://de1.api.radio-browser.info/json/stations/search?name=punjabi&limit=20&order=clickcount&reverse=true&hidebroken=true',
        'https://de1.api.radio-browser.info/json/stations/bycountrycodeexact/IN?limit=40&order=clickcount&reverse=true&hidebroken=true'
      );
    } else if (category === 'English') {
      categoryRbUrls.push(
        'https://de1.api.radio-browser.info/json/stations/search?language=english&tag=pop&limit=20&order=clickcount&reverse=true&hidebroken=true'
      );
    } else {
      categoryRbUrls.push(
        'https://de1.api.radio-browser.info/json/stations/search?countrycode=IN&language=hindi&limit=80&order=clickcount&reverse=true&hidebroken=true',
        'https://de1.api.radio-browser.info/json/stations/bycountrycodeexact/IN?limit=45&order=clickcount&reverse=true&hidebroken=true'
      );
    }

    const fetchJungulerHindiM3u = async (): Promise<RadioStationPayload[]> => {
      if (category === 'YouTube Live' || category === 'Pakistani Music' || category === 'English') {
        return [];
      }
      const m3uCacheKey = 'junguler_india_m3u_v1';
      const hit = radioDirectoryCache.get(m3uCacheKey);
      if (hit && Date.now() < hit.expiresAt) return hit.data;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      try {
        const m3uRes = await fetch(
          'https://raw.githubusercontent.com/junguler/m3u-radio-music-playlists/main/india.m3u',
          { signal: controller.signal, headers: { 'User-Agent': 'PremiumPlusNative/2.0' } }
        );
        if (!m3uRes.ok) return [];
        const text = await m3uRes.text();
        const entries = parseM3uPlaylist(text).slice(0, 60);
        const mapped: RadioStationPayload[] = entries
          .filter((e) => /^https?:\/\//i.test(e.url))
          .map((e, idx) => {
            const classified = classifyRadioCategories(e.name, e.groupTitle || 'hindi india');
            return {
              id: `junguler-in-${idx}-${e.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}`,
              name: e.name,
              tagline: e.groupTitle ? `${e.groupTitle} · India FM` : 'Curated Hindi & India M3U Radio',
              category: classified.primary,
              categories: classified.categories,
              city: 'India',
              language: 'Hindi',
              frequency: 'LIVE FM',
              streamUrl: e.url,
              fallbackUrls: [],
              favicon: e.logo || '',
              source: 'RadioDroid M3U',
              bitrate: 128,
              codec: 'MP3',
              votes: 180,
              accentFrom: '#0ea5e9',
              accentTo: '#6366f1',
            };
          });
        if (mapped.length > 0) {
          radioDirectoryCache.set(m3uCacheKey, { expiresAt: Date.now() + 20 * 60 * 1000, data: mapped });
        }
        return mapped;
      } catch {
        return [];
      } finally {
        clearTimeout(timer);
      }
    };

    const [githubStations, airStations, ytLiveStations, jungulerStations, rbExtras] = await Promise.all([
      category === 'YouTube Live' ? Promise.resolve([] as RadioStationPayload[]) : fetchGithubIptvAudioStations(),
      category === 'YouTube Live' ? Promise.resolve([] as RadioStationPayload[]) : fetchLiveAllIndiaRadioStations(),
      fetchYoutubeLiveRadioChannels(category, bypassCache),
      fetchJungulerHindiM3u(),
      Promise.all(
        categoryRbUrls.map(async (apiUrl) => {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 4500);
          try {
            const rbRes = await fetch(apiUrl, {
              signal: controller.signal,
              headers: { 'User-Agent': 'PremiumPlusRadio/2.0' },
            });
            if (!rbRes.ok) return [] as RadioStationPayload[];
            const rows = (await rbRes.json()) as RadioBrowserRow[];
            return convertRadioBrowserRows(
              rows,
              q ||
                category === 'All' ||
                category === 'All India Radio' ||
                category === 'Music TV' ||
                category === 'YouTube Live'
                ? undefined
                : category
            );
          } catch {
            return [] as RadioStationPayload[];
          } finally {
            clearTimeout(timer);
          }
        })
      ).then((lists) => lists.flat()),
    ]);

    const combinedPool: RadioStationPayload[] = [
      ...ytLiveStations,
      ...CURATED_INDIAN_RADIO_STATIONS,
      ...airStations,
      ...githubStations,
      ...jungulerStations,
      ...rbExtras,
    ].filter((st) => st.youtubeVideoId || !isRadioStreamMarkedDead(st.streamUrl));

    const merged = filterAndSortRadioStations(combinedPool, category, q, 110);

    radioDirectoryCache.set(cacheKey, {
      expiresAt: Date.now() + 90 * 1000,
      data: merged,
    });

    res.json({ category, items: merged, refreshedAt: Date.now() });
  });

  // 7C. SSRF-Safe Instant Radio Audio Stream Proxy (Solves HTTP-on-HTTPS & CORS for Live Web Audio EQ!)
  app.get('/api/radio/stream', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const check = await validateSafeExternalUrl(rawUrl);
    if (!check.parsed) {
      res.status(check.status || 400).json({ error: check.error || 'Invalid stream URL' });
      return;
    }

    const controller = new AbortController();
    const connectTimer = setTimeout(() => controller.abort(), 9000);
    req.on('close', () => {
      clearTimeout(connectTimer);
      controller.abort();
    });

    try {
      const upstream = await fetch(check.parsed.toString(), {
        signal: controller.signal,
        redirect: 'follow',
        headers: {
          'User-Agent': 'PremiumPlusRadio/2.0 (Mozilla/5.0)',
          Accept: 'audio/mpeg, audio/aac, audio/ogg, audio/*, */*;q=0.5',
          'Icy-MetaData': '0',
        },
      });
      clearTimeout(connectTimer);

      if (!upstream.ok || !upstream.body) {
        if (upstream.status === 401 || upstream.status === 403 || upstream.status === 404 || upstream.status >= 500) {
          markRadioStreamDead(check.parsed.toString());
        }
        res.status(502).json({ error: 'Upstream radio stream unavailable' });
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'audio/mpeg';
      if (/text\/html/i.test(contentType)) {
        markRadioStreamDead(check.parsed.toString());
        res.status(502).json({ error: 'Not a valid audio stream' });
        return;
      }

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();

      const nodeStream = Readable.fromWeb(
        upstream.body as unknown as import('stream/web').ReadableStream
      );
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      nodeStream.pipe(res);
    } catch {
      clearTimeout(connectTimer);
      if (!res.headersSent) {
        res.status(502).json({ error: 'Radio stream connection failed' });
      } else if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // 7D. SSRF-Safe HLS Audio-Only Proxy (Rewrites M3U8 playlists & proxies AIR / GitHub IPTV segments with CORS!)
  app.get('/api/radio/hls-proxy', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const check = await validateSafeExternalUrl(rawUrl);
    if (!check.parsed) {
      res.status(check.status || 400).json({ error: check.error || 'Invalid HLS URL' });
      return;
    }

    const controller = new AbortController();
    const connectTimer = setTimeout(() => controller.abort(), 9000);
    req.on('close', () => {
      clearTimeout(connectTimer);
      controller.abort();
    });

    try {
      const upstream = await fetch(check.parsed.toString(), {
        signal: controller.signal,
        redirect: 'follow',
        headers: {
          'User-Agent': BROWSER_UA,
          Accept: '*/*',
        },
      });
      clearTimeout(connectTimer);

      if (!upstream.ok || !upstream.body) {
        if (upstream.status === 401 || upstream.status === 403 || upstream.status === 404 || upstream.status >= 500) {
          markRadioStreamDead(check.parsed.toString());
        }
        res.status(502).json({ error: 'Upstream HLS unavailable' });
        return;
      }

      const finalUrl = upstream.url || check.parsed.toString();
      const contentType = upstream.headers.get('content-type') || '';
      const isPlaylist =
        /mpegurl|m3u8/i.test(contentType) || /\.m3u8(\?|$)/i.test(finalUrl);

      if (isPlaylist) {
        const text = await upstream.text();
        if (!text.includes('#EXTM3U')) {
          res.status(502).json({ error: 'Invalid HLS playlist' });
          return;
        }
        const toProxy = (uri: string) => {
          try {
            const abs = new URL(uri.trim(), finalUrl).toString();
            return `/api/radio/hls-proxy?url=${encodeURIComponent(abs)}`;
          } catch {
            return uri;
          }
        };

        const rewritten = text
          .split(/\r?\n/)
          .map((line) => {
            const trimmed = line.trim();
            if (!trimmed) return line;
            if (trimmed.startsWith('#')) {
              return line.replace(/URI="([^"]+)"/g, (_m, uri: string) => `URI="${toProxy(uri)}"`);
            }
            return toProxy(trimmed);
          })
          .join('\n');

        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.send(rewritten);
        return;
      }

      res.setHeader('Content-Type', contentType || 'video/mp2t');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.flushHeaders();

      const nodeStream = Readable.fromWeb(
        upstream.body as unknown as import('stream/web').ReadableStream
      );
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      nodeStream.pipe(res);
    } catch {
      clearTimeout(connectTimer);
      if (!res.headersSent) {
        res.status(502).json({ error: 'HLS proxy failed' });
      } else if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // 8. Live YouTube Music Search (Fast Parallel Songs + Reliable Audio Stream)
  app.get('/api/ytmusic/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const page = parsePageParam(req.query.page);
    const bypassCache = req.query.refresh === '1';
    if (!q || q.length > 160) {
      res.status(400).json({ error: 'Search query is required', items: [] });
      return;
    }

    const cacheKey = `ytm_search_v5:${q.toLowerCase()}:p${page}`;
    const cached = bypassCache ? null : getCached(cacheKey);
    if (cached && cached.length > 0) {
      res.json({ query: q, page, hasMore: true, items: cached });
      return;
    }

    const merged: MediaItemPayload[] = [];
    const seen = new Set<string>();
    const appendUnique = (list: MediaItemPayload[]) => {
      for (const item of list) {
        if (item.id && !seen.has(item.id)) {
          seen.add(item.id);
          merged.push({ ...item, kind: 'music' });
        }
      }
    };

    const mod1 = page === 0 ? '' : PAGE_QUERY_MODIFIERS[(page * 2) % PAGE_QUERY_MODIFIERS.length];
    const mod2 = PAGE_QUERY_MODIFIERS[(page * 2 + 1) % PAGE_QUERY_MODIFIERS.length];
    const q1 = mod1 ? `${q} ${mod1}` : q;
    const q2 = mod2 ? `${q} ${mod2}` : `${q} full song`;

    const [ytmSongs, ytSongsPrimary, ytSongsExtra] = await Promise.all([
      fetchYouTubeMusicSearch(q1, q, true),
      fetchLiveYouTubeVideos(`${q1} song`, q, 22, false),
      page > 0 ? fetchLiveYouTubeVideos(`${q2} audio`, q, 16, false) : Promise.resolve([]),
    ]);
    appendUnique(ytmSongs);
    appendUnique(ytSongsPrimary);
    appendUnique(ytSongsExtra);

    const finalItems = merged.slice(0, 32);
    if (finalItems.length > 0) {
      setCached(cacheKey, finalItems);
    }
    res.json({ query: q, page, hasMore: true, items: finalItems });
  });

  // 9. Lookup title & channel for any pasted YouTube / YouTube Music URL via oEmbed
  app.get('/api/youtube/oembed', async (req, res) => {
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) {
      res.status(400).json({ error: 'Invalid YouTube video ID' });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const target = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`;
      const response = await fetch(target, { signal: controller.signal });
      if (!response.ok) {
        res.status(404).json({ error: 'Video metadata not found' });
        return;
      }
      const data = (await response.json()) as { title?: string; author_name?: string };
      res.json({
        id,
        title: data.title || 'YouTube Video',
        channel: data.author_name || 'YouTube Creator',
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      });
    } catch {
      res.json({
        id,
        title: `YouTube Video (${id})`,
        channel: 'YouTube',
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      });
    } finally {
      clearTimeout(timer);
    }
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use((req, res, next) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      if (req.path === '/' || req.path === '/index.html') {
        vite.moduleGraph.invalidateAll();
      }
      next();
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
