import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  ArrowDown,
  ArrowRight,
  Bell,
  FileUp,
  Home,
  Loader2,
  Mic,
  MicOff,
  Moon,
  Music,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  SkipForward,
  WifiOff,
  X,
} from 'lucide-react';
import { FmRadioReceiverIcon } from './components/AppIcons';
import { BottomSearchSheet, type SearchTargetMode } from './components/BottomSearchSheet';
import { BrandLogo } from './components/BrandLogo';
import { CategoryLogo } from './components/CategoryLogos';
import { MxVideoPlayer } from './components/MxVideoPlayer';
import { RadioHubView } from './components/RadioHubView';
import { SubscriptionsModal } from './components/SubscriptionsModal';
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
  hasFirestoreDatabase,
  signInWithGoogleAccount,
  signOutGoogleAccount,
} from './lib/firebase';
import { prewarmThumbnails } from './lib/thumbnailCache';
import {
  isChannelSubscribed,
  loadSubscribedChannels,
  removeSubscribedChannel,
  saveSubscribedChannels,
  upsertSubscribedChannel,
  type SubscribedChannel,
} from './lib/subscriptionsStore';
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
  appendUniqueStable,
  consumeBufferedItems,
  filterStableVideos,
  shouldTriggerScrollAppend,
} from './lib/feedBuffer';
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

