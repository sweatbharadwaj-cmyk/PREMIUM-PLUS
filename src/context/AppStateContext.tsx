import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import {
  DEFAULT_MEDIA_PREFS,
  MediaPrefs,
  RadioStation,
  SponsorSegment,
  StreamManifest,
  StreamQualityOption,
  SyncedLyricLine,
  VideoChapter,
  VideoItem,
  WatchProgressEntry,
  extractYouTubeVideoId,
  fallbackVideoThumb,
  selectBestQualityOption,
} from "../model/mediaModels";
import { ACOUSTIC_PRESETS, getAcousticPresetById } from "../model/acousticPresets";
import { GlobalAppTheme, getThemeById } from "../theme/globalThemeCatalog";
import {
  PersistedAppState,
  buildProxyHlsUrl,
  buildProxyStreamUrl,
  fetchBrowseFeed,
  fetchNextDetails,
  fetchPlayableStream,
  fetchRadioStations,
  fetchSearchSuggestions,
  fetchSponsorSegments,
  fetchSyncedLyrics,
  loadPersistedState,
  resolveRadioStreamUrl,
  savePersistedState,
  searchMusic as apiSearchMusic,
  searchVideos as apiSearchVideos,
} from "../services/apiClient";
import { webAudioDsp } from "../player/webAudioDsp";
import { YTPlayerHandle, loadYouTubeIframeApi, preloadYouTubeIframeApi } from "../player/ytIframeEngine";

export type RootTab = "HOME" | "MUSIC" | "RADIO";
export type ActivePlaybackMode = "NONE" | "VIDEO" | "MUSIC" | "RADIO";

export interface PlaybackSnapshot {
  mode: ActivePlaybackMode;
  isPlaying: boolean;
  isBuffering: boolean;
  currentPositionMs: number;
  durationMs: number;
  playbackSpeed: number;
  isBoostActive: boolean;
  errorMessage: string | null;
}

export interface BananaPlayUiState {
  selectedTab: RootTab;
  activeTheme: GlobalAppTheme;
  mediaPrefs: MediaPrefs;
  acousticPresetId: string;

  selectedCategory: string;
  selectedLiveTopic: string;
  homeSearchQuery: string;
  searchSuggestions: string[];
  homeVideos: VideoItem[];
  isHomeLoading: boolean;
  isHomeRefreshing: boolean;
  isHomeAppending: boolean;

  activeVideo: VideoItem | null;
  isPlayerMinimized: boolean;
  selectedQualityLabel: string;
  streamError: string | null;
  sponsorSegments: SponsorSegment[];
  chapters: VideoChapter[];
  relatedVideos: VideoItem[];

  isResolvingStream: boolean;
  activeManifest: StreamManifest | null;
  playbackSourceMode: "direct" | "embed";
  isEmbedMutedFallback: boolean;
  embedSession: {
    videoId: string;
    mode: "VIDEO" | "MUSIC";
    startSec: number;
    nonce: number;
  } | null;
  playerSleepRemainingSec: number;

  selectedMusicPlatform: string;
  selectedMusicMood: string;
  musicSearchQuery: string;
  musicTracks: VideoItem[];
  isMusicLoading: boolean;
  activeMusicTrack: VideoItem | null;
  musicRepeat: boolean;
  musicShuffle: boolean;
  syncedLyrics: SyncedLyricLine[];
  plainLyrics: string;
  isLyricsLoading: boolean;

  selectedRadioCategory: string;
  radioSearchQuery: string;
  radioStations: RadioStation[];
  isRadioLoading: boolean;
  activeRadioStation: RadioStation | null;
  favoriteRadioIds: string[];

  watchHistory: VideoItem[];
  watchProgress: Record<string, WatchProgressEntry>;
  savedQueue: VideoItem[];
  recentSearches: string[];
  pinnedTopics: string[];
  blockedChannels: string[];
  channelWatchCounts: Record<string, number>;
  categoryWatchCounts: Record<string, number>;
  keywordWatchCounts: Record<string, number>;
  showThemeStudio: boolean;
  showYouHub: boolean;
  toastMessage: string | null;
}

const CATEGORY_QUERY_POOLS: Record<string, string[]> = {
  "For You": [
    "trending videos india today",
    "popular hindi tech science podcast latest",
    "latest bollywood trailers music 4k",
    "cricket highlights india latest hd",
    "hindi documentary motivation business stories",
  ],
  Motivation: [
    "premanand ji maharaj latest satsang pravachan vrindavan",
    "osho hindi pravachan meditation life wisdom",
    "hindi motivational podcast self improvement discipline",
    "best hindi book summary atomic habits chanakya niti",
  ],
  AI: [
    "new ai tools news today hindi english",
    "artificial intelligence latest update gemini openai claude",
    "ai agents coding automation tutorial latest",
  ],
  "Tech & Mobile": [
    "latest smartphone launch review india",
    "flagship phone camera comparison latest india",
    "gadgets laptops earbuds new launch review india",
  ],
  Coding: [
    "kotlin jetpack compose android tutorial project",
    "web development react typescript ai build latest",
    "system design backend software engineering latest",
  ],
  "News & Current Affairs": [
    "daily current affairs today hindi english india",
    "today breaking news india world headlines",
    "geopolitics india world affairs latest analysis",
  ],
  Education: [
    "upsc cse preparation strategy current affairs",
    "science and technology lecture upsc ssc",
    "khan sir studyiq drishti ias latest lecture",
  ],
  Music: [
    "new bollywood song official video 4k latest",
    "arijit singh shreya ghoshal latest romantic songs",
    "coke studio india unplugged live song",
  ],
  "4K Cinema": [
    "4k 60fps hdr ultra hd cinematic nature wildlife",
    "4k hdr scenic earth aerial drone mountains",
    "4k hdr night city tokyo dubai drone",
  ],
  Live: [
    "india live news channel stream today",
    "live 24/7 lofi chill study radio music",
    "earth from space nasa 4k live cam",
  ],
  "Movies & Trailers": [
    "official movie trailer 4k india latest new",
    "south indian action movie trailer hindi 4k",
  ],
  "Cricket & Sports": [
    "cricket match highlights latest full hd india",
    "ipl t20 cricket thriller highlights",
  ],
  Podcasts: [
    "hindi podcast latest episode full",
    "raj shamani ranveer show nikhil kamath podcast",
  ],
  Gaming: [
    "pc gaming gameplay 4k 60fps ultra graphics",
    "gta 5 rdr2 cyberpunk 4k realistic gameplay",
  ],
  "Science & Space": [
    "space science documentary latest 4k",
    "isro nasa rocket launch space news latest",
  ],
  "Finance & Business": [
    "indian stock market nifty sensex analysis today",
    "personal finance investing mutual funds india",
  ],
  "Health & Fitness": [
    "home workout fitness routine science",
    "yoga pranayama morning routine wellness india",
  ],
};

const LIVE_SUBTOPIC_QUERIES: Record<string, string> = {
  "All Live": "live news music sports india 24/7",
  "News India": "india hindi news live channel tv",
  "24/7 Music": "hindi bollywood lofi music radio 24/7 live",
  "Sports & Cricket": "cricket football sports live match stream",
  "4K Space & Earth": "earth from space nasa 4k nature live cam",
  "Gaming Live": "bgmi gta valorant gaming live stream india",
};

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "from", "this", "that", "your", "you", "are",
  "was", "have", "has", "will", "how", "what", "why", "who", "when", "where",
  "official", "video", "videos", "song", "songs", "music", "latest", "new",
  "full", "episode", "live", "today", "hindi", "english", "india", "indian",
  "trailer", "status", "shorts", "short", "part", "ft", "feat", "vs", "hd", "uhd",
]);

function extractTopicKeywords(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
  return Array.from(new Set(words)).slice(0, 8);
}

function capAffinityMap(source: Record<string, number>, maxSize: number): Record<string, number> {
  const entries = Object.entries(source);
  if (entries.length <= maxSize) return source;
  entries.sort((a, b) => b[1] - a[1]);
  return Object.fromEntries(entries.slice(0, maxSize));
}

function freshnessScore(publishedAt: string): number {
  const p = (publishedAt || "").trim().toLowerCase();
  if (!p || p === "recent") return 6;
  if (p.includes("live") || p.includes("just now") || p.includes("second")) return 50;
  if (p.includes("minute")) return 46;
  const match = p.match(/(\d+)/);
  const num = match ? parseInt(match[1], 10) : 1;
  if (p.includes("hour")) return Math.max(28, 42 - num * 0.8);
  if (p.includes("day")) return num <= 1 ? 24 : num <= 3 ? 18 : 12;
  if (p.includes("week")) return num <= 1 ? 4 : -6;
  if (p.includes("month")) return -18;
  if (p.includes("year")) return -36;
  return 4;
}

