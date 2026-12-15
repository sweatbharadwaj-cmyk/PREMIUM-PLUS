export interface SubscribedChannel {
  channelId: string;
  title: string;
  handle?: string;
  avatarUrl?: string;
  subscriberCount?: string;
  addedAt: number;
}

export interface ParsedChannelFeedVideo {
  id: string;
  title: string;
  channel: string;
  channelId: string;
  views: string;
  publishedAt: string;
  publishedTimestamp: number;
  duration: string;
  thumbnail: string;
  category: string;
  kind: 'video';
  isLive: boolean;
}

const STORAGE_PREFIX = 'pp_yt_subscriptions_v1::';

export function getSubscriptionsStorageKey(accountKey?: string | null): string {
  const normalized = (accountKey || 'guest').trim().toLowerCase() || 'guest';
  return `${STORAGE_PREFIX}${normalized}`;
}

export function loadSubscribedChannels(accountKey?: string | null): SubscribedChannel[] {
  try {
    const raw = localStorage.getItem(getSubscriptionsStorageKey(accountKey));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SubscribedChannel =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof item.channelId === 'string' &&
        item.channelId.trim().length > 0 &&
        typeof item.title === 'string' &&
        item.title.trim().length > 0
    );
  } catch {
    return [];
  }
}

export function saveSubscribedChannels(
  channels: SubscribedChannel[],
  accountKey?: string | null
): void {
  try {
    localStorage.setItem(
      getSubscriptionsStorageKey(accountKey),
      JSON.stringify(channels.slice(0, 200))
    );
  } catch {
    // Ignore storage quota issues
  }
}