type ActiveView = 'home' | 'music' | 'radio' | 'watch';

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
  channelId?: string;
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
    channelId: item.channelId,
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
  // ReVanced Extended (RVX) 1-Tap True AMOLED #000000 Pitch Black Mode
  const [oledBlack, setOledBlack] = useState<boolean>(() =>
    readJson<boolean>('pp_oled_pitch_black_v1', false)
  );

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
      localStorage.setItem('pp_oled_pitch_black_v1', JSON.stringify(oledBlack));
    } catch {
      // Ignore storage quota
    }
  }, [selectedThemeId, themeAutoCycle, musicAccessMode, oledBlack]);

  // Apply chosen 132+ Transparent Global Theme OR RVX True OLED Pitch Black (#000000)
  useEffect(() => {
    const root = document.documentElement;
    if (oledBlack) {
      root.style.setProperty('--app-bg-color', '#000000');
      root.style.setProperty('--app-bg-image', 'none');
      root.style.setProperty('--app-glass-bg', 'rgba(12, 12, 14, 0.92)');
      root.style.setProperty('--app-glass-border', 'rgba(255, 255, 255, 0.16)');
      root.style.setProperty('--app-glass-active-bg', 'rgba(24, 24, 28, 0.96)');
      root.style.setProperty('--app-glass-active-border', 'rgba(56, 189, 248, 0.85)');
      root.style.setProperty('--app-glass-active-glow', '0 8px 22px -6px rgba(56, 189, 248, 0.45)');
      root.classList.add('app-theme-dark', 'app-oled-black');
    } else {
      root.style.setProperty('--app-bg-color', activeTheme.pageBgColor);
      root.style.setProperty('--app-bg-image', activeTheme.pageBg);
      root.style.setProperty('--app-glass-bg', activeTheme.glassBg);
      root.style.setProperty('--app-glass-border', activeTheme.glassBorder);
      root.style.setProperty('--app-glass-active-bg', activeTheme.glassActiveBg);
      root.style.setProperty('--app-glass-active-border', activeTheme.glassActiveBorder);
      root.style.setProperty('--app-glass-active-glow', activeTheme.glassActiveGlow);
      root.classList.toggle('app-theme-dark', activeTheme.isDark);
      root.classList.remove('app-oled-black');
    }
  }, [activeTheme, oledBlack]);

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
  const [musicPlaybackRate, setMusicPlaybackRate] = useState(1);

  const handleChangeMusicPlaybackRate = useCallback((rate: number) => {
    setMusicPlaybackRate(rate);
    try {
      musicPlayerRef.current?.setPlaybackRate?.(rate);
    } catch {
      // Ignore if player not initialized yet
    }
  }, []);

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

  // Always-stable bottom dock visibility (zero scroll-frame setState storms)
  const showBottomNav = !isVideoFullscreen && !(activeView === 'watch' && !videoMinimized);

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

  // Per-Gmail (and Guest) YouTube Subscribed Channels (Works for ANY Gmail with ZERO 403!)
  const activeSubsAccountKey = account?.email || account?.uid || 'guest';
  const [subscribedChannels, setSubscribedChannels] = useState<SubscribedChannel[]>(() =>
    loadSubscribedChannels('guest')
  );
  const subscribedChannelsRef = useRef<SubscribedChannel[]>(subscribedChannels);
  subscribedChannelsRef.current = subscribedChannels;
  const [selectedSubChannelId, setSelectedSubChannelId] = useState<string>('all');
  const selectedSubChannelIdRef = useRef<string>('all');
  selectedSubChannelIdRef.current = selectedSubChannelId;
  const [subsModalOpen, setSubsModalOpen] = useState(false);
  const [subsModalTab, setSubsModalTab] = useState<'search' | 'import' | 'manage'>('search');

  useEffect(() => {
    const loaded = loadSubscribedChannels(activeSubsAccountKey);
    setSubscribedChannels(loaded);
    setSelectedSubChannelId('all');
  }, [activeSubsAccountKey]);

  const persistSubscriptions = useCallback(
    (next: SubscribedChannel[]) => {
      subscribedChannelsRef.current = next;
      setSubscribedChannels(next);
      saveSubscribedChannels(next, activeSubsAccountKey);
    },
    [activeSubsAccountKey]
  );

  const handleSubscribeChannel = useCallback(
    (channel: Omit<SubscribedChannel, 'addedAt'>) => {
      const next = upsertSubscribedChannel(subscribedChannelsRef.current, channel);
      persistSubscriptions(next);
      showAppToast(`Subscribed to ${channel.title}`);
    },
    [persistSubscriptions, showAppToast]
  );

  const handleUnsubscribeChannel = useCallback(
    (channelIdOrTitle: string) => {
      const next = removeSubscribedChannel(subscribedChannelsRef.current, channelIdOrTitle);
      persistSubscriptions(next);
      if (selectedSubChannelIdRef.current === channelIdOrTitle) {
        setSelectedSubChannelId('all');
      }
      showAppToast('Removed channel from Subscriptions');
    },
    [persistSubscriptions, showAppToast]
  );

  const handleImportChannels = useCallback(
    (incoming: SubscribedChannel[]) => {
      let next = subscribedChannelsRef.current;
      for (const ch of incoming) {
        next = upsertSubscribedChannel(next, ch);
      }
      persistSubscriptions(next);
      showAppToast(`Imported ${incoming.length} subscribed channel${incoming.length === 1 ? '' : 's'}`);
    },
    [persistSubscriptions, showAppToast]
  );

  const handleToggleSubscribeFromVideo = useCallback(
    (video: VideoItem) => {
      if (isChannelSubscribed(subscribedChannelsRef.current, video.channelId, video.channel)) {
        handleUnsubscribeChannel(video.channelId || video.channel);
      } else {
        handleSubscribeChannel({
          channelId: video.channelId || `name:${video.channel.toLowerCase()}`,
          title: video.channel,
          avatarUrl: video.channelAvatar,
        });
      }
    },
    [handleSubscribeChannel, handleUnsubscribeChannel]
  );

  const subscriptionsFeedKey = useMemo(
    () =>
      `${selectedSubChannelId}::${subscribedChannels
        .map((c) => c.channelId)
        .slice(0, 24)
        .join(',')}`,
    [selectedSubChannelId, subscribedChannels]
  );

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
      if (!hasFirestoreDatabase) {
        cloudReadyUidRef.current = null;
        setCloudSyncing(false);
        return;
      }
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
        const user = await signInWithGoogleAccount({
          loginHint,
          forceSelectAccount: !loginHint,
        });
        showAppToast(`Signed in · ${user.displayName || user.email || 'Google Account'}`);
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

  // Zero-blank fast-scroll prefetch buffer & stable feed identity refs
  const homePageRef = useRef(homePage);
  homePageRef.current = homePage;
  const homeSeedRef = useRef(homeSeed);
  homeSeedRef.current = homeSeed;
  const homeFeedKeyRef = useRef('');
  const lastFetchedCategoryRef = useRef<string | null>(null);
  const prefetchedHomeRef = useRef<{ key: string; page: number; items: VideoItem[] } | null>(null);
  const prefetchInFlightRef = useRef<string | null>(null);

  const buildHomeFeedUrl = useCallback(
    (category: string, queriesKey: string, page: number, seed: number, refresh = false) => {
      const qs = new URLSearchParams();
      qs.set('page', String(page));
      qs.set('seed', String(seed));
      if (refresh) qs.set('refresh', '1');
      if (category === 'Subscriptions') {
        const allSubs = subscribedChannelsRef.current;
        const activeFilter = selectedSubChannelIdRef.current;
        const targets =
          activeFilter !== 'all'
            ? allSubs.filter((c) => c.channelId === activeFilter)
            : allSubs;
        const ucIds = targets
          .map((c) => c.channelId)
          .filter((id) => /^UC[A-Za-z0-9_-]{18,}$/.test(id))
          .slice(0, 24);
        const fallbackNames = targets
          .filter((c) => !/^UC[A-Za-z0-9_-]{18,}$/.test(c.channelId))
          .map((c) => c.handle || c.title)
          .slice(0, 8);
        if (ucIds.length > 0) qs.set('ids', ucIds.join(','));
        if (fallbackNames.length > 0) qs.set('names', fallbackNames.join('|'));
        return `/api/youtube/subscriptions/feed?${qs.toString()}`;
      }
      if (category === 'For You') {
        const subNames = subscribedChannelsRef.current
          .slice(0, 3)
          .map((c) => `${c.title} latest`)
          .join('|');
        const combined = [subNames, queriesKey].filter(Boolean).join('|');
        if (combined) qs.set('queries', combined);
        return `/api/youtube/recommended?${qs.toString()}`;
      }
      qs.set('category', category);
      return `/api/youtube/feed?${qs.toString()}`;
    },
    []
  );

  const prefetchNextHomePage = useCallback(
    async (category: string, queriesKey: string, nextPage: number, seed: number) => {
      const feedKey = `${category}::${seed}`;
      const reqKey = `${feedKey}::p${nextPage}`;
      if (prefetchInFlightRef.current === reqKey) return;
      if (
        prefetchedHomeRef.current &&
        prefetchedHomeRef.current.key === feedKey &&
        prefetchedHomeRef.current.page === nextPage
      ) {
        return;
      }

      prefetchInFlightRef.current = reqKey;
      try {
        const url = buildHomeFeedUrl(category, queriesKey, nextPage, seed, false);
        const res = await fetch(url);
        if (!res.ok) return;
        const data = (await res.json()) as MediaFeedResponse;
        const mapped = Array.isArray(data.items) ? mapApiItems(data.items, 'video') : [];
        if (mapped.length > 0 && homeFeedKeyRef.current === feedKey) {
          prefetchedHomeRef.current = { key: feedKey, page: nextPage, items: mapped };
          // Pre-decode thumbnails into persistent LRU cache BEFORE the user scrolls to them!
          prewarmThumbnails(mapped, 20);
        }
      } catch {
        // Silent prefetch failure — live scroll fetch will retry automatically
      } finally {
        if (prefetchInFlightRef.current === reqKey) {
          prefetchInFlightRef.current = null;
        }
      }
    },
    [buildHomeFeedUrl]
  );

  // Fetch Real Live YouTube Feed (Real Google YouTube OAuth on "For You" + Unlimited Guest Categories!)
  const fetchHomeFeed = useCallback(
    async (
      category: string,
      queriesKey: string,
      opts?: {
        page?: number;
        seed?: number;
        refresh?: boolean;
        append?: boolean;
        hop?: number;
        forceSkeleton?: boolean;
      }
    ) => {
      const page = opts?.page ?? 0;
      const seed = opts?.seed ?? 0;
      const refresh = Boolean(opts?.refresh);
      const append = Boolean(opts?.append);
      const hop = opts?.hop ?? 0;
      const feedKey = `${category}::${seed}`;

      if (append) {
        if (hop === 0) {
          if (loadingMoreHomeRef.current) return;
          loadingMoreHomeRef.current = true;
          setLoadingMoreHome(true);
        }
      } else {
        homeFeedKeyRef.current = feedKey;
        prefetchedHomeRef.current = null;
        if (refresh) {
          setRefreshingHome(true);
        } else if (opts?.forceSkeleton || homeVideosRef.current.length === 0) {
          setLoadingHome(true);
        } else {
          setRefreshingHome(true);
        }
      }

      try {
        const url = buildHomeFeedUrl(category, queriesKey, page, seed, refresh);
        const res = await fetch(url);
        const data = (await res.json()) as MediaFeedResponse;
        const mapped = Array.isArray(data.items) ? mapApiItems(data.items, 'video') : [];

        if (append) {
          const prevList = homeVideosRef.current;
          const nextList = appendUniqueStable(prevList, mapped);
          const addedCount = nextList.length - prevList.length;
          homeVideosRef.current = nextList;
          setHomeVideos(nextList);
          homePageRef.current = page;
          setHomePage(page);
          prewarmThumbnails(mapped, 20);

          if (addedCount < 4 && hop < 1) {
            await fetchHomeFeed(category, queriesKey, {
              page: page + 1,
              seed,
              append: true,
              hop: hop + 1,
            });
            return;
          }
        } else {
          const initialSorted =
            category === 'Subscriptions' ? mapped : sortVideosByRecency(mapped);
          homeVideosRef.current = initialSorted;
          setHomeVideos(initialSorted);
          homePageRef.current = page;
          setHomePage(page);
          prewarmThumbnails(initialSorted, 24);
        }
        const canContinue = data.hasMore !== false;
        setHomeHasMore(canContinue);

        if (hop === 0 && canContinue) {
          void prefetchNextHomePage(category, queriesKey, homePageRef.current + 1, seed);
        }
      } catch {
        if (!append && homeVideosRef.current.length === 0) {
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
    [buildHomeFeedUrl, prefetchNextHomePage]
  );

  // Refetch page 0 on category switch or when Subscriptions channels / filter change
  const lastSubsFeedKeyRef = useRef<string>('');
  useEffect(() => {
    const categoryChanged = lastFetchedCategoryRef.current !== selectedCategory;
    const subsChanged =
      selectedCategory === 'Subscriptions' && lastSubsFeedKeyRef.current !== subscriptionsFeedKey;

    if (!categoryChanged && !subsChanged && homeVideosRef.current.length > 0) {
      prefetchedHomeRef.current = null;
      if (selectedCategory !== 'Subscriptions') {
        void prefetchNextHomePage(
          selectedCategory,
          affinityQueryKey,
          homePageRef.current + 1,
          homeSeedRef.current
        );
      }
      return;
    }

    lastFetchedCategoryRef.current = selectedCategory;
    lastSubsFeedKeyRef.current = subscriptionsFeedKey;
    setHomeSeed(0);
    homeSeedRef.current = 0;
    setHomePage(0);
    homePageRef.current = 0;

    if (selectedCategory === 'Subscriptions' && subscribedChannels.length === 0) {
      homeVideosRef.current = [];
      setHomeVideos([]);
      setHomeHasMore(false);
      setLoadingHome(false);
      return;
    }

    setHomeHasMore(selectedCategory !== 'Subscriptions');
    void fetchHomeFeed(selectedCategory, affinityQueryKey, {
      page: 0,
      seed: 0,
      forceSkeleton: true,
    });
  }, [
    selectedCategory,
    subscriptionsFeedKey,
    subscribedChannels.length,
    affinityQueryKey,
    fetchHomeFeed,
    prefetchNextHomePage,
  ]);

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
        prewarmThumbnails(mapped, 20);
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
        setVideoSearchResults((prev) => appendUniqueStable(prev ?? [], mapped));
        setVideoSearchPage(nextPage);
        setVideoSearchHasMore(true);
      } finally {
        loadingMoreHomeRef.current = false;
        setLoadingMoreHome(false);
      }
      return;
    }

    // 0ms Synchronous Prefetch Buffer Flush — eliminates blank gaps during rapid fling scrolling!
    const currentFeedKey = `${selectedCategory}::${homeSeed}`;
    const buffered = prefetchedHomeRef.current;
    if (buffered && buffered.key === currentFeedKey && buffered.items.length > 0) {
      prefetchedHomeRef.current = null;
      const { merged, addedCount } = consumeBufferedItems(homeVideosRef.current, buffered.items);
      homeVideosRef.current = merged;
      setHomeVideos(merged);
      homePageRef.current = buffered.page;
      setHomePage(buffered.page);
      void prefetchNextHomePage(selectedCategory, affinityQueryKey, buffered.page + 1, homeSeed);
      if (addedCount >= 4) {
        return;
      }
    }

    await fetchHomeFeed(selectedCategory, affinityQueryKey, {
      page: homePageRef.current + 1,
      seed: homeSeed,
      append: true,
    });

    // If user kept flinging fast while fetch was in flight, immediately check if another page is needed
    window.requestAnimationFrame(() => {
      if (loadingMoreHomeRef.current) return;
      const scrollTop = Math.max(
        window.scrollY,
        document.documentElement.scrollTop,
        document.body.scrollTop
      );
      if (
        shouldTriggerScrollAppend({
          scrollTop,
          viewportHeight: window.innerHeight,
          scrollHeight: document.documentElement.scrollHeight,
          thresholdPx: 2200,
        })
      ) {
        void handleLoadMoreHomeRef.current();
      }
    });
  }, [
    loadingMoreHome,
    videoSearchRawQuery,
    videoSearchPage,
    videoSearchLiveFlag,
    fetchHomeFeed,
    prefetchNextHomePage,
    selectedCategory,
    affinityQueryKey,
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

  // Hardened Dual-Engine Unlimited Infinite Scroll (2400px lookahead + 0ms Prefetch Buffer!)
  useEffect(() => {
    if (activeView !== 'home') return;
    const el = homeScrollSentinelRef.current;
    const hasMore = videoSearchRawQuery ? videoSearchHasMore : homeHasMore;
    if (!hasMore || loadingHome || isSearching) return;

    const triggerIfNearBottom = () => {
      if (loadingMoreHomeRef.current) return;
      const scrollTop = Math.max(
        window.scrollY,
        document.documentElement.scrollTop,
        document.body.scrollTop
      );
      if (
        shouldTriggerScrollAppend({
          scrollTop,
          viewportHeight: window.innerHeight,
          scrollHeight: document.documentElement.scrollHeight,
          thresholdPx: 2400,
        })
      ) {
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
          { rootMargin: '2200px' }
        )
      : null;

    if (el && observer) observer.observe(el);
    window.addEventListener('scroll', triggerIfNearBottom, { passive: true });
    window.addEventListener('wheel', triggerIfNearBottom, { passive: true });
    window.addEventListener('touchmove', triggerIfNearBottom, { passive: true });
    const immediateCheck = window.setTimeout(triggerIfNearBottom, 180);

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
    loadingHome,
    isSearching,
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
    // Direct user Search preserves YouTube's natural search relevance order
    if (videoSearchResults !== null) {
      return filterStableVideos(
        videoSearchResults,
        interestProfile.hiddenVideoIds,
        interestProfile.blockedChannels
      );
    }

    // Home & Category Browse feeds preserve append-only stable order (page 0 sorted once on arrival)
    // so rapid scrolling NEVER reshuffles cards or causes blank DOM flashes.
    return filterStableVideos(
      homeVideos,
      interestProfile.hiddenVideoIds,
      interestProfile.blockedChannels
    );
  }, [videoSearchResults, homeVideos, interestProfile.hiddenVideoIds, interestProfile.blockedChannels]);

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

  const handleListenAudio = useCallback(
    (video: VideoItem) => {
      playMusicTrack(video, 0);
      showAppToast('Playing as Background Audio');
    },
    [playMusicTrack, showAppToast]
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

          {/* Clean Native YouTube Header Controls (No "Native Android" Clutter!) */}
          <div className="order-2 sm:order-3 flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setOledBlack((prev) => {
                  const next = !prev;
                  showAppToast(next ? 'OLED Pitch Black Mode ON' : 'Light Theme Restored');
                  return next;
                });
              }}
              className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors ${
                oledBlack
                  ? 'bg-zinc-900 border-zinc-700 text-sky-400'
                  : 'bg-white/85 dark:bg-zinc-900 border-slate-200 dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100'
              }`}
              title={oledBlack ? 'Disable OLED Pitch Black Mode' : 'Enable OLED Pitch Black Mode'}
              aria-label="Toggle OLED Pitch Black Mode"
            >
              <Moon className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => openHub('account')}
              className="h-9 px-2.5 sm:px-3 rounded-full border border-slate-200 dark:border-zinc-700 bg-white/90 dark:bg-zinc-900 text-xs font-semibold text-[#0F172A] dark:text-zinc-100 inline-flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
              aria-label={account ? `Google Account: ${account.name}` : 'Sign in with Google'}
              title={account ? account.email || account.name : 'Sign in with Google'}
            >
              <span className="w-6 h-6 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center overflow-hidden shrink-0">
                {renderUserAvatarContent('w-6 h-6')}
              </span>
              <span className="hidden sm:inline max-w-[110px] truncate">
                {account ? account.name.split(' ')[0] : 'Sign in'}
              </span>
            </button>
          </div>
        </header>
      )}

      {/* Main Content Canvas — True Native YouTube Edge-to-Edge on Mobile, Crisp Grid on Desktop */}
      <main className="flex-1 w-full max-w-[1680px] mx-auto px-0 sm:px-5 pt-1 pb-24">
        {/* HOME — AUTHENTIC NATIVE YOUTUBE CATEGORY CHIPS + ZERO-BLANK INFINITE FEED */}
        {activeView === 'home' && (
          <div className="space-y-2.5 sm:space-y-4">
            {/* Crisp Native YouTube Category Chip Strip */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar px-3 sm:px-0 py-1.5">
              {videoSearchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setVideoSearchQuery('');
                    setVideoSearchRawQuery('');
                    setVideoSearchResults(null);
                  }}
                  className="shrink-0 h-8 px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>All</span>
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
                    className={`shrink-0 h-8 px-3 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      active
                        ? isLiveCat
                          ? 'bg-red-600 text-white'
                          : 'bg-[#0F172A] text-white dark:bg-white dark:text-[#0F172A]'
                        : 'bg-slate-200/80 hover:bg-slate-300/80 text-[#0F172A] dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-100'
                    }`}
                    aria-label={cat}
                    title={cat}
                  >
                    <CategoryLogo category={cat} className="w-4 h-4 shrink-0" />
                    <span>{shortHomeCategoryLabel(cat)}</span>
                  </button>
                );
              })}
            </div>

            {/* Native YouTube Subscribed Channels Bar on Subscriptions & For You */}
            {!videoSearchQuery &&
              (selectedCategory === 'Subscriptions' ||
                (selectedCategory === 'For You' && subscribedChannels.length > 0)) && (
                <div className="px-3 sm:px-0">
                  <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-1">
                    {selectedCategory === 'Subscriptions' && subscribedChannels.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedSubChannelId('all')}
                        className={`shrink-0 h-9 px-3.5 rounded-full text-xs font-semibold transition-colors ${
                          selectedSubChannelId === 'all'
                            ? 'bg-red-600 text-white'
                            : 'bg-slate-200/80 dark:bg-zinc-800 text-[#0F172A] dark:text-zinc-200'
                        }`}
                      >
                        All ({subscribedChannels.length})
                      </button>
                    )}

                    {subscribedChannels.map((sub) => {
                      const active =
                        selectedCategory === 'Subscriptions' &&
                        selectedSubChannelId === sub.channelId;
                      return (
                        <button
                          key={sub.channelId}
                          type="button"
                          onClick={() => {
                            setSelectedCategory('Subscriptions');
                            setSelectedSubChannelId(sub.channelId);
                          }}
                          className={`shrink-0 inline-flex items-center gap-2 pl-1 pr-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                            active
                              ? 'bg-[#0F172A] dark:bg-white text-white dark:text-zinc-950 border-transparent'
                              : 'bg-white/90 dark:bg-zinc-900 text-[#0F172A] dark:text-zinc-100 border-slate-200 dark:border-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-800'
                          }`}
                          title={`Videos from ${sub.title}`}
                        >
                          {sub.avatarUrl ? (
                            <img
                              src={sub.avatarUrl}
                              alt={sub.title}
                              width={26}
                              height={26}
                              referrerPolicy="no-referrer"
                              className="w-6 h-6 rounded-full object-cover bg-zinc-800"
                            />
                          ) : (
                            <span className="w-6 h-6 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                              {sub.title.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                          <span className="max-w-[110px] truncate">{sub.title}</span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => {
                        setSubsModalTab('search');
                        setSubsModalOpen(true);
                      }}
                      className="shrink-0 h-9 px-3.5 rounded-full bg-slate-200/90 hover:bg-slate-300/90 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-[#0F172A] dark:text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add / Import Channels</span>
                    </button>
                  </div>
                </div>
              )}

            {loadingHome || isSearching ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-y-4 sm:gap-x-4 sm:gap-y-6">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="flex flex-col">
                    <div className="aspect-video sm:rounded-xl bg-zinc-200 dark:bg-zinc-800" />
                    <div className="flex gap-3 px-3 sm:px-0.5 pt-2.5">
                      <div className="w-9 h-9 rounded-full bg-zinc-200 dark:bg-zinc-800 shrink-0" />
                      <div className="flex-1 space-y-2 py-0.5">
                        <div className="h-3.5 bg-zinc-200 dark:bg-zinc-800 rounded w-11/12" />
                        <div className="h-3 bg-zinc-200 dark:bg-zinc-800 rounded w-3/5" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : selectedCategory === 'Subscriptions' &&
              !videoSearchQuery &&
              subscribedChannels.length === 0 ? (
              <div className="mx-3 sm:mx-auto max-w-xl my-4 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900 py-10 px-6 text-center space-y-4 shadow-sm">
                <div className="w-12 h-12 rounded-2xl bg-red-600 text-white mx-auto flex items-center justify-center">
                  <Bell className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-lg font-bold text-[#0F172A] dark:text-white">
                    Your YouTube Subscriptions Feed
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                    Add any YouTube channels or import your YouTube <code>subscriptions.csv</code> to stream their latest videos here—works for every Gmail account with zero 403 limits.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSubsModalTab('search');
                      setSubsModalOpen(true);
                    }}
                    className="px-4 py-2.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Search &amp; Subscribe Channels</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSubsModalTab('import');
                      setSubsModalOpen(true);
                    }}
                    className="px-4 py-2.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <FileUp className="w-4 h-4" />
                    <span>Import YouTube subscriptions.csv</span>
                  </button>
                </div>
              </div>
            ) : visibleVideos.length === 0 ? (
              <div className="mx-3 sm:mx-0 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900 py-14 px-6 text-center space-y-3">
                <div className="text-base font-bold text-[#0F172A] dark:text-white">
                  No videos found
                </div>
                <p className="text-sm text-slate-600 dark:text-zinc-400 max-w-md mx-auto">
                  Reload the feed or switch to another YouTube category.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setVideoSearchQuery('');
                      setVideoSearchRawQuery('');
                      setVideoSearchResults(null);
                      void handleRefreshHome();
                    }}
                    className="px-4 py-2 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Reload Feed</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-y-1 sm:gap-x-4 sm:gap-y-6"
                  data-testid="home-video-grid"
                >
                  {visibleVideos.map((video, idx) => {
                    const prog = watchProgress[video.id];
                    const resumePct =
                      prog && prog.duration > 0 ? (prog.currentTime / prog.duration) * 100 : 0;
                    return (
                      <VideoCard
                        key={video.id}
                        video={video}
                        eager={idx < 12}
                        onSelect={playVideo}
                        onListenAudio={handleListenAudio}
                        onToggleQueue={handleToggleQueue}
                        inQueue={savedQueueIds.has(video.id)}
                        isSubscribed={isChannelSubscribed(
                          subscribedChannels,
                          video.channelId,
                          video.channel
                        )}
                        onToggleSubscribe={handleToggleSubscribeFromVideo}
                        onNotInterested={handleNotInterested}
                        onBlockChannel={handleBlockChannel}
                        resumePercent={resumePct}
                      />
                    );
                  })}
                </div>

                {/* Seamless Non-Blinking Infinite Scroll Sentinel (Zero Flashing Shimmer Cards!) */}
                {canLoadMoreHome && (
                  <div
                    ref={homeScrollSentinelRef}
                    className="py-5 flex items-center justify-center min-h-[44px]"
                    aria-hidden="true"
                  >
                    {loadingMoreHome && (
                      <span className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-zinc-400">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Loading more videos...</span>
                      </span>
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
            playbackRate={musicPlaybackRate}
            onChangePlaybackRate={handleChangeMusicPlaybackRate}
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
            isSubscribed={isChannelSubscribed(
              subscribedChannels,
              activeVideo.channelId,
              activeVideo.channel
            )}
            onToggleSubscribe={handleToggleSubscribeFromVideo}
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
            showBottomNav ? 'bottom-20 sm:bottom-24' : 'bottom-5'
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
              showBottomNav ? 'bottom-20 sm:bottom-24' : 'bottom-5'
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

      {/* ALWAYS-STABLE NATIVE BOTTOM DOCK — YouTube (Home) · YT Music · Radio FM · Search · Refresh · You */}
      {showBottomNav && (
        <nav
          className="fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-30 flex items-center justify-center gap-2 sm:gap-3 pb-safe px-2.5 py-1.5 rounded-full crystal-glass-strong shadow-[0_14px_34px_-12px_rgba(15,23,42,0.35)]"
          aria-label="Main navigation"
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
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition-transform active:scale-95 ${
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
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition-transform active:scale-95 ${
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
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition-transform active:scale-95 ${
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

          {/* 4. Search */}
          <button
            type="button"
            onClick={handleOpenSearch}
            aria-label="Search"
            title="Search YouTube, Music & Radio"
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition-transform active:scale-95 ${
              searchOpen ? 'crystal-orb-active text-amber-900' : 'crystal-orb text-[#0F172A]'
            }`}
          >
            <Search className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
          </button>

          {/* 5. Refresh */}
          <button
            type="button"
            onClick={() => {
              if (activeView === 'music') {
                void handleRefreshMusic();
              } else if (activeView === 'radio') {
                void fetchRadioStations(radioCategory, radioSearchQuery, { refresh: true });
                showAppToast('Radio channels refreshed');
              } else {
                if (activeVideo && activeView === 'watch') setVideoMinimized(true);
                setActiveView('home');
                void handleRefreshHome();
              }
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-label="Refresh feed"
            title="Refresh fresh content"
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center transition-transform active:scale-95 ${
              (activeView === 'music' ? refreshingMusic || loadingMusic : activeView === 'radio' ? loadingRadio : refreshingHome || loadingHome)
                ? 'crystal-orb-active text-amber-900'
                : 'crystal-orb text-[#0F172A]'
            }`}
          >
            <RefreshCw
              className={`w-[18px] h-[18px] sm:w-5 sm:h-5 ${
                (activeView === 'music' ? refreshingMusic || loadingMusic : activeView === 'radio' ? loadingRadio : refreshingHome || loadingHome)
                  ? 'refresh-spin-fast'
                  : ''
              }`}
            />
          </button>

          {/* 6. You & Settings (Google Account, Native Android Module, Queue & Settings) */}
          <button
            type="button"
            onClick={() => openHub('account')}
            aria-label="You and Settings"
            title="Google Account, Native Android Module & Settings"
            className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center font-display font-extrabold text-sm sm:text-base overflow-hidden transition-transform active:scale-95 ${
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

      {/* Native YouTube Subscriptions Search & Takeout CSV / JSON Importer */}
      <SubscriptionsModal
        open={subsModalOpen}
        onClose={() => setSubsModalOpen(false)}
        accountLabel={account?.email || account?.name || 'Guest Mode'}
        subscribedChannels={subscribedChannels}
        onSubscribeChannel={handleSubscribeChannel}
        onUnsubscribeChannel={handleUnsubscribeChannel}
        onImportChannels={handleImportChannels}
        onSelectChannel={(ch) => {
          setSelectedCategory('Subscriptions');
          setSelectedSubChannelId(ch.channelId);
          setActiveView('home');
        }}
        initialTab={subsModalTab}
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