function rankByFreshness(candidates: VideoItem[]): VideoItem[] {
  if (candidates.length <= 1) return candidates;
  return candidates
    .map((video, idx) => ({ video, score: freshnessScore(video.publishedAt) - idx * 0.35 }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.video);
}

function buildAlgorithmSeedQueries(st: BananaPlayUiState): string[] {
  const seeds: string[] = [];
  const addSeed = (s: string) => {
    if (s && !seeds.includes(s)) seeds.push(s);
  };

  const channelScores: Record<string, number> = {};
  Object.entries(st.channelWatchCounts).forEach(([ch, count]) => {
    channelScores[ch] = (channelScores[ch] || 0) + count * 10;
  });
  st.watchHistory.slice(0, 15).forEach((v, idx) => {
    const prog = st.watchProgress[v.id];
    const progressBonus =
      prog && prog.durationSec > 10 && (prog.currentSec * 100) / prog.durationSec >= 40 ? 8 : 0;
    channelScores[v.channel] = (channelScores[v.channel] || 0) + (10 - idx * 0.5) + progressBonus;
  });

  Object.entries(channelScores)
    .filter(([ch]) => ch.trim() && ch !== "Direct Link" && ch !== "YouTube")
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .forEach(([ch]) => addSeed(`${ch} latest`));

  st.pinnedTopics.slice(0, 2).forEach((t) => addSeed(`${t} latest`));

  Object.entries(st.categoryWatchCounts)
    .filter(([cat]) => cat !== "For You" && cat !== "Search" && cat !== "Subscriptions")
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .forEach(([cat]) => {
      const pool = CATEGORY_QUERY_POOLS[cat];
      addSeed(pool && pool.length > 0 ? pool[0] : `${cat} latest`);
    });

  const topKeywords = Object.entries(st.keywordWatchCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => k);
  if (topKeywords.length >= 2) {
    addSeed(`${topKeywords.join(" ")} latest`);
  } else if (st.recentSearches.length > 0) {
    addSeed(`${st.recentSearches[0]} latest`);
  }

  return seeds;
}

function rankVideosByAlgorithm(
  candidates: VideoItem[],
  st: BananaPlayUiState,
  sourceBonus: Record<string, number> = {}
): VideoItem[] {
  if (candidates.length <= 1) return candidates;

  const historyIds = new Set(st.watchHistory.map((v) => v.id));
  const channelCountLower: Record<string, number> = {};
  Object.entries(st.channelWatchCounts).forEach(([k, v]) => {
    channelCountLower[k.toLowerCase()] = v;
  });

  const channelCompletionBonus: Record<string, number> = {};
  for (const hist of st.watchHistory) {
    const prog = st.watchProgress[hist.id];
    if (prog && prog.durationSec > 10) {
      const ratio = prog.currentSec / prog.durationSec;
      if (ratio >= 0.4) {
        const key = hist.channel.toLowerCase();
        channelCompletionBonus[key] = Math.max(channelCompletionBonus[key] || 0, ratio * 22);
      }
    }
  }

  const pinnedTokens = new Set(st.pinnedTopics.flatMap((t) => extractTopicKeywords(t)));
  const recentSearchTokens = new Set(st.recentSearches.slice(0, 5).flatMap((t) => extractTopicKeywords(t)));

  const scored = candidates.map((video, idx) => {
    const chLower = video.channel.toLowerCase();
    const chWatches = channelCountLower[chLower] || 0;
    const catWatches = st.categoryWatchCounts[video.category] || 0;
    const titleTokens = extractTopicKeywords(video.title);

    let score = (sourceBonus[video.id] ?? 10 - idx * 0.25) + freshnessScore(video.publishedAt);
    score += chWatches * 28;
    score += channelCompletionBonus[chLower] || 0;
    score += catWatches * 16;

    for (const tok of titleTokens) {
      score += (st.keywordWatchCounts[tok] || 0) * 10;
      if (pinnedTokens.has(tok)) score += 26;
      if (recentSearchTokens.has(tok)) score += 14;
    }

    if (historyIds.has(video.id)) {
      const prog = st.watchProgress[video.id];
      const completed = prog && prog.durationSec > 10 && prog.currentSec / prog.durationSec >= 0.75;
      score -= completed ? 55 : 25;
    }

    return { video, score };
  });

  const result: VideoItem[] = [];
  const pickedChannelCounts: Record<string, number> = {};
  while (scored.length > 0) {
    let bestIdx = 0;
    let bestAdjusted = -Infinity;
    for (let i = 0; i < scored.length; i++) {
      const { video, score } = scored[i];
      const chPenalty = (pickedChannelCounts[video.channel.toLowerCase()] || 0) * 18;
      const adjusted = score - chPenalty;
      if (adjusted > bestAdjusted) {
        bestAdjusted = adjusted;
        bestIdx = i;
      }
    }
    const chosen = scored.splice(bestIdx, 1)[0].video;
    result.push(chosen);
    const key = chosen.channel.toLowerCase();
    pickedChannelCounts[key] = (pickedChannelCounts[key] || 0) + 1;
  }

  return result;
}

export interface AppControllerContextValue {
  state: BananaPlayUiState;
  playback: PlaybackSnapshot;
  audioBars: number[];
  attachVideoElement: (el: HTMLVideoElement | null) => void;
  attachEmbedContainer: (el: HTMLDivElement | null) => void;
  selectTab: (tab: RootTab) => void;
  loadHomeCategory: (category: string, isRefresh?: boolean) => void;
  selectLiveSubtopic: (topic: string) => void;
  updateSearchSuggestions: (draft: string) => void;
  searchHome: (query: string) => void;
  clearHomeSearch: () => void;
  loadMoreHomeVideos: () => void;

  openVideo: (video: VideoItem, audioOnly?: boolean) => void;
  selectStreamQuality: (option: StreamQualityOption) => void;
  toggleUnifiedPlayPause: () => void;
  seekUnifiedTo: (positionMs: number) => void;
  seekUnifiedRelative: (deltaMs: number) => void;
  setBoostSpeed: (active: boolean) => void;
  unmuteEmbedFallback: () => void;
  getVideoTasteReason: (video: VideoItem) => string | null;
  minimizePlayer: () => void;
  expandPlayer: () => void;
  retryActiveStream: () => void;
  playNextRelatedVideo: () => void;
  switchToAudioMode: (video: VideoItem) => void;
  closePlayer: () => void;

  selectMusicPlatform: (platformId: string) => void;
  selectMusicMood: (mood: string) => void;
  loadMusicFeed: (platformId: string, mood: string) => void;
  searchMusic: (query: string) => void;
  playMusicTrack: (track: VideoItem) => void;
  nextMusicTrack: () => void;
  prevMusicTrack: () => void;
  toggleMusicRepeat: () => void;
  toggleMusicShuffle: () => void;

  loadRadioStations: (category: string, query?: string) => void;
  playRadioStation: (station: RadioStation) => void;
  nextRadioStation: () => void;
  prevRadioStation: () => void;
  toggleFavoriteRadio: (stationId: string) => void;
  orderedRadioStations: () => RadioStation[];

  selectAcousticPreset: (presetId: string) => void;
  setSleepTimerMinutes: (minutes: number) => void;
  updateMediaPrefs: (updater: (prev: MediaPrefs) => MediaPrefs) => void;
  selectTheme: (theme: GlobalAppTheme) => void;
  clearRecentSearches: () => void;
  resetAlgorithmSignals: () => void;
  toggleQueueItem: (video: VideoItem) => void;
  clearQueue: () => void;
  togglePinnedTopic: (topic: string) => void;
  blockChannel: (channelName: string) => void;
  unblockChannel: (channelName: string) => void;
  clearWatchHistory: () => void;
  setShowThemeStudio: (show: boolean) => void;
  setShowYouHub: (show: boolean) => void;
  showToast: (msg: string) => void;
}

const AppStateContext = createContext<AppControllerContextValue | null>(null);

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialSaved = useRef<PersistedAppState>(loadPersistedState());

  const [state, setState] = useState<BananaPlayUiState>(() => {
    const s = initialSaved.current;
    return {
      selectedTab: "HOME",
      activeTheme: getThemeById(s.themeId),
      mediaPrefs: { ...DEFAULT_MEDIA_PREFS, ...s.mediaPrefs },
      acousticPresetId: s.acousticPresetId || ACOUSTIC_PRESETS[0].id,
      selectedCategory: "For You",
      selectedLiveTopic: "All Live",
      homeSearchQuery: "",
      searchSuggestions: [],
      homeVideos: [],
      isHomeLoading: true,
      isHomeRefreshing: false,
      isHomeAppending: false,

      activeVideo: null,
      isPlayerMinimized: false,
      selectedQualityLabel: s.mediaPrefs?.preferredQuality || "Auto",
      streamError: null,
      sponsorSegments: [],
      chapters: [],
      relatedVideos: [],
      isResolvingStream: false,
      activeManifest: null,
      playbackSourceMode: "direct",
      isEmbedMutedFallback: false,
      embedSession: null,
      playerSleepRemainingSec: 0,

      selectedMusicPlatform: "ytmusic",
      selectedMusicMood: "Trending",
      musicSearchQuery: "",
      musicTracks: [],
      isMusicLoading: false,
      activeMusicTrack: null,
      musicRepeat: false,
      musicShuffle: false,
      syncedLyrics: [],
      plainLyrics: "",
      isLyricsLoading: false,

      selectedRadioCategory: "Hindi Music",
      radioSearchQuery: "",
      radioStations: [],
      isRadioLoading: false,
      activeRadioStation: null,
      favoriteRadioIds: s.favoriteRadioIds || [],

      watchHistory: s.watchHistory || [],
      watchProgress: s.watchProgress || {},
      savedQueue: s.savedQueue || [],
      recentSearches: s.recentSearches || [],
      pinnedTopics: s.pinnedTopics || [],
      blockedChannels: s.blockedChannels || [],
      channelWatchCounts: s.channelWatchCounts || {},
      categoryWatchCounts: s.categoryWatchCounts || {},
      keywordWatchCounts: s.keywordWatchCounts || {},
      showThemeStudio: false,
      showYouHub: false,
      toastMessage: null,
    };
  });

  const [playback, setPlayback] = useState<PlaybackSnapshot>({
    mode: "NONE",
    isPlaying: false,
    isBuffering: false,
    currentPositionMs: 0,
    durationMs: 0,
    playbackSpeed: initialSaved.current.mediaPrefs?.playbackSpeed || 1.0,
    isBoostActive: false,
    errorMessage: null,
  });

  const [audioBars, setAudioBars] = useState<number[]>(() => new Array(20).fill(0.12));

  const stateRef = useRef(state);
  stateRef.current = state;
  const playbackRef = useRef(playback);
  playbackRef.current = playback;

  // Persist user data whenever relevant state slices change
  useEffect(() => {
    savePersistedState({
      themeId: state.activeTheme.id,
      mediaPrefs: state.mediaPrefs,
      acousticPresetId: state.acousticPresetId,
      watchHistory: state.watchHistory,
      watchProgress: state.watchProgress,
      savedQueue: state.savedQueue,
      recentSearches: state.recentSearches,
      pinnedTopics: state.pinnedTopics,
      blockedChannels: state.blockedChannels,
      favoriteRadioIds: state.favoriteRadioIds,
      channelWatchCounts: state.channelWatchCounts,
      categoryWatchCounts: state.categoryWatchCounts,
      keywordWatchCounts: state.keywordWatchCounts,
    });
  }, [
    state.activeTheme.id,
    state.mediaPrefs,
    state.acousticPresetId,
    state.watchHistory,
    state.watchProgress,
    state.savedQueue,
    state.recentSearches,
    state.pinnedTopics,
    state.blockedChannels,
    state.favoriteRadioIds,
    state.channelWatchCounts,
    state.categoryWatchCounts,
    state.keywordWatchCounts,
  ]);

  // Apply acoustic preset to DSP whenever it changes
  useEffect(() => {
    webAudioDsp.applyPreset(getAcousticPresetById(state.acousticPresetId));
  }, [state.acousticPresetId]);

  // Media elements and HLS / YT IFrame API management
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const embedContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerHandle | null>(null);
  const activeEmbedNonceRef = useRef<number>(0);
  const hlsRef = useRef<Hls | null>(null);
  const pendingVideoPlayRef = useRef<{
    videoUrl: string;
    audioUrl?: string | null;
    isHls: boolean;
    userAgent: string;
    speed: number;
    startPositionMs: number;
  } | null>(null);

  const homePageRef = useRef(0);
  const prefetchedHomePageRef = useRef<VideoItem[]>([]);
  const homeLoadTokenRef = useRef(0);
  const homePrefetchTokenRef = useRef(0);
  const homeAppendingRef = useRef(false);
  const musicLoadTokenRef = useRef(0);
  const radioLoadTokenRef = useRef(0);
  const streamLoadTokenRef = useRef(0);
  const musicLoadedOnceRef = useRef(false);
  const radioLoadedOnceRef = useRef(false);
  const triedQualityLabelsRef = useRef<Set<string>>(new Set());
  const triedMirrorTagsRef = useRef<Set<string>>(new Set());
  const triedMusicFallbackUrlRef = useRef(false);
  const lastProgressSaveMsRef = useRef(0);
  const lastWatchReinforceMsRef = useRef(0);
  const learnedRelatedVideosRef = useRef<VideoItem[]>([]);
  const embedAutoplayTimerRef = useRef<number | null>(null);
  const embedGestureClearTimerRef = useRef<number | null>(null);
  const embedReadyTimeoutRef = useRef<number | null>(null);
  const embedPollTimerRef = useRef<number | null>(null);
  const watchdogTimerRef = useRef<number | null>(null);
  const sleepTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const suggestTimerRef = useRef<number | null>(null);

  useEffect(() => {
    preloadYouTubeIframeApi();
  }, []);

  const showToast = useCallback((message: string) => {
    setState((prev) => ({ ...prev, toastMessage: message }));
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setState((prev) => (prev.toastMessage === message ? { ...prev, toastMessage: null } : prev));
    }, 2400);
  }, []);

  const clearWatchdog = useCallback(() => {
    if (watchdogTimerRef.current) {
      window.clearTimeout(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
  }, []);

  const destroyHls = useCallback(() => {
    if (hlsRef.current) {
      try {
        hlsRef.current.destroy();
      } catch {
        // ignore
      }
      hlsRef.current = null;
    }
  }, []);

  const clearEmbedTimers = useCallback(() => {
    if (embedAutoplayTimerRef.current) {
      window.clearTimeout(embedAutoplayTimerRef.current);
      embedAutoplayTimerRef.current = null;
    }
    if (embedGestureClearTimerRef.current) {
      window.clearTimeout(embedGestureClearTimerRef.current);
      embedGestureClearTimerRef.current = null;
    }
    if (embedReadyTimeoutRef.current) {
      window.clearTimeout(embedReadyTimeoutRef.current);
      embedReadyTimeoutRef.current = null;
    }
    if (embedPollTimerRef.current) {
      window.clearInterval(embedPollTimerRef.current);
      embedPollTimerRef.current = null;
    }
  }, []);

  const destroyYtPlayer = useCallback(() => {
    clearEmbedTimers();
    activeEmbedNonceRef.current = 0;
    if (ytPlayerRef.current) {
      try {
        ytPlayerRef.current.stopVideo?.();
      } catch {
        // ignore
      }
      try {
        ytPlayerRef.current.destroy?.();
      } catch {
        // ignore
      }
      ytPlayerRef.current = null;
    }
    if (embedContainerRef.current) {
      embedContainerRef.current.innerHTML = "";
    }
  }, [clearEmbedTimers]);

  const stopMediaElements = useCallback(() => {
    clearWatchdog();
    destroyHls();
    destroyYtPlayer();
    pendingVideoPlayRef.current = null;
    const vid = videoElRef.current;
    if (vid) {
      vid.pause();
      vid.removeAttribute("src");
      vid.load();
    }
    const aud = audioElRef.current;
    if (aud) {
      aud.pause();
      aud.removeAttribute("src");
      aud.load();
    }
    setPlayback((prev) => ({
      ...prev,
      mode: "NONE",
      isPlaying: false,
      isBuffering: false,
      currentPositionMs: 0,
      durationMs: 0,
      isBoostActive: false,
      errorMessage: null,
    }));
  }, [clearWatchdog, destroyHls, destroyYtPlayer]);

  const getActiveMediaElement = useCallback((): HTMLMediaElement | null => {
    const mode = playbackRef.current.mode;
    if (mode === "VIDEO") return videoElRef.current;
    if (mode === "MUSIC" || mode === "RADIO") return audioElRef.current;
    return null;
  }, []);

  // Visualizer RAF loop
  useEffect(() => {
    webAudioDsp.startVisualizerLoop(
      () => playbackRef.current.isPlaying,
      (bars) => setAudioBars(bars)
    );
    return () => webAudioDsp.stopVisualizerLoop();
  }, []);

  // Ref for callbacks invoked from listeners
  const tryFallbackRef = useRef<() => boolean>(() => false);
  const handleEndedRef = useRef<() => void>(() => {});

  const startWatchdog = useCallback(
    (expectedMode: ActivePlaybackMode) => {
      clearWatchdog();
      watchdogTimerRef.current = window.setTimeout(() => {
        const pb = playbackRef.current;
        if (pb.mode === expectedMode && pb.isBuffering && !pb.isPlaying && pb.currentPositionMs < 400 && !pb.errorMessage) {
          if (!tryFallbackRef.current()) {
            const msg = "Stream timed out while buffering. Tap Retry or Next.";
            if (expectedMode === "VIDEO") {
              setState((prev) => ({ ...prev, streamError: msg }));
            }
            setPlayback((prev) => ({ ...prev, isBuffering: false, isPlaying: false, errorMessage: msg }));
          }
        }
      }, 11500);
    },
    [clearWatchdog]
  );

  const loadVideoSourceIntoElement = useCallback(
    (
      vid: HTMLVideoElement,
      opts: {
        videoUrl: string;
        audioUrl?: string | null;
        isHls: boolean;
        userAgent: string;
        speed: number;
        startPositionMs: number;
      }
    ) => {
      destroyHls();
      const prefs = stateRef.current.mediaPrefs;
      vid.volume = prefs.volume;
      vid.playbackRate = opts.speed;

      const aud = audioElRef.current;
      if (aud) {
        aud.pause();
        aud.removeAttribute("src");
        aud.load();
      }

      const startSec = opts.startPositionMs > 0 ? opts.startPositionMs / 1000 : 0;
      const proxiedHlsUrl = opts.videoUrl.startsWith("/api/")
        ? opts.videoUrl
        : buildProxyHlsUrl(opts.videoUrl, opts.userAgent);

      if (opts.isHls && Hls.isSupported()) {
        const hls = new Hls({ enableWorker: true, lowLatencyMode: true });
        hlsRef.current = hls;
        hls.loadSource(proxiedHlsUrl);
        hls.attachMedia(vid);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (startSec > 0 && Number.isFinite(vid.duration)) {
            vid.currentTime = startSec;
          }
          vid.play().catch(() => {});
        });
        hls.on(Hls.Events.ERROR, (_ev, data) => {
          if (data.fatal) {
            // Try fallback or proxy before failing
            if (!tryFallbackRef.current()) {
              const msg = "Video stream interrupted. Tap Retry or Up Next.";
              setState((prev) => ({ ...prev, streamError: msg }));
              setPlayback((prev) => ({ ...prev, isBuffering: false, isPlaying: false, errorMessage: msg }));
            }
          }
        });
      } else {
        const srcUrl =
          opts.isHls && vid.canPlayType("application/vnd.apple.mpegurl")
            ? proxiedHlsUrl
            : buildProxyStreamUrl(opts.videoUrl, opts.userAgent);
        vid.crossOrigin = "anonymous";
        vid.src = srcUrl;
        webAudioDsp.attachElement(vid);

        const onLoaded = () => {
          if (startSec > 0 && Number.isFinite(vid.duration) && startSec < vid.duration) {
            vid.currentTime = startSec;
          }
          vid.playbackRate = opts.speed;
          vid.play().catch(() => {});
        };
        vid.addEventListener("loadedmetadata", onLoaded, { once: true });

        // If DASH separate audio stream is supplied, sync companion audio element
        if (opts.audioUrl && aud) {
          aud.crossOrigin = "anonymous";
          aud.src = buildProxyStreamUrl(opts.audioUrl, opts.userAgent);
          aud.volume = prefs.volume;
          aud.playbackRate = opts.speed;
          webAudioDsp.attachElement(aud);
        }

        vid.load();
        vid.play().catch(() => {});
      }
    },
    [destroyHls]
  );

  const playStream = useCallback(
    (params: {
      videoUrl: string;
      audioUrl?: string | null;
      isHls: boolean;
      userAgent: string;
      mode: ActivePlaybackMode;
      speed: number;
      title: string;
      artist: string;
      artworkUrl?: string;
      startPositionMs?: number;
    }) => {
      webAudioDsp.resume();
      const startPos = params.startPositionMs || 0;
      setPlayback({
        mode: params.mode,
        isPlaying: false,
        isBuffering: true,
        currentPositionMs: startPos,
        durationMs: 0,
        playbackSpeed: params.speed,
        isBoostActive: false,
        errorMessage: null,
      });

      if ("mediaSession" in navigator) {
        try {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: params.title,
            artist: params.artist,
            artwork: params.artworkUrl ? [{ src: params.artworkUrl }] : [],
          });
        } catch {
          // ignore
        }
      }

      if (params.mode === "VIDEO") {
        const vid = videoElRef.current;
        if (vid) {
          pendingVideoPlayRef.current = null;
          loadVideoSourceIntoElement(vid, {
            videoUrl: params.videoUrl,
            audioUrl: params.audioUrl,
            isHls: params.isHls,
            userAgent: params.userAgent,
            speed: params.speed,
            startPositionMs: startPos,
          });
        } else {
          pendingVideoPlayRef.current = {
            videoUrl: params.videoUrl,
            audioUrl: params.audioUrl,
            isHls: params.isHls,
            userAgent: params.userAgent,
            speed: params.speed,
            startPositionMs: startPos,
          };
        }
      } else {
        // MUSIC or RADIO on hidden audio element
        destroyHls();
        const vid = videoElRef.current;
        if (vid) {
          vid.pause();
          vid.removeAttribute("src");
          vid.load();
        }
        const aud = audioElRef.current;
        if (aud) {
          const prefs = stateRef.current.mediaPrefs;
          aud.volume = prefs.volume;
          aud.playbackRate = params.speed;
          if (params.isHls && Hls.isSupported()) {
            const proxiedHls = params.videoUrl.startsWith("/api/")
              ? params.videoUrl
              : buildProxyHlsUrl(params.videoUrl, params.userAgent);
            const hls = new Hls({ enableWorker: true });
            hlsRef.current = hls;
            hls.loadSource(proxiedHls);
            hls.attachMedia(aud);
            hls.on(Hls.Events.MANIFEST_PARSED, () => {
              if (startPos > 0 && Number.isFinite(aud.duration)) aud.currentTime = startPos / 1000;
              aud.play().catch(() => {});
            });
            hls.on(Hls.Events.ERROR, (_ev, data) => {
              if (data.fatal) {
                if (!tryFallbackRef.current()) {
                  setPlayback((prev) => ({
                    ...prev,
                    isBuffering: false,
                    isPlaying: false,
                    errorMessage: "Stream unavailable. Tap Retry or Next.",
                  }));
                }
              }
            });
          } else {
            aud.crossOrigin = "anonymous";
            aud.src = buildProxyStreamUrl(params.videoUrl, params.userAgent);
            webAudioDsp.attachElement(aud);
            const onLoaded = () => {
              if (startPos > 0 && Number.isFinite(aud.duration) && startPos / 1000 < aud.duration) {
                aud.currentTime = startPos / 1000;
              }
              aud.playbackRate = params.speed;
              aud.play().catch(() => {});
            };
            aud.addEventListener("loadedmetadata", onLoaded, { once: true });
            aud.load();
            aud.play().catch(() => {});
          }
        }
      }
    },
    [destroyHls, loadVideoSourceIntoElement]
  );

  // Create and manage persistent hidden <audio> element for MUSIC & RADIO & companion DASH audio
  useEffect(() => {
    const aud = document.createElement("audio");
    aud.preload = "auto";
    aud.crossOrigin = "anonymous";
    aud.style.display = "none";
    document.body.appendChild(aud);
    audioElRef.current = aud;

    const onPlay = () => {
      if (playbackRef.current.mode === "MUSIC" || playbackRef.current.mode === "RADIO") {
        setPlayback((prev) => ({ ...prev, isPlaying: true, isBuffering: false, errorMessage: null }));
      }
    };
    const onPlaying = () => {
      if (playbackRef.current.mode === "MUSIC" || playbackRef.current.mode === "RADIO") {
        clearWatchdog();
        setPlayback((prev) => ({ ...prev, isPlaying: true, isBuffering: false, errorMessage: null }));
      }
    };
    const onPause = () => {
      if (playbackRef.current.mode === "MUSIC" || playbackRef.current.mode === "RADIO") {
        setPlayback((prev) => ({ ...prev, isPlaying: false }));
      }
    };
    const onWaiting = () => {
      if (playbackRef.current.mode === "MUSIC" || playbackRef.current.mode === "RADIO") {
        setPlayback((prev) => ({ ...prev, isBuffering: true }));
      }
    };
    const onTimeUpdate = () => {
      if (playbackRef.current.mode === "MUSIC" || playbackRef.current.mode === "RADIO") {
        const dur = Number.isFinite(aud.duration) ? aud.duration * 1000 : 0;
        setPlayback((prev) => ({
          ...prev,
          currentPositionMs: Math.floor(aud.currentTime * 1000),
          durationMs: Math.floor(dur),
        }));
      }
    };
    const onEnded = () => {
      if (playbackRef.current.mode === "MUSIC" || playbackRef.current.mode === "RADIO") {
        handleEndedRef.current();
      }
    };
    const onError = () => {
      if (playbackRef.current.mode === "MUSIC") {
        if (!tryFallbackRef.current()) {
          setPlayback((prev) => ({
            ...prev,
            isPlaying: false,
            isBuffering: false,
            errorMessage: "Audio stream could not be loaded. Tap Retry or Next.",
          }));
        }
      } else if (playbackRef.current.mode === "RADIO") {
        setPlayback((prev) => ({
          ...prev,
          isPlaying: false,
          isBuffering: false,
          errorMessage: "Radio stream unavailable right now. Tap Retry or Next Station.",
        }));
      }
    };

    aud.addEventListener("play", onPlay);
    aud.addEventListener("playing", onPlaying);
    aud.addEventListener("pause", onPause);
    aud.addEventListener("waiting", onWaiting);
    aud.addEventListener("timeupdate", onTimeUpdate);
    aud.addEventListener("ended", onEnded);
    aud.addEventListener("error", onError);

    return () => {
      aud.removeEventListener("play", onPlay);
      aud.removeEventListener("playing", onPlaying);
      aud.removeEventListener("pause", onPause);
      aud.removeEventListener("waiting", onWaiting);
      aud.removeEventListener("timeupdate", onTimeUpdate);
      aud.removeEventListener("ended", onEnded);
      aud.removeEventListener("error", onError);
      aud.pause();
      aud.remove();
      audioElRef.current = null;
    };
  }, [clearWatchdog]);

  const attachVideoElement = useCallback(
    (el: HTMLVideoElement | null) => {
      const prev = videoElRef.current;
      if (prev === el) return;
      videoElRef.current = el;
      if (!el) return;

      el.onplay = () => {
        if (playbackRef.current.mode === "VIDEO") {
          setPlayback((p) => ({ ...p, isPlaying: true, isBuffering: false, errorMessage: null }));
          const aud = audioElRef.current;
          if (aud && aud.src) aud.play().catch(() => {});
        }
      };
      el.onplaying = () => {
        if (playbackRef.current.mode === "VIDEO") {
          clearWatchdog();
          setPlayback((p) => ({ ...p, isPlaying: true, isBuffering: false, errorMessage: null }));
        }
      };
      el.onpause = () => {
        if (playbackRef.current.mode === "VIDEO") {
          setPlayback((p) => ({ ...p, isPlaying: false }));
          const aud = audioElRef.current;
          if (aud && aud.src) aud.pause();
        }
      };
      el.onwaiting = () => {
        if (playbackRef.current.mode === "VIDEO") {
          setPlayback((p) => ({ ...p, isBuffering: true }));
        }
      };
      el.ontimeupdate = () => {
        if (playbackRef.current.mode === "VIDEO") {
          const dur = Number.isFinite(el.duration) ? el.duration * 1000 : 0;
          setPlayback((p) => ({
            ...p,
            currentPositionMs: Math.floor(el.currentTime * 1000),
            durationMs: Math.floor(dur),
          }));
          const aud = audioElRef.current;
          if (aud && aud.src && Math.abs(aud.currentTime - el.currentTime) > 0.35) {
            aud.currentTime = el.currentTime;
          }
        }
      };
      el.onended = () => {
        if (playbackRef.current.mode === "VIDEO") {
          handleEndedRef.current();
        }
      };
      el.onerror = () => {
        if (playbackRef.current.mode === "VIDEO" && el.getAttribute("src")) {
          if (!tryFallbackRef.current()) {
            const msg = "Video playback error. Tap Retry or Up Next.";
            setState((s) => ({ ...s, streamError: msg }));
            setPlayback((p) => ({ ...p, isPlaying: false, isBuffering: false, errorMessage: msg }));
          }
        }
      };

      if (pendingVideoPlayRef.current) {
        const pending = pendingVideoPlayRef.current;
        pendingVideoPlayRef.current = null;
        loadVideoSourceIntoElement(el, pending);
      }
    },
    [clearWatchdog, loadVideoSourceIntoElement]
  );

  const mountYtPlayerIntoContainer = useCallback(
    (
      container: HTMLDivElement,
      session: { videoId: string; mode: "VIDEO" | "MUSIC"; startSec: number; nonce: number }
    ) => {
      if (activeEmbedNonceRef.current === session.nonce && ytPlayerRef.current) {
        return;
      }
      destroyYtPlayer();
      activeEmbedNonceRef.current = session.nonce;

      const applyIframePolicy = (player: YTPlayerHandle | null) => {
        try {
          const iframe = player?.getIframe?.();
          if (iframe) {
            iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
            iframe.setAttribute(
              "allow",
              "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            );
            iframe.style.width = "100%";
            iframe.style.height = "100%";
            iframe.style.border = "0";
            iframe.style.display = "block";
          }
        } catch {
          // ignore
        }
      };

      embedReadyTimeoutRef.current = window.setTimeout(() => {
        if (activeEmbedNonceRef.current !== session.nonce) return;
        setPlayback((p) => (p.isPlaying ? p : { ...p, isBuffering: false }));
      }, 6500);

      loadYouTubeIframeApi()
        .then((YT) => {
          if (
            activeEmbedNonceRef.current !== session.nonce ||
            stateRef.current.playbackSourceMode !== "embed" ||
            stateRef.current.embedSession?.nonce !== session.nonce ||
            embedContainerRef.current !== container ||
            !YT?.Player
          ) {
            return;
          }

          container.innerHTML = "";
          const hostDiv = document.createElement("div");
          hostDiv.style.width = "100%";
          hostDiv.style.height = "100%";
          container.appendChild(hostDiv);

          const player = new YT.Player(hostDiv, {
            width: "100%",
            height: "100%",
            videoId: session.videoId,
            host: "https://www.youtube.com",
            playerVars: {
              autoplay: 1,
              controls: 0,
              disablekb: 1,
              fs: 0,
              iv_load_policy: 3,
              modestbranding: 1,
              playsinline: 1,
              rel: 0,
              enablejsapi: 1,
              origin: window.location.origin,
              start: session.startSec,
            },
            events: {
              onReady: (ev) => {
                if (activeEmbedNonceRef.current !== session.nonce) return;
                if (embedReadyTimeoutRef.current) {
                  window.clearTimeout(embedReadyTimeoutRef.current);
                  embedReadyTimeoutRef.current = null;
                }
                applyIframePolicy(ev.target);

                const prefs = stateRef.current.mediaPrefs;
                try {
                  ev.target.setVolume(Math.round(prefs.volume * 100));
                  ev.target.setPlaybackRate(Math.min(2.0, prefs.playbackSpeed));
                  ev.target.playVideo();
                } catch {
                  // ignore
                }

                if (embedPollTimerRef.current) window.clearInterval(embedPollTimerRef.current);
                embedPollTimerRef.current = window.setInterval(() => {
                  if (activeEmbedNonceRef.current !== session.nonce) return;
                  const p = ytPlayerRef.current;
                  if (!p) return;
                  try {
                    const ps = typeof p.getPlayerState === "function" ? p.getPlayerState() : -1;
                    const curSec = typeof p.getCurrentTime === "function" ? p.getCurrentTime() : 0;
                    const durSec = typeof p.getDuration === "function" ? p.getDuration() : 0;
                    const muted = typeof p.isMuted === "function" ? p.isMuted() : false;

                    if (stateRef.current.isEmbedMutedFallback !== muted) {
                      setState((s) => ({ ...s, isEmbedMutedFallback: muted }));
                    }

                    setPlayback((prev) => {
                      let changed = false;
                      const next = { ...prev };
                      if (Number.isFinite(curSec) && curSec >= 0) {
                        const ms = Math.floor(curSec * 1000);
                        if (Math.abs(ms - next.currentPositionMs) >= 120) {
                          next.currentPositionMs = ms;
                          changed = true;
                        }
                      }
                      if (Number.isFinite(durSec) && durSec > 0) {
                        const durMs = Math.floor(durSec * 1000);
                        if (durMs !== next.durationMs) {
                          next.durationMs = durMs;
                          changed = true;
                        }
                      }
                      if (ps === 1 && (!next.isPlaying || next.isBuffering || next.errorMessage)) {
                        next.isPlaying = true;
                        next.isBuffering = false;
                        next.errorMessage = null;
                        changed = true;
                      } else if (ps === 2 && (next.isPlaying || next.isBuffering)) {
                        next.isPlaying = false;
                        next.isBuffering = false;
                        changed = true;
                      } else if (ps === 3 && !next.isBuffering) {
                        next.isBuffering = true;
                        changed = true;
                      }
                      return changed ? next : prev;
                    });
                  } catch {
                    // ignore
                  }
                }, 250);

                if (embedAutoplayTimerRef.current) window.clearTimeout(embedAutoplayTimerRef.current);
                embedAutoplayTimerRef.current = window.setTimeout(() => {
                  if (activeEmbedNonceRef.current !== session.nonce) return;
                  const p = ytPlayerRef.current;
                  if (!p) return;
                  try {
                    const ps = typeof p.getPlayerState === "function" ? p.getPlayerState() : -1;
                    if (ps !== 1 && !playbackRef.current.errorMessage) {
                      p.mute();
                      p.playVideo();
                      setState((s) => ({ ...s, isEmbedMutedFallback: true }));
                    }
                  } catch {
                    // ignore
                  }
                }, 650);

                if (embedGestureClearTimerRef.current) window.clearTimeout(embedGestureClearTimerRef.current);
                embedGestureClearTimerRef.current = window.setTimeout(() => {
                  if (activeEmbedNonceRef.current !== session.nonce) return;
                  const p = ytPlayerRef.current;
                  if (!p) return;
                  try {
                    const ps = typeof p.getPlayerState === "function" ? p.getPlayerState() : -1;
                    if (ps !== 1 && ps !== 3) {
                      setPlayback((prev) => (prev.isPlaying ? prev : { ...prev, isBuffering: false }));
                    }
                  } catch {
                    setPlayback((prev) => (prev.isPlaying ? prev : { ...prev, isBuffering: false }));
                  }
                }, 1650);
              },
              onStateChange: (ev) => {
                if (activeEmbedNonceRef.current !== session.nonce) return;
                const ps = Number(ev.data);
                if (ps === 1) {
                  if (embedAutoplayTimerRef.current) {
                    window.clearTimeout(embedAutoplayTimerRef.current);
                    embedAutoplayTimerRef.current = null;
                  }
                  if (embedGestureClearTimerRef.current) {
                    window.clearTimeout(embedGestureClearTimerRef.current);
                    embedGestureClearTimerRef.current = null;
                  }
                  setPlayback((p) => ({ ...p, isPlaying: true, isBuffering: false, errorMessage: null }));
                } else if (ps === 2) {
                  if (embedAutoplayTimerRef.current) {
                    window.clearTimeout(embedAutoplayTimerRef.current);
                    embedAutoplayTimerRef.current = null;
                  }
                  if (embedGestureClearTimerRef.current) {
                    window.clearTimeout(embedGestureClearTimerRef.current);
                    embedGestureClearTimerRef.current = null;
                  }
                  setPlayback((p) => ({ ...p, isPlaying: false, isBuffering: false }));
                } else if (ps === 3) {
                  setPlayback((p) => ({ ...p, isBuffering: true }));
                } else if (ps === 0) {
                  setPlayback((p) => ({ ...p, isPlaying: false, isBuffering: false }));
                  handleEndedRef.current();
                } else if (ps === 5) {
                  try {
                    ev.target.playVideo();
                  } catch {
                    // ignore
                  }
                }
              },
              onError: (ev) => {
                if (activeEmbedNonceRef.current !== session.nonce) return;
                clearEmbedTimers();
                const code = Number(ev.data);
                const msg =
                  code === 101 || code === 150
                    ? "Video owner disabled embedded playback. Tap Retry or choose Up Next."
                    : code === 100
                    ? "This video is unavailable or private. Choose Up Next."
                    : "This video could not be loaded cleanly. Tap Retry or choose Up Next.";
                if (session.mode === "VIDEO") {
                  setState((s) => ({ ...s, streamError: msg }));
                }
                setPlayback((p) => ({ ...p, isPlaying: false, isBuffering: false, errorMessage: msg }));
              },
            },
          });

          ytPlayerRef.current = player;
          applyIframePolicy(player);
        })
        .catch(() => {
          if (activeEmbedNonceRef.current !== session.nonce) return;
          clearEmbedTimers();
          const msg = "Player engine could not be initialized. Tap Retry.";
          if (session.mode === "VIDEO") {
            setState((s) => ({ ...s, streamError: msg }));
          }
          setPlayback((p) => ({ ...p, isPlaying: false, isBuffering: false, errorMessage: msg }));
        });
    },
    [clearEmbedTimers, destroyYtPlayer]
  );

  const attachEmbedContainer = useCallback(
    (el: HTMLDivElement | null) => {
      if (embedContainerRef.current === el) return;
      embedContainerRef.current = el;
      if (!el) return;
      const st = stateRef.current;
      if (st.playbackSourceMode === "embed" && st.embedSession) {
        mountYtPlayerIntoContainer(el, st.embedSession);
      }
    },
    [mountYtPlayerIntoContainer]
  );

  useEffect(() => {
    if (state.playbackSourceMode === "embed" && state.embedSession && embedContainerRef.current) {
      mountYtPlayerIntoContainer(embedContainerRef.current, state.embedSession);
    }
  }, [state.playbackSourceMode, state.embedSession, mountYtPlayerIntoContainer]);

  useEffect(() => {
    return () => {
      destroyYtPlayer();
    };
  }, [destroyYtPlayer]);

  // Keep embed iframe metadata synced when in embed mode
  const activateEmbedFallback = useCallback(
    (video: VideoItem, mode: "VIDEO" | "MUSIC", startSec = 0) => {
      stopMediaElements();
      const prefs = stateRef.current.mediaPrefs;
      setState((s) => ({
        ...s,
        isResolvingStream: false,
        streamError: null,
        playbackSourceMode: "embed",
        isEmbedMutedFallback: false,
        embedSession: {
          videoId: video.id,
          mode,
          startSec: Math.max(0, Math.floor(startSec)),
          nonce: Date.now(),
        },
      }));
      setPlayback({
        mode,
        isPlaying: false,
        isBuffering: true,
        currentPositionMs: Math.max(0, Math.floor(startSec * 1000)),
        durationMs: 0,
        playbackSpeed: prefs.playbackSpeed,
        isBoostActive: false,
        errorMessage: null,
      });
      if ("mediaSession" in navigator) {
        try {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: video.title,
            artist: video.channel,
            artwork: [{ src: video.thumbnail || fallbackVideoThumb(video.id) }],
          });
        } catch {
          // ignore
        }
      }
    },
    [stopMediaElements]
  );

  // ==================== HELPERS FOR ALGORITHM & FEED ====================

  const filterBlocked = useCallback((items: VideoItem[], blockedList = stateRef.current.blockedChannels): VideoItem[] => {
    if (!blockedList.length) return items;
    const blockedSet = new Set(blockedList.map((b) => b.toLowerCase()));
    return items.filter((v) => !blockedSet.has(v.channel.toLowerCase()));
  }, []);

  const queryForHomeCategory = useCallback((category: string, page: number): string => {
    const st = stateRef.current;
    if (category === "For You") {
      const dynamicSeeds = buildAlgorithmSeedQueries(st);
      if (dynamicSeeds.length > 0 && (page % 2 === 1 || Object.keys(st.channelWatchCounts).length > 0 || Object.keys(st.keywordWatchCounts).length > 0)) {
        const seed = dynamicSeeds[page % dynamicSeeds.length];
        const cycle = Math.floor(page / dynamicSeeds.length);
        return cycle === 0 ? seed : `${seed} ${cycle}`;
      }
    }
    const pool = CATEGORY_QUERY_POOLS[category] || [`${category} latest video india`, `${category} trending 4k`];
    const base = pool[page % pool.length];
    const cycle = Math.floor(page / pool.length);
    return cycle === 0 ? base : `${base} new ${cycle}`;
  }, []);

  const prefetchNextHomePage = useCallback(
    async (key: string, page: number, isSearch = false, isLive = false) => {
      const token = ++homePrefetchTokenRef.current;
      const query = isSearch ? `${key} best ${page}` : queryForHomeCategory(key, page);
      const batch = await apiSearchVideos(query, key, {
        limit: 22,
        liveOnly: isLive,
        freshOnly: !isLive,
      });
      if (token !== homePrefetchTokenRef.current) return;
      prefetchedHomePageRef.current = filterBlocked(batch);
    },
    [filterBlocked, queryForHomeCategory]
  );

  const loadPersonalizedYouTubeHome = useCallback(async (): Promise<VideoItem[]> => {
    const st = stateRef.current;
    const rankedSeeds = buildAlgorithmSeedQueries(st).slice(0, 3);

    const [homeItems, trendingItems, freshTrendingItems, newestTodayItems, ...seedBatches] = await Promise.all([
      fetchBrowseFeed("FEwhat_to_watch", "For You", 22),
      fetchBrowseFeed("FEtrending", "For You", 20),
      apiSearchVideos("trending new videos today india", "For You", { limit: 18, freshOnly: true }),
      apiSearchVideos("new latest video today india", "For You", { limit: 14, sortByNewest: true }),
      ...rankedSeeds.map((seed) => apiSearchVideos(seed, "For You", { limit: 16, freshOnly: true })),
    ]);

    const merged = new Map<string, VideoItem>();
    const sourceRanks: Record<string, number> = {};
    const addWithRank = (items: VideoItem[], baseScore: number, step: number) => {
      items.forEach((item, idx) => {
        if (!merged.has(item.id)) merged.set(item.id, item);
        sourceRanks[item.id] = Math.max(sourceRanks[item.id] ?? 0, baseScore - idx * step);
      });
    };

    if (learnedRelatedVideosRef.current.length > 0) {
      addWithRank(learnedRelatedVideosRef.current.slice(0, 20), 28, 0.5);
    }
    addWithRank(seedBatches.flat(), 26, 0.5);
    addWithRank(freshTrendingItems, 21, 0.5);
    addWithRank(newestTodayItems, 18, 0.5);
    addWithRank(trendingItems, 15, 0.3);
    addWithRank(homeItems, 12, 0.3);

    if (merged.size === 0) {
      const fallback = await apiSearchVideos(queryForHomeCategory("For You", 0), "For You", {
        limit: 26,
        freshOnly: true,
      });
      fallback.forEach((it) => {
        if (!merged.has(it.id)) merged.set(it.id, it);
      });
    }

    return rankVideosByAlgorithm(Array.from(merged.values()), st, sourceRanks);
  }, [queryForHomeCategory]);

  const getVideoTasteReason = useCallback((video: VideoItem): string | null => {
    const st = stateRef.current;
    const chCount = st.channelWatchCounts[video.channel] || 0;
    if (chCount >= 2 && video.channel && video.channel !== "YouTube") {
      return `Because you watch ${video.channel}`;
    }
    const tokens = extractTopicKeywords(video.title);
    for (const pinned of st.pinnedTopics) {
      const pinnedToks = extractTopicKeywords(pinned);
      if (pinnedToks.some((t) => tokens.includes(t))) {
        return `Pinned · ${pinned}`;
      }
    }
    let bestKw: string | null = null;
    let bestWeight = 1;
    for (const tok of tokens) {
      const w = st.keywordWatchCounts[tok] || 0;
      if (w > bestWeight) {
        bestWeight = w;
        bestKw = tok;
      }
    }
    if (bestKw) {
      return `For your ${bestKw.charAt(0).toUpperCase() + bestKw.slice(1)} interest`;
    }
    if (video.category && (st.categoryWatchCounts[video.category] || 0) >= 2) {
      return `More ${video.category}`;
    }
    return null;
  }, []);

  const loadHomeCategory = useCallback(
    async (category: string, isRefresh = false) => {
      const token = ++homeLoadTokenRef.current;
      homePrefetchTokenRef.current++;
      homePageRef.current = 0;
      prefetchedHomePageRef.current = [];

      const prev = stateRef.current;
      const isSwitching = category !== prev.selectedCategory || prev.homeSearchQuery.trim() !== "";

      setState((st) => ({
        ...st,
        selectedCategory: category,
        homeSearchQuery: "",
        homeVideos: isSwitching ? [] : st.homeVideos,
        isHomeLoading: !isRefresh && (st.homeVideos.length === 0 || isSwitching),
        isHomeRefreshing: isRefresh,
      }));

      const isLive = category === "Live";
      let combined: VideoItem[] = [];

      if (category === "For You") {
        combined = await loadPersonalizedYouTubeHome();
      } else if (isLive) {
        const q = LIVE_SUBTOPIC_QUERIES[stateRef.current.selectedLiveTopic] || "live news music sports india 24/7";
        combined = await apiSearchVideos(q, category, { limit: 26, liveOnly: true });
      } else {
        const q = queryForHomeCategory(category, 0);
        const [freshItems, newestItems] = await Promise.all([
          apiSearchVideos(q, category, { limit: 20, freshOnly: true }),
          apiSearchVideos(q, category, { limit: 16, sortByNewest: true }),
        ]);
        const merged = new Map<string, VideoItem>();
        newestItems.forEach((it) => !merged.has(it.id) && merged.set(it.id, it));
        freshItems.forEach((it) => !merged.has(it.id) && merged.set(it.id, it));
        const baseList =
          merged.size > 0
            ? Array.from(merged.values())
            : await apiSearchVideos(q, category, { limit: 26 });
        combined = rankByFreshness(baseList);
      }

      if (token !== homeLoadTokenRef.current) return;
      const filtered = filterBlocked(combined);
      setState((st) => ({
        ...st,
        homeVideos: filtered.length > 0 ? filtered : st.homeVideos,
        isHomeLoading: false,
        isHomeRefreshing: false,
      }));
      prefetchNextHomePage(category, 1, false, isLive);
    },
    [filterBlocked, loadPersonalizedYouTubeHome, prefetchNextHomePage, queryForHomeCategory]
  );

  // Initial Home load on mount
  useEffect(() => {
    loadHomeCategory("For You");
  }, [loadHomeCategory]);

  const appendUniqueHomeVideos = useCallback((incoming: VideoItem[]) => {
    setState((st) => {
      const seen = new Set(st.homeVideos.map((v) => v.id));
      const fresh = incoming.filter((v) => {
        if (seen.has(v.id)) return false;
        seen.add(v.id);
        return true;
      });
      if (!fresh.length) return st;
      const ordered =
        st.selectedCategory === "For You" && !st.homeSearchQuery.trim()
          ? rankVideosByAlgorithm(fresh, st)
          : rankByFreshness(fresh);
      return { ...st, homeVideos: [...st.homeVideos, ...ordered] };
    });
  }, []);

  const loadMoreHomeVideos = useCallback(async () => {
    const st = stateRef.current;
    if (st.isHomeLoading) return;

    if (prefetchedHomePageRef.current.length > 0) {
      const buffered = prefetchedHomePageRef.current;
      prefetchedHomePageRef.current = [];
      homePageRef.current += 1;
      appendUniqueHomeVideos(buffered);
      const key = st.homeSearchQuery.trim() || st.selectedCategory;
      prefetchNextHomePage(key, homePageRef.current + 1, Boolean(st.homeSearchQuery.trim()), st.selectedCategory === "Live");
      return;
    }

    if (homeAppendingRef.current) return;
    homeAppendingRef.current = true;
    setState((prev) => ({ ...prev, isHomeAppending: true }));

    const nextPage = homePageRef.current + 1;
    const isSearch = Boolean(st.homeSearchQuery.trim());
    const isLive = !isSearch && st.selectedCategory === "Live";
    const query = isSearch ? `${st.homeSearchQuery} latest ${nextPage}` : queryForHomeCategory(st.selectedCategory, nextPage);

    const raw = await apiSearchVideos(query, st.selectedCategory, {
      limit: 22,
      liveOnly: isLive,
      freshOnly: !isLive,
    });
    const batch = filterBlocked(raw);
    if (batch.length > 0) {
      homePageRef.current = nextPage;
      appendUniqueHomeVideos(batch);
    }
    homeAppendingRef.current = false;
    setState((prev) => ({ ...prev, isHomeAppending: false }));
    const key = st.homeSearchQuery.trim() || st.selectedCategory;
    prefetchNextHomePage(key, homePageRef.current + 1, isSearch, isLive);
  }, [appendUniqueHomeVideos, filterBlocked, prefetchNextHomePage, queryForHomeCategory]);

  // ==================== WATCH HISTORY & PROGRESS ====================

  const recordWatchHistory = useCallback((item: VideoItem) => {
    setState((st) => {
      const updated = [item, ...st.watchHistory.filter((v) => v.id !== item.id)].slice(0, 60);
      const updatedChannels = { ...st.channelWatchCounts };
      const chKey = item.channel.trim();
      if (chKey && chKey !== "Direct Link" && chKey !== "YouTube") {
        updatedChannels[chKey] = (updatedChannels[chKey] || 0) + 1;
      }
      const updatedCategories = { ...st.categoryWatchCounts };
      const catKey = item.category.trim();
      if (catKey && catKey !== "For You" && catKey !== "Search" && catKey !== "Subscriptions") {
        updatedCategories[catKey] = (updatedCategories[catKey] || 0) + 1;
      }
      const updatedKeywords = { ...st.keywordWatchCounts };
      extractTopicKeywords(item.title).forEach((kw) => {
        updatedKeywords[kw] = (updatedKeywords[kw] || 0) + 1;
      });
      return {
        ...st,
        watchHistory: updated,
        channelWatchCounts: capAffinityMap(updatedChannels, 40),
        categoryWatchCounts: capAffinityMap(updatedCategories, 20),
        keywordWatchCounts: capAffinityMap(updatedKeywords, 60),
      };
    });
  }, []);

  const saveVideoWatchProgress = useCallback((videoId: string, currentSec: number, durationSec: number) => {
    const entry: WatchProgressEntry = {
      currentSec,
      durationSec,
      updatedAt: Date.now(),
    };
    setState((st) => {
      const updated: Record<string, WatchProgressEntry> = { ...st.watchProgress, [videoId]: entry };
      const keys = Object.keys(updated);
      if (keys.length > 150) {
        let oldestKey = keys[0];
        for (const k of keys) {
          if (updated[k].updatedAt < updated[oldestKey].updatedAt) oldestKey = k;
        }
        delete updated[oldestKey];
      }
      return { ...st, watchProgress: updated };
    });
  }, []);

  // SponsorBlock + WatchProgress interval loop
  useEffect(() => {
    const id = window.setInterval(() => {
      const pb = playbackRef.current;
      const st = stateRef.current;
      const activeVid = st.activeVideo;
      if (!activeVid || pb.mode !== "VIDEO" || !pb.isPlaying) return;

      const posSec = pb.currentPositionMs / 1000;
      const durSec = Math.max(0, Math.floor(pb.durationMs / 1000));

      if (st.mediaPrefs.sponsorBlock && st.sponsorSegments.length > 0) {
        const seg = st.sponsorSegments.find((s) => posSec >= s.startSec && posSec < s.endSec - 0.5);
        if (seg) {
          if (st.playbackSourceMode === "embed") {
            try {
              ytPlayerRef.current?.seekTo(seg.endSec, true);
            } catch {
              // ignore
            }
            showToast(`Skipped ${seg.category} segment`);
          } else if (videoElRef.current) {
            videoElRef.current.currentTime = seg.endSec;
            showToast(`Skipped ${seg.category} segment`);
          }
        }
      }

      const now = Date.now();
      if (now - lastProgressSaveMsRef.current >= 4000 && posSec >= 2) {
        lastProgressSaveMsRef.current = now;
        saveVideoWatchProgress(activeVid.id, Math.floor(posSec), durSec);
      }
      if (now - lastWatchReinforceMsRef.current >= 10000 && posSec >= 10) {
        lastWatchReinforceMsRef.current = now;
        setState((cur) => {
          const ch = activeVid.channel.trim();
          const chMap = { ...cur.channelWatchCounts };
          if (ch && ch !== "Direct Link" && ch !== "YouTube") {
            chMap[ch] = (chMap[ch] || 0) + 1;
          }
          const kwMap = { ...cur.keywordWatchCounts };
          extractTopicKeywords(activeVid.title)
            .slice(0, 3)
            .forEach((kw) => {
              kwMap[kw] = (kwMap[kw] || 0) + 1;
            });
          return {
            ...cur,
            channelWatchCounts: capAffinityMap(chMap, 40),
            keywordWatchCounts: capAffinityMap(kwMap, 60),
          };
        });
      }
    }, 900);
    return () => window.clearInterval(id);
  }, [saveVideoWatchProgress, showToast]);

  const adaptHomeFeedFromWatch = useCallback(
    (watchedVideo: VideoItem, filteredRelated: VideoItem[]) => {
      if (filteredRelated.length > 0) {
        const seenRel = new Set<string>();
        learnedRelatedVideosRef.current = [...filteredRelated, ...learnedRelatedVideosRef.current]
          .filter((item) => {
            if (seenRel.has(item.id) || item.id === watchedVideo.id) return false;
            seenRel.add(item.id);
            return true;
          })
          .slice(0, 48);
      }

      setState((st) => {
        if (st.selectedCategory !== "For You" || st.homeSearchQuery.trim() !== "") return st;
        const map = new Map<string, VideoItem>();
        st.homeVideos.forEach((v) => map.set(v.id, v));
        filteredRelated.slice(0, 12).forEach((v) => {
          if (v.id !== watchedVideo.id && !map.has(v.id)) {
            map.set(v.id, v);
          }
        });
        const sourceRanks: Record<string, number> = {};
        filteredRelated.forEach((v, idx) => {
          sourceRanks[v.id] = 28 - idx * 0.5;
        });
        const ranked = rankVideosByAlgorithm(Array.from(map.values()), st, sourceRanks);
        return { ...st, homeVideos: ranked };
      });

      const keywords = extractTopicKeywords(watchedVideo.title).slice(0, 3);
      const liveTopicQuery = keywords.length > 0 ? `${keywords.join(" ")} latest` : `${watchedVideo.channel} latest`;
      if (liveTopicQuery.trim().length >= 4) {
        apiSearchVideos(liveTopicQuery, "For You", { limit: 14, freshOnly: true }).then((freshRelated) => {
          const safeFresh = filterBlocked(freshRelated).filter((v) => v.id !== watchedVideo.id);
          if (!safeFresh.length) return;
          const seen = new Set<string>();
          learnedRelatedVideosRef.current = [...safeFresh, ...learnedRelatedVideosRef.current]
            .filter((item) => {
              if (seen.has(item.id)) return false;
              seen.add(item.id);
              return true;
            })
            .slice(0, 48);

          setState((st) => {
            if (st.selectedCategory !== "For You" || st.homeSearchQuery.trim() !== "") return st;
            const map = new Map<string, VideoItem>();
            st.homeVideos.forEach((v) => map.set(v.id, v));
            safeFresh.forEach((v) => {
              if (!map.has(v.id)) map.set(v.id, v);
            });
            const sourceRanks: Record<string, number> = {};
            safeFresh.forEach((v, idx) => {
              sourceRanks[v.id] = 30 - idx * 0.6;
            });
            return { ...st, homeVideos: rankVideosByAlgorithm(Array.from(map.values()), st, sourceRanks) };
          });
        });
      }
    },
    [filterBlocked]
  );

  // ==================== STREAM OPENING & FALLBACK ====================

  const openVideo = useCallback(
    async (video: VideoItem, audioOnly = false) => {
      const token = ++streamLoadTokenRef.current;
      stopMediaElements();
      triedQualityLabelsRef.current.clear();
      triedMirrorTagsRef.current.clear();
      triedMusicFallbackUrlRef.current = false;
      recordWatchHistory(video);

      const savedEntry = stateRef.current.watchProgress[video.id];
      const startPosMs =
        !video.isLive &&
        savedEntry &&
        savedEntry.durationSec > 15 &&
        savedEntry.currentSec >= 5 &&
        savedEntry.currentSec < savedEntry.durationSec - 8
          ? savedEntry.currentSec * 1000
          : 0;

      setState((st) => ({
        ...st,
        activeVideo: audioOnly ? null : video,
        activeMusicTrack: audioOnly ? video : null,
        activeRadioStation: null,
        selectedTab: audioOnly ? "MUSIC" : st.selectedTab,
        isPlayerMinimized: false,
        isResolvingStream: true,
        activeManifest: null,
        playbackSourceMode: "direct",
        isEmbedMutedFallback: false,
        embedSession: null,
        streamError: null,
        selectedQualityLabel: st.mediaPrefs.preferredQuality,
        sponsorSegments: [],
        chapters: [],
        relatedVideos: [],
        syncedLyrics: [],
        plainLyrics: "",
        isLyricsLoading: audioOnly,
        showYouHub: false,
        showThemeStudio: false,
      }));

      const [manifest, nextPayload, sponsors, lyrics] = await Promise.all([
        fetchPlayableStream(video.id),
        fetchNextDetails(video.id),
        !audioOnly && stateRef.current.mediaPrefs.sponsorBlock ? fetchSponsorSegments(video.id) : Promise.resolve([]),
        audioOnly ? fetchSyncedLyrics(video.title, video.channel) : Promise.resolve(null),
      ]);

      if (token !== streamLoadTokenRef.current) return;
      const prefs = stateRef.current.mediaPrefs;

      if (manifest) {
        if (manifest.sourceTag) triedMirrorTagsRef.current.add(manifest.sourceTag);
        if (audioOnly) {
          const audioUrl = manifest.audioOnlyUrl || manifest.streamUrl || manifest.hlsManifestUrl;
          if (audioUrl) {
            playStream({
              videoUrl: audioUrl,
              isHls: audioUrl === manifest.hlsManifestUrl,
              userAgent: manifest.userAgent,
              mode: "MUSIC",
              speed: prefs.playbackSpeed,
              title: video.title,
              artist: video.channel,
              artworkUrl: video.thumbnail || fallbackVideoThumb(video.id),
              startPositionMs: startPosMs,
            });
            startWatchdog("MUSIC");
          } else {
            activateEmbedFallback(video, "MUSIC", Math.floor(startPosMs / 1000));
          }
        } else {
          const chosen = selectBestQualityOption(manifest.qualities, prefs.preferredQuality);
          if (chosen) {
            triedQualityLabelsRef.current.add(chosen.label);
            setState((s) => ({ ...s, selectedQualityLabel: chosen.label, streamError: null }));
            playStream({
              videoUrl: chosen.videoUrl,
              audioUrl: chosen.audioUrl,
              isHls: chosen.isHls,
              userAgent: manifest.userAgent,
              mode: "VIDEO",
              speed: prefs.playbackSpeed,
              title: video.title,
              artist: video.channel,
              artworkUrl: video.thumbnail || fallbackVideoThumb(video.id),
              startPositionMs: startPosMs,
            });
            startWatchdog("VIDEO");
          } else {
            const fallbackUrl = manifest.hlsManifestUrl || manifest.streamUrl;
            if (fallbackUrl) {
              triedQualityLabelsRef.current.add("Auto");
              setState((s) => ({ ...s, selectedQualityLabel: "Auto", streamError: null }));
              playStream({
                videoUrl: fallbackUrl,
                isHls: fallbackUrl === manifest.hlsManifestUrl,
                userAgent: manifest.userAgent,
                mode: "VIDEO",
                speed: prefs.playbackSpeed,
                title: video.title,
                artist: video.channel,
                artworkUrl: video.thumbnail || fallbackVideoThumb(video.id),
                startPositionMs: startPosMs,
              });
              startWatchdog("VIDEO");
            } else {
              activateEmbedFallback(video, "VIDEO", Math.floor(startPosMs / 1000));
            }
          }
        }
      } else {
        activateEmbedFallback(video, audioOnly ? "MUSIC" : "VIDEO", Math.floor(startPosMs / 1000));
      }

      const filteredRelated = filterBlocked(nextPayload.relatedVideos);
      setState((s) => ({
        ...s,
        isResolvingStream: false,
        activeManifest: manifest,
        chapters: nextPayload.chapters,
        relatedVideos: filteredRelated,
        sponsorSegments: sponsors,
        syncedLyrics: lyrics ? lyrics.syncedLyrics : s.syncedLyrics,
        plainLyrics: lyrics ? lyrics.plainLyrics : s.plainLyrics,
        isLyricsLoading: false,
      }));
      if (!audioOnly) {
        adaptHomeFeedFromWatch(video, filteredRelated);
      }
    },
    [activateEmbedFallback, adaptHomeFeedFromWatch, filterBlocked, playStream, recordWatchHistory, startWatchdog, stopMediaElements]
  );

  const selectStreamQuality = useCallback(
    (option: StreamQualityOption) => {
      const video = stateRef.current.activeVideo;
      const manifest = stateRef.current.activeManifest;
      if (!video || !manifest) return;
      const resumeMs = Math.max(0, playbackRef.current.currentPositionMs);
      triedQualityLabelsRef.current.add(option.label);
      setState((s) => ({ ...s, selectedQualityLabel: option.label, streamError: null }));
      playStream({
        videoUrl: option.videoUrl,
        audioUrl: option.audioUrl,
        isHls: option.isHls,
        userAgent: manifest.userAgent,
        mode: "VIDEO",
        speed: stateRef.current.mediaPrefs.playbackSpeed,
        title: video.title,
        artist: video.channel,
        artworkUrl: video.thumbnail || fallbackVideoThumb(video.id),
        startPositionMs: resumeMs,
      });
      startWatchdog("VIDEO");
    },
    [playStream, startWatchdog]
  );

  const tryFallbackStreamQuality = useCallback((): boolean => {
    const st = stateRef.current;
    const manifest = st.activeManifest;
    if (st.activeVideo && manifest) {
      const nextOpt =
        manifest.qualities.find((q) => !triedQualityLabelsRef.current.has(q.label) && !q.isHls && !q.audioUrl) ||
        manifest.qualities.find((q) => !triedQualityLabelsRef.current.has(q.label) && q.isHls) ||
        manifest.qualities.find((q) => !triedQualityLabelsRef.current.has(q.label));
      if (nextOpt) {
        triedQualityLabelsRef.current.add(nextOpt.label);
        const resumeMs = Math.max(0, playbackRef.current.currentPositionMs);
        setState((s) => ({ ...s, selectedQualityLabel: nextOpt.label, streamError: null }));
        playStream({
          videoUrl: nextOpt.videoUrl,
          audioUrl: nextOpt.audioUrl,
          isHls: nextOpt.isHls,
          userAgent: manifest.userAgent,
          mode: "VIDEO",
          speed: st.mediaPrefs.playbackSpeed,
          title: st.activeVideo.title,
          artist: st.activeVideo.channel,
          artworkUrl: st.activeVideo.thumbnail || fallbackVideoThumb(st.activeVideo.id),
          startPositionMs: resumeMs,
        });
        startWatchdog("VIDEO");
        return true;
      }

      if (manifest.hlsManifestUrl && !triedQualityLabelsRef.current.has("HLS-FALLBACK")) {
        triedQualityLabelsRef.current.add("HLS-FALLBACK");
        const resumeMs = Math.max(0, playbackRef.current.currentPositionMs);
        setState((s) => ({ ...s, selectedQualityLabel: "Auto", streamError: null }));
        playStream({
          videoUrl: manifest.hlsManifestUrl,
          isHls: true,
          userAgent: manifest.userAgent,
          mode: "VIDEO",
          speed: st.mediaPrefs.playbackSpeed,
          title: st.activeVideo.title,
          artist: st.activeVideo.channel,
          artworkUrl: st.activeVideo.thumbnail || fallbackVideoThumb(st.activeVideo.id),
          startPositionMs: resumeMs,
        });
        startWatchdog("VIDEO");
        return true;
      }

      if (triedMirrorTagsRef.current.size < 3) {
        const targetVideo = st.activeVideo;
        const resumeMs = Math.max(0, playbackRef.current.currentPositionMs);
        const excluded = Array.from(triedMirrorTagsRef.current);
        const token = ++streamLoadTokenRef.current;
        clearWatchdog();
        setState((s) => ({ ...s, isResolvingStream: true, streamError: null }));
        fetchPlayableStream(targetVideo.id, excluded).then((backup) => {
          if (token !== streamLoadTokenRef.current || stateRef.current.activeVideo?.id !== targetVideo.id) return;
          if (backup) {
            if (backup.sourceTag) triedMirrorTagsRef.current.add(backup.sourceTag);
            triedQualityLabelsRef.current.clear();
            const chosen = selectBestQualityOption(backup.qualities, stateRef.current.mediaPrefs.preferredQuality);
            const playUrl = chosen?.videoUrl || backup.hlsManifestUrl || backup.streamUrl;
            if (playUrl) {
              const label = chosen?.label || "Auto";
              triedQualityLabelsRef.current.add(label);
              setState((s) => ({
                ...s,
                isResolvingStream: false,
                activeManifest: backup,
                selectedQualityLabel: label,
                streamError: null,
              }));
              playStream({
                videoUrl: playUrl,
                audioUrl: chosen?.audioUrl,
                isHls: chosen ? chosen.isHls : playUrl === backup.hlsManifestUrl,
                userAgent: backup.userAgent,
                mode: "VIDEO",
                speed: stateRef.current.mediaPrefs.playbackSpeed,
                title: targetVideo.title,
                artist: targetVideo.channel,
                artworkUrl: targetVideo.thumbnail || fallbackVideoThumb(targetVideo.id),
                startPositionMs: resumeMs,
              });
              startWatchdog("VIDEO");
              return;
            }
          }
          activateEmbedFallback(targetVideo, "VIDEO", Math.floor(resumeMs / 1000));
        });
        return true;
      }
      activateEmbedFallback(st.activeVideo, "VIDEO", Math.floor(playbackRef.current.currentPositionMs / 1000));
      return true;
    }

    if (st.activeMusicTrack && manifest) {
      if (!triedMusicFallbackUrlRef.current) {
        const altUrl = [manifest.streamUrl, manifest.hlsManifestUrl].find((u) => u && u !== manifest.audioOnlyUrl);
        if (altUrl) {
          triedMusicFallbackUrlRef.current = true;
          const track = st.activeMusicTrack;
          playStream({
            videoUrl: altUrl,
            isHls: altUrl === manifest.hlsManifestUrl,
            userAgent: manifest.userAgent,
            mode: "MUSIC",
            speed: st.mediaPrefs.playbackSpeed,
            title: track.title,
            artist: track.channel,
            artworkUrl: track.thumbnail || fallbackVideoThumb(track.id),
          });
          startWatchdog("MUSIC");
          return true;
        }
      }
      if (triedMirrorTagsRef.current.size < 3) {
        const track = st.activeMusicTrack;
        const excluded = Array.from(triedMirrorTagsRef.current);
        const token = ++streamLoadTokenRef.current;
        clearWatchdog();
        setState((s) => ({ ...s, isResolvingStream: true }));
        fetchPlayableStream(track.id, excluded).then((backup) => {
          if (token !== streamLoadTokenRef.current || stateRef.current.activeMusicTrack?.id !== track.id) return;
          const backupAudio = backup?.audioOnlyUrl || backup?.streamUrl || backup?.hlsManifestUrl;
          if (backup && backupAudio) {
            if (backup.sourceTag) triedMirrorTagsRef.current.add(backup.sourceTag);
            triedMusicFallbackUrlRef.current = false;
            setState((s) => ({ ...s, isResolvingStream: false, activeManifest: backup }));
            playStream({
              videoUrl: backupAudio,
              isHls: backupAudio === backup.hlsManifestUrl,
              userAgent: backup.userAgent,
              mode: "MUSIC",
              speed: stateRef.current.mediaPrefs.playbackSpeed,
              title: track.title,
              artist: track.channel,
              artworkUrl: track.thumbnail || fallbackVideoThumb(track.id),
            });
            startWatchdog("MUSIC");
          } else {
            activateEmbedFallback(track, "MUSIC", Math.floor(playbackRef.current.currentPositionMs / 1000));
          }
        });
        return true;
      }
      activateEmbedFallback(st.activeMusicTrack, "MUSIC", Math.floor(playbackRef.current.currentPositionMs / 1000));
      return true;
    }
    return false;
  }, [activateEmbedFallback, clearWatchdog, playStream, startWatchdog]);

  tryFallbackRef.current = tryFallbackStreamQuality;

  // ==================== MUSIC & RADIO ACTIONS ====================

  const loadMusicFeed = useCallback(async (platformId: string, mood: string) => {
    const token = ++musicLoadTokenRef.current;
    musicLoadedOnceRef.current = true;
    setState((st) => ({
      ...st,
      selectedMusicPlatform: platformId,
      selectedMusicMood: mood,
      musicSearchQuery: "",
      isMusicLoading: true,
    }));

    let query: string;
    if (platformId === "podcasts") query = `hindi english ${mood} podcast full episode audio`;
    else if (platformId === "devotional") query = `${mood} bhajan aarti mantra satsang audio`;
    else if (platformId === "lofi") query = `${mood} lofi chill focus instrumental beats audio`;
    else {
      switch (mood) {
        case "Trending":
          query = "top trending indian songs official audio latest";
          break;
        case "Bollywood":
          query = "new bollywood hit songs arijit singh official audio";
          break;
        case "Punjabi":
          query = "latest punjabi hit songs official audio";
          break;
        case "Indie":
          query = "indian indie unplugged coke studio songs";
          break;
        case "English":
          query = "top global pop hits official audio";
          break;
        case "Workout":
          query = "high energy gym workout music mix";
          break;
        default:
          query = `${mood} hit songs india official audio`;
      }
    }

    const tracks = await apiSearchMusic(query, mood, 28);
    if (token !== musicLoadTokenRef.current) return;
    setState((st) => ({ ...st, musicTracks: tracks, isMusicLoading: false }));
  }, []);

  const searchMusic = useCallback(
    async (query: string) => {
      const clean = query.trim();
      if (!clean) {
        loadMusicFeed(stateRef.current.selectedMusicPlatform, stateRef.current.selectedMusicMood);
        return;
      }
      const token = ++musicLoadTokenRef.current;
      musicLoadedOnceRef.current = true;
      setState((st) => ({ ...st, musicSearchQuery: clean, isMusicLoading: true }));
      const tracks = await apiSearchMusic(clean, "Search", 28);
      if (token !== musicLoadTokenRef.current) return;
      setState((st) => ({ ...st, musicTracks: tracks, isMusicLoading: false }));
    },
    [loadMusicFeed]
  );

  const playMusicTrack = useCallback(
    async (track: VideoItem) => {
      const token = ++streamLoadTokenRef.current;
      stopMediaElements();
      triedMirrorTagsRef.current.clear();
      triedMusicFallbackUrlRef.current = false;
      recordWatchHistory(track);

      setState((st) => ({
        ...st,
        activeVideo: null,
        isPlayerMinimized: false,
        streamError: null,
        playbackSourceMode: "direct",
        isEmbedMutedFallback: false,
        embedSession: null,
        activeMusicTrack: track,
        activeRadioStation: null,
        isResolvingStream: true,
        syncedLyrics: [],
        plainLyrics: "",
        isLyricsLoading: true,
        showYouHub: false,
        showThemeStudio: false,
      }));

      const [manifest, lyrics] = await Promise.all([
        fetchPlayableStream(track.id),
        fetchSyncedLyrics(track.title, track.channel),
      ]);

      if (token !== streamLoadTokenRef.current) return;
      const audioUrl = manifest?.audioOnlyUrl || manifest?.streamUrl || manifest?.hlsManifestUrl;
      if (manifest && audioUrl) {
        if (manifest.sourceTag) triedMirrorTagsRef.current.add(manifest.sourceTag);
        playStream({
          videoUrl: audioUrl,
          isHls: audioUrl === manifest.hlsManifestUrl,
          userAgent: manifest.userAgent,
          mode: "MUSIC",
          speed: stateRef.current.mediaPrefs.playbackSpeed,
          title: track.title,
          artist: track.channel,
          artworkUrl: track.thumbnail || fallbackVideoThumb(track.id),
        });
        startWatchdog("MUSIC");
      } else {
        activateEmbedFallback(track, "MUSIC", 0);
      }

      setState((st) => ({
        ...st,
        isResolvingStream: false,
        activeManifest: manifest,
        syncedLyrics: lyrics.syncedLyrics,
        plainLyrics: lyrics.plainLyrics,
        isLyricsLoading: false,
      }));
    },
    [activateEmbedFallback, playStream, recordWatchHistory, startWatchdog, stopMediaElements]
  );

  const nextMusicTrack = useCallback(() => {
    const list = stateRef.current.musicTracks;
    if (!list.length) return;
    const cur = stateRef.current.activeMusicTrack;
    let next: VideoItem;
    if (stateRef.current.musicShuffle && list.length > 1) {
      const pool = list.filter((t) => t.id !== cur?.id);
      next = pool[Math.floor(Math.random() * pool.length)];
    } else {
      const idx = list.findIndex((t) => t.id === cur?.id);
      next = list[(idx + 1) % list.length];
    }
    playMusicTrack(next);
  }, [playMusicTrack]);

  const prevMusicTrack = useCallback(() => {
    const list = stateRef.current.musicTracks;
    if (!list.length) return;
    const cur = stateRef.current.activeMusicTrack;
    const idx = list.findIndex((t) => t.id === cur?.id);
    const prev = list[idx <= 0 ? list.length - 1 : idx - 1];
    playMusicTrack(prev);
  }, [playMusicTrack]);

  const loadRadioStations = useCallback(async (category: string, query = stateRef.current.radioSearchQuery) => {
    const token = ++radioLoadTokenRef.current;
    radioLoadedOnceRef.current = true;
    setState((st) => ({
      ...st,
      selectedRadioCategory: category,
      radioSearchQuery: query,
      isRadioLoading: true,
    }));
    const stations = await fetchRadioStations(category, query);
    if (token !== radioLoadTokenRef.current) return;
    setState((st) => ({ ...st, radioStations: stations, isRadioLoading: false }));
  }, []);

  const orderedRadioStations = useCallback((): RadioStation[] => {
    const favs = stateRef.current.favoriteRadioIds;
    const stations = stateRef.current.radioStations;
    if (!favs.length) return stations;
    const favIdx = new Map<string, number>();
    favs.forEach((id, i) => favIdx.set(id, i));
    return [...stations].sort((a, b) => (favIdx.get(a.id) ?? 99999) - (favIdx.get(b.id) ?? 99999));
  }, []);

  const playRadioStation = useCallback(
    async (station: RadioStation) => {
      const token = ++streamLoadTokenRef.current;
      stopMediaElements();
      setState((st) => ({
        ...st,
        activeVideo: null,
        isPlayerMinimized: false,
        streamError: null,
        playbackSourceMode: "direct",
        isEmbedMutedFallback: false,
        embedSession: null,
        activeRadioStation: station,
        activeMusicTrack: null,
        isResolvingStream: true,
        showYouHub: false,
        showThemeStudio: false,
      }));
      const resolvedUrl = await resolveRadioStreamUrl(station.streamUrl);
      if (token !== streamLoadTokenRef.current || stateRef.current.activeRadioStation?.id !== station.id) return;
      setState((st) => ({ ...st, isResolvingStream: false }));
      playStream({
        videoUrl: resolvedUrl,
        isHls: resolvedUrl.toLowerCase().includes(".m3u8"),
        userAgent: "AlphaPremiumPlus/1.0",
        mode: "RADIO",
        speed: 1.0,
        title: station.name,
        artist: `${station.category} · ${station.frequency}`,
      });
    },
    [playStream, stopMediaElements]
  );

  const nextRadioStation = useCallback(() => {
    const list = orderedRadioStations();
    if (!list.length) return;
    const curIdx = list.findIndex((s) => s.id === stateRef.current.activeRadioStation?.id);
    playRadioStation(list[(curIdx + 1) % list.length]);
  }, [orderedRadioStations, playRadioStation]);

  const prevRadioStation = useCallback(() => {
    const list = orderedRadioStations();
    if (!list.length) return;
    const curIdx = list.findIndex((s) => s.id === stateRef.current.activeRadioStation?.id);
    playRadioStation(list[curIdx <= 0 ? list.length - 1 : curIdx - 1]);
  }, [orderedRadioStations, playRadioStation]);

  const playNextRelatedVideo = useCallback(() => {
    const st = stateRef.current;
    const curId = st.activeVideo?.id;
    const next =
      st.relatedVideos.find((v) => v.id !== curId) ||
      st.savedQueue.find((v) => v.id !== curId) ||
      st.homeVideos.find((v) => v.id !== curId);
    if (next) openVideo(next);
    else showToast("No Up Next video available");
  }, [openVideo, showToast]);

  handleEndedRef.current = () => {
    const pb = playbackRef.current;
    const st = stateRef.current;
    if (pb.mode === "VIDEO") {
      if (st.activeVideo) {
        const durSec = Math.max(0, Math.floor(pb.durationMs / 1000));
        saveVideoWatchProgress(st.activeVideo.id, durSec, durSec);
      }
      if (st.mediaPrefs.autoplayNext) playNextRelatedVideo();
    } else if (pb.mode === "MUSIC") {
      if (st.musicRepeat) {
        if (st.playbackSourceMode === "embed") {
          try {
            ytPlayerRef.current?.seekTo(0, true);
            ytPlayerRef.current?.playVideo();
          } catch {
            // ignore
          }
        } else {
          const aud = audioElRef.current;
          if (aud) {
            aud.currentTime = 0;
            aud.play().catch(() => {});
          }
        }
      } else {
        nextMusicTrack();
      }
    }
  };

  // ==================== NAVIGATION & CONTROLS ====================

  const selectTab = useCallback(
    (tab: RootTab) => {
      setState((st) => ({ ...st, selectedTab: tab, showYouHub: false }));
      if (tab === "MUSIC" && !musicLoadedOnceRef.current) {
        loadMusicFeed(stateRef.current.selectedMusicPlatform, stateRef.current.selectedMusicMood);
      }
      if (tab === "RADIO" && !radioLoadedOnceRef.current) {
        loadRadioStations(stateRef.current.selectedRadioCategory, "");
      }
    },
    [loadMusicFeed, loadRadioStations]
  );

  const selectLiveSubtopic = useCallback(
    (topic: string) => {
      setState((st) => ({ ...st, selectedLiveTopic: topic }));
      setTimeout(() => loadHomeCategory("Live"), 0);
    },
    [loadHomeCategory]
  );

  const updateSearchSuggestions = useCallback((draft: string) => {
    if (suggestTimerRef.current) window.clearTimeout(suggestTimerRef.current);
    if (draft.trim().length < 2) {
      setState((st) => ({ ...st, searchSuggestions: [] }));
      return;
    }
    suggestTimerRef.current = window.setTimeout(async () => {
      const list = await fetchSearchSuggestions(draft);
      setState((st) => ({ ...st, searchSuggestions: list }));
    }, 220);
  }, []);

  const searchHome = useCallback(
    async (rawQuery: string) => {
      const clean = rawQuery.trim();
      if (!clean) return;

      const extractedId = extractYouTubeVideoId(clean);
      if (extractedId) {
        const directItem: VideoItem = {
          id: extractedId,
          title: `Direct Stream (${extractedId})`,
          channel: "Direct Link",
          views: "YouTube",
          publishedAt: "Recent",
          duration: "HD",
          category: "Search",
          thumbnail: fallbackVideoThumb(extractedId),
          kind: "video",
          isLive: false,
        };
        setState((st) => ({ ...st, showYouHub: false, searchSuggestions: [] }));
        openVideo(directItem);
        return;
      }

      // Record recent search + keyword affinities
      setState((st) => {
        const updatedRecent = [
          clean,
          ...st.recentSearches.filter((q) => q.toLowerCase() !== clean.toLowerCase()),
        ].slice(0, 20);
        const updatedKw = { ...st.keywordWatchCounts };
        extractTopicKeywords(clean).forEach((kw) => {
          updatedKw[kw] = (updatedKw[kw] || 0) + 2;
        });
        return {
          ...st,
          recentSearches: updatedRecent,
          keywordWatchCounts: capAffinityMap(updatedKw, 60),
          selectedTab: "HOME",
          homeSearchQuery: clean,
          searchSuggestions: [],
          homeVideos: [],
          isHomeLoading: true,
          showYouHub: false,
        };
      });

      const token = ++homeLoadTokenRef.current;
      homePrefetchTokenRef.current++;
      homePageRef.current = 0;
      prefetchedHomePageRef.current = [];

      const [freshList, defaultList] = await Promise.all([
        apiSearchVideos(clean, "Search", { limit: 20, freshOnly: true }),
        apiSearchVideos(clean, "Search", { limit: 20 }),
      ]);
      if (token !== homeLoadTokenRef.current) return;

      const merged = new Map<string, VideoItem>();
      freshList.forEach((v) => !merged.has(v.id) && merged.set(v.id, v));
      defaultList.forEach((v) => !merged.has(v.id) && merged.set(v.id, v));
      const results = rankByFreshness(filterBlocked(Array.from(merged.values())));
      setState((st) => ({ ...st, homeVideos: results, isHomeLoading: false }));
      prefetchNextHomePage(clean, 1, true, false);
    },
    [filterBlocked, openVideo, prefetchNextHomePage]
  );

  const clearHomeSearch = useCallback(() => {
    loadHomeCategory(stateRef.current.selectedCategory);
  }, [loadHomeCategory]);

  const unmuteEmbedFallback = useCallback(() => {
    const p = ytPlayerRef.current;
    if (p) {
      try {
        p.unMute();
        p.setVolume(Math.round(Math.max(0.35, stateRef.current.mediaPrefs.volume) * 100));
        p.playVideo();
      } catch {
        // ignore
      }
    }
    setState((s) => ({ ...s, isEmbedMutedFallback: false }));
  }, []);

  const toggleUnifiedPlayPause = useCallback(() => {
    if (stateRef.current.playbackSourceMode === "embed") {
      const p = ytPlayerRef.current;
      if (stateRef.current.isEmbedMutedFallback) {
        unmuteEmbedFallback();
      }
      if (p) {
        try {
          if (playbackRef.current.isPlaying) {
            p.pauseVideo();
            setPlayback((pb) => ({ ...pb, isPlaying: false, isBuffering: false }));
          } else {
            p.playVideo();
            setPlayback((pb) => ({ ...pb, isBuffering: true }));
          }
        } catch {
          // ignore
        }
      }
      return;
    }
    const el = getActiveMediaElement();
    if (!el) return;
    webAudioDsp.resume();
    if (el.paused) el.play().catch(() => {});
    else el.pause();
  }, [getActiveMediaElement, unmuteEmbedFallback]);

  const seekUnifiedTo = useCallback(
    (positionMs: number) => {
      const targetSec = Math.max(0, positionMs / 1000);
      if (stateRef.current.playbackSourceMode === "embed") {
        try {
          ytPlayerRef.current?.seekTo(targetSec, true);
        } catch {
          // ignore
        }
        setPlayback((p) => ({ ...p, currentPositionMs: Math.floor(targetSec * 1000) }));
        return;
      }
      const el = getActiveMediaElement();
      if (!el) return;
      if (Number.isFinite(el.duration)) {
        el.currentTime = Math.min(el.duration, targetSec);
      } else {
        el.currentTime = targetSec;
      }
      setPlayback((p) => ({ ...p, currentPositionMs: Math.floor(targetSec * 1000) }));
    },
    [getActiveMediaElement]
  );

  const seekUnifiedRelative = useCallback(
    (deltaMs: number) => {
      const cur = playbackRef.current.currentPositionMs;
      const dur = playbackRef.current.durationMs;
      const target = dur > 0 ? Math.max(0, Math.min(dur, cur + deltaMs)) : Math.max(0, cur + deltaMs);
      seekUnifiedTo(target);
    },
    [seekUnifiedTo]
  );

  const setBoostSpeed = useCallback((active: boolean) => {
    const baseSpeed = stateRef.current.mediaPrefs.playbackSpeed;
    const speed = active ? 2.0 : baseSpeed;
    if (stateRef.current.playbackSourceMode === "embed") {
      try {
        ytPlayerRef.current?.setPlaybackRate(Math.min(2.0, speed));
      } catch {
        // ignore
      }
    }
    const vid = videoElRef.current;
    if (vid) vid.playbackRate = speed;
    const aud = audioElRef.current;
    if (aud && aud.src) aud.playbackRate = speed;
    setPlayback((p) => ({ ...p, isBoostActive: active, playbackSpeed: speed }));
  }, []);

  const minimizePlayer = useCallback(() => setState((s) => ({ ...s, isPlayerMinimized: true })), []);
  const expandPlayer = useCallback(() => setState((s) => ({ ...s, isPlayerMinimized: false })), []);

  const retryActiveStream = useCallback(() => {
    const st = stateRef.current;
    if (st.activeVideo) openVideo(st.activeVideo);
    else if (st.activeMusicTrack) playMusicTrack(st.activeMusicTrack);
    else if (st.activeRadioStation) playRadioStation(st.activeRadioStation);
  }, [openVideo, playMusicTrack, playRadioStation]);

  const switchToAudioMode = useCallback((video: VideoItem) => openVideo(video, true), [openVideo]);

  const closePlayer = useCallback(() => {
    streamLoadTokenRef.current++;
    stopMediaElements();
    setState((s) => ({
      ...s,
      activeVideo: null,
      isPlayerMinimized: false,
      streamError: null,
      playbackSourceMode: "direct",
      isEmbedMutedFallback: false,
      embedSession: null,
      chapters: [],
      relatedVideos: [],
      sponsorSegments: [],
      activeMusicTrack: null,
      activeRadioStation: null,
      activeManifest: null,
      isResolvingStream: false,
    }));
  }, [stopMediaElements]);

  const selectMusicPlatform = useCallback(
    (platformId: string) => {
      const moods =
        platformId === "podcasts"
          ? ["Trending", "Motivation", "Self-Help", "Business", "Stories", "Tech", "Spirituality"]
          : platformId === "devotional"
          ? ["Bhakti", "Meditation", "Satsang", "Mantra", "Sufi", "Instrumental"]
          : platformId === "lofi"
          ? ["Study", "Coding", "Sleep", "Bollywood Lo-Fi", "Piano", "Rain"]
          : ["Trending", "Bollywood", "Romance", "Lo-Fi", "Workout", "Party", "Indie", "Punjabi", "Bhakti", "Ghazal", "English"];
      const mood = moods.includes(stateRef.current.selectedMusicMood)
        ? stateRef.current.selectedMusicMood
        : moods[0];
      loadMusicFeed(platformId, mood);
    },
    [loadMusicFeed]
  );

  const selectMusicMood = useCallback(
    (mood: string) => {
      loadMusicFeed(stateRef.current.selectedMusicPlatform, mood);
    },
    [loadMusicFeed]
  );

  const toggleMusicRepeat = useCallback(() => setState((s) => ({ ...s, musicRepeat: !s.musicRepeat })), []);
  const toggleMusicShuffle = useCallback(() => setState((s) => ({ ...s, musicShuffle: !s.musicShuffle })), []);

  const toggleFavoriteRadio = useCallback((stationId: string) => {
    setState((s) => {
      const exists = s.favoriteRadioIds.includes(stationId);
      const updated = exists
        ? s.favoriteRadioIds.filter((id) => id !== stationId)
        : [stationId, ...s.favoriteRadioIds].slice(0, 100);
      return { ...s, favoriteRadioIds: updated };
    });
  }, []);

  const selectAcousticPreset = useCallback(
    (presetId: string) => {
      const preset = getAcousticPresetById(presetId);
      webAudioDsp.applyPreset(preset);
      setState((s) => ({ ...s, acousticPresetId: preset.id }));
      showToast(`${preset.label} · ${preset.tagline}`);
    },
    [showToast]
  );

  const setSleepTimerMinutes = useCallback(
    (minutes: number) => {
      if (sleepTimerRef.current) {
        window.clearInterval(sleepTimerRef.current);
        sleepTimerRef.current = null;
      }
      if (minutes <= 0) {
        setState((s) => ({ ...s, playerSleepRemainingSec: 0 }));
        showToast("Sleep timer turned off");
        return;
      }
      const totalSec = minutes * 60;
      setState((s) => ({ ...s, playerSleepRemainingSec: totalSec }));
      showToast(`Sleep timer set for ${minutes} min`);
      sleepTimerRef.current = window.setInterval(() => {
        setState((s) => {
          if (s.playerSleepRemainingSec <= 1) {
            if (sleepTimerRef.current) {
              window.clearInterval(sleepTimerRef.current);
              sleepTimerRef.current = null;
            }
            if (stateRef.current.playbackSourceMode === "embed") {
              try {
                ytPlayerRef.current?.pauseVideo();
              } catch {
                // ignore
              }
            } else {
              const el = getActiveMediaElement();
              if (el) el.pause();
            }
            showToast("Sleep timer finished · Playback paused");
            return { ...s, playerSleepRemainingSec: 0 };
          }
          return { ...s, playerSleepRemainingSec: s.playerSleepRemainingSec - 1 };
        });
      }, 1000);
    },
    [getActiveMediaElement, showToast]
  );

  const updateMediaPrefs = useCallback(
    (updater: (prev: MediaPrefs) => MediaPrefs) => {
      const prev = stateRef.current.mediaPrefs;
      const updated = updater(prev);
      setState((s) => ({ ...s, mediaPrefs: updated }));

      if (stateRef.current.playbackSourceMode === "embed" && ytPlayerRef.current) {
        const p = ytPlayerRef.current;
        try {
          if (updated.volume > 0 && stateRef.current.isEmbedMutedFallback) {
            p.unMute();
            setState((s) => ({ ...s, isEmbedMutedFallback: false }));
          }
          p.setVolume(Math.round(updated.volume * 100));
          if (!playbackRef.current.isBoostActive) {
            p.setPlaybackRate(Math.min(2.0, updated.playbackSpeed));
          }
        } catch {
          // ignore
        }
      }
      if (videoElRef.current) {
        videoElRef.current.volume = updated.volume;
        if (!playbackRef.current.isBoostActive) {
          videoElRef.current.playbackRate = updated.playbackSpeed;
        }
      }
      if (audioElRef.current) {
        audioElRef.current.volume = updated.volume;
        if (playbackRef.current.mode === "MUSIC" && !playbackRef.current.isBoostActive) {
          audioElRef.current.playbackRate = updated.playbackSpeed;
        }
      }
      if (!playbackRef.current.isBoostActive) {
        setPlayback((p) => ({ ...p, playbackSpeed: updated.playbackSpeed }));
      }

      if (updated.preferredQuality !== prev.preferredQuality) {
        const st = stateRef.current;
        if (st.activeVideo && st.activeManifest) {
          const chosen = selectBestQualityOption(st.activeManifest.qualities, updated.preferredQuality);
          if (chosen && chosen.label !== st.selectedQualityLabel) {
            selectStreamQuality(chosen);
          }
        }
      }

      if (!prev.sponsorBlock && updated.sponsorBlock && stateRef.current.activeVideo && stateRef.current.sponsorSegments.length === 0) {
        const vidId = stateRef.current.activeVideo.id;
        fetchSponsorSegments(vidId).then((segs) => {
          if (stateRef.current.activeVideo?.id === vidId && stateRef.current.mediaPrefs.sponsorBlock) {
            setState((s) => ({ ...s, sponsorSegments: segs }));
          }
        });
      }
    },
    [selectStreamQuality]
  );

  const selectTheme = useCallback((theme: GlobalAppTheme) => setState((s) => ({ ...s, activeTheme: theme })), []);

  const clearRecentSearches = useCallback(() => {
    setState((s) => ({ ...s, recentSearches: [] }));
    showToast("Cleared recent searches");
  }, [showToast]);

  const resetAlgorithmSignals = useCallback(() => {
    learnedRelatedVideosRef.current = [];
    setState((s) => ({
      ...s,
      pinnedTopics: [],
      channelWatchCounts: {},
      categoryWatchCounts: {},
      keywordWatchCounts: {},
    }));
    showToast("Personalization algorithm reset");
  }, [showToast]);

  const toggleQueueItem = useCallback(
    (video: VideoItem) => {
      setState((s) => {
        const exists = s.savedQueue.some((v) => v.id === video.id);
        const updated = exists ? s.savedQueue.filter((v) => v.id !== video.id) : [video, ...s.savedQueue];
        showToast(exists ? "Removed from Watch Later" : "Added to Watch Later");
        return { ...s, savedQueue: updated };
      });
    },
    [showToast]
  );

  const clearQueue = useCallback(() => setState((s) => ({ ...s, savedQueue: [] })), []);

  const togglePinnedTopic = useCallback((topic: string) => {
    setState((s) => {
      const exists = s.pinnedTopics.includes(topic);
      const updated = exists ? s.pinnedTopics.filter((t) => t !== topic) : [topic, ...s.pinnedTopics].slice(0, 30);
      return { ...s, pinnedTopics: updated };
    });
  }, []);

  const blockChannel = useCallback(
    (channelName: string) => {
      setState((s) => {
        if (s.blockedChannels.includes(channelName)) return s;
        const updated = [...s.blockedChannels, channelName].slice(0, 100);
        return {
          ...s,
          blockedChannels: updated,
          homeVideos: s.homeVideos.filter((v) => v.channel.toLowerCase() !== channelName.toLowerCase()),
        };
      });
      showToast(`Blocked ${channelName} from feed`);
    },
    [showToast]
  );

  const unblockChannel = useCallback((channelName: string) => {
    setState((s) => ({ ...s, blockedChannels: s.blockedChannels.filter((c) => c !== channelName) }));
  }, []);

  const clearWatchHistory = useCallback(() => {
    learnedRelatedVideosRef.current = [];
    setState((s) => ({
      ...s,
      watchHistory: [],
      watchProgress: {},
      channelWatchCounts: {},
      categoryWatchCounts: {},
      keywordWatchCounts: {},
    }));
  }, []);

  const setShowThemeStudio = useCallback((show: boolean) => setState((s) => ({ ...s, showThemeStudio: show })), []);
  const setShowYouHub = useCallback((show: boolean) => setState((s) => ({ ...s, showYouHub: show })), []);

  return (
    <AppStateContext.Provider
      value={{
        state,
        playback,
        audioBars,
        attachVideoElement,
        attachEmbedContainer,
        selectTab,
        loadHomeCategory,
        selectLiveSubtopic,
        updateSearchSuggestions,
        searchHome,
        clearHomeSearch,
        loadMoreHomeVideos,
        openVideo,
        selectStreamQuality,
        toggleUnifiedPlayPause,
        seekUnifiedTo,
        seekUnifiedRelative,
        setBoostSpeed,
        unmuteEmbedFallback,
        getVideoTasteReason,
        minimizePlayer,
        expandPlayer,
        retryActiveStream,
        playNextRelatedVideo,
        switchToAudioMode,
        closePlayer,
        selectMusicPlatform,
        selectMusicMood,
        loadMusicFeed,
        searchMusic,
        playMusicTrack,
        nextMusicTrack,
        prevMusicTrack,
        toggleMusicRepeat,
        toggleMusicShuffle,
        loadRadioStations,
        playRadioStation,
        nextRadioStation,
        prevRadioStation,
        toggleFavoriteRadio,
        orderedRadioStations,
        selectAcousticPreset,
        setSleepTimerMinutes,
        updateMediaPrefs,
        selectTheme,
        clearRecentSearches,
        resetAlgorithmSignals,
        toggleQueueItem,
        clearQueue,
        togglePinnedTopic,
        blockChannel,
        unblockChannel,
        clearWatchHistory,
        setShowThemeStudio,
        setShowYouHub,
        showToast,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
};

export function useAppController(): AppControllerContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error("useAppController must be used inside AppStateProvider");
  return ctx;
}
