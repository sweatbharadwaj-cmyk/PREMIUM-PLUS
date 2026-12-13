import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  ArrowDown,
  ArrowRight,
  Home,
  Loader2,
  Mic,
  MicOff,
  Music,
  Pause,
  Play,
  RefreshCw,
  Search,
  SkipForward,
  WifiOff,
  X,
} from 'lucide-react';
import { FmRadioReceiverIcon, OfflinePlayerIcon } from './components/AppIcons';
import { BottomSearchSheet, type SearchTargetMode } from './components/BottomSearchSheet';
import { BrandLogo } from './components/BrandLogo';
import { CategoryLogo } from './components/CategoryLogos';
import { MxVideoPlayer } from './components/MxVideoPlayer';
import { OfflineMusicView } from './components/OfflineMusicView';
import { RadioHubView } from './components/RadioHubView';
import { ThemeStudioModal } from './components/ThemeStudioModal';
import { VideoCard } from './components/VideoCard';
import {
  YouSettingsDrawer,
  type HubTab,
  type MediaPrefs,
  type UserAccount,
  type WatchProgressEntry,
} from './components/YouSettingsDrawer';
import { YtMusicView, type MusicPlaybackAccessMode } from './components/YtMusicView';
import {
  type MusicPlatformId,
  type RadioCategoryId,
  type RadioStation,
} from './data/musicHubs';
import {
  VIDEO_CATEGORIES,
  extractYouTubeVideoId,
  makeChannelAccent,
  makeChannelInitials,
  type VideoItem,
} from './data/videos';
import { useLiveRadioPlayer } from './hooks/useLiveRadioPlayer';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { usePullToRefresh } from './hooks/usePullToRefresh';
import {
  addQueueItemToCloud,
  clearHistoryInCloud,
  clearQueueInCloud,
  ensureAndLoadUserCloudState,
  removeQueueItemFromCloud,
  syncHistoryItemToCloud,
  syncProfileStateToCloud,
  updateHistoryProgressInCloud,
} from './lib/cloudSync';
import {
  removeSavedAccount,
  upsertSavedAccount,
  type SavedGoogleAccount,
} from './lib/accountManager';
import {
  auth,
  formatGoogleAuthError,
  signInWithGoogleAccount,
  signOutGoogleAccount,
} from './lib/firebase';
import { syncOsMediaSession, syncOsMediaSessionPosition } from './lib/mediaSession';
import {
  DEFAULT_INTEREST_PROFILE,
  getTopAffinityQueries,
  rankAndFilterVideos,
  recordInterestSignal,
  type UserInterestProfile,
} from './lib/recommendEngine';
import {
  GLOBAL_APP_THEMES,
  getGlobalThemeById,
  getGlobalThemeByIndex,
} from './lib/themeCatalog';
import {
  isSpeechRecognitionSupported,
  startVoiceRecognition,
  type SpeechRecognitionController,
} from './lib/speechSearch';
import { sortVideosByRecency } from './lib/videoRecency';
import {
  moveFavoriteStation,
  promoteFavoriteToTop,
  reorderFavoriteStations,
  sortStationsWithFavorites,
} from './lib/radioDirectory';
import {
  loadYouTubeIframeApi,
  YOUTUBE_NOCOOKIE_HOST,
  type YTPlayerInstance,
} from './lib/ytApi';

type ActiveView = 'home' | 'music' | 'radio' | 'offline' | 'watch';

function renderHomeCategoryIcon(cat: string) {
  return <CategoryLogo category={cat} className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 relative z-10" />;
}

function shortHomeCategoryLabel(cat: string): string {
  if (cat === 'Tech & Mobile') return 'Tech';
  if (cat === 'News & Current Affairs') return 'News';
  if (cat === 'Movies & Trailers') return 'Movies';
  if (cat === 'Cricket & Sports') return 'Sports';
  if (cat === 'Science & Space') return 'Space';
  if (cat === 'Finance & Business') return 'Finance';
  if (cat === 'Health & Fitness') return 'Fitness';
  return cat;
}

interface ApiMediaPayload {
  id: string;
  title: string;
  channel: string;
  channelAvatar?: string;
  views: string;
  publishedAt: string;
  duration: string;
  thumbnail: string;
  category: string;
  kind?: 'video' | 'music';
  isLive?: boolean;
}

interface MediaFeedResponse {
  items?: ApiMediaPayload[];
  page?: number;
  hasMore?: boolean;
}

const STORAGE_KEYS = {
  prefs: 'premium_crystal_prefs_v4',
  history: 'premium_watch_history_v1',
  progress: 'premium_watch_progress_v1',
  searches: 'premium_recent_searches_v1',
  interests: 'premium_interest_algo_v1',
  queue: 'premium_saved_queue_v1',
  radioFavs: 'premium_radio_favs_v1',
  themeId: 'premium_global_theme_v1',
  themeAutoCycle: 'premium_global_theme_autocycle_v1',
  musicAccessMode: 'premium_music_access_mode_v1',
  savedAccounts: 'premium_saved_google_accounts_v1',
};