export function normalizeChannelIdentity(channelId?: string, title?: string): string {
  const cleanId = (channelId || '').trim();
  if (/^UC[A-Za-z0-9_-]{18,}$/.test(cleanId)) {
    return cleanId;
  }
  const cleanTitle = (title || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return cleanTitle ? `name:${cleanTitle}` : '';
}

export function isChannelSubscribed(
  list: SubscribedChannel[],
  channelId?: string,
  title?: string
): boolean {
  const cleanId = (channelId || '').trim();
  const cleanTitle = (title || '').trim().toLowerCase();
  return list.some((sub) => {
    if (cleanId && sub.channelId === cleanId) return true;
    if (cleanTitle && sub.title.trim().toLowerCase() === cleanTitle) return true;
    return false;
  });
}

export function upsertSubscribedChannel(
  list: SubscribedChannel[],
  incoming: Omit<SubscribedChannel, 'addedAt'> & { addedAt?: number }
): SubscribedChannel[] {
  const id = normalizeChannelIdentity(incoming.channelId, incoming.title);
  if (!id || !incoming.title.trim()) return list;

  const cleanTitle = incoming.title.trim();
  const existingIdx = list.findIndex(
    (item) =>
      item.channelId === id ||
      item.title.trim().toLowerCase() === cleanTitle.toLowerCase()
  );

  const merged: SubscribedChannel = {
    channelId: /^UC[A-Za-z0-9_-]{18,}$/.test(incoming.channelId.trim())
      ? incoming.channelId.trim()
      : existingIdx >= 0 && /^UC[A-Za-z0-9_-]{18,}$/.test(list[existingIdx].channelId)
        ? list[existingIdx].channelId
        : id,
    title: cleanTitle,
    handle: incoming.handle || (existingIdx >= 0 ? list[existingIdx].handle : undefined),
    avatarUrl: incoming.avatarUrl || (existingIdx >= 0 ? list[existingIdx].avatarUrl : undefined),
    subscriberCount:
      incoming.subscriberCount || (existingIdx >= 0 ? list[existingIdx].subscriberCount : undefined),
    addedAt: incoming.addedAt ?? (existingIdx >= 0 ? list[existingIdx].addedAt : Date.now()),
  };

  if (existingIdx >= 0) {
    const next = [...list];
    next[existingIdx] = merged;
    return next;
  }
  return [merged, ...list].slice(0, 200);
}

export function removeSubscribedChannel(
  list: SubscribedChannel[],
  channelIdOrTitle: string
): SubscribedChannel[] {
  const needle = channelIdOrTitle.trim().toLowerCase();
  if (!needle) return list;
  return list.filter(
    (item) =>
      item.channelId.toLowerCase() !== needle && item.title.trim().toLowerCase() !== needle
  );
}

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

/**
 * Parses Google Takeout `subscriptions.csv`, NewPipe JSON export, or pasted
 * YouTube channel URLs / `@handles` into clean SubscribedChannel records.
 */
export function parseSubscriptionImportText(rawText: string): SubscribedChannel[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const found: SubscribedChannel[] = [];
  const seen = new Set<string>();
  const now = Date.now();

  const pushUnique = (channelId: string, title: string, handle?: string) => {
    const cleanId = normalizeChannelIdentity(channelId, title);
    const cleanTitle = title.trim();
    if (!cleanId || !cleanTitle) return;
    const key = cleanId.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    found.push({
      channelId: cleanId,
      title: cleanTitle,
      handle,
      addedAt: now,
    });
  };

  // 1. Try NewPipe / FreeTube JSON format
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const arr = Array.isArray(parsed)
        ? parsed
        : parsed &&
            typeof parsed === 'object' &&
            Array.isArray((parsed as { subscriptions?: unknown[] }).subscriptions)
          ? (parsed as { subscriptions: unknown[] }).subscriptions
          : [];
      for (const entry of arr) {
        if (!entry || typeof entry !== 'object') continue;
        const rec = entry as Record<string, unknown>;
        const url = String(rec.url || rec.channelUrl || rec.id || '');
        const idMatch = url.match(/(UC[A-Za-z0-9_-]{18,})/);
        const channelId =
          typeof rec.channelId === 'string' && /^UC[A-Za-z0-9_-]{18,}$/.test(rec.channelId)
            ? rec.channelId
            : idMatch?.[1] || '';
        const name = String(rec.name || rec.title || rec.channelTitle || '').trim();
        if (channelId || name) {
          pushUnique(channelId, name || channelId);
        }
      }
      if (found.length > 0) return found;
    } catch {
      // Fall through to CSV / text parser
    }
  }

  // 2. Parse Google Takeout subscriptions.csv or line-separated URLs / @handles / names
  const lines = trimmed.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Skip standard Takeout CSV header row
    if (/^channel\s*id\s*,/i.test(line)) continue;

    if (line.includes(',')) {
      const cols = splitCsvLine(line);
      const idCol = cols.find((c) => /^UC[A-Za-z0-9_-]{18,}$/.test(c));
      const urlCol = cols.find((c) => /youtube\.com\/channel\/UC[A-Za-z0-9_-]{18,}/i.test(c));
      const urlId = urlCol?.match(/(UC[A-Za-z0-9_-]{18,})/)?.[1];
      const channelId = idCol || urlId || '';
      const titleCol =
        cols.find(
          (c) =>
            c.length > 0 &&
            c !== idCol &&
            c !== urlCol &&
            !/^https?:\/\//i.test(c)
        ) || '';
      if (channelId || titleCol) {
        pushUnique(channelId, titleCol || channelId);
        continue;
      }
    }

    // Channel URL with UC... ID
    const channelIdMatch = line.match(/(UC[A-Za-z0-9_-]{18,})/);
    if (channelIdMatch) {
      pushUnique(channelIdMatch[1], channelIdMatch[1]);
      continue;
    }

    // Handle URL (youtube.com/@Handle) or bare @Handle
    const handleMatch = line.match(/@([A-Za-z0-9_.-]{2,})/);
    if (handleMatch) {
      const handle = `@${handleMatch[1]}`;
      pushUnique('', handleMatch[1], handle);
      continue;
    }

    // Plain channel name
    if (line.length >= 2 && line.length <= 80 && !/^https?:\/\//i.test(line)) {
      pushUnique('', line);
    }
  }

  return found;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function formatCompactViews(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return 'YouTube';
  if (count >= 1_000_000_000) return `${(count / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B views`;
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M views`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K views`;
  return `${count} views`;
}

