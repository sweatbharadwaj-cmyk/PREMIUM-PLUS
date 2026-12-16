import {
  DEFAULT_MEDIA_PREFS,
  MediaPrefs,
  RadioStation,
  SponsorSegment,
  StreamManifest,
  SyncedLyricLine,
  VideoChapter,
  VideoItem,
  WatchProgressEntry,
} from "../model/mediaModels";
import { RAINBOW_CRYSTAL } from "../theme/globalThemeCatalog";

export interface PersistedAppState {
  themeId: string;
  mediaPrefs: MediaPrefs;
  acousticPresetId: string;
  watchHistory: VideoItem[];
  watchProgress: Record<string, WatchProgressEntry>;
  savedQueue: VideoItem[];
  recentSearches: string[];
  pinnedTopics: string[];
  blockedChannels: string[];
  favoriteRadioIds: string[];
  channelWatchCounts: Record<string, number>;
  categoryWatchCounts: Record<string, number>;
  keywordWatchCounts: Record<string, number>;
}

const STORAGE_KEY = "alpha_premium_plus_state_v1";

export function loadPersistedState(): PersistedAppState {
  const defaults: PersistedAppState = {
    themeId: RAINBOW_CRYSTAL.id,
    mediaPrefs: { ...DEFAULT_MEDIA_PREFS },
    acousticPresetId: "8D Audio",
    watchHistory: [],
    watchProgress: {},
    savedQueue: [],
    recentSearches: [],
    pinnedTopics: [],
    blockedChannels: [],
    favoriteRadioIds: [],
    channelWatchCounts: {},
    categoryWatchCounts: {},
    keywordWatchCounts: {},
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      ...defaults,
      ...parsed,
      mediaPrefs: { ...DEFAULT_MEDIA_PREFS, ...(parsed.mediaPrefs || {}) },
    };
  } catch {
    return defaults;
  }
}

export function savePersistedState(state: PersistedAppState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchBrowseFeed(browseId = "FEtrending", category = "For You", limit = 28): Promise<VideoItem[]> {
  try {
    const resp = await fetch(
      `/api/youtube/browse?browseId=${encodeURIComponent(browseId)}&category=${encodeURIComponent(category)}&limit=${limit}`
    );
    if (!resp.ok) return [];
    const data = await resp.json();
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

export async function searchVideos(
  query: string,
  category = "For You",
  opts: { limit?: number; liveOnly?: boolean; freshOnly?: boolean; sortByNewest?: boolean } = {}
): Promise<VideoItem[]> {
  try {
    const params = new URLSearchParams({
      q: query,
      category,
      limit: String(opts.limit || 24),
      liveOnly: String(Boolean(opts.liveOnly)),
      freshOnly: String(Boolean(opts.freshOnly)),
      sortByNewest: String(Boolean(opts.sortByNewest)),
    });
    const resp = await fetch(`/api/youtube/search?${params.toString()}`);
    if (!resp.ok) return [];
    const data = await resp.json();
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

export async function fetchSearchSuggestions(query: string): Promise<string[]> {
  if (query.trim().length < 2) return [];
  try {
    const resp = await fetch(`/api/youtube/suggest?q=${encodeURIComponent(query.trim())}`);
    if (!resp.ok) return [];
    const data = await resp.json();
    return Array.isArray(data.suggestions) ? data.suggestions : [];
  } catch {
    return [];
  }
}

export async function searchMusic(query: string, category = "All", limit = 28): Promise<VideoItem[]> {
  try {
    const params = new URLSearchParams({ q: query, category, limit: String(limit) });
    const resp = await fetch(`/api/youtube/music?${params.toString()}`);
    if (!resp.ok) return [];
    const data = await resp.json();
    return Array.isArray(data.items) ? data.items : [];
  } catch {
    return [];
  }
}

export async function fetchPlayableStream(videoId: string, excludeMirrors: string[] = []): Promise<StreamManifest | null> {
  try {
    const params = excludeMirrors.length ? `?exclude=${encodeURIComponent(excludeMirrors.join(","))}` : "";
    const resp = await fetch(`/api/youtube/stream/${encodeURIComponent(videoId)}${params}`);
    if (!resp.ok) return null;
    const data = await resp.json();
    return data.manifest || null;
  } catch {
    return null;
  }
}

export async function fetchNextDetails(videoId: string): Promise<{ chapters: VideoChapter[]; relatedVideos: VideoItem[] }> {
  try {
    const resp = await fetch(`/api/youtube/next/${encodeURIComponent(videoId)}`);
    if (!resp.ok) return { chapters: [], relatedVideos: [] };
    const data = await resp.json();
    return {
      chapters: Array.isArray(data.chapters) ? data.chapters : [],
      relatedVideos: Array.isArray(data.relatedVideos) ? data.relatedVideos : [],
    };
  } catch {
    return { chapters: [], relatedVideos: [] };
  }
}

export async function fetchSponsorSegments(videoId: string): Promise<SponsorSegment[]> {
  try {
    const resp = await fetch(`/api/youtube/sponsor/${encodeURIComponent(videoId)}`);
    if (!resp.ok) return [];
    const data = await resp.json();
    return Array.isArray(data.segments) ? data.segments : [];
  } catch {
    return [];
  }
}

export async function fetchSyncedLyrics(
  title: string,
  artist: string
): Promise<{ syncedLyrics: SyncedLyricLine[]; plainLyrics: string }> {
  try {
    const params = new URLSearchParams({ title, artist });
    const resp = await fetch(`/api/youtube/lyrics?${params.toString()}`);
    if (!resp.ok) return { syncedLyrics: [], plainLyrics: "" };
    const data = await resp.json();
    return {
      syncedLyrics: Array.isArray(data.syncedLyrics) ? data.syncedLyrics : [],
      plainLyrics: typeof data.plainLyrics === "string" ? data.plainLyrics : "",
    };
  } catch {
    return { syncedLyrics: [], plainLyrics: "" };
  }
}

export async function fetchRadioStations(category: string, query = ""): Promise<RadioStation[]> {
  try {
    const params = new URLSearchParams({ category, q: query });
    const resp = await fetch(`/api/radio/stations?${params.toString()}`);
    if (!resp.ok) return [];
    const data = await resp.json();
    return Array.isArray(data.stations) ? data.stations : [];
  } catch {
    return [];
  }
}

export async function resolveRadioStreamUrl(rawUrl: string): Promise<string> {
  try {
    const resp = await fetch(`/api/radio/resolve?url=${encodeURIComponent(rawUrl)}`);
    if (!resp.ok) return rawUrl;
    const data = await resp.json();
    return data.url || rawUrl;
  } catch {
    return rawUrl;
  }
}

export function buildProxyStreamUrl(rawUrl: string, userAgent?: string): string {
  const params = new URLSearchParams({ url: rawUrl });
  if (userAgent) params.set("ua", userAgent);
  return `/api/stream-proxy?${params.toString()}`;
}

export function buildProxyHlsUrl(rawUrl: string, userAgent?: string): string {
  const params = new URLSearchParams({ url: rawUrl });
  if (userAgent) params.set("ua", userAgent);
  return `/api/hls-proxy?${params.toString()}`;
}