const DEFAULT_PREFS: MediaPrefs = {
  playbackSpeed: 1,
  brightness: 100,
  volume: 85,
  aspectMode: 'fit',
  preferredQuality: 'hd2160',
  autoplayNext: true,
  backgroundAudio: true,
  sponsorBlock: true,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function mapApiItems(items: ApiMediaPayload[], defaultKind: 'video' | 'music'): VideoItem[] {
  return items.map((item) => ({
    id: item.id,
    title: item.title,
    channel: item.channel,
    channelInitials: makeChannelInitials(item.channel),
    channelAccent: makeChannelAccent(item.channel),
    channelAvatar: item.channelAvatar,
    views: item.views,
    publishedAt: item.publishedAt,
    duration: item.duration,
    category: item.category,
    thumbnail: item.thumbnail,
    fallbackThumbnail: `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`,
    description: item.title,
    kind: item.kind ?? defaultKind,
    isLive: Boolean(item.isLive || item.duration === 'LIVE'),
  }));
}

function dedupeAppend(prev: VideoItem[], incoming: VideoItem[]): VideoItem[] {
  const seen = new Set(prev.map((item) => item.id));
  const merged = [...prev];
  for (const item of incoming) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

export default function App() {
  const isOnline = useOnlineStatus();

  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [selectedCategory, setSelectedCategory] = useState('For You');
  const [selectedMusicPlatform, setSelectedMusicPlatform] = useState<MusicPlatformId>('ytmusic');
  const [selectedMood, setSelectedMood] = useState('All');

  // 120+ Global App Theme Studio State (Changes ENTIRE App Background + All Cosmic Players!)
  const [selectedThemeId, setSelectedThemeId] = useState<string>(() =>
    readJson<string>(STORAGE_KEYS.themeId, GLOBAL_APP_THEMES[0].id)
  );
  const [themeAutoCycle, setThemeAutoCycle] = useState<boolean>(() =>
    readJson<boolean>(STORAGE_KEYS.themeAutoCycle, false)
  );
  const [themeStudioOpen, setThemeStudioOpen] = useState(false);

  // YT Music Access Mode: Guest Mode (instant play) vs Sign-In Mode (requires Google/YouTube login to play, unlimited scroll free)
  const [musicAccessMode, setMusicAccessMode] = useState<MusicPlaybackAccessMode>(() =>
    readJson<MusicPlaybackAccessMode>(STORAGE_KEYS.musicAccessMode, 'guest')
  );

  // Active YouTube Live Radio Station (audio-only via hidden YT engine!)
  const [activeYtLiveRadioStation, setActiveYtLiveRadioStation] = useState<RadioStation | null>(null);

  const activeTheme = useMemo(() => getGlobalThemeById(selectedThemeId), [selectedThemeId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.themeId, JSON.stringify(selectedThemeId));
      localStorage.setItem(STORAGE_KEYS.themeAutoCycle, JSON.stringify(themeAutoCycle));
      localStorage.setItem(STORAGE_KEYS.musicAccessMode, JSON.stringify(musicAccessMode));
    } catch {
      // Ignore storage quota
    }
  }, [selectedThemeId, themeAutoCycle, musicAccessMode]);

  // Apply chosen 132+ Transparent Global Theme to ENTIRE page background, glass surfaces & dark/light text contrast
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--app-bg-color', activeTheme.pageBgColor);
    root.style.setProperty('--app-bg-image', activeTheme.pageBg);
    root.style.setProperty('--app-glass-bg', activeTheme.glassBg);
    root.style.setProperty('--app-glass-border', activeTheme.glassBorder);
    root.style.setProperty('--app-glass-active-bg', activeTheme.glassActiveBg);
    root.style.setProperty('--app-glass-active-border', activeTheme.glassActiveBorder);
    root.style.setProperty('--app-glass-active-glow', activeTheme.glassActiveGlow);
    root.classList.toggle('app-theme-dark', activeTheme.isDark);
  }, [activeTheme]);

  // Optional smooth auto-cycling across all 120+ themes when user enables Auto-Cycle
  useEffect(() => {
    if (!themeAutoCycle) return;
    const id = window.setInterval(() => {
      setSelectedThemeId((prev) => {
        const idx = GLOBAL_APP_THEMES.findIndex((t) => t.id === prev);
        return getGlobalThemeByIndex((idx + 1) % GLOBAL_APP_THEMES.length).id;
      });
    }, 6500);
    return () => window.clearInterval(id);
  }, [themeAutoCycle]);

  // Live Indian & Global FM Radio State
  const [radioCategory, setRadioCategory] = useState<RadioCategoryId>('Hindi Music');
  const [radioStations, setRadioStations] = useState<RadioStation[]>([]);
  const [loadingRadio, setLoadingRadio] = useState(false);
  const [radioSearchQuery, setRadioSearchQuery] = useState('');
  const [favoriteRadioIds, setFavoriteRadioIds] = useState<string[]>(() =>
    readJson<string[]>(STORAGE_KEYS.radioFavs, [])
  );

  // Real Live YouTube Feed + Pagination & Pull-to-Refresh State
  const [homeVideos, setHomeVideos] = useState<VideoItem[]>([]);
  const [loadingHome, setLoadingHome] = useState(true);
  const [homePage, setHomePage] = useState(0);
  const [homeSeed, setHomeSeed] = useState(0);
  const [homeHasMore, setHomeHasMore] = useState(true);
  const [loadingMoreHome, setLoadingMoreHome] = useState(false);
  const [refreshingHome, setRefreshingHome] = useState(false);

  // Real Live YouTube Music & Multi-Platform Feed + Pagination & Pull-to-Refresh State
  const [musicFeed, setMusicFeed] = useState<VideoItem[]>([]);
  const [loadingMusic, setLoadingMusic] = useState(true);
  const [musicPage, setMusicPage] = useState(0);
  const [musicSeed, setMusicSeed] = useState(0);
  const [musicHasMore, setMusicHasMore] = useState(true);
  const [loadingMoreMusic, setLoadingMoreMusic] = useState(false);
  const [refreshingMusic, setRefreshingMusic] = useState(false);

  // Live Up Next related videos for Watch View (with Unlimited Infinite Scroll!)
  const [liveRelated, setLiveRelated] = useState<VideoItem[]>([]);
  const [relatedPage, setRelatedPage] = useState(0);
  const [loadingMoreRelated, setLoadingMoreRelated] = useState(false);
  const loadingMoreRelatedRef = useRef(false);

  // Bottom Search Sheet & Direct Always-Visible Top Search Bar state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [searchTargetMode, setSearchTargetMode] = useState<SearchTargetMode>('video');
  const [searchLiveOnly, setSearchLiveOnly] = useState(false);
  const [isSearching, setIsSearching] = useState(false);

  const [topSearchValue, setTopSearchValue] = useState('');
  const [topSearchFocused, setTopSearchFocused] = useState(false);
  const [topSuggestions, setTopSuggestions] = useState<string[]>([]);
  const [topVoiceListening, setTopVoiceListening] = useState(false);
  const topSearchInputRef = useRef<HTMLInputElement | null>(null);
  const topRecognitionRef = useRef<SpeechRecognitionController | null>(null);
  const speechSupported = useMemo(() => isSpeechRecognitionSupported(), []);
  const [offlineRescanTrigger, setOfflineRescanTrigger] = useState(0);

  const [videoSearchQuery, setVideoSearchQuery] = useState('');
  const [videoSearchRawQuery, setVideoSearchRawQuery] = useState('');
  const [videoSearchLiveFlag, setVideoSearchLiveFlag] = useState(false);
  const [videoSearchPage, setVideoSearchPage] = useState(0);
  const [videoSearchHasMore, setVideoSearchHasMore] = useState(true);
  const [videoSearchResults, setVideoSearchResults] = useState<VideoItem[] | null>(null);

  const [musicSearchQuery, setMusicSearchQuery] = useState('');
  const [musicSearchPage, setMusicSearchPage] = useState(0);
  const [musicSearchHasMore, setMusicSearchHasMore] = useState(true);
  const [musicSearchResults, setMusicSearchResults] = useState<VideoItem[] | null>(null);

  // Persistent Zero-Freeze Single-Stream Video & Music State
  const [activeVideo, setActiveVideo] = useState<VideoItem | null>(null);
  const [videoPrevStack, setVideoPrevStack] = useState<VideoItem[]>([]);
  const playedSessionIdsRef = useRef<Set<string>>(new Set());
  const activeVideoRef = useRef<VideoItem | null>(null);
  activeVideoRef.current = activeVideo;
  const [videoMinimized, setVideoMinimized] = useState(false);
  const [isVideoFullscreen, setIsVideoFullscreen] = useState(false);

  const [activeMusicTrack, setActiveMusicTrack] = useState<VideoItem | null>(null);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicTime, setMusicTime] = useState(0);
  const [musicDuration, setMusicDuration] = useState(0);
  const [musicRepeat, setMusicRepeat] = useState(false);
  const [musicShuffle, setMusicShuffle] = useState(false);

  const musicMountRef = useRef<HTMLDivElement | null>(null);
  const musicPlayerRef = useRef<YTPlayerInstance | null>(null);
  const musicPlayerReadyRef = useRef(false);
  const musicExpectedIdRef = useRef<string | null>(null);
  const musicLoadedIdRef = useRef<string | null>(null);
  const musicFallbackIdRef = useRef<string | null>(null);
  const musicFallbackTriedRef = useRef(false);
  const musicLastValidTimeRef = useRef(0);
  const musicAdCooldownRef = useRef(0);
  const musicTrackTitleRef = useRef('');
  const musicStartSecRef = useRef(0);
  const musicPlayingRef = useRef(false);
  musicPlayingRef.current = musicPlaying;
  musicTrackTitleRef.current = activeMusicTrack?.title ?? '';

  // Mobile scroll-only floating crystal orbs (ZERO permanent bottom bar)
  const [navVisible, setNavVisible] = useState(false);
  const scrollHideTimerRef = useRef<number | null>(null);

  // Subtle crystal feedback toast
  const [appToast, setAppToast] = useState<string | null>(null);
  const appToastTimerRef = useRef<number | null>(null);

  const showAppToast = useCallback((msg: string) => {
    setAppToast(msg);
    if (appToastTimerRef.current) window.clearTimeout(appToastTimerRef.current);
    appToastTimerRef.current = window.setTimeout(() => setAppToast(null), 2200);
  }, []);

  // U Hub Modal (Real Google Account · Queue · My Algorithm · History · Private DNS)
  const [youDrawerOpen, setYouDrawerOpen] = useState(false);
  const [youDrawerTab, setYouDrawerTab] = useState<HubTab>('account');

  const openHub = useCallback((tab: HubTab = 'account') => {
    setYouDrawerTab(tab);
    setYouDrawerOpen(true);
  }, []);

  // Real Firebase Google Auth + Multi-Account Switcher + Optional Guest Mode State
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [savedAccounts, setSavedAccounts] = useState<SavedGoogleAccount[]>(() =>
    readJson<SavedGoogleAccount[]>(STORAGE_KEYS.savedAccounts, [])
  );
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const cloudReadyUidRef = useRef<string | null>(null);
  const lastCloudProgressSyncRef = useRef<Record<string, number>>({});

  const [prefs, setPrefs] = useState<MediaPrefs>(() => ({
    ...DEFAULT_PREFS,
    ...readJson<Partial<MediaPrefs>>(STORAGE_KEYS.prefs, {}),
  }));

  const [watchHistory, setWatchHistory] = useState<VideoItem[]>(() =>
    readJson<VideoItem[]>(STORAGE_KEYS.history, [])
  );

  const [savedQueue, setSavedQueue] = useState<VideoItem[]>(() =>
    readJson<VideoItem[]>(STORAGE_KEYS.queue, [])
  );

  const [watchProgress, setWatchProgress] = useState<Record<string, WatchProgressEntry>>(() =>
    readJson<Record<string, WatchProgressEntry>>(STORAGE_KEYS.progress, {})
  );

  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    readJson<string[]>(STORAGE_KEYS.searches, [])
  );

  const [interestProfile, setInterestProfile] = useState<UserInterestProfile>(() => ({
    ...DEFAULT_INTEREST_PROFILE,
    ...readJson<Partial<UserInterestProfile>>(STORAGE_KEYS.interests, {}),
  }));

  const interestProfileRef = useRef(interestProfile);
  interestProfileRef.current = interestProfile;

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const localStateRef = useRef({
    prefs,
    interestProfile,
    recentSearches,
    watchHistory,
    watchProgress,
    savedQueue,
  });
  localStateRef.current = {
    prefs,
    interestProfile,
    recentSearches,
    watchHistory,
    watchProgress,
    savedQueue,
  };

  // Persist local cache seamlessly (supports instant Guest Mode & offline resilience)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.prefs, JSON.stringify(prefs));
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(watchHistory.slice(0, 40)));
      localStorage.setItem(STORAGE_KEYS.queue, JSON.stringify(savedQueue.slice(0, 50)));
      localStorage.setItem(STORAGE_KEYS.progress, JSON.stringify(watchProgress));
      localStorage.setItem(STORAGE_KEYS.searches, JSON.stringify(recentSearches.slice(0, 12)));
      localStorage.setItem(STORAGE_KEYS.interests, JSON.stringify(interestProfile));
    } catch {
      // Ignore storage quota issues
    }
  }, [prefs, watchHistory, savedQueue, watchProgress, recentSearches, interestProfile]);

  // Real Firebase Google Auth Listener + Cloud State Hydration
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        cloudReadyUidRef.current = null;
        setAccount(null);
        setCloudSyncing(false);
        return;
      }

      const nextAccount: UserAccount = {
        uid: fbUser.uid,
        name: fbUser.displayName || 'Premium User',
        email: fbUser.email || '',
        photoURL: fbUser.photoURL || undefined,
      };
      setAccount(nextAccount);
      setSavedAccounts((prev) => {
        const next = upsertSavedAccount(prev, nextAccount);
        try {
          localStorage.setItem(STORAGE_KEYS.savedAccounts, JSON.stringify(next));
        } catch {
          // Ignore storage quota
        }
        return next;
      });
      setAuthError(null);
      setCloudSyncing(true);

      try {
        const hydrated = await ensureAndLoadUserCloudState(fbUser, localStateRef.current);
        setPrefs(hydrated.prefs);
        setInterestProfile(hydrated.interestProfile);
        setRecentSearches(hydrated.recentSearches);
        setWatchHistory(hydrated.watchHistory);
        setWatchProgress(hydrated.watchProgress);
        setSavedQueue(hydrated.savedQueue);
        cloudReadyUidRef.current = fbUser.uid;
      } catch (err) {
        console.error('Cloud hydration failed:', err);
        setAuthError('Signed in, but cloud sync encountered a temporary issue.');
      } finally {
        setCloudSyncing(false);
      }
    });

    return () => unsubscribe();
  }, []);

  // Debounced Cloud Sync for Profile Preferences, Personal Algorithm & Recent Searches
  useEffect(() => {
    const uid = account?.uid;
    if (!uid || cloudReadyUidRef.current !== uid) return;

    const timer = window.setTimeout(() => {
      setCloudSyncing(true);
      syncProfileStateToCloud(uid, { prefs, interestProfile, recentSearches })
        .catch((err) => console.error('Profile sync failed:', err))
        .finally(() => setCloudSyncing(false));
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [account?.uid, prefs, interestProfile, recentSearches]);

  const handleSignInGoogle = useCallback(
    async (loginHint?: string) => {
      setAuthLoading(true);
      setAuthError(null);
      try {
        const cred = await signInWithGoogleAccount({
          loginHint,
          forceSelectAccount: true,
        });
        showAppToast(`Switched to ${cred.user.displayName || cred.user.email || 'Google Account'}`);
      } catch (err) {
        setAuthError(formatGoogleAuthError(err));
      } finally {
        setAuthLoading(false);
      }
    },
    [showAppToast]
  );

  const handleAddGoogleAccount = useCallback(() => {
    void handleSignInGoogle(undefined);
  }, [handleSignInGoogle]);

  const handleSwitchGoogleAccount = useCallback(
    (email?: string) => {
      void handleSignInGoogle(email);
    },
    [handleSignInGoogle]
  );

  const handleRemoveSavedAccount = useCallback(
    (uidOrEmail: string) => {
      setSavedAccounts((prev) => {
        const next = removeSavedAccount(prev, uidOrEmail);
        try {
          localStorage.setItem(STORAGE_KEYS.savedAccounts, JSON.stringify(next));
        } catch {
          // Ignore
        }
        return next;
      });
      showAppToast('Account removed from quick switcher');
    },
    [showAppToast]
  );

  const handleSignOutGoogle = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      cloudReadyUidRef.current = null;
      await signOutGoogleAccount();
      setAccount(null);
      showAppToast('Signed out · Guest Mode active');
    } catch {
      setAuthError('Could not sign out right now.');
    } finally {
      setAuthLoading(false);
    }
  }, [showAppToast]);

  // Brief 2.8s launch peek for Butterfly Bottom 3D Crystal Dock, then strictly scroll / bottom-edge reveal
  useEffect(() => {
    setNavVisible(true);
    const introTimer = window.setTimeout(() => {
      setNavVisible(false);
    }, 2800);
    return () => window.clearTimeout(introTimer);
  }, []);

  useEffect(() => {
    const inActiveWatch = activeView === 'watch' && !videoMinimized;
    if (isVideoFullscreen) {
      setNavVisible(false);
      return;
    }
    if (inActiveWatch && window.scrollY < 140) {
      setNavVisible(false);
    }

    const revealTemporarily = () => {
      if (activeView === 'watch' && !videoMinimized && window.scrollY < 140) {
        setNavVisible(false);
        return;
      }
      setNavVisible(true);
      if (scrollHideTimerRef.current) window.clearTimeout(scrollHideTimerRef.current);
      scrollHideTimerRef.current = window.setTimeout(() => {
        setNavVisible(false);
      }, 2400);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (activeView === 'watch' && !videoMinimized && window.scrollY < 140) return;
      if (e.pointerType === 'mouse' && window.innerHeight - e.clientY < 110) {
        revealTemporarily();
      }
    };

    window.addEventListener('scroll', revealTemporarily, { passive: true });
    window.addEventListener('wheel', revealTemporarily, { passive: true });
    window.addEventListener('touchmove', revealTemporarily, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => {
      window.removeEventListener('scroll', revealTemporarily);
      window.removeEventListener('wheel', revealTemporarily);
      window.removeEventListener('touchmove', revealTemporarily);
      window.removeEventListener('pointermove', handlePointerMove);
      if (scrollHideTimerRef.current) window.clearTimeout(scrollHideTimerRef.current);
    };
  }, [isVideoFullscreen, activeView, videoMinimized]);

  const affinityQueryKey = useMemo(
    () => getTopAffinityQueries(interestProfile, 4).join('|'),
    [interestProfile]
  );

  const savedQueueIds = useMemo(() => new Set(savedQueue.map((item) => item.id)), [savedQueue]);

  const homeVideosRef = useRef(homeVideos);
  homeVideosRef.current = homeVideos;
  const musicFeedRef = useRef(musicFeed);
  musicFeedRef.current = musicFeed;
  const loadingMoreHomeRef = useRef(false);
  const loadingMoreMusicRef = useRef(false);

  // Fetch Real Live YouTube Feed (Unlimited Dual-Query Pagination + Auto-Hop on Duplicates!)
  const fetchHomeFeed = useCallback(
    async (
      category: string,
      queriesKey: string,
      opts?: { page?: number; seed?: number; refresh?: boolean; append?: boolean; hop?: number }
    ) => {
      const page = opts?.page ?? 0;
      const seed = opts?.seed ?? 0;
      const refresh = Boolean(opts?.refresh);
      const append = Boolean(opts?.append);
      const hop = opts?.hop ?? 0;

      if (append) {
        if (hop === 0) {
          if (loadingMoreHomeRef.current) return;
          loadingMoreHomeRef.current = true;
          setLoadingMoreHome(true);
        }
      } else if (refresh) {
        setRefreshingHome(true);
      } else {
        setLoadingHome(true);
      }

      try {
        const qs = new URLSearchParams();
        qs.set('page', String(page));
        qs.set('seed', String(seed));
        if (refresh) qs.set('refresh', '1');

        let url: string;
        if (category === 'For You') {
          if (queriesKey) qs.set('queries', queriesKey);
          url = `/api/youtube/recommended?${qs.toString()}`;
        } else {
          qs.set('category', category);
          url = `/api/youtube/feed?${qs.toString()}`;
        }

        const res = await fetch(url);
        const data = (await res.json()) as MediaFeedResponse;
        const mapped = Array.isArray(data.items) ? mapApiItems(data.items, 'video') : [];

        if (append) {
          const prevList = homeVideosRef.current;
          const nextList = dedupeAppend(prevList, mapped);
          const addedCount = nextList.length - prevList.length;
          homeVideosRef.current = nextList;
          setHomeVideos(nextList);
          setHomePage(page);

          // If a scroll page overlapped heavily, auto-advance cleanly so scrolling ALWAYS yields fresh videos!
          if (addedCount < 4 && hop < 2) {
            await fetchHomeFeed(category, queriesKey, {
              page: page + 1,
              seed,
              append: true,
              hop: hop + 1,
            });
            return;
          }
        } else {
          homeVideosRef.current = mapped;
          setHomeVideos(mapped);
          setHomePage(page);
        }
        setHomeHasMore(true);
      } catch {
        if (!append) {
          homeVideosRef.current = [];
          setHomeVideos([]);
        }
      } finally {
        if (hop === 0) {
          setLoadingHome(false);
          loadingMoreHomeRef.current = false;
          setLoadingMoreHome(false);
          setRefreshingHome(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    setHomeSeed(0);
    setHomePage(0);
    setHomeHasMore(true);
    void fetchHomeFeed(selectedCategory, affinityQueryKey, { page: 0, seed: 0 });
  }, [selectedCategory, affinityQueryKey, fetchHomeFeed]);

  // Persistent Live Radio Audio Engine (Web Audio EQ + 8D + Instant Failover)
  const radioPlayer = useLiveRadioPlayer(prefs.volume);
  const favoriteRadioSet = useMemo(() => new Set(favoriteRadioIds), [favoriteRadioIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.radioFavs, JSON.stringify(favoriteRadioIds));
    } catch {
      // Ignore storage quota
    }
  }, [favoriteRadioIds]);

  const fetchRadioStations = useCallback(
    async (category: RadioCategoryId, q = '', opts?: { silent?: boolean; refresh?: boolean }) => {
      const silent = Boolean(opts?.silent);
      if (!silent) setLoadingRadio(true);
      try {
        const qs = new URLSearchParams({ category });
        if (q.trim()) qs.set('q', q.trim());
        if (opts?.refresh) qs.set('refresh', '1');
        const res = await fetch(`/api/radio/stations?${qs.toString()}`);
        const data = (await res.json()) as { items?: RadioStation[] };
        if (Array.isArray(data.items) && data.items.length > 0) {
          setRadioStations(data.items);
        }
      } catch {
        // Keep existing stations
      } finally {
        if (!silent) setLoadingRadio(false);
      }
    },
    []
  );

  useEffect(() => {
    void fetchRadioStations(radioCategory, radioSearchQuery);
  }, [radioCategory, radioSearchQuery, fetchRadioStations]);

  const handleToggleFavoriteRadio = useCallback((stationId: string) => {
    setFavoriteRadioIds((prev) =>
      prev.includes(stationId) ? prev.filter((id) => id !== stationId) : [stationId, ...prev].slice(0, 60)
    );
  }, []);

  const handlePromoteFavoriteRadioTop = useCallback(
    (stationId: string) => {
      setFavoriteRadioIds((prev) => promoteFavoriteToTop(prev, stationId));
      showAppToast('Pinned to #1 Top');
    },
    [showAppToast]
  );

  const handleMoveFavoriteRadio = useCallback(
    (stationId: string, direction: 'up' | 'down') => {
      setFavoriteRadioIds((prev) => moveFavoriteStation(prev, stationId, direction));
    },
    []
  );

  const handleReorderFavoriteRadios = useCallback((fromId: string, toId: string) => {
    setFavoriteRadioIds((prev) => reorderFavoriteStations(prev, fromId, toId));
  }, []);

  const orderedRadioStations = useMemo(
    () => sortStationsWithFavorites(radioStations, favoriteRadioIds),
    [radioStations, favoriteRadioIds]
  );

  const musicReqSeqRef = useRef(0);

  // Fetch Real Live YouTube Music & Multi-Platform Feed (YT Music, Kuku FM, Spotify, JioSaavn, Gaana, Wynk, Apple Music!)
  const fetchMusicFeed = useCallback(
    async (
      mood: string,
      platform: MusicPlatformId,
      opts?: { page?: number; seed?: number; refresh?: boolean; append?: boolean; hop?: number }
    ) => {
      const page = opts?.page ?? 0;
      const seed = opts?.seed ?? 0;
      const refresh = Boolean(opts?.refresh);
      const append = Boolean(opts?.append);
      const hop = opts?.hop ?? 0;

      const reqSeq = append ? musicReqSeqRef.current : ++musicReqSeqRef.current;

      if (append) {
        if (hop === 0) {
          if (loadingMoreMusicRef.current) return;
          loadingMoreMusicRef.current = true;
          setLoadingMoreMusic(true);
        }
      } else if (refresh) {
        setRefreshingMusic(true);
      } else {
        setLoadingMusic(true);
      }

      try {
        const qs = new URLSearchParams({
          mood,
          source: platform,
          page: String(page),
          seed: String(seed),
        });
        if (refresh) qs.set('refresh', '1');

        const res = await fetch(`/api/ytmusic/home?${qs.toString()}`);
        const data = (await res.json()) as MediaFeedResponse;
        if (reqSeq !== musicReqSeqRef.current) return;
        const mapped = Array.isArray(data.items) ? mapApiItems(data.items, 'music') : [];

        if (append) {
          const prevList = musicFeedRef.current;
          const nextList = dedupeAppend(prevList, mapped);
          const addedCount = nextList.length - prevList.length;
          musicFeedRef.current = nextList;
          setMusicFeed(nextList);
          setMusicPage(page);

          if (addedCount < 4 && hop < 2 && reqSeq === musicReqSeqRef.current) {
            await fetchMusicFeed(mood, platform, {
              page: page + 1,
              seed,
              append: true,
              hop: hop + 1,
            });
            return;
          }
        } else {
          musicFeedRef.current = mapped;
          setMusicFeed(mapped);
          setMusicPage(page);
        }
        setMusicHasMore(true);
      } catch {
        if (!append && reqSeq === musicReqSeqRef.current) {
          musicFeedRef.current = [];
          setMusicFeed([]);
        }
      } finally {
        if (hop === 0 && reqSeq === musicReqSeqRef.current) {
          setLoadingMusic(false);
          loadingMoreMusicRef.current = false;
          setLoadingMoreMusic(false);
          setRefreshingMusic(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    setMusicSeed(0);
    setMusicPage(0);
    setMusicHasMore(true);
    void fetchMusicFeed(selectedMood, selectedMusicPlatform, { page: 0, seed: 0 });
  }, [selectedMood, selectedMusicPlatform, fetchMusicFeed]);

  // Background auto-refresh disabled to prevent mobile CPU/battery drain; users refresh via Pull-to-Refresh or Refresh controls.

  const handleRefreshHome = useCallback(async () => {
    const nextSeed = (homeSeed + 1 + Math.floor(Math.random() * 19)) % 9973;
    setHomeSeed(nextSeed);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (videoSearchRawQuery) {
      setRefreshingHome(true);
      try {
        const nextPage = (videoSearchPage + 1) % 24;
        const res = await fetch(
          `/api/youtube/search?q=${encodeURIComponent(videoSearchRawQuery)}${videoSearchLiveFlag ? '&live=1' : ''}&page=${nextPage}&refresh=1`
        );
        const data = (await res.json()) as MediaFeedResponse;
        const mapped = Array.isArray(data.items) ? mapApiItems(data.items, 'video') : [];
        setVideoSearchResults(mapped);
        setVideoSearchPage(nextPage);
        setVideoSearchHasMore(true);
      } finally {
        setRefreshingHome(false);
      }
    } else {
      await fetchHomeFeed(selectedCategory, affinityQueryKey, {
        page: 0,
        seed: nextSeed,
        refresh: true,
      });
    }
    showAppToast('Fresh videos loaded');
  }, [
    homeSeed,
    videoSearchRawQuery,
    videoSearchPage,
    videoSearchLiveFlag,
    fetchHomeFeed,
    selectedCategory,
    affinityQueryKey,
    showAppToast,
  ]);

  const handleLoadMoreHome = useCallback(async () => {
    if (loadingMoreHomeRef.current || loadingMoreHome) return;

    if (videoSearchRawQuery) {
      const nextPage = videoSearchPage + 1;
      loadingMoreHomeRef.current = true;
      setLoadingMoreHome(true);
      try {
        const res = await fetch(
          `/api/youtube/search?q=${encodeURIComponent(videoSearchRawQuery)}${videoSearchLiveFlag ? '&live=1' : ''}&page=${nextPage}`
        );
        const data = (await res.json()) as MediaFeedResponse;
        const mapped = Array.isArray(data.items) ? mapApiItems(data.items, 'video') : [];
        setVideoSearchResults((prev) => dedupeAppend(prev ?? [], mapped));
        setVideoSearchPage(nextPage);
        setVideoSearchHasMore(true);
      } finally {
        loadingMoreHomeRef.current = false;
        setLoadingMoreHome(false);
      }
      return;
    }

    await fetchHomeFeed(selectedCategory, affinityQueryKey, {
      page: homePage + 1,
      seed: homeSeed,
      append: true,
    });
  }, [
    loadingMoreHome,
    videoSearchRawQuery,
    videoSearchPage,
    videoSearchLiveFlag,
    fetchHomeFeed,
    selectedCategory,
    affinityQueryKey,
    homePage,
    homeSeed,
  ]);

  const handleLoadMoreHomeRef = useRef(handleLoadMoreHome);
  handleLoadMoreHomeRef.current = handleLoadMoreHome;
  const homeScrollSentinelRef = useRef<HTMLDivElement | null>(null);

  const handleRefreshMusic = useCallback(async () => {
    const nextSeed = (musicSeed + 1 + Math.floor(Math.random() * 19)) % 9973;
    setMusicSeed(nextSeed);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (musicSearchQuery) {
      setRefreshingMusic(true);
      try {
        const nextPage = (musicSearchPage + 1) % 24;
        const res = await fetch(
          `/api/ytmusic/search?q=${encodeURIComponent(musicSearchQuery)}&page=${nextPage}&refresh=1`
        );
        const data = (await res.json()) as MediaFeedResponse;
        const mapped = Array.isArray(data.items) ? mapApiItems(data.items, 'music') : [];
        setMusicSearchResults(mapped);
        setMusicSearchPage(nextPage);
        setMusicSearchHasMore(true);
      } finally {
        setRefreshingMusic(false);
      }
    } else {
      await fetchMusicFeed(selectedMood, selectedMusicPlatform, {
        page: 0,
        seed: nextSeed,
        refresh: true,
      });
    }
    showAppToast('Fresh songs loaded');
  }, [
    musicSeed,
    musicSearchQuery,
    musicSearchPage,
    fetchMusicFeed,
    selectedMood,
    selectedMusicPlatform,
    showAppToast,
  ]);

  const handleLoadMoreMusic = useCallback(async () => {
    if (loadingMoreMusicRef.current || loadingMoreMusic) return;

    if (musicSearchQuery) {
      const nextPage = musicSearchPage + 1;
      loadingMoreMusicRef.current = true;
      setLoadingMoreMusic(true);
      try {
        const res = await fetch(
          `/api/ytmusic/search?q=${encodeURIComponent(musicSearchQuery)}&page=${nextPage}`
        );
        const data = (await res.json()) as MediaFeedResponse;
        const mapped = Array.isArray(data.items) ? mapApiItems(data.items, 'music') : [];
        setMusicSearchResults((prev) => dedupeAppend(prev ?? [], mapped));
        setMusicSearchPage(nextPage);
        setMusicSearchHasMore(true);
      } finally {
        loadingMoreMusicRef.current = false;
        setLoadingMoreMusic(false);
      }
      return;
    }

    await fetchMusicFeed(selectedMood, selectedMusicPlatform, {
      page: musicPage + 1,
      seed: musicSeed,
      append: true,
    });
  }, [
    loadingMoreMusic,
    musicSearchQuery,
    musicSearchPage,
    fetchMusicFeed,
    selectedMood,
    selectedMusicPlatform,
    musicPage,
    musicSeed,
  ]);

  const handleLoadMoreMusicRef = useRef(handleLoadMoreMusic);
  handleLoadMoreMusicRef.current = handleLoadMoreMusic;

  // Hardened Dual-Engine Unlimited Infinite Scroll (IntersectionObserver + scroll/wheel/touchmove on Home!)
  useEffect(() => {
    if (activeView !== 'home') return;
    const el = homeScrollSentinelRef.current;
    const hasMore = videoSearchRawQuery ? videoSearchHasMore : homeHasMore;
    if (!hasMore || loadingMoreHome || loadingHome || isSearching) return;

    const triggerIfNearBottom = () => {
      if (loadingMoreHomeRef.current) return;
      const scrollTop = Math.max(
        window.scrollY,
        document.documentElement.scrollTop,
        document.body.scrollTop
      );
      const scrollBottom = window.innerHeight + scrollTop;
      const docHeight = document.documentElement.scrollHeight;
      if (docHeight > 0 && docHeight - scrollBottom < 1600) {
        void handleLoadMoreHomeRef.current();
      }
    };

    const observer = el
      ? new IntersectionObserver(
          (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
              void handleLoadMoreHomeRef.current();
            }
          },
          { rootMargin: '1500px' }
        )
      : null;

    if (el && observer) observer.observe(el);
    window.addEventListener('scroll', triggerIfNearBottom, { passive: true });
    window.addEventListener('wheel', triggerIfNearBottom, { passive: true });
    window.addEventListener('touchmove', triggerIfNearBottom, { passive: true });
    const immediateCheck = window.setTimeout(triggerIfNearBottom, 240);

    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', triggerIfNearBottom);
      window.removeEventListener('wheel', triggerIfNearBottom);
      window.removeEventListener('touchmove', triggerIfNearBottom);
      window.clearTimeout(immediateCheck);
    };
  }, [
    activeView,
    videoSearchRawQuery,
    videoSearchHasMore,
    homeHasMore,
    loadingMoreHome,
    loadingHome,
    isSearching,
    homeVideos.length,
    videoSearchResults?.length,
  ]);

  useEffect(() => {
    if (activeView !== 'music') return;
    const hasMore = musicSearchQuery ? musicSearchHasMore : musicHasMore;
    if (!hasMore || loadingMoreMusic || loadingMusic || isSearching) return;

    const triggerMusicIfNearBottom = () => {
      if (loadingMoreMusicRef.current) return;
      const scrollBottom = window.innerHeight + window.scrollY;
      const docHeight = document.documentElement.scrollHeight;
      if (docHeight > 0 && docHeight - scrollBottom < 1000) {
        void handleLoadMoreMusicRef.current();
      }
    };

    window.addEventListener('scroll', triggerMusicIfNearBottom, { passive: true });
    return () => window.removeEventListener('scroll', triggerMusicIfNearBottom);
  }, [
    activeView,
    musicSearchQuery,
    musicSearchHasMore,
    musicHasMore,
    loadingMoreMusic,
    loadingMusic,
    isSearching,
    musicFeed.length,
    musicSearchResults?.length,
  ]);

  // Native Touch Pull-Down Refresh on Home & YT Music (Disabled when modals or fullscreen are active)
  const {
    pullDistance,
    refreshing: pullRefreshing,
    readyToRelease,
  } = usePullToRefresh({
    enabled:
      !youDrawerOpen &&
      !searchOpen &&
      !isVideoFullscreen &&
      (activeView === 'home' || activeView === 'music'),
    onRefresh: activeView === 'music' ? handleRefreshMusic : handleRefreshHome,
  });

  // Fetch Real YouTube Up-Next Related Videos via Innertube /next (with Unlimited Infinite Scroll!)
  useEffect(() => {
    if (!activeVideo) {
      setLiveRelated([]);
      setRelatedPage(0);
      return;
    }
    let cancelled = false;
    setRelatedPage(0);
    const qs = new URLSearchParams({
      videoId: activeVideo.id,
      title: activeVideo.title,
      channel: activeVideo.channel,
    });

    fetch(`/api/youtube/related?${qs.toString()}`)
      .then((res) => res.json() as Promise<MediaFeedResponse>)
      .then((data) => {
        if (cancelled) return;
        if (Array.isArray(data.items) && data.items.length > 0) {
          const cleaned = rankAndFilterVideos(
            mapApiItems(data.items, 'video').filter((v) => v.id !== activeVideo.id),
            interestProfileRef.current
          );
          setLiveRelated(cleaned.slice(0, 24));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [activeVideo?.id, activeVideo?.channel, activeVideo?.title]);

  const handleLoadMoreRelated = useCallback(async () => {
    if (!activeVideo || loadingMoreRelatedRef.current) return;
    loadingMoreRelatedRef.current = true;
    setLoadingMoreRelated(true);
    const nextPage = relatedPage + 1;
    try {
      const seedQuery = `${activeVideo.channel || ''} ${activeVideo.title.split(/\s+/).slice(0, 4).join(' ')}`.trim();
      const res = await fetch(
        `/api/youtube/search?q=${encodeURIComponent(seedQuery || 'trending videos india')}&page=${nextPage}`
      );
      const data = (await res.json()) as MediaFeedResponse;
      const mapped = Array.isArray(data.items)
        ? mapApiItems(data.items, 'video').filter((v) => v.id !== activeVideo.id)
        : [];
      setLiveRelated((prev) => dedupeAppend(prev, mapped));
      setRelatedPage(nextPage);
    } catch {
      // Ignore network hiccup
    } finally {
      loadingMoreRelatedRef.current = false;
      setLoadingMoreRelated(false);
    }
  }, [activeVideo, relatedPage]);

  const visibleVideos = useMemo(() => {
    const blockedSet = new Set(interestProfile.blockedChannels.map((c) => c.toLowerCase()));
    const hiddenSet = new Set(interestProfile.hiddenVideoIds);

    // Direct user Search preserves YouTube's natural search relevance order (filtering only hidden/blocked)
    if (videoSearchResults !== null) {
      return videoSearchResults.filter(
        (v) => !hiddenSet.has(v.id) && !blockedSet.has(v.channel.toLowerCase())
      );
    }

    // Home & Category Browse feeds stay strictly newest-first (minutes/hours/days -> weeks -> months -> older)
    const filtered = homeVideos.filter(
      (v) => !hiddenSet.has(v.id) && !blockedSet.has(v.channel.toLowerCase())
    );
    return sortVideosByRecency(filtered);
  }, [videoSearchResults, homeVideos, interestProfile]);

  const visibleMusicTracks = useMemo(() => {
    if (musicSearchResults !== null) return musicSearchResults;
    return musicFeed;
  }, [musicSearchResults, musicFeed]);

  const relatedVideos = useMemo(() => {
    const merged: VideoItem[] = [];
    const seen = new Set<string>(activeVideo ? [activeVideo.id] : []);
    const sources = [
      liveRelated,
      videoSearchResults && videoSearchResults.length > 1 ? videoSearchResults : [],
      homeVideos,
    ];
    for (const src of sources) {
      for (const item of rankAndFilterVideos(src, interestProfile)) {
        if (!seen.has(item.id)) {
          seen.add(item.id);
          merged.push(item);
        }
        if (merged.length >= 120) break;
      }
      if (merged.length >= 120) break;
    }
    return merged;
  }, [liveRelated, videoSearchResults, homeVideos, activeVideo, interestProfile]);

  // Smart Next Video Selector (NEVER loops back to just-watched videos!)
  const nextUpVideo = useMemo(() => {
    if (!activeVideo) return relatedVideos[0] ?? null;
    const played = playedSessionIdsRef.current;
    const freshRelated = relatedVideos.find((v) => v.id !== activeVideo.id && !played.has(v.id));
    if (freshRelated) return freshRelated;
    const freshQueue = savedQueue.find(
      (v) => v.kind !== 'music' && v.id !== activeVideo.id && !played.has(v.id)
    );
    if (freshQueue) return freshQueue;
    const freshHome = homeVideos.find((v) => v.id !== activeVideo.id && !played.has(v.id));
    if (freshHome) return freshHome;
    return relatedVideos.find((v) => v.id !== activeVideo.id) ?? homeVideos.find((v) => v.id !== activeVideo.id) ?? null;
  }, [activeVideo, relatedVideos, savedQueue, homeVideos]);

  const prevSessionVideo = videoPrevStack.length > 0 ? videoPrevStack[videoPrevStack.length - 1] : null;

  const musicRepeatRef = useRef(musicRepeat);
  const musicShuffleRef = useRef(musicShuffle);
  const visibleMusicRef = useRef(visibleMusicTracks);
  const volumeRef = useRef(prefs.volume);

  musicRepeatRef.current = musicRepeat;
  musicShuffleRef.current = musicShuffle;
  visibleMusicRef.current = visibleMusicTracks;
  volumeRef.current = prefs.volume;

  const stopMusicStream = useCallback(() => {
    musicPlayerReadyRef.current = false;
    musicExpectedIdRef.current = null;
    musicLoadedIdRef.current = null;
    musicFallbackIdRef.current = null;
    if (musicPlayerRef.current) {
      try {
        musicPlayerRef.current.destroy();
      } catch {
        // Ignore
      }
      musicPlayerRef.current = null;
    }
    setActiveMusicTrack(null);
    setActiveYtLiveRadioStation(null);
    setMusicPlaying(false);
    setMusicTime(0);
    setMusicDuration(0);
  }, []);

  const syncPlayVideoState = useCallback(
    (video: VideoItem, opts?: { pushPrev?: boolean }) => {
      stopMusicStream();
      radioPlayer.stop();
      if (opts?.pushPrev !== false && activeVideoRef.current && activeVideoRef.current.id !== video.id) {
        const outgoing = activeVideoRef.current;
        setVideoPrevStack((prev) => [...prev.filter((v) => v.id !== outgoing.id), outgoing].slice(-25));
      }
      playedSessionIdsRef.current.add(video.id);
      if (playedSessionIdsRef.current.size > 40) {
        playedSessionIdsRef.current = new Set([video.id]);
      }

      setNavVisible(false);
      setVideoMinimized(false);
      setActiveVideo(video);
      setActiveView('watch');
      setWatchHistory((prev) => [video, ...prev.filter((item) => item.id !== video.id)].slice(0, 40));
      setInterestProfile((prev) =>
        recordInterestSignal(prev, {
          title: video.title,
          channel: video.channel,
          category: video.category,
          weight: 4,
        })
      );

      const uid = cloudReadyUidRef.current;
      if (uid) {
        const existingProg = localStateRef.current.watchProgress[video.id];
        syncHistoryItemToCloud(
          uid,
          video,
          existingProg?.currentTime ?? 0,
          existingProg?.duration ?? 0
        ).catch((err) => console.error('History cloud sync failed:', err));
      }

      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [stopMusicStream, radioPlayer]
  );

  const playVideo = useCallback(
    (video: VideoItem) => {
      syncPlayVideoState(video, { pushPrev: true });
    },
    [syncPlayVideoState]
  );

  const handlePlayNextVideo = useCallback(() => {
    if (nextUpVideo) {
      syncPlayVideoState(nextUpVideo, { pushPrev: true });
    }
  }, [nextUpVideo, syncPlayVideoState]);

  const handlePlayPrevVideo = useCallback(() => {
    if (videoPrevStack.length === 0) return;
    const prevVid = videoPrevStack[videoPrevStack.length - 1];
    setVideoPrevStack((prev) => prev.slice(0, -1));
    if (prevVid) {
      syncPlayVideoState(prevVid, { pushPrev: false });
    }
  }, [videoPrevStack, syncPlayVideoState]);

  // Synchronous Gesture-Blessed Persistent Music Stream Switcher (NEVER destroys iframe on Next/Prev!)
  const instantLoadMusicTrack = useCallback((track: VideoItem, startSec = 0) => {
    musicExpectedIdRef.current = track.id;
    musicFallbackIdRef.current = null;
    musicFallbackTriedRef.current = false;
    musicLastValidTimeRef.current = startSec;
    musicStartSecRef.current = Math.max(0, Math.floor(startSec));
    setMusicTime(Math.max(0, Math.floor(startSec)));
    setMusicDuration(0);

    const p = musicPlayerRef.current;
    if (p && musicPlayerReadyRef.current && p.loadVideoById) {
      musicLoadedIdRef.current = track.id;
      try {
        p.loadVideoById({ videoId: track.id, startSeconds: Math.max(0, Math.floor(startSec)) });
        if (volumeRef.current === 0) {
          p.mute();
        } else {
          p.unMute();
          p.setVolume(volumeRef.current);
        }
        p.playVideo();
        setMusicPlaying(true);
      } catch {
        // Fallback handled by effect
      }
    }
  }, []);

  // Seamless exact-second handoff into Background Audio / YT Music
  const playMusicTrack = useCallback(
    (track: VideoItem, startSec = 0) => {
      radioPlayer.stop();
      setActiveYtLiveRadioStation(null);
      setActiveVideo(null);
      setVideoMinimized(false);
      setIsVideoFullscreen(false);
      const nextTrack: VideoItem = { ...track, kind: 'music' };
      instantLoadMusicTrack(nextTrack, startSec);
      setActiveMusicTrack(nextTrack);
      setActiveView('music');
    },
    [instantLoadMusicTrack, radioPlayer]
  );

  const handlePlayRadioStation = useCallback(
    (station: RadioStation) => {
      setActiveVideo(null);
      setVideoMinimized(false);
      setIsVideoFullscreen(false);

      if (station.sourceType === 'youtube-live' && station.youtubeVideoId) {
        radioPlayer.stop();
        const ytRadioTrack: VideoItem = {
          id: station.youtubeVideoId,
          title: station.name,
          channel: station.tagline,
          channelInitials: 'YT',
          channelAccent: station.accentFrom,
          views: station.viewsLabel || 'LIVE',
          publishedAt: 'Live',
          duration: 'LIVE',
          category: station.category,
          thumbnail:
            station.favicon || `https://i.ytimg.com/vi/${station.youtubeVideoId}/hqdefault.jpg`,
          fallbackThumbnail: `https://i.ytimg.com/vi/${station.youtubeVideoId}/hqdefault.jpg`,
          description: station.tagline,
          kind: 'music',
          isLive: true,
        };
        setActiveYtLiveRadioStation(station);
        instantLoadMusicTrack(ytRadioTrack, 0);
        setActiveMusicTrack(ytRadioTrack);
        return;
      }

      stopMusicStream();
      setActiveYtLiveRadioStation(null);
      radioPlayer.playStation(station, orderedRadioStations);
    },
    [stopMusicStream, radioPlayer, orderedRadioStations, instantLoadMusicTrack]
  );

  const effectiveRadioStation = activeYtLiveRadioStation || radioPlayer.activeStation;
  const effectiveRadioPlaying = activeYtLiveRadioStation ? musicPlaying : radioPlayer.isPlaying;
  const effectiveRadioBuffering = activeYtLiveRadioStation ? false : radioPlayer.isBuffering;

  const handleNextRadioStation = useCallback(() => {
    if (orderedRadioStations.length === 0) return;
    const foundIdx = effectiveRadioStation
      ? orderedRadioStations.findIndex((s) => s.id === effectiveRadioStation.id)
      : 0;
    const curIdx = foundIdx >= 0 ? foundIdx : 0;
    const next = orderedRadioStations[(curIdx + 1) % orderedRadioStations.length];
    if (next) handlePlayRadioStation(next);
  }, [orderedRadioStations, effectiveRadioStation, handlePlayRadioStation]);

  const handlePrevRadioStation = useCallback(() => {
    if (orderedRadioStations.length === 0) return;
    const foundIdx = effectiveRadioStation
      ? orderedRadioStations.findIndex((s) => s.id === effectiveRadioStation.id)
      : 0;
    const curIdx = foundIdx >= 0 ? foundIdx : 0;
    const prev = orderedRadioStations[(curIdx - 1 + orderedRadioStations.length) % orderedRadioStations.length];
    if (prev) handlePlayRadioStation(prev);
  }, [orderedRadioStations, effectiveRadioStation, handlePlayRadioStation]);

  const handleToggleQueue = useCallback(
    (item: VideoItem) => {
      const uid = cloudReadyUidRef.current;
      setSavedQueue((prev) => {
        const exists = prev.some((q) => q.id === item.id);
        if (exists) {
          showAppToast('Removed from Queue');
          if (uid) {
            removeQueueItemFromCloud(uid, item.id).catch((err) =>
              console.error('Queue remove sync failed:', err)
            );
          }
          return prev.filter((q) => q.id !== item.id);
        }
        showAppToast('Saved to Queue');
        if (uid) {
          addQueueItemToCloud(uid, item).catch((err) =>
            console.error('Queue add sync failed:', err)
          );
        }
        return [item, ...prev].slice(0, 50);
      });
    },
    [showAppToast]
  );

  const handlePlayQueueItem = useCallback(
    (item: VideoItem) => {
      if (item.kind === 'music') {
        playMusicTrack(item, 0);
      } else {
        playVideo(item);
      }
    },
    [playMusicTrack, playVideo]
  );

  const handleSaveProgress = useCallback((videoId: string, currentTime: number, duration: number) => {
    const now = Date.now();
    setWatchProgress((prev) => ({
      ...prev,
      [videoId]: { currentTime, duration, updatedAt: now },
    }));

    // Quota-efficient cloud progress sync (throttled to every 12 seconds per video)
    const uid = cloudReadyUidRef.current;
    if (uid) {
      const lastSent = lastCloudProgressSyncRef.current[videoId] ?? 0;
      if (now - lastSent > 12000) {
        lastCloudProgressSyncRef.current[videoId] = now;
        updateHistoryProgressInCloud(uid, videoId, currentTime, duration).catch(() => undefined);
      }
    }
  }, []);

  const handleNotInterested = useCallback(
    (video: VideoItem) => {
      setInterestProfile((prev) => ({
        ...prev,
        hiddenVideoIds: Array.from(new Set([...prev.hiddenVideoIds, video.id])).slice(-150),
      }));
      showAppToast('Video hidden from feed');
    },
    [showAppToast]
  );

  const handleBlockChannel = useCallback(
    (channel: string) => {
      const clean = channel.trim();
      if (!clean) return;
      setInterestProfile((prev) => ({
        ...prev,
        blockedChannels: Array.from(new Set([...prev.blockedChannels, clean])),
      }));
      showAppToast(`Hidden ${clean}`);
    },
    [showAppToast]
  );

  const handleTogglePinnedTopic = useCallback((topic: string) => {
    setInterestProfile((prev) => {
      const exists = prev.pinnedTopics.includes(topic);
      return {
        ...prev,
        pinnedTopics: exists
          ? prev.pinnedTopics.filter((t) => t !== topic)
          : [topic, ...prev.pinnedTopics].slice(0, 8),
      };
    });
  }, []);

  const handleAddCustomTopic = useCallback((topic: string) => {
    const clean = topic.trim();
    if (!clean) return;
    setInterestProfile((prev) => ({
      ...prev,
      pinnedTopics: Array.from(new Set([clean, ...prev.pinnedTopics])).slice(0, 8),
    }));
  }, []);

  const handleNextMusicTrack = useCallback(() => {
    const list = visibleMusicRef.current;
    if (list.length === 0) return;
    let next: VideoItem | undefined;
    if (musicShuffleRef.current && list.length > 1) {
      const candidates = list.filter((t) => t.id !== activeMusicTrack?.id);
      next = candidates[Math.floor(Math.random() * candidates.length)];
    } else {
      const idx = list.findIndex((t) => t.id === activeMusicTrack?.id);
      next = list[(idx + 1) % list.length];
    }
    if (next) {
      const track = { ...next, kind: 'music' as const };
      instantLoadMusicTrack(track, 0);
      setActiveMusicTrack(track);
    }
  }, [activeMusicTrack?.id, instantLoadMusicTrack]);

  const handlePrevMusicTrack = useCallback(() => {
    const list = visibleMusicRef.current;
    if (list.length === 0) return;
    const idx = list.findIndex((t) => t.id === activeMusicTrack?.id);
    const prev = list[(idx - 1 + list.length) % list.length];
    if (prev) {
      const track = { ...prev, kind: 'music' as const };
      instantLoadMusicTrack(track, 0);
      setActiveMusicTrack(track);
    }
  }, [activeMusicTrack?.id, instantLoadMusicTrack]);

  const handleNextMusicRef = useRef(handleNextMusicTrack);
  handleNextMusicRef.current = handleNextMusicTrack;

  useEffect(() => {
    if (!prefs.backgroundAudio && activeView !== 'music' && musicPlaying) {
      try {
        musicPlayerRef.current?.pauseVideo();
        setMusicPlaying(false);
      } catch {
        // Ignore
      }
    }
  }, [activeView, prefs.backgroundAudio, musicPlaying]);

  // Persistent Single-Iframe Zero-Ad YT Music Engine (NEVER destroyed between songs -> instant play on Next/Prev!)
  const hasMusicTrack = Boolean(activeMusicTrack);
  useEffect(() => {
    if (!hasMusicTrack) return;
    let mounted = true;
    const initialId = musicExpectedIdRef.current || activeMusicTrack?.id || '';
    if (!initialId) return;

    if (!musicPlayerRef.current) {
      musicPlayerReadyRef.current = false;
      loadYouTubeIframeApi().then(() => {
        if (!mounted || !musicMountRef.current || !window.YT?.Player || musicPlayerRef.current) return;

        const target = document.createElement('div');
        musicMountRef.current.innerHTML = '';
        musicMountRef.current.appendChild(target);

        const bootId = musicExpectedIdRef.current || initialId;
        musicLoadedIdRef.current = bootId;
        musicPlayerRef.current = new window.YT.Player(target, {
          host: YOUTUBE_NOCOOKIE_HOST,
          videoId: bootId,
          width: 1,
          height: 1,
          playerVars: {
            autoplay: 1,
            controls: 0,
            rel: 0,
            iv_load_policy: 3,
            modestbranding: 1,
            playsinline: 1,
            enablejsapi: 1,
            origin: window.location.origin,
            widget_referrer: window.location.origin,
          },
          events: {
            onReady: (evt) => {
              if (!mounted) return;
              const p = evt.target;
              musicPlayerReadyRef.current = true;
              try {
                if (volumeRef.current === 0) {
                  p.mute();
                } else {
                  p.unMute();
                  p.setVolume(volumeRef.current);
                }
                const targetId = musicExpectedIdRef.current || bootId;
                const startAt = musicStartSecRef.current;
                musicStartSecRef.current = 0;
                if (targetId && musicLoadedIdRef.current !== targetId && p.loadVideoById) {
                  musicLoadedIdRef.current = targetId;
                  p.loadVideoById({ videoId: targetId, startSeconds: startAt });
                } else if (startAt > 2) {
                  p.seekTo(startAt, true);
                }
                p.playVideo();
                setMusicDuration(p.getDuration() || 0);
                setMusicPlaying(true);
              } catch {
                // Ignore
              }
            },
            onStateChange: (evt) => {
              if (!mounted) return;
              const p = evt.target;
              if (evt.data === 1) {
                // Active Ad-Shield for YT Music
                try {
                  const playingId = p.getVideoData?.()?.video_id;
                  if (
                    playingId &&
                    musicExpectedIdRef.current &&
                    playingId !== musicExpectedIdRef.current &&
                    playingId !== musicFallbackIdRef.current
                  ) {
                    const nowTs = Date.now();
                    if (nowTs - musicAdCooldownRef.current > 1200) {
                      musicAdCooldownRef.current = nowTs;
                      p.loadVideoById?.({
                        videoId: musicFallbackIdRef.current || musicExpectedIdRef.current,
                        startSeconds: Math.floor(musicLastValidTimeRef.current),
                      });
                      if (volumeRef.current > 0) {
                        p.unMute();
                        p.setVolume(volumeRef.current);
                      }
                      p.playVideo();
                    }
                    return;
                  }
                } catch {
                  // Ignore
                }
                setMusicPlaying(true);
                try {
                  if (volumeRef.current > 0 && p.isMuted?.()) {
                    p.unMute();
                    p.setVolume(volumeRef.current);
                  }
                  setMusicDuration(p.getDuration() || 0);
                } catch {
                  // Ignore
                }
              } else if (evt.data === 2) {
                setMusicPlaying(false);
              } else if (evt.data === 0) {
                if (musicRepeatRef.current) {
                  p.seekTo(0, true);
                  p.playVideo();
                } else {
                  handleNextMusicRef.current();
                }
              }
            },
            onError: (evt) => {
              if (!mounted) return;
              const expectedId = musicExpectedIdRef.current;
              if (!expectedId) return;
              if ([2, 5, 100, 101, 150].includes(evt.data)) {
                if (!musicFallbackTriedRef.current) {
                  musicFallbackTriedRef.current = true;
                  fetch(
                    `/api/youtube/playable-fallback?title=${encodeURIComponent(musicTrackTitleRef.current)}&excludeId=${encodeURIComponent(expectedId)}`
                  )
                    .then((r) => r.json() as Promise<{ id?: string | null }>)
                    .then((data) => {
                      if (
                        mounted &&
                        musicExpectedIdRef.current === expectedId &&
                        data.id &&
                        musicPlayerRef.current?.loadVideoById
                      ) {
                        musicFallbackIdRef.current = data.id;
                        musicPlayerRef.current.loadVideoById({ videoId: data.id, startSeconds: 0 });
                        if (volumeRef.current > 0) {
                          musicPlayerRef.current.unMute();
                          musicPlayerRef.current.setVolume(volumeRef.current);
                        }
                        musicPlayerRef.current.playVideo();
                      } else if (mounted && musicExpectedIdRef.current === expectedId) {
                        handleNextMusicRef.current();
                      }
                    })
                    .catch(() => {
                      if (mounted && musicExpectedIdRef.current === expectedId) {
                        handleNextMusicRef.current();
                      }
                    });
                } else {
                  handleNextMusicRef.current();
                }
              }
            },
          },
        });
      });
    }

    const poll = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      const p = musicPlayerRef.current;
      if (!p || !musicPlayerReadyRef.current) return;
      try {
        const playingId = p.getVideoData?.()?.video_id;
        if (
          playingId &&
          musicExpectedIdRef.current &&
          playingId !== musicExpectedIdRef.current &&
          playingId !== musicFallbackIdRef.current
        ) {
          const nowTs = Date.now();
          if (nowTs - musicAdCooldownRef.current > 1200) {
            musicAdCooldownRef.current = nowTs;
            p.loadVideoById?.({
              videoId: musicFallbackIdRef.current || musicExpectedIdRef.current,
              startSeconds: Math.floor(musicLastValidTimeRef.current),
            });
            if (volumeRef.current > 0) {
              p.unMute();
              p.setVolume(volumeRef.current);
            }
            p.playVideo();
          }
          return;
        }
        const t = p.getCurrentTime();
        const d = p.getDuration();
        if (Number.isFinite(t)) {
          setMusicTime(t);
          if (t > 0.2) musicLastValidTimeRef.current = t;
        }
        if (Number.isFinite(d) && d > 0) {
          setMusicDuration(d);
          syncOsMediaSessionPosition(t, d, 1);
        }
      } catch {
        // Ignore
      }
    }, 1000);

    return () => {
      mounted = false;
      window.clearInterval(poll);
    };
  }, [hasMusicTrack]);

  // Sync external activeMusicTrack changes onto the persistent music player if not already loaded
  useEffect(() => {
    if (!activeMusicTrack) return;
    if (
      musicExpectedIdRef.current === activeMusicTrack.id &&
      musicLoadedIdRef.current === activeMusicTrack.id
    ) {
      return;
    }
    instantLoadMusicTrack(activeMusicTrack, musicStartSecRef.current);
  }, [activeMusicTrack?.id, instantLoadMusicTrack]);

  // Screen-Lock & Background Audio Resilience for YT Music
  useEffect(() => {
    if (!activeMusicTrack) return;

    const handleVisibility = () => {
      if (
        document.visibilityState === 'hidden' &&
        prefsRef.current.backgroundAudio &&
        musicPlayingRef.current
      ) {
        window.setTimeout(() => {
          try {
            if (musicPlayerRef.current?.getPlayerState() === 2) {
              musicPlayerRef.current.playVideo();
            }
          } catch {
            // Ignore
          }
        }, 260);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [activeMusicTrack?.id]);

  useEffect(() => {
    try {
      musicPlayerRef.current?.setVolume(prefs.volume);
      if (prefs.volume === 0) {
        musicPlayerRef.current?.mute();
      } else {
        musicPlayerRef.current?.unMute();
      }
    } catch {
      // Ignore
    }
  }, [prefs.volume]);

  const toggleMusicPlay = useCallback(() => {
    const p = musicPlayerRef.current;
    if (!p) return;
    try {
      if (musicPlaying) {
        p.pauseVideo();
        setMusicPlaying(false);
      } else {
        p.playVideo();
        setMusicPlaying(true);
      }
    } catch {
      // Ignore
    }
  }, [musicPlaying]);

  const handleToggleRadioPlay = useCallback(() => {
    if (activeYtLiveRadioStation) {
      toggleMusicPlay();
    } else {
      radioPlayer.togglePlay();
    }
  }, [activeYtLiveRadioStation, toggleMusicPlay, radioPlayer]);

  const handleStopAllOnlineAudio = useCallback(() => {
    stopMusicStream();
    radioPlayer.stop();
    setActiveVideo(null);
    setVideoMinimized(false);
    setIsVideoFullscreen(false);
  }, [stopMusicStream, radioPlayer]);

  useEffect(() => {
    if (activeMusicTrack) {
      syncOsMediaSession(
        {
          title: activeMusicTrack.title,
          artist: activeMusicTrack.channel,
          artwork: activeMusicTrack.thumbnail,
        },
        musicPlaying,
        {
          onPlay: () => {
            try {
              musicPlayerRef.current?.playVideo();
              setMusicPlaying(true);
            } catch {
              // Ignore
            }
          },
          onPause: () => {
            try {
              musicPlayerRef.current?.pauseVideo();
              setMusicPlaying(false);
            } catch {
              // Ignore
            }
          },
          onNext: handleNextMusicTrack,
          onPrev: handlePrevMusicTrack,
          onSeekBackward: (offset) => {
            try {
              const now = musicPlayerRef.current?.getCurrentTime() || 0;
              musicPlayerRef.current?.seekTo(Math.max(0, now - offset), true);
            } catch {
              // Ignore
            }
          },
          onSeekForward: (offset) => {
            try {
              const now = musicPlayerRef.current?.getCurrentTime() || 0;
              musicPlayerRef.current?.seekTo(now + offset, true);
            } catch {
              // Ignore
            }
          },
          onSeekTo: (sec) => {
            try {
              musicPlayerRef.current?.seekTo(sec, true);
            } catch {
              // Ignore
            }
          },
        }
      );
    } else if (!activeVideo) {
      syncOsMediaSession(null, false, {});
    }
  }, [activeMusicTrack, activeVideo, musicPlaying, handleNextMusicTrack, handlePrevMusicTrack]);

  const seekMusic = (sec: number) => {
    setMusicTime(sec);
    try {
      musicPlayerRef.current?.seekTo(sec, true);
    } catch {
      // Ignore
    }
  };

  const runLiveSearch = useCallback(
    async (rawQuery: string, mode: SearchTargetMode, liveOnly = false) => {
      const q = rawQuery.trim();
      if (!q) return;

      setSearchOpen(false);
      setRecentSearches((prev) =>
        [q, ...prev.filter((s) => s.toLowerCase() !== q.toLowerCase())].slice(0, 12)
      );

      if (mode === 'radio') {
        if (activeVideo && activeView === 'watch') setVideoMinimized(true);
        setActiveView('radio');
        setRadioSearchQuery(q);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      if (mode === 'video' && !extractYouTubeVideoId(q)) {
        setInterestProfile((prev) => recordInterestSignal(prev, { query: q, weight: 5 }));
      }

      const directId = extractYouTubeVideoId(q);
      if (directId) {
        setIsSearching(true);
        try {
          const res = await fetch(`/api/youtube/oembed?id=${encodeURIComponent(directId)}`);
          const meta = (await res.json()) as {
            title?: string;
            channel?: string;
            thumbnail?: string;
          };
          const item: VideoItem = {
            id: directId,
            title: meta.title || `Stream (${directId})`,
            channel: meta.channel || 'Creator',
            channelInitials: makeChannelInitials(meta.channel || 'YT'),
            channelAccent: makeChannelAccent(meta.channel || 'YT'),
            views: 'YouTube',
            publishedAt: 'Direct Link',
            duration: 'HD',
            category: mode === 'music' ? 'YT Music' : 'YouTube',
            thumbnail: meta.thumbnail || `https://i.ytimg.com/vi/${directId}/hqdefault.jpg`,
            fallbackThumbnail: `https://i.ytimg.com/vi/${directId}/hqdefault.jpg`,
            description: meta.title || '',
            kind: mode,
          };
          if (mode === 'music') {
            playMusicTrack(item, 0);
          } else {
            playVideo(item);
          }
        } finally {
          setIsSearching(false);
        }
        return;
      }

      setIsSearching(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });

      if (mode === 'music') {
        setActiveView('music');
        setMusicSearchQuery(q);
        setMusicSearchPage(0);
        setMusicSearchHasMore(true);
      } else {
        setVideoMinimized(true);
        setIsVideoFullscreen(false);
        setActiveView('home');
        setVideoSearchRawQuery(q);
        setVideoSearchLiveFlag(liveOnly);
        setVideoSearchPage(0);
        setVideoSearchHasMore(true);
        setVideoSearchQuery(liveOnly ? `${q} (LIVE)` : q);
      }

      try {
        const endpoint =
          mode === 'music'
            ? `/api/ytmusic/search?q=${encodeURIComponent(q)}&page=0`
            : `/api/youtube/search?q=${encodeURIComponent(q)}${liveOnly ? '&live=1' : ''}&page=0`;
        const res = await fetch(endpoint);
        const data = (await res.json()) as MediaFeedResponse;
        const mapped = Array.isArray(data.items) ? mapApiItems(data.items, mode) : [];
        if (mode === 'music') {
          setMusicSearchResults(mapped);
          setMusicSearchHasMore(data.hasMore !== false && mapped.length > 0);
        } else {
          setVideoSearchResults(mapped);
          setVideoSearchHasMore(data.hasMore !== false && mapped.length > 0);
        }
      } catch {
        if (mode === 'music') {
          setMusicSearchResults([]);
          setMusicSearchHasMore(false);
        } else {
          setVideoSearchResults([]);
          setVideoSearchHasMore(false);
        }
      } finally {
        setIsSearching(false);
      }
    },
    [playMusicTrack, playVideo, activeVideo, activeView]
  );

  // Sync top search bar input with active video search query
  useEffect(() => {
    setTopSearchValue(videoSearchRawQuery);
  }, [videoSearchRawQuery]);

  // Live autocomplete suggestions for the always-visible Home Top Search Bar
  useEffect(() => {
    const trimmed = topSearchValue.trim();
    if (activeView !== 'home' || !topSearchFocused || trimmed.length < 2) {
      setTopSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      fetch(`/api/youtube/suggest?q=${encodeURIComponent(trimmed)}`)
        .then((r) => r.json() as Promise<{ suggestions?: string[] }>)
        .then((data) => {
          if (!cancelled && Array.isArray(data.suggestions)) {
            setTopSuggestions(data.suggestions.slice(0, 6));
          }
        })
        .catch(() => {
          if (!cancelled) setTopSuggestions([]);
        });
    }, 170);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeView, topSearchFocused, topSearchValue]);

  const toggleTopVoiceSearch = useCallback(() => {
    if (topVoiceListening && topRecognitionRef.current) {
      try {
        topRecognitionRef.current.stop();
      } catch {
        // Ignore
      }
      setTopVoiceListening(false);
      return;
    }

    const controller = startVoiceRecognition({
      lang: 'hi-IN',
      onInterim: (spoken) => setTopSearchValue(spoken),
      onFinal: (spoken) => {
        setTopSearchValue(spoken);
        setTopSuggestions([]);
        setTopSearchFocused(false);
        void runLiveSearch(spoken, 'video', false);
      },
      onError: (msg) => {
        setTopVoiceListening(false);
        showAppToast(msg);
        topSearchInputRef.current?.focus();
      },
      onEnd: () => setTopVoiceListening(false),
    });

    if (controller) {
      topRecognitionRef.current = controller;
      setTopVoiceListening(true);
    }
  }, [topVoiceListening, runLiveSearch, showAppToast]);

  const handleOpenSearch = () => {
    setSearchTargetMode(
      activeView === 'radio' ? 'radio' : activeView === 'music' ? 'music' : 'video'
    );
    setSearchOpen(true);
  };

  const handleMinimizeVideo = useCallback(() => {
    if (!activeVideo) return;
    setVideoMinimized(true);
    setIsVideoFullscreen(false);
    setActiveView('home');
  }, [activeVideo]);

  const handleExpandVideo = useCallback(() => {
    if (!activeVideo) return;
    setVideoMinimized(false);
    setActiveView('watch');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeVideo]);

  const handleCloseVideoPlayer = useCallback(() => {
    setActiveVideo(null);
    setVideoMinimized(false);
    setIsVideoFullscreen(false);
    if (activeView === 'watch') setActiveView('home');
  }, [activeView]);

  const renderUserAvatarContent = (sizeClass: string) => {
    if (account?.photoURL) {
      return (
        <img
          src={account.photoURL}
          alt={account.name}
          referrerPolicy="no-referrer"
          className={`${sizeClass} rounded-full object-cover border border-white/85`}
        />
      );
    }
    return <span>{account ? account.name.slice(0, 1).toUpperCase() : 'U'}</span>;
  };

  const canLoadMoreHome = videoSearchRawQuery ? videoSearchHasMore : homeHasMore;

  return (
    <div className="min-h-screen min-h-[100dvh] flex flex-col text-[#0F172A]">
      {/* Hidden 1x1 Real YouTube Music Audio Engine */}
      <div
        ref={musicMountRef}
        className="fixed -left-[9999px] -top-[9999px] w-px h-px opacity-0 pointer-events-none"
        aria-hidden="true"
      />

      {/* Native Touch Pull-to-Refresh Crystal Indicator Pill */}
      {(pullDistance > 12 || pullRefreshing) && !isVideoFullscreen && (
        <div
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 pointer-events-none transition-transform duration-150"
          style={{
            transform: `translate(-50%, ${Math.min(54, Math.max(8, pullDistance * 0.65))}px)`,
          }}
        >
          <div className="px-4 py-2 rounded-full crystal-glass-strong text-xs font-extrabold text-amber-950 inline-flex items-center gap-2 shadow-lg">
            {pullRefreshing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700" />
                <span>Refreshing fresh feed...</span>
              </>
            ) : readyToRelease ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 text-amber-700" />
                <span>Release for fresh videos</span>
              </>
            ) : (
              <>
                <ArrowDown className="w-3.5 h-3.5 text-slate-700" />
                <span>Pull down to refresh</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* CLEAN HEADER — INTEGRATED P-LOGO + THEMES ORB BESIDE LOGO + DIRECT TOP SEARCH BAR ON HOME */}
      {!isVideoFullscreen && !(activeView === 'watch' && !videoMinimized) && (
        <header className="relative z-30 pt-safe pb-1 px-2.5 sm:px-5 flex flex-wrap items-center justify-between gap-2 sm:gap-3 w-full max-w-[1680px] mx-auto">
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (activeVideo && activeView === 'watch') setVideoMinimized(true);
                setActiveView('home');
                setSelectedCategory('For You');
                setVideoSearchResults(null);
                setVideoSearchQuery('');
                setVideoSearchRawQuery('');
                setTopSearchValue('');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="py-1 active:scale-[0.98] transition-transform shrink-0"
              aria-label="Premium Plus Home"
            >
              <BrandLogo />
            </button>

            {!isOnline && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-900">
                <WifiOff className="w-3.5 h-3.5" />
                <span>Offline</span>
              </span>
            )}
          </div>

          {activeView === 'home' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = topSearchValue.trim();
                if (!clean) {
                  setVideoSearchQuery('');
                  setVideoSearchRawQuery('');
                  setVideoSearchResults(null);
                  return;
                }
                setTopSuggestions([]);
                setTopSearchFocused(false);
                topSearchInputRef.current?.blur();
                void runLiveSearch(clean, 'video', false);
              }}
              className="relative order-3 w-full sm:order-2 sm:w-auto sm:flex-1 sm:max-w-xl flex items-center gap-1.5 h-10 sm:h-11 rounded-full crystal-sheer px-3 focus-within:border-white/95 shadow-[0_10px_24px_-12px_rgba(14,116,144,0.28)] transition-all"
            >
              <Search className="w-4 h-4 text-slate-700 shrink-0" />
              <input
                ref={topSearchInputRef}
                type="search"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                value={topSearchValue}
                onFocus={() => setTopSearchFocused(true)}
                onBlur={() => window.setTimeout(() => setTopSearchFocused(false), 180)}
                onChange={(e) => setTopSearchValue(e.target.value)}
                placeholder="Search YouTube videos, AI, news, education..."
                aria-label="Search YouTube videos"
                className="flex-1 min-w-0 bg-transparent text-[15px] sm:text-sm font-medium text-[#0F172A] placeholder:text-slate-600 focus:outline-none select-text touch-auto"
              />
              {(topSearchValue || videoSearchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setTopSearchValue('');
                    setTopSuggestions([]);
                    setVideoSearchQuery('');
                    setVideoSearchRawQuery('');
                    setVideoSearchResults(null);
                    topSearchInputRef.current?.focus();
                  }}
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full crystal-orb text-slate-700 flex items-center justify-center shrink-0"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              {speechSupported && (
                <button
                  type="button"
                  onClick={toggleTopVoiceSearch}
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shrink-0 transition-all ${
                    topVoiceListening
                      ? 'crystal-live-active text-rose-700 animate-pulse'
                      : 'crystal-orb text-slate-800'
                  }`}
                  aria-label={topVoiceListening ? 'Stop voice search' : 'Voice search'}
                  title={topVoiceListening ? 'Listening… Tap to stop' : 'Voice Search'}
                >
                  {topVoiceListening ? (
                    <MicOff className="w-3.5 h-3.5" />
                  ) : (
                    <Mic className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
              <button
                type="submit"
                disabled={isSearching || !topSearchValue.trim()}
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full crystal-orb-active text-amber-950 flex items-center justify-center shrink-0 disabled:opacity-45"
                aria-label="Search"
                title="Search"
              >
                {isSearching ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ArrowRight className="w-4 h-4" />
                )}
              </button>

              {topSearchFocused && topSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 rounded-2xl crystal-glass-strong overflow-hidden divide-y divide-white/30">
                  {topSuggestions.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setTopSearchValue(item);
                        setTopSuggestions([]);
                        setTopSearchFocused(false);
                        void runLiveSearch(item, 'video', false);
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#0F172A] hover:bg-white/30 flex items-center gap-2.5"
                    >
                      <Search className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                      <span className="truncate">{item}</span>
                    </button>
                  ))}
                </div>
              )}
            </form>
          )}
        </header>
      )}

      {/* Main Content Canvas — Adaptive Edge-to-Edge across Mobile, Tablet & Desktop */}
      <main className="flex-1 w-full max-w-[1680px] mx-auto px-2.5 sm:px-5 pt-1 pb-24">
        {/* HOME — 100% ROUND 3D CRYSTAL CATEGORY ORBS + UNLIMITED INFINITE SCROLL */}
        {activeView === 'home' && (
          <div className="space-y-3.5">
            {/* 360° ROUND 3D CRYSTAL-GLASS BALL CATEGORY ORBS WITH REAL GLOSSY LOGOS (ZERO CAPSULE PILLS!) */}
            <div className="flex items-start gap-3 sm:gap-3.5 overflow-x-auto no-scrollbar px-1 py-1.5">
              {videoSearchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setVideoSearchQuery('');
                    setVideoSearchRawQuery('');
                    setVideoSearchResults(null);
                  }}
                  className="group flex flex-col items-center gap-1.5 shrink-0 min-w-[54px] sm:min-w-[58px] focus:outline-none"
                  aria-label="Clear search"
                  title="All Videos"
                >
                  <span className="w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-full crystal-orb-active text-amber-950 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <X className="w-5 h-5 relative z-10" />
                  </span>
                  <span className="text-[11px] font-extrabold text-amber-900 dark:text-amber-200 leading-tight whitespace-nowrap">
                    All
                  </span>
                </button>
              )}

              {VIDEO_CATEGORIES.map((cat) => {
                const active = selectedCategory === cat && !videoSearchQuery;
                const isLiveCat = cat === 'Live';
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat);
                      setVideoSearchResults(null);
                      setVideoSearchQuery('');
                      setVideoSearchRawQuery('');
                    }}
                    className="group flex flex-col items-center gap-1.5 shrink-0 min-w-[54px] sm:min-w-[58px] focus:outline-none"
                    aria-label={cat}
                    title={cat}
                  >
                    <span
                      className={`w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-full flex items-center justify-center transition-all ${
                        active
                          ? isLiveCat
                            ? 'crystal-live-active scale-105'
                            : 'crystal-orb-active scale-105'
                          : 'crystal-orb group-hover:scale-105'
                      }`}
                    >
                      {renderHomeCategoryIcon(cat)}
                    </span>
                    <span
                      className={`text-[11px] leading-tight whitespace-nowrap tracking-[-0.01em] ${
                        active
                          ? isLiveCat
                            ? 'font-extrabold text-rose-700 dark:text-rose-200'
                            : 'font-extrabold text-amber-900 dark:text-amber-200'
                          : 'font-semibold text-[#0F172A]'
                      }`}
                    >
                      {shortHomeCategoryLabel(cat)}
                    </span>
                  </button>
                );
              })}
            </div>

            {loadingHome || isSearching ? (
              <div className="grid grid-cols-2 md:grid-cols-3 landscape:grid-cols-4 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 sm:gap-3.5 landscape:gap-3.5 lg:gap-4">
                {Array.from({ length: 12 }).map((_, i) => (
                  <div
                    key={i}
                    className="rounded-[1.1rem] sm:rounded-[1.35rem] p-1.5 sm:p-2 card-3d-hd animate-pulse"
                  >
                    <div className="aspect-video rounded-[0.8rem] sm:rounded-[1rem] bg-white/25" />
                    <div className="pt-2 pb-1 px-1 space-y-1.5">
                      <div className="h-3 bg-white/30 rounded w-11/12" />
                      <div className="h-2.5 bg-white/20 rounded w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : visibleVideos.length === 0 ? (
              <div className="crystal-sheer rounded-3xl py-16 px-6 text-center space-y-3">
                <div className="text-base font-bold text-[#0F172A]">No videos found</div>
                <p className="text-sm text-slate-700">
                  Reload your personalized feed or search any video or live channel.
                </p>
                <div className="flex flex-col items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setVideoSearchQuery('');
                      setVideoSearchRawQuery('');
                      setVideoSearchResults(null);
                      void handleRefreshHome();
                    }}
                    className="w-12 h-12 rounded-full crystal-orb-active text-amber-950 flex items-center justify-center"
                    aria-label="Reload fresh feed"
                  >
                    <RefreshCw className="w-5 h-5" />
                  </button>
                  <span className="text-xs font-extrabold text-amber-950">Reload Feed</span>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 md:grid-cols-3 landscape:grid-cols-4 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 sm:gap-3.5 landscape:gap-3.5 lg:gap-4">
                  {visibleVideos.map((video) => {
                    const prog = watchProgress[video.id];
                    const resumePct =
                      prog && prog.duration > 0 ? (prog.currentTime / prog.duration) * 100 : 0;
                    return (
                      <VideoCard
                        key={video.id}
                        video={video}
                        onSelect={playVideo}
                        onListenAudio={(v) => {
                          playMusicTrack(v, 0);
                          showAppToast('Playing as Background Audio');
                        }}
                        onToggleQueue={handleToggleQueue}
                        inQueue={savedQueueIds.has(video.id)}
                        onNotInterested={handleNotInterested}
                        onBlockChannel={handleBlockChannel}
                        resumePercent={resumePct}
                      />
                    );
                  })}
                </div>

                {/* Seamless Automatic Infinite Scroll Sentinel + 2-up/4-up 3D Card Shimmer (ZERO "Load More" button!) */}
                {canLoadMoreHome && (
                  <div ref={homeScrollSentinelRef} className="pt-3 sm:pt-4 min-h-[24px]" aria-hidden="true">
                    {loadingMoreHome && (
                      <div className="grid grid-cols-2 md:grid-cols-3 landscape:grid-cols-4 lg:grid-cols-4 2xl:grid-cols-5 gap-2.5 sm:gap-3.5 landscape:gap-3.5 lg:gap-4">
                        {Array.from({ length: 4 }).map((_, i) => (
                          <div
                            key={i}
                            className="rounded-[1.15rem] sm:rounded-[1.45rem] p-1.5 sm:p-2 card-3d-hd animate-pulse"
                          >
                            <div className="aspect-video rounded-[0.85rem] sm:rounded-[1.05rem] bg-white/25" />
                            <div className="pt-2 pb-1 px-0.5 flex gap-2">
                              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white/30 shrink-0" />
                              <div className="flex-1 space-y-1.5">
                                <div className="h-3 bg-white/30 rounded w-5/6" />
                                <div className="h-2.5 bg-white/20 rounded w-1/2" />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* YT MUSIC & EXPANDABLE OTT MUSIC HUBS */}
        {activeView === 'music' && (
          <YtMusicView
            tracks={visibleMusicTracks}
            isLoading={loadingMusic || isSearching}
            activeTrack={activeYtLiveRadioStation ? null : activeMusicTrack}
            isPlaying={activeYtLiveRadioStation ? false : musicPlaying}
            currentTime={musicTime}
            duration={musicDuration}
            volume={prefs.volume}
            repeatTrack={musicRepeat}
            shuffleMode={musicShuffle}
            selectedPlatform={selectedMusicPlatform}
            selectedMood={selectedMood}
            searchQuery={musicSearchQuery}
            activeTheme={activeTheme}
            onOpenThemeStudio={() => setThemeStudioOpen(true)}
            accessMode={musicAccessMode}
            isSignedIn={Boolean(account)}
            accountName={account?.name ?? null}
            onChangeAccessMode={(mode) => {
              setMusicAccessMode(mode);
              showAppToast(
                mode === 'guest'
                  ? 'Guest Mode active · Instant Play'
                  : account
                    ? `Sign-In Mode active · ${account.name}`
                    : 'Sign-In Mode · Login required to play'
              );
            }}
            onRequestGoogleSignIn={() => void handleSignInGoogle()}
            onSelectPlatform={(platform) => {
              setSelectedMusicPlatform(platform);
              setSelectedMood('All');
              setMusicSearchQuery('');
              setMusicSearchResults(null);
            }}
            onSelectMood={(mood) => {
              setSelectedMood(mood);
              setMusicSearchQuery('');
              setMusicSearchResults(null);
            }}
            onSearchSongs={(q) => runLiveSearch(q, 'music', false)}
            onSelectTrack={(track) => playMusicTrack(track, 0)}
            onWatchMusicVideo={playVideo}
            onAddToQueue={handleToggleQueue}
            onTogglePlay={toggleMusicPlay}
            onNextTrack={handleNextMusicTrack}
            onPrevTrack={handlePrevMusicTrack}
            onSeek={seekMusic}
            onChangeVolume={(volume) => setPrefs((p) => ({ ...p, volume }))}
            onToggleRepeat={() => setMusicRepeat((v) => !v)}
            onToggleShuffle={() => setMusicShuffle((v) => !v)}
            onClearSearch={() => {
              setMusicSearchQuery('');
              setMusicSearchResults(null);
            }}
            onRefreshMusic={() => void handleRefreshMusic()}
            isRefreshing={refreshingMusic}
            onLoadMoreMusic={() => void handleLoadMoreMusic()}
            loadingMore={loadingMoreMusic}
            hasMore={musicSearchQuery ? musicSearchHasMore : musicHasMore}
          />
        )}

        {/* LIVE INDIAN, PAKISTANI & YOUTUBE LIVE AUDIO-ONLY RADIO STUDIO */}
        {activeView === 'radio' && (
          <RadioHubView
            stations={orderedRadioStations}
            isLoading={loadingRadio}
            selectedCategory={radioCategory}
            searchQuery={radioSearchQuery}
            activeStation={effectiveRadioStation}
            isPlaying={effectiveRadioPlaying}
            isBuffering={effectiveRadioBuffering}
            statusMessage={
              activeYtLiveRadioStation
                ? `Live 24×7 · ${activeYtLiveRadioStation.viewsLabel || 'LIVE'}`
                : radioPlayer.statusMessage
            }
            eqPresetId={radioPlayer.eqPresetId}
            volume={prefs.volume}
            favoriteIds={favoriteRadioSet}
            favoriteOrderIds={favoriteRadioIds}
            activeTheme={activeTheme}
            onOpenThemeStudio={() => setThemeStudioOpen(true)}
            onSelectCategory={(cat) => {
              setRadioCategory(cat);
              setRadioSearchQuery('');
            }}
            onSearchRadio={(q) => setRadioSearchQuery(q)}
            onClearSearch={() => setRadioSearchQuery('')}
            onPlayStation={handlePlayRadioStation}
            onTogglePlay={handleToggleRadioPlay}
            onNextStation={handleNextRadioStation}
            onPrevStation={handlePrevRadioStation}
            onToggleFavorite={handleToggleFavoriteRadio}
            onPromoteFavoriteTop={handlePromoteFavoriteRadioTop}
            onMoveFavorite={handleMoveFavoriteRadio}
            onReorderFavorites={handleReorderFavoriteRadios}
            onSelectEqPreset={radioPlayer.selectEqPreset}
            onChangeVolume={(volume) => setPrefs((p) => ({ ...p, volume }))}
          />
        )}

        {/* OFFLINE LOCAL MUSIC PLAYER */}
        {activeView === 'offline' && (
          <OfflineMusicView
            activeTheme={activeTheme}
            onOpenThemeStudio={() => setThemeStudioOpen(true)}
            onStartOfflinePlayback={handleStopAllOnlineAudio}
            rescanTrigger={offlineRescanTrigger}
          />
        )}

        {/* PERSISTENT ZERO-FREEZE MX VIDEO PLAYER (NEVER UNMOUNTS ON PIP, FULLSCREEN, NEXT, OR TAB SWITCH!) */}
        {activeVideo && (
          <MxVideoPlayer
            video={activeVideo}
            relatedVideos={relatedVideos}
            nextVideo={nextUpVideo}
            prevVideo={prevSessionVideo}
            onPlayNext={handlePlayNextVideo}
            onPlayPrev={handlePlayPrevVideo}
            minimized={videoMinimized || activeView !== 'watch'}
            onExpand={handleExpandVideo}
            onClosePlayer={handleCloseVideoPlayer}
            resumeTimeSec={watchProgress[activeVideo.id]?.currentTime ?? 0}
            sponsorBlockEnabled={prefs.sponsorBlock}
            onChangeSponsorBlock={(sponsorBlock) => setPrefs((p) => ({ ...p, sponsorBlock }))}
            onProgressSave={handleSaveProgress}
            onFullscreenChange={setIsVideoFullscreen}
            onSelectVideo={playVideo}
            onListenAudio={(v, startSec = 0) => {
              playMusicTrack(v, startSec);
              showAppToast('Playing as Background Audio');
            }}
            onToggleQueue={handleToggleQueue}
            inQueue={savedQueueIds.has(activeVideo.id)}
            onNotInterested={handleNotInterested}
            onBlockChannel={handleBlockChannel}
            onBack={handleMinimizeVideo}
            onMinimize={handleMinimizeVideo}
            playbackSpeed={prefs.playbackSpeed}
            onChangePlaybackSpeed={(speed) => setPrefs((p) => ({ ...p, playbackSpeed: speed }))}
            brightness={prefs.brightness}
            onChangeBrightness={(brightness) => setPrefs((p) => ({ ...p, brightness }))}
            volume={prefs.volume}
            onChangeVolume={(volume) => setPrefs((p) => ({ ...p, volume }))}
            aspectMode={prefs.aspectMode}
            onChangeAspectMode={(aspectMode) => setPrefs((p) => ({ ...p, aspectMode }))}
            preferredQuality={prefs.preferredQuality}
            onChangePreferredQuality={(preferredQuality) =>
              setPrefs((p) => ({ ...p, preferredQuality }))
            }
            autoplayNext={prefs.autoplayNext}
            onChangeAutoplayNext={(autoplayNext) => setPrefs((p) => ({ ...p, autoplayNext }))}
            backgroundAudioEnabled={prefs.backgroundAudio}
            onLoadMoreRelated={() => void handleLoadMoreRelated()}
            loadingMoreRelated={loadingMoreRelated}
            onOpenThemeStudio={() => setThemeStudioOpen(true)}
            activeThemeName={activeTheme.name}
          />
        )}
      </main>

      {/* Subtle Floating Crystal Toast */}
      {appToast && !isVideoFullscreen && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[120] px-4 py-1.5 rounded-full crystal-hud text-xs font-bold text-white pointer-events-none">
          {appToast}
        </div>
      )}

      {/* Floating Compact Circular Music Bubble — Stationary */}
      {activeMusicTrack && !activeYtLiveRadioStation && activeView !== 'music' && !isVideoFullscreen && (
        <div
          className={`fixed right-4 z-40 flex items-center gap-2 transition-all duration-300 ${
            navVisible ? 'bottom-24' : 'bottom-5'
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveView('music')}
            className="w-12 h-12 rounded-full crystal-orb-active p-1 flex items-center justify-center shadow-md"
            title={`${activeMusicTrack.title} · Open Music`}
            aria-label="Open now playing music"
          >
            <img
              src={activeMusicTrack.thumbnail}
              alt={activeMusicTrack.title}
              referrerPolicy="no-referrer"
              className="w-full h-full rounded-full object-cover"
            />
          </button>
          <button
            type="button"
            onClick={toggleMusicPlay}
            className="w-10 h-10 rounded-full crystal-orb text-[#0F172A] flex items-center justify-center"
            aria-label={musicPlaying ? 'Pause music' : 'Play music'}
          >
            {musicPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>
          <button
            type="button"
            onClick={handleNextMusicTrack}
            className="w-10 h-10 rounded-full crystal-orb text-[#0F172A] flex items-center justify-center"
            aria-label="Next song"
          >
            <SkipForward className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={stopMusicStream}
            className="w-9 h-9 rounded-full crystal-orb text-slate-600 flex items-center justify-center"
            aria-label="Stop music"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Floating Compact Circular Live Radio Bubble — Stationary (plays FM, AIR & YouTube Live Audio in background!) */}
      {effectiveRadioStation &&
        (effectiveRadioPlaying || effectiveRadioBuffering) &&
        activeView !== 'radio' &&
        (!activeMusicTrack || Boolean(activeYtLiveRadioStation)) &&
        !isVideoFullscreen && (
          <div
            className={`fixed right-4 z-40 flex items-center gap-2 transition-all duration-300 ${
              navVisible ? 'bottom-24' : 'bottom-5'
            }`}
          >
            <button
              type="button"
              onClick={() => setActiveView('radio')}
              className="w-12 h-12 rounded-full crystal-orb-active text-amber-950 flex items-center justify-center shadow-md"
              title={`${effectiveRadioStation.name} · Open Live Radio`}
              aria-label="Open live radio"
            >
              <FmRadioReceiverIcon className="w-5 h-5 text-rose-600 animate-pulse" />
            </button>
            <button
              type="button"
              onClick={handleToggleRadioPlay}
              className="w-10 h-10 rounded-full crystal-orb text-[#0F172A] flex items-center justify-center"
              aria-label={effectiveRadioPlaying ? 'Pause radio' : 'Play radio'}
            >
              {effectiveRadioPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={handleNextRadioStation}
              className="w-10 h-10 rounded-full crystal-orb text-[#0F172A] flex items-center justify-center"
              aria-label="Next radio station"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeYtLiveRadioStation) {
                  stopMusicStream();
                } else {
                  radioPlayer.stop();
                }
              }}
              className="w-9 h-9 rounded-full crystal-orb text-slate-600 flex items-center justify-center"
              aria-label="Stop radio"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

      {/* 100% ROUND FLOATING CRYSTAL ORB DOCK — EXACT ORDER: YouTube (Home) · YT Music · Radio · Offline Music · Search · Refresh · You */}
      {!isVideoFullscreen && (
        <nav
          className={`fixed bottom-4 sm:bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center justify-center gap-1.5 sm:gap-3 pb-safe px-2 pointer-events-none transition-all duration-300 ${
            navVisible
              ? 'translate-y-0 opacity-100 scale-100'
              : 'translate-y-24 opacity-0 scale-95'
          }`}
          aria-label="Floating crystal navigation"
        >
          {/* 1. Home (YouTube) */}
          <button
            type="button"
            onClick={() => {
              if (activeVideo && activeView === 'watch') setVideoMinimized(true);
              if (activeView === 'home' && videoSearchQuery) {
                setVideoSearchQuery('');
                setVideoSearchRawQuery('');
                setVideoSearchResults(null);
              }
              if (selectedCategory === 'Live') setSelectedCategory('For You');
              setActiveView('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-label="Home"
            title="Home · YouTube"
            className={`${navVisible ? 'pointer-events-auto' : 'pointer-events-none'} w-10 h-10 sm:w-[48px] sm:h-[48px] rounded-full flex items-center justify-center ${
              activeView === 'home' || activeView === 'watch'
                ? 'crystal-orb-active text-amber-900'
                : 'crystal-orb text-[#0F172A]'
            }`}
          >
            <Home className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
          </button>

          {/* 2. YT Music (+ Expandable OTT Music Hubs) */}
          <button
            type="button"
            onClick={() => {
              if (activeVideo && activeView === 'watch') setVideoMinimized(true);
              setActiveView('music');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-label="YT Music"
            title="YT Music · OTT Music Hubs"
            className={`${navVisible ? 'pointer-events-auto' : 'pointer-events-none'} w-10 h-10 sm:w-[48px] sm:h-[48px] rounded-full flex items-center justify-center ${
              activeView === 'music'
                ? 'crystal-orb-active text-amber-900'
                : 'crystal-orb text-[#0F172A]'
            }`}
          >
            <Music className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
          </button>

          {/* 3. Live Radio FM (Hindi, AIR, Pakistani Music, Hindi Bhakti, Ghazal, News, YouTube Live) */}
          <button
            type="button"
            onClick={() => {
              if (activeVideo && activeView === 'watch') setVideoMinimized(true);
              setActiveView('radio');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-label="Radio FM"
            title="Live Radio FM · AIR · YouTube Live Audio"
            className={`${navVisible ? 'pointer-events-auto' : 'pointer-events-none'} w-10 h-10 sm:w-[48px] sm:h-[48px] rounded-full flex items-center justify-center ${
              activeView === 'radio'
                ? 'crystal-orb-active text-amber-900'
                : 'crystal-orb text-[#0F172A]'
            }`}
          >
            <FmRadioReceiverIcon
              className={`w-[18px] h-[18px] sm:w-5 sm:h-5 ${
                effectiveRadioPlaying ? 'text-rose-600' : ''
              }`}
            />
          </button>

          {/* 4. Offline Media Player */}
          <button
            type="button"
            onClick={() => {
              if (activeVideo && activeView === 'watch') setVideoMinimized(true);
              setActiveView('offline');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-label="Offline Player"
            title="Offline Music Player"
            className={`${navVisible ? 'pointer-events-auto' : 'pointer-events-none'} w-10 h-10 sm:w-[48px] sm:h-[48px] rounded-full flex items-center justify-center ${
              activeView === 'offline'
                ? 'crystal-orb-active text-amber-900'
                : 'crystal-orb text-[#0F172A]'
            }`}
          >
            <OfflinePlayerIcon className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
          </button>

          {/* 5. Search */}
          <button
            type="button"
            onClick={handleOpenSearch}
            aria-label="Search"
            title="Search YouTube, Music & Radio"
            className={`${navVisible ? 'pointer-events-auto' : 'pointer-events-none'} w-10 h-10 sm:w-[48px] sm:h-[48px] rounded-full flex items-center justify-center ${
              searchOpen ? 'crystal-orb-active text-amber-900' : 'crystal-orb text-[#0F172A]'
            }`}
          >
            <Search className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
          </button>

          {/* 6. Refresh (Always Gently Rotating; Fast Spin While Refreshing) */}
          <button
            type="button"
            onClick={() => {
              if (activeView === 'music') {
                void handleRefreshMusic();
              } else if (activeView === 'radio') {
                void fetchRadioStations(radioCategory, radioSearchQuery, { refresh: true });
                showAppToast('Radio channels refreshed');
              } else if (activeView === 'offline') {
                setOfflineRescanTrigger((n) => n + 1);
              } else {
                if (activeVideo && activeView === 'watch') setVideoMinimized(true);
                setActiveView('home');
                void handleRefreshHome();
              }
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-label="Refresh feed"
            title="Refresh fresh content"
            className={`${navVisible ? 'pointer-events-auto' : 'pointer-events-none'} w-10 h-10 sm:w-[48px] sm:h-[48px] rounded-full flex items-center justify-center ${
              (activeView === 'music' ? refreshingMusic || loadingMusic : activeView === 'radio' ? loadingRadio : refreshingHome || loadingHome)
                ? 'crystal-orb-active text-amber-900'
                : 'crystal-orb text-[#0F172A]'
            }`}
          >
            <RefreshCw
              className={`w-[18px] h-[18px] sm:w-5 sm:h-5 ${
                (activeView === 'music' ? refreshingMusic || loadingMusic : activeView === 'radio' ? loadingRadio : refreshingHome || loadingHome)
                  ? 'refresh-spin-fast'
                  : 'refresh-spin-idle'
              }`}
            />
          </button>

          {/* 7. You & Settings (U / Google Avatar) */}
          <button
            type="button"
            onClick={() => openHub('account')}
            aria-label="You and Settings"
            title="Google Account, Queue & Settings"
            className={`${navVisible ? 'pointer-events-auto' : 'pointer-events-none'} w-10 h-10 sm:w-[48px] sm:h-[48px] rounded-full flex items-center justify-center font-display font-extrabold text-sm sm:text-base overflow-hidden ${
              youDrawerOpen ? 'crystal-orb-active text-amber-900' : 'crystal-orb text-[#0F172A]'
            }`}
          >
            {renderUserAvatarContent('w-7 h-7 sm:w-8 sm:h-8')}
          </button>
        </nav>
      )}

      {/* 120+ Global App Theme Studio Modal */}
      <ThemeStudioModal
        open={themeStudioOpen}
        activeTheme={activeTheme}
        autoCycle={themeAutoCycle}
        onSelectTheme={(id) => {
          setSelectedThemeId(id);
          const picked = getGlobalThemeById(id);
          showAppToast(`Theme: ${picked.name}`);
        }}
        onToggleAutoCycle={() => setThemeAutoCycle((v) => !v)}
        onRandomTheme={() => {
          const random =
            GLOBAL_APP_THEMES[Math.floor(Math.random() * GLOBAL_APP_THEMES.length)] ||
            GLOBAL_APP_THEMES[0];
          setSelectedThemeId(random.id);
          showAppToast(`Theme: ${random.name}`);
        }}
        onClose={() => setThemeStudioOpen(false)}
      />

      {/* Bottom Translucent Search Sheet with Hindi+English Voice Search & Live Only Toggle */}
      <BottomSearchSheet
        open={searchOpen}
        query={searchInput}
        targetMode={searchTargetMode}
        liveFilter={searchLiveOnly}
        recentSearches={recentSearches}
        isSearching={isSearching}
        onChangeQuery={setSearchInput}
        onChangeTargetMode={setSearchTargetMode}
        onToggleLiveFilter={() => setSearchLiveOnly((v) => !v)}
        onSubmit={runLiveSearch}
        onClearHistory={() => setRecentSearches([])}
        onClose={() => setSearchOpen(false)}
      />

      {/* Clean Transparent Glass U Control Hub with Multi-Account Switcher, Themes, Queue, Algorithm & History */}
      <YouSettingsDrawer
        open={youDrawerOpen}
        initialTab={youDrawerTab}
        onClose={() => setYouDrawerOpen(false)}
        account={account}
        savedAccounts={savedAccounts}
        authLoading={authLoading}
        authError={authError}
        cloudSyncing={cloudSyncing}
        onSignInGoogle={() => void handleSignInGoogle()}
        onAddGoogleAccount={handleAddGoogleAccount}
        onSwitchGoogleAccount={handleSwitchGoogleAccount}
        onRemoveSavedAccount={handleRemoveSavedAccount}
        onSignOutGoogle={() => void handleSignOutGoogle()}
        activeTheme={activeTheme}
        totalThemesCount={GLOBAL_APP_THEMES.length}
        onOpenThemeStudio={() => setThemeStudioOpen(true)}
        prefs={prefs}
        onChangePrefs={setPrefs}
        onResetPrefs={() => setPrefs(DEFAULT_PREFS)}
        watchHistory={watchHistory}
        watchProgress={watchProgress}
        onSelectHistoryVideo={playVideo}
        onClearHistory={() => {
          setWatchHistory([]);
          setWatchProgress({});
          const uid = cloudReadyUidRef.current;
          if (uid) {
            clearHistoryInCloud(uid).catch((err) => console.error('Clear history sync failed:', err));
          }
        }}
        interestProfile={interestProfile}
        onTogglePinnedTopic={handleTogglePinnedTopic}
        onAddCustomTopic={handleAddCustomTopic}
        onUnblockChannel={(ch) =>
          setInterestProfile((prev) => ({
            ...prev,
            blockedChannels: prev.blockedChannels.filter((c) => c !== ch),
          }))
        }
        onResetAlgorithm={() => setInterestProfile(DEFAULT_INTEREST_PROFILE)}
        savedQueue={savedQueue}
        onPlayQueueItem={handlePlayQueueItem}
        onRemoveQueueItem={(id) => {
          setSavedQueue((prev) => prev.filter((item) => item.id !== id));
          const uid = cloudReadyUidRef.current;
          if (uid) {
            removeQueueItemFromCloud(uid, id).catch((err) =>
              console.error('Remove queue sync failed:', err)
            );
          }
        }}
        onClearQueue={() => {
          setSavedQueue([]);
          const uid = cloudReadyUidRef.current;
          if (uid) {
            clearQueueInCloud(uid).catch((err) => console.error('Clear queue sync failed:', err));
          }
        }}
        musicAccessMode={musicAccessMode}
        onChangeMusicAccessMode={(mode) => {
          setMusicAccessMode(mode);
          showAppToast(
            mode === 'guest'
              ? 'Guest Mode active · Instant Play'
              : account
                ? `Sign-In Mode active · ${account.name}`
                : 'Sign-In Mode · Login required to play'
          );
        }}
      />
    </div>
  );
}