export function formatRelativeDateFromIso(iso: string, nowMs = Date.now()): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'Recent';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) {
    const mins = Math.floor(diffSec / 60);
    return `${mins} ${mins === 1 ? 'minute' : 'minutes'} ago`;
  }
  if (diffSec < 86400) {
    const hrs = Math.floor(diffSec / 3600);
    return `${hrs} ${hrs === 1 ? 'hour' : 'hours'} ago`;
  }
  if (diffSec < 86400 * 7) {
    const days = Math.floor(diffSec / 86400);
    return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  }
  if (diffSec < 86400 * 30) {
    const weeks = Math.floor(diffSec / (86400 * 7));
    return `${weeks} ${weeks === 1 ? 'week' : 'weeks'} ago`;
  }
  if (diffSec < 86400 * 365) {
    const months = Math.floor(diffSec / (86400 * 30));
    return `${months} ${months === 1 ? 'month' : 'months'} ago`;
  }
  const years = Math.floor(diffSec / (86400 * 365));
  return `${years} ${years === 1 ? 'year' : 'years'} ago`;
}

/**
 * Pure parser for YouTube's official public Channel Atom XML feed:
 * `https://www.youtube.com/feeds/videos.xml?channel_id=UC...`
 */
export function parseYouTubeChannelAtomXml(
  xml: string,
  fallbackChannelName = 'YouTube Channel',
  nowMs = Date.now()
): ParsedChannelFeedVideo[] {
  if (!xml || !xml.includes('<entry>')) return [];

  const feedChannelIdMatch = xml.match(/<yt:channelId>([^<]+)<\/yt:channelId>/i);
  const feedTitleMatch = xml.match(/<title>([^<]+)<\/title>/i);
  const defaultChannelId = feedChannelIdMatch?.[1]?.trim() || '';
  const defaultChannelName = feedTitleMatch?.[1]
    ? decodeXmlEntities(feedTitleMatch[1].trim())
    : fallbackChannelName;

  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) || [];
  const results: ParsedChannelFeedVideo[] = [];
  const seen = new Set<string>();

  for (const entry of entries) {
    const videoId = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/i)?.[1]?.trim() || '';
    if (!videoId || seen.has(videoId)) continue;

    // Skip vertical Shorts links when marked explicitly
    const linkHref = entry.match(/<link[^>]+href="([^"]+)"/i)?.[1] || '';
    if (linkHref.includes('/shorts/')) continue;

    seen.add(videoId);

    const rawTitle =
      entry.match(/<media:title>([^<]+)<\/media:title>/i)?.[1] ||
      entry.match(/<title>([^<]+)<\/title>/i)?.[1] ||
      'YouTube Video';
    const title = decodeXmlEntities(rawTitle.trim());

    const authorName =
      entry.match(/<author>[\s\S]*?<name>([^<]+)<\/name>[\s\S]*?<\/author>/i)?.[1] ||
      defaultChannelName;
    const channel = decodeXmlEntities(authorName.trim()) || defaultChannelName;
    const channelId =
      entry.match(/<yt:channelId>([^<]+)<\/yt:channelId>/i)?.[1]?.trim() || defaultChannelId;

    const publishedIso = entry.match(/<published>([^<]+)<\/published>/i)?.[1]?.trim() || '';
    const publishedTimestamp = Number.isFinite(Date.parse(publishedIso))
      ? Date.parse(publishedIso)
      : 0;
    const publishedAt = formatRelativeDateFromIso(publishedIso, nowMs);

    const viewsRaw = entry.match(/<media:statistics[^>]+views="(\d+)"/i)?.[1];
    const views = viewsRaw ? formatCompactViews(Number(viewsRaw)) : 'YouTube';

    const thumbUrl =
      entry.match(/<media:thumbnail[^>]+url="([^"]+)"/i)?.[1] ||
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    results.push({
      id: videoId,
      title,
      channel,
      channelId,
      views,
      publishedAt,
      publishedTimestamp,
      duration: 'HD',
      thumbnail: thumbUrl,
      category: 'Subscriptions',
      kind: 'video',
      isLive: false,
    });
  }

  return results;
}
