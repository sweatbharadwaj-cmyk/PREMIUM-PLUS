import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  FileText,
  Film,
  Gauge,
  Headphones,
  Layers,
  ListPlus,
  Loader2,
  Lock,
  LogIn,
  Mic,
  MicOff,
  Minus,
  Moon,
  Music2,
  Palette,
  Pause,
  Play,
  Plus,
  Repeat,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  UserRound,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  MUSIC_PLATFORM_HUBS,
  type MusicPlatformId,
} from '../data/musicHubs';
import { type VideoItem } from '../data/videos';
import {
  getAcousticPreset,
  playAcousticModeEngagePulse,
  type AcousticPresetId,
} from '../lib/audioFxEngine';
import {
  isSpeechRecognitionSupported,
  startVoiceRecognition,
  type SpeechRecognitionController,
} from '../lib/speechSearch';
import type { GlobalAppTheme } from '../lib/themeCatalog';
import {
  formatSleepTimerRemaining,
  getActiveLyricIndex,
  parseLrcLyrics,
  type SyncedLyricLine,
} from '../lib/nativeExtras';
import { formatTimecode } from '../lib/ytApi';
import { AcousticFxButton } from './AcousticFxButton';
import { MusicMoodLogo } from './CategoryLogos';
import { CosmicMusicStage } from './CosmicMusicStage';

export type MusicPlaybackAccessMode = 'guest' | 'signin';

interface YtMusicViewProps {
  tracks: VideoItem[];
  isLoading: boolean;
  activeTrack: VideoItem | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  repeatTrack: boolean;
  shuffleMode: boolean;
  selectedPlatform: MusicPlatformId;
  selectedMood: string;
  searchQuery: string;
  activeTheme: GlobalAppTheme;
  onOpenThemeStudio: () => void;
  accessMode: MusicPlaybackAccessMode;
  isSignedIn: boolean;
  accountName?: string | null;
  onChangeAccessMode: (mode: MusicPlaybackAccessMode) => void;
  onRequestGoogleSignIn: () => void;
  onSelectPlatform: (platform: MusicPlatformId) => void;
  onSelectMood: (mood: string) => void;
  onSearchSongs: (query: string) => void;
  onSelectTrack: (track: VideoItem) => void;
  onWatchMusicVideo: (track: VideoItem) => void;
  onAddToQueue?: (track: VideoItem) => void;
  onTogglePlay: () => void;
  onNextTrack: () => void;
  onPrevTrack: () => void;
  onSeek: (sec: number) => void;
  onChangeVolume: (vol: number) => void;
  onToggleRepeat: () => void;
  onToggleShuffle: () => void;
  onClearSearch: () => void;
  onRefreshMusic: () => void;
  isRefreshing?: boolean;
  onLoadMoreMusic: () => void;
  loadingMore?: boolean;
  hasMore?: boolean;
  playbackRate?: number;
  onChangePlaybackRate?: (rate: number) => void;
}


function LiveEqBars({ playing }: { playing: boolean }) {
  return (
    <span className="inline-flex items-end gap-[2px] h-3.5" aria-hidden="true">
      <span
        className={`w-[2.5px] rounded-full bg-amber-400 transition-all ${
          playing ? 'animate-pulse h-3.5' : 'h-1.5'
        }`}
      />
      <span
        className={`w-[2.5px] rounded-full bg-cyan-400 transition-all ${
          playing ? 'animate-bounce h-2.5' : 'h-2'
        }`}
      />
      <span
        className={`w-[2.5px] rounded-full bg-amber-300 transition-all ${
          playing ? 'animate-pulse h-3' : 'h-1'
        }`}
      />
    </span>
  );
}

function TrackThumb({
  track,
  active,
  playing,
}: {
  track: VideoItem;
  active: boolean;
  playing: boolean;
}) {
  const [src, setSrc] = useState(track.thumbnail);
  useEffect(() => {
    setSrc(track.thumbnail);
  }, [track.thumbnail]);

  return (
    <div className="relative w-12 h-12 rounded-2xl overflow-hidden border border-white/75 bg-transparent shrink-0 shadow-[0_6px_14px_-6px_rgba(14,116,144,0.34)]">
      <img
        src={src}
        alt={track.title}
        referrerPolicy="no-referrer"
        onError={() => {
          if (src !== track.fallbackThumbnail) setSrc(track.fallbackThumbnail);
        }}
        className="w-full h-full object-cover opacity-94"
      />
      <div className="absolute inset-0 crystal-sheen pointer-events-none" />
      {active && (
        <div className="absolute inset-0 bg-slate-950/35 backdrop-blur-[1px] flex items-center justify-center">
          <LiveEqBars playing={playing} />
        </div>
      )}
    </div>
  );
}

export function YtMusicView({
  tracks,
  isLoading,
  activeTrack,
  isPlaying,
  currentTime,
  duration,
  volume,
  repeatTrack,
  shuffleMode,
  selectedPlatform,
  selectedMood,
  searchQuery,
  activeTheme,
  onOpenThemeStudio,
  accessMode,
  isSignedIn,
  onChangeAccessMode,
  onRequestGoogleSignIn,
  onSelectPlatform,
  onSelectMood,
  onSearchSongs,
  onSelectTrack,
  onWatchMusicVideo,
  onAddToQueue,
  onTogglePlay,
  onNextTrack,
  onPrevTrack,
  onSeek,
  onChangeVolume,
  onToggleRepeat,
  onToggleShuffle,
  onClearSearch,
  onLoadMoreMusic,
  loadingMore = false,
  hasMore = true,
  playbackRate = 1,
  onChangePlaybackRate,
}: YtMusicViewProps) {
  const activeHub =
    MUSIC_PLATFORM_HUBS.find((h) => h.id === selectedPlatform) || MUSIC_PLATFORM_HUBS[0];
  const [heroImgSrc, setHeroImgSrc] = useState<string | null>(null);
  const [eqPresetId, setEqPresetId] = useState<AcousticPresetId>('8D Audio');
  const [fxFeedback, setFxFeedback] = useState<string | null>(null);
  const [wingStyleIndex, setWingStyleIndex] = useState(0);
  const [localQuery, setLocalQuery] = useState(searchQuery);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [inputFocused, setInputFocused] = useState(false);
  const [listening, setListening] = useState(false);
  const [ottMenuOpen, setOttMenuOpen] = useState(false);
  const [signInPromptTrack, setSignInPromptTrack] = useState<VideoItem | null>(null);

  // OuterTune / SimpMusic / InnerTune Native Extras: Synced Lyrics + Sleep Timer + Tempo
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [syncedLines, setSyncedLines] = useState<SyncedLyricLine[]>([]);
  const [plainLyrics, setPlainLyrics] = useState('');
  const [sleepRemainingSec, setSleepRemainingSec] = useState(0);
  const [sleepMenuOpen, setSleepMenuOpen] = useState(false);
  const [tempoMenuOpen, setTempoMenuOpen] = useState(false);
  const activeLyricRef = useRef<HTMLButtonElement | null>(null);

  const recognitionRef = useRef<SpeechRecognitionController | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const speechSupported = useMemo(() => isSpeechRecognitionSupported(), []);
  const scrollSentinelRef = useRef<HTMLDivElement | null>(null);
  const fxTimerRef = useRef<number | null>(null);
  const ottMenuRef = useRef<HTMLDivElement | null>(null);
  const baseVolumeRef = useRef<number>(volume);
  const onLoadMoreRef = useRef(onLoadMoreMusic);
  onLoadMoreRef.current = onLoadMoreMusic;

  const activePreset = getAcousticPreset(eqPresetId);
  const requiresLoginToPlay = accessMode === 'signin' && !isSignedIn;

  // Close OTT expandable menu on outside click or Escape
  useEffect(() => {
    if (!ottMenuOpen) return;
    const handleOutside = (ev: MouseEvent | TouchEvent) => {
      if (ottMenuRef.current && ev.target && !ottMenuRef.current.contains(ev.target as Node)) {
        setOttMenuOpen(false);
      }
    };
    const handleEsc = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOttMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [ottMenuOpen]);

  // Auto-dismiss sign-in prompt if user completes sign-in or switches to Guest mode
  useEffect(() => {
    if (!requiresLoginToPlay && signInPromptTrack) {
      const target = signInPromptTrack;
      setSignInPromptTrack(null);
      onSelectTrack(target);
    }
  }, [requiresLoginToPlay, signInPromptTrack, onSelectTrack]);

  // Auto-morph Side Headphone / Butterfly Crystal Wings only while playing
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setWingStyleIndex((prev) => (prev + 1) % 5);
      }
    }, 4500);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  // Shift Wing shape immediately on track switch
  useEffect(() => {
    if (!activeTrack) return;
    setWingStyleIndex((prev) => (prev + 1) % 5);
  }, [activeTrack?.id]);

  // Fetch LRCLIB Synced Lyrics whenever Lyrics panel is open & track changes
  useEffect(() => {
    if (!lyricsOpen || !activeTrack) return;
    let cancelled = false;
    setLyricsLoading(true);
    setSyncedLines([]);
    setPlainLyrics('');
    const qs = new URLSearchParams({
      title: activeTrack.title,
      artist: activeTrack.channel,
      duration: duration > 0 ? String(Math.round(duration)) : '',
    });
    fetch(`/api/music/lyrics?${qs.toString()}`)
      .then((r) => r.json() as Promise<{ syncedLyrics?: string; plainLyrics?: string }>)
      .then((data) => {
        if (cancelled) return;
        const parsed = data.syncedLyrics ? parseLrcLyrics(data.syncedLyrics) : [];
        setSyncedLines(parsed);
        setPlainLyrics(data.plainLyrics || '');
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLyricsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lyricsOpen, activeTrack?.id, activeTrack?.title, activeTrack?.channel]);

  const activeLyricIdx = useMemo(
    () => getActiveLyricIndex(syncedLines, currentTime),
    [syncedLines, currentTime]
  );

  useEffect(() => {
    if (lyricsOpen && activeLyricIdx >= 0 && activeLyricRef.current) {
      activeLyricRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [lyricsOpen, activeLyricIdx]);

  // Sleep Timer Countdown (SimpMusic / OuterTune) — automatically pauses music when timer ends
  useEffect(() => {
    if (sleepRemainingSec <= 0) return;
    const id = window.setInterval(() => {
      setSleepRemainingSec((prev) => {
        if (prev <= 1) {
          if (isPlaying) onTogglePlay();
          setFxFeedback('Sleep Timer finished · Music paused');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepRemainingSec, isPlaying, onTogglePlay]);

  // Automatic Unlimited Infinite Scroll (works in BOTH Guest & Sign-In mode without signing in!)
  useEffect(() => {
    const el = scrollSentinelRef.current;
    if (!el || !hasMore || loadingMore || isLoading || tracks.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onLoadMoreRef.current();
        }
      },
      { rootMargin: '950px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, isLoading, tracks.length]);

  useEffect(() => {
    setLocalQuery(searchQuery);
  }, [searchQuery]);

  // Live song autocomplete suggestions while typing
  useEffect(() => {
    const trimmed = localQuery.trim();
    if (!inputFocused || trimmed.length < 2) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      fetch(`/api/youtube/suggest?q=${encodeURIComponent(trimmed)}`)
        .then((r) => r.json() as Promise<{ suggestions?: string[] }>)
        .then((data) => {
          if (!cancelled && Array.isArray(data.suggestions)) {
            setSuggestions(data.suggestions.slice(0, 6));
          }
        })
        .catch(() => {
          if (!cancelled) setSuggestions([]);
        });
    }, 160);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [localQuery, inputFocused]);

  const handlePlayTrackGuarded = (track: VideoItem) => {
    if (requiresLoginToPlay) {
      setSignInPromptTrack(track);
      return;
    }
    onSelectTrack(track);
  };

  const handleWatchVideoGuarded = (track: VideoItem) => {
    if (requiresLoginToPlay) {
      setSignInPromptTrack(track);
      return;
    }
    onWatchMusicVideo(track);
  };

  const handleTogglePlayGuarded = () => {
    if (requiresLoginToPlay) {
      setSignInPromptTrack(activeTrack || tracks[0] || null);
      return;
    }
    onTogglePlay();
  };

  const handleSelectAcousticPreset = (id: AcousticPresetId) => {
    const preset = getAcousticPreset(id);
    setEqPresetId(id);
    playAcousticModeEngagePulse(preset);

    const nextVol = Math.max(25, Math.min(100, baseVolumeRef.current + preset.volumeBoost));
    if (volume > 0 && nextVol !== volume) {
      onChangeVolume(nextVol);
    }

    setWingStyleIndex((prev) => (prev + 1) % 5);
    setFxFeedback(`${preset.label} · ${preset.tagline}`);
    if (fxTimerRef.current) window.clearTimeout(fxTimerRef.current);
    fxTimerRef.current = window.setTimeout(() => setFxFeedback(null), 2200);
  };

  const handleManualVolume = (nextVol: number) => {
    const clamped = Math.max(0, Math.min(100, nextVol));
    baseVolumeRef.current = clamped;
    onChangeVolume(clamped);
  };

  const submitMusicSearch = (raw: string) => {
    const clean = raw.trim();
    if (!clean) {
      onClearSearch();
      setSuggestions([]);
      setInputFocused(false);
      return;
    }
    setSuggestions([]);
    setInputFocused(false);
    onSearchSongs(clean);
  };

  const toggleVoiceSearch = () => {
    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      setListening(false);
      return;
    }

    const controller = startVoiceRecognition({
      lang: 'hi-IN',
      onInterim: (spoken) => setLocalQuery(spoken),
      onFinal: (spoken) => {
        setLocalQuery(spoken);
        submitMusicSearch(spoken);
      },
      onError: (msg) => {
        setListening(false);
        setFxFeedback(msg);
        if (fxTimerRef.current) window.clearTimeout(fxTimerRef.current);
        fxTimerRef.current = window.setTimeout(() => setFxFeedback(null), 2600);
        searchInputRef.current?.focus();
      },
      onEnd: () => setListening(false),
    });

    if (controller) {
      recognitionRef.current = controller;
      setListening(true);
    } else {
      setListening(false);
    }
  };

  const displayArtwork =
    heroImgSrc && activeTrack && heroImgSrc.includes(activeTrack.id)
      ? heroImgSrc
      : activeTrack?.thumbnail || '';

  const isSearchingView = Boolean(searchQuery.trim());
  const quickPicks = isSearchingView ? [] : tracks.slice(0, 8);
  const listTracks = isSearchingView
    ? tracks
    : tracks.length > 8
      ? tracks.slice(8)
      : tracks;
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="relative space-y-3 sm:space-y-4">
      {/* SINGLE COMPACT TOP BAR: Search + Voice Mic + Expandable OTT Music Hub Button + Guest/Sign-In Mode */}
      <div className="relative z-30 flex flex-wrap items-center gap-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitMusicSearch(localQuery);
          }}
          className="relative flex-1 min-w-[205px] flex items-center gap-1.5 h-11 rounded-full crystal-sheer px-3 focus-within:border-white/95 shadow-[0_10px_24px_-12px_rgba(14,116,144,0.28)] transition-all"
        >
          <Search className="w-4 h-4 text-slate-700 shrink-0" />
          <input
            ref={searchInputRef}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            value={localQuery}
            onFocus={() => setInputFocused(true)}
            onBlur={() => window.setTimeout(() => setInputFocused(false), 180)}
            onChange={(e) => setLocalQuery(e.target.value)}
            placeholder={`Search ${activeHub.name} songs, podcasts, artists...`}
            className="flex-1 min-w-0 bg-transparent text-[15px] sm:text-sm font-medium text-[#0F172A] placeholder:text-slate-600 focus:outline-none select-text touch-auto"
          />
          {localQuery && (
            <button
              type="button"
              onClick={() => {
                setLocalQuery('');
                setSuggestions([]);
                onClearSearch();
              }}
              className="w-8 h-8 rounded-full crystal-orb text-slate-700 flex items-center justify-center shrink-0"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          {speechSupported && (
            <button
              type="button"
              onClick={toggleVoiceSearch}
              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-all ${
                listening
                  ? 'crystal-live-active text-rose-700 animate-pulse'
                  : 'crystal-orb text-slate-800'
              }`}
              aria-label={listening ? 'Stop voice search' : 'Voice search'}
              title={listening ? 'Listening… Tap to stop' : 'Voice Song Search'}
            >
              {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            </button>
          )}
          <button
            type="submit"
            disabled={isLoading || !localQuery.trim()}
            className="w-8 h-8 rounded-full crystal-orb-active text-amber-950 flex items-center justify-center shrink-0 disabled:opacity-45"
            aria-label="Search songs"
            title="Search Songs"
          >
            {isLoading && isSearchingView ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ArrowRight className="w-4 h-4" />
            )}
          </button>

          {/* Live Autocomplete Dropdown */}
          {inputFocused && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 rounded-2xl crystal-glass-strong overflow-hidden divide-y divide-white/30">
              {suggestions.map((item) => (
                <button
                  key={item}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setLocalQuery(item);
                    submitMusicSearch(item);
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

        {/* SINGLE EXPANDABLE OTT MUSIC HUB ORB (YT Music · Kuku FM · Spotify · JioSaavn · Gaana · Wynk · Apple Music) */}
        <div ref={ottMenuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setOttMenuOpen((v) => !v)}
            aria-expanded={ottMenuOpen}
            aria-haspopup="dialog"
            aria-label={`OTT Music Platform: ${activeHub.name}`}
            className={`h-11 px-2.5 rounded-2xl inline-flex items-center gap-2 font-extrabold text-xs transition-all ${
              ottMenuOpen ? 'crystal-orb-active !rounded-2xl text-amber-950 scale-[1.02]' : 'crystal-orb !rounded-2xl text-[#0F172A]'
            }`}
          >
            <span
              className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[8.5px] font-display font-extrabold shrink-0 shadow-[0_4px_10px_rgba(15,23,42,0.3)] border border-white/70"
              style={{
                background: `linear-gradient(135deg, ${activeHub.accentFrom}, ${activeHub.accentTo})`,
              }}
            >
              {activeHub.shortLabel.slice(0, 3)}
            </span>
            <span className="max-w-[84px] truncate">{activeHub.name}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${ottMenuOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {ottMenuOpen && (
            <div
              role="dialog"
              aria-label="Choose OTT Music Hub"
              className="absolute right-0 top-[calc(100%+8px)] z-50 w-[290px] sm:w-[320px] rounded-[1.5rem] p-3 crystal-glass-strong shadow-[0_24px_56px_-14px_rgba(15,23,42,0.45)]"
            >
              <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/30">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                  <Layers className="w-3.5 h-3.5 text-sky-600" />
                  <span>OTT Music Hubs · Real Video &amp; Audio</span>
                </div>
                <button
                  type="button"
                  onClick={() => setOttMenuOpen(false)}
                  className="w-7 h-7 rounded-full crystal-orb text-slate-700 flex items-center justify-center"
                  aria-label="Close OTT Music menu"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {MUSIC_PLATFORM_HUBS.map((hub) => {
                  const selected = selectedPlatform === hub.id;
                  return (
                    <button
                      key={hub.id}
                      type="button"
                      onClick={() => {
                        setLocalQuery('');
                        onSelectPlatform(hub.id);
                        setOttMenuOpen(false);
                      }}
                      className={`p-2 rounded-2xl flex items-center gap-2 text-left transition-all ${
                        selected
                          ? 'crystal-orb-active !rounded-2xl text-[#0F172A]'
                          : 'crystal-sheer text-[#0F172A] hover:border-white/85'
                      }`}
                    >
                      <span
                        className="w-8 h-8 rounded-full flex items-center justify-center text-white text-[9.5px] font-display font-bold shrink-0 shadow-sm border border-white/70"
                        style={{
                          background: `linear-gradient(135deg, ${hub.accentFrom}, ${hub.accentTo})`,
                        }}
                      >
                        {hub.shortLabel.slice(0, 4)}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{hub.name}</div>
                        <div className="text-[10px] text-slate-700 truncate">Audio + Video</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 360° ROUND 3D CRYSTAL-GLASS BALL MOOD ORBS (ZERO CAPSULE PILLS!) */}
      <div
        className="flex items-start gap-3 sm:gap-3.5 overflow-x-auto no-scrollbar px-1 py-1.5"
        aria-label="Music moods and categories"
      >
        {activeHub.moods.map((mood) => {
          const active = selectedMood === mood && !isSearchingView;
          return (
            <button
              key={`${activeHub.id}-${mood}`}
              type="button"
              onClick={() => {
                setLocalQuery('');
                onSelectMood(mood);
              }}
              className="group flex flex-col items-center gap-1.5 shrink-0 min-w-[54px] sm:min-w-[58px] focus:outline-none"
              aria-label={mood}
              title={`${activeHub.name} · ${mood}`}
            >
              <span
                className={`w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-full flex items-center justify-center transition-all ${
                  active ? 'crystal-orb-active scale-105' : 'crystal-orb group-hover:scale-105'
                }`}
              >
                <MusicMoodLogo category={mood} className="w-8 h-8 sm:w-9 sm:h-9 relative z-10" />
              </span>
              <span
                className={`text-[11px] leading-tight whitespace-nowrap tracking-[-0.01em] ${
                  active ? 'font-extrabold text-amber-900 dark:text-amber-200' : 'font-semibold text-[#0F172A]'
                }`}
              >
                {mood}
              </span>
            </button>
          );
        })}
      </div>

      {/* SIGN-IN MODE BANNER (Non-blocking: unlimited song scrolling still works right below! Toggle lives in Settings.) */}
      {requiresLoginToPlay && (
        <div className="rounded-2xl crystal-sheer border border-amber-400/60 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A] min-w-0">
            <Lock className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="truncate">
              Sign-In Mode: Scroll unlimited songs freely. Sign in with YouTube/Google to play, or switch to Guest Mode in Settings.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRequestGoogleSignIn}
              className="h-8 px-3.5 rounded-2xl crystal-orb-active !rounded-2xl text-amber-950 text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>YouTube Sign-In</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeAccessMode('guest')}
              className="h-8 px-3 rounded-2xl crystal-orb !rounded-2xl text-[#0F172A] text-xs font-extrabold"
            >
              Use Guest
            </button>
          </div>
        </div>
      )}

      {/* TOP-FIRST COSMIC UNIVERSE DECK + QUICK PICKS & UNLIMITED SCROLL SONGS */}
      <div className="grid grid-cols-1 min-[900px]:grid-cols-12 gap-4 lg:gap-6 items-start">
        <section
          className="order-1 min-[900px]:col-span-5 min-[900px]:sticky min-[900px]:top-2.5 relative rounded-[1.75rem] sm:rounded-[2rem] overflow-visible p-3.5 sm:p-5 border border-white/65 shadow-[0_24px_56px_-18px_rgba(15,23,42,0.52)] transition-all duration-[1200ms]"
          style={{ background: activeTheme.deckBg }}
        >
          <div className="relative z-10 space-y-3.5 sm:space-y-4 text-white">
            {activeTrack ? (
              <>
                {/* Top Round Vision Orbs: Song · Video · Single Expandable FX · 120+ Themes */}
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2.5">
                    <div className="flex flex-col items-center gap-0.5">
                      <span
                        className="w-10 h-10 rounded-full vision-3d-orb-active text-white flex items-center justify-center"
                        title="Song Audio Mode"
                      >
                        <Music2 className="w-4 h-4 mx-icon-shadow" />
                      </span>
                      <span className="text-[9.5px] font-extrabold text-cyan-200 tracking-wide">
                        Song
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleWatchVideoGuarded(activeTrack)}
                      className="flex flex-col items-center gap-0.5 group"
                      aria-label="Switch to music video"
                      title="Watch Official Music Video"
                    >
                      <span className="w-10 h-10 rounded-full vision-3d-orb text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Film className="w-4 h-4 mx-icon-shadow" />
                      </span>
                      <span className="text-[9.5px] font-bold text-white/80 tracking-wide">
                        Video
                      </span>
                    </button>
                  </div>

                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLyricsOpen((v) => !v)}
                      className="flex flex-col items-center gap-0.5 group"
                      aria-label="Toggle Synced Lyrics"
                      title="LRCLIB Synced Lyrics (OuterTune / SimpMusic)"
                    >
                      <span
                        className={`w-10 h-10 rounded-full flex items-center justify-center group-hover:scale-105 transition-transform ${
                          lyricsOpen
                            ? 'vision-3d-orb-active text-cyan-200'
                            : 'vision-3d-orb text-white'
                        }`}
                      >
                        <FileText className="w-4 h-4 mx-icon-shadow" />
                      </span>
                      <span className="text-[9.5px] font-extrabold text-white/85 tracking-wide">
                        Lyrics
                      </span>
                    </button>

                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => {
                          setSleepMenuOpen((v) => !v);
                          setTempoMenuOpen(false);
                        }}
                        className="flex flex-col items-center gap-0.5 group"
                        aria-label="Music Sleep Timer"
                        title="Sleep Timer (Auto-Pause)"
                      >
                        <span
                          className={`w-10 h-10 rounded-full flex items-center justify-center group-hover:scale-105 transition-transform ${
                            sleepRemainingSec > 0
                              ? 'vision-3d-orb-active text-amber-200'
                              : 'vision-3d-orb text-white'
                          }`}
                        >
                          <Moon className="w-4 h-4 mx-icon-shadow" />
                        </span>
                        <span className="text-[9.5px] font-extrabold text-white/85 tracking-wide font-mono">
                          {sleepRemainingSec > 0
                            ? formatSleepTimerRemaining(sleepRemainingSec)
                            : 'Sleep'}
                        </span>
                      </button>
                      {sleepMenuOpen && (
                        <div className="absolute right-0 top-[calc(100%+6px)] z-30 w-36 rounded-2xl bg-slate-950/92 border border-white/25 backdrop-blur-xl p-1.5 shadow-xl space-y-1">
                          {[15, 30, 45, 60].map((mins) => (
                            <button
                              key={mins}
                              type="button"
                              onClick={() => {
                                setSleepRemainingSec(mins * 60);
                                setSleepMenuOpen(false);
                                setFxFeedback(`Sleep Timer · ${mins}m`);
                              }}
                              className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-bold text-white hover:bg-white/15 flex items-center justify-between"
                            >
                              <span>{mins} min</span>
                              <span className="text-[10px] text-cyan-300">Auto-pause</span>
                            </button>
                          ))}
                          {sleepRemainingSec > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setSleepRemainingSec(0);
                                setSleepMenuOpen(false);
                                setFxFeedback('Sleep Timer Off');
                              }}
                              className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-bold text-rose-300 hover:bg-rose-500/20"
                            >
                              Cancel Timer
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {onChangePlaybackRate && (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => {
                            setTempoMenuOpen((v) => !v);
                            setSleepMenuOpen(false);
                          }}
                          className="flex flex-col items-center gap-0.5 group"
                          aria-label="Tempo and Speed"
                          title="InnerTune Tempo / Playback Speed"
                        >
                          <span
                            className={`w-10 h-10 rounded-full flex items-center justify-center group-hover:scale-105 transition-transform ${
                              playbackRate !== 1
                                ? 'vision-3d-orb-active text-emerald-200'
                                : 'vision-3d-orb text-white'
                            }`}
                          >
                            <Gauge className="w-4 h-4 mx-icon-shadow" />
                          </span>
                          <span className="text-[9.5px] font-extrabold text-white/85 tracking-wide font-mono">
                            {playbackRate}x
                          </span>
                        </button>
                        {tempoMenuOpen && (
                          <div className="absolute right-0 top-[calc(100%+6px)] z-30 w-28 rounded-2xl bg-slate-950/92 border border-white/25 backdrop-blur-xl p-1.5 shadow-xl space-y-1">
                            {[0.75, 0.85, 1, 1.15, 1.25, 1.5].map((rate) => (
                              <button
                                key={rate}
                                type="button"
                                onClick={() => {
                                  onChangePlaybackRate(rate);
                                  setTempoMenuOpen(false);
                                  setFxFeedback(`Tempo · ${rate}x`);
                                }}
                                className={`w-full px-2.5 py-1 rounded-xl text-left text-xs font-mono font-bold ${
                                  playbackRate === rate
                                    ? 'bg-cyan-500/30 text-cyan-200'
                                    : 'text-white hover:bg-white/15'
                                }`}
                              >
                                {rate === 1 ? '1.0x Normal' : `${rate}x`}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <AcousticFxButton
                      activePresetId={eqPresetId}
                      onSelectPreset={handleSelectAcousticPreset}
                      ariaLabel="YT Music Sound FX"
                    />
                    <button
                      type="button"
                      onClick={onOpenThemeStudio}
                      className="flex flex-col items-center gap-0.5 group"
                      aria-label="Open 120+ Global Theme Studio"
                      title={`Theme: ${activeTheme.name} — Browse 120+ themes`}
                    >
                      <span className="w-10 h-10 rounded-full vision-3d-orb text-amber-200 flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Palette className="w-4 h-4 mx-icon-shadow" />
                      </span>
                      <span className="text-[9.5px] font-extrabold text-white/85 tracking-wide">
                        Themes
                      </span>
                    </button>
                  </div>
                </div>

                {/* SYNCED LYRICS STAGE (OuterTune / SimpMusic LRCLIB) OR COSMIC DISC */}
                {lyricsOpen ? (
                  <div className="rounded-2xl bg-black/45 border border-white/20 backdrop-blur-md p-3.5 h-56 overflow-y-auto space-y-2 text-center">
                    <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-cyan-200/90 pb-1 border-b border-white/15">
                      <span>Synced Lyrics · LRCLIB</span>
                      <button
                        type="button"
                        onClick={() => setLyricsOpen(false)}
                        className="text-white/75 hover:text-white font-bold"
                      >
                        Close
                      </button>
                    </div>
                    {lyricsLoading ? (
                      <div className="h-36 flex items-center justify-center gap-2 text-xs text-white/80">
                        <Loader2 className="w-4 h-4 animate-spin text-cyan-300" />
                        <span>Fetching synced lyrics...</span>
                      </div>
                    ) : syncedLines.length > 0 ? (
                      <div className="space-y-1.5 py-2">
                        {syncedLines.map((line, i) => {
                          const isActive = i === activeLyricIdx;
                          return (
                            <button
                              key={`${line.timeSec}-${i}`}
                              ref={isActive ? activeLyricRef : null}
                              type="button"
                              onClick={() => onSeek(line.timeSec)}
                              className={`block w-full px-2 py-1 rounded-lg text-center transition-all ${
                                isActive
                                  ? 'text-sm sm:text-base font-extrabold text-cyan-200 bg-white/12 scale-[1.02]'
                                  : 'text-xs font-medium text-white/65 hover:text-white/95'
                              }`}
                            >
                              {line.text}
                            </button>
                          );
                        })}
                      </div>
                    ) : plainLyrics ? (
                      <pre className="whitespace-pre-wrap font-sans text-xs text-white/85 leading-relaxed py-1">
                        {plainLyrics}
                      </pre>
                    ) : (
                      <div className="h-36 flex items-center justify-center text-xs text-white/70">
                        No synced lyrics found for this track yet.
                      </div>
                    )}
                  </div>
                ) : (
                <CosmicMusicStage
                  artworkUrl={displayArtwork}
                  fallbackArtworkUrl={activeTrack.fallbackThumbnail}
                  title={activeTrack.title}
                  isPlaying={isPlaying}
                  preset={activePreset}
                  theme={activeTheme}
                  wingStyleIndex={wingStyleIndex}
                  onImageError={() => setHeroImgSrc(activeTrack.fallbackThumbnail)}
                />
                )}

                {/* Title & Active Acoustic Status */}
                <div className="text-center space-y-1 px-2">
                  <h2 className="text-base sm:text-xl font-extrabold text-white leading-tight line-clamp-2 tracking-tight drop-shadow">
                    {activeTrack.title}
                  </h2>
                  <p className="text-xs font-semibold text-white/80 truncate inline-flex items-center gap-1.5 justify-center">
                    <Headphones className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                    <span>{activeTrack.channel}</span>
                  </p>
                  <div className="text-[11px] font-mono font-bold text-cyan-200/90 h-4 truncate">
                    {fxFeedback || `${activePreset.label} · ${activeTheme.name}`}
                  </div>
                </div>

                {/* 3D Neon Timeline Scrubber */}
                <div className="space-y-1.5">
                  <div className="relative flex items-center h-6">
                    <div className="w-full h-1.5 rounded-full bg-white/25 relative">
                      <div
                        className="h-full rounded-full neon-progress-fill transition-[width] duration-150"
                        style={{ width: `${progressPct}%` }}
                      />
                      <span
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full neon-progress-thumb pointer-events-none"
                        style={{ left: `${progressPct}%` }}
                        aria-hidden="true"
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={duration || 100}
                      step={1}
                      value={Math.min(currentTime, duration || 100)}
                      onChange={(e) => onSeek(Number(e.target.value))}
                      aria-label="Music track timeline"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </div>

                  <div className="flex justify-between text-[11px] font-mono tabular-nums font-bold text-white/85">
                    <span>{formatTimecode(currentTime)}</span>
                    <span>{duration > 0 ? formatTimecode(duration) : activeTrack.duration}</span>
                  </div>
                </div>

                {/* 3D VISION TRANSPORT ORBS */}
                <div className="flex items-center justify-center gap-3.5 pt-0.5">
                  <button
                    type="button"
                    onClick={onToggleShuffle}
                    className={`w-11 h-11 rounded-full flex items-center justify-center ${
                      shuffleMode
                        ? 'vision-3d-orb-active text-white'
                        : 'vision-3d-orb text-white/90'
                    }`}
                    aria-label="Shuffle"
                    title="Shuffle"
                  >
                    <Shuffle className="w-4 h-4 mx-icon-shadow" />
                  </button>

                  <button
                    type="button"
                    onClick={onPrevTrack}
                    className="w-12 h-12 rounded-full vision-3d-orb text-white flex items-center justify-center"
                    aria-label="Previous track"
                    title="Previous"
                  >
                    <SkipBack className="w-5 h-5 fill-current mx-icon-shadow" />
                  </button>

                  <button
                    type="button"
                    onClick={handleTogglePlayGuarded}
                    className="w-16 h-16 rounded-full vision-3d-orb-active text-white flex items-center justify-center"
                    aria-label={isPlaying ? 'Pause music' : 'Play music'}
                    title={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isPlaying ? (
                      <Pause className="w-7 h-7 fill-current mx-icon-shadow" />
                    ) : (
                      <Play className="w-7 h-7 fill-current ml-0.5 mx-icon-shadow" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onNextTrack}
                    className="w-12 h-12 rounded-full vision-3d-orb text-white flex items-center justify-center"
                    aria-label="Next track"
                    title="Next"
                  >
                    <SkipForward className="w-5 h-5 fill-current mx-icon-shadow" />
                  </button>

                  <button
                    type="button"
                    onClick={onToggleRepeat}
                    className={`w-11 h-11 rounded-full flex items-center justify-center ${
                      repeatTrack
                        ? 'vision-3d-orb-active text-white'
                        : 'vision-3d-orb text-white/90'
                    }`}
                    aria-label="Repeat track"
                    title="Repeat"
                  >
                    <Repeat className="w-4 h-4 mx-icon-shadow" />
                  </button>
                </div>

                {/* CLEAN VOLUME CONSOLE (No cluttered 12-FX grid!) */}
                <div className="pt-2.5 border-t border-white/20 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleManualVolume(volume === 0 ? 85 : 0)}
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                      volume === 0
                        ? 'vision-3d-orb-active text-rose-300'
                        : 'vision-3d-orb text-white'
                    }`}
                    aria-label="Toggle mute"
                    title={volume === 0 ? 'Unmute' : 'Mute'}
                  >
                    {volume === 0 ? (
                      <VolumeX className="w-4 h-4 mx-icon-shadow" />
                    ) : volume < 45 ? (
                      <Volume1 className="w-4 h-4 mx-icon-shadow" />
                    ) : (
                      <Volume2 className="w-4 h-4 mx-icon-shadow" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleManualVolume(volume - 10)}
                    className="w-8 h-8 rounded-full vision-3d-orb text-white flex items-center justify-center shrink-0"
                    aria-label="Volume down"
                  >
                    <Minus className="w-3.5 h-3.5 mx-icon-shadow" />
                  </button>

                  <div className="relative flex-1 flex items-center h-8">
                    <div className="w-full h-2 rounded-full bg-white/22 relative">
                      <div
                        className="h-full rounded-full neon-progress-fill transition-[width] duration-150"
                        style={{ width: `${volume}%` }}
                      />
                      <span
                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full neon-progress-thumb pointer-events-none"
                        style={{ left: `${volume}%` }}
                        aria-hidden="true"
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={volume}
                      onChange={(e) => handleManualVolume(Number(e.target.value))}
                      aria-label="Music volume"
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => handleManualVolume(volume + 10)}
                    className="w-8 h-8 rounded-full vision-3d-orb text-white flex items-center justify-center shrink-0"
                    aria-label="Volume up"
                  >
                    <Plus className="w-3.5 h-3.5 mx-icon-shadow" />
                  </button>

                  <span className="text-[11px] font-mono tabular-nums font-extrabold text-white/90 min-w-[34px] text-right shrink-0">
                    {volume}%
                  </span>
                </div>
              </>
            ) : (
              /* COSMIC UNIVERSE READY DECK — CLEAN TOP CONTROLS + SINGLE FX BUTTON + 120+ THEMES */
              <div className="py-1 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 pl-1">
                    <div className="text-[11px] font-mono font-extrabold text-cyan-200 tracking-wider uppercase truncate">
                      {activeHub.name} · {activePreset.shortLabel}
                    </div>
                    <div className="text-[10px] font-semibold text-white/75 truncate">
                      {activeTheme.name} · {accessMode === 'guest' ? 'Guest Mode' : 'Sign-In Mode'}
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-2.5 shrink-0">
                    <AcousticFxButton
                      activePresetId={eqPresetId}
                      onSelectPreset={handleSelectAcousticPreset}
                      ariaLabel="YT Music Sound FX"
                    />
                    <button
                      type="button"
                      onClick={onOpenThemeStudio}
                      className="flex flex-col items-center gap-0.5 group"
                      aria-label="Open 120+ Global Theme Studio"
                      title="Open 120+ Theme Studio"
                    >
                      <span className="w-10 h-10 rounded-full vision-3d-orb text-amber-200 flex items-center justify-center group-hover:scale-105 transition-transform">
                        <Palette className="w-4 h-4 mx-icon-shadow" />
                      </span>
                      <span className="text-[9.5px] font-extrabold text-white/85 tracking-wide">
                        Themes
                      </span>
                    </button>
                  </div>
                </div>

                <CosmicMusicStage
                  isPlaying={true}
                  preset={activePreset}
                  theme={activeTheme}
                  wingStyleIndex={wingStyleIndex}
                  compact={true}
                />

                <div className="flex items-center justify-between gap-3 px-1 text-left">
                  <div className="min-w-0">
                    <h2 className="text-base font-extrabold text-white tracking-tight truncate">
                      {activeHub.name} · {selectedMood}
                    </h2>
                    <p className="text-[11px] text-white/75 truncate">
                      {fxFeedback || activeHub.tagline}
                    </p>
                  </div>
                  {tracks[0] && (
                    <button
                      type="button"
                      onClick={() => handlePlayTrackGuarded(tracks[0])}
                      className="w-12 h-12 rounded-full vision-3d-orb-active text-white flex items-center justify-center shrink-0 hover:scale-105 transition-transform"
                      aria-label="Play top hit"
                      title="Play Top Hit"
                    >
                      <Play className="w-5 h-5 fill-current ml-0.5 mx-icon-shadow" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* QUICK PICKS & UNLIMITED SCROLL SONGS */}
        <div className="order-2 min-[900px]:col-span-7 space-y-4 min-w-0">
          {!isLoading && quickPicks.length > 0 && !isSearchingView && (
            <section className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-sm font-extrabold text-[#0F172A] tracking-tight">
                  {selectedMood === 'Trending'
                    ? 'Trending Songs & Podcasts'
                    : selectedMood === 'Podcasts'
                      ? 'Top Audio Podcasts'
                      : 'Quick Picks'}
                </h2>
                <span className="text-[11px] font-bold text-slate-700">
                  {activeHub.name} · {activeTheme.name}
                </span>
              </div>
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1.5 pt-0.5">
                {quickPicks.map((track) => {
                  const isCurrent = activeTrack?.id === track.id;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      onClick={() => handlePlayTrackGuarded(track)}
                      className={`group w-30 sm:w-34 shrink-0 text-left rounded-2xl p-1.5 transition-all ${
                        isCurrent
                          ? 'crystal-orb-active'
                          : 'crystal-sheer hover:-translate-y-0.5'
                      }`}
                    >
                      <div className="relative aspect-square w-full rounded-xl overflow-hidden border border-white/70 bg-transparent video-3d-frame">
                        <img
                          src={track.thumbnail}
                          alt={track.title}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            const target = e.currentTarget;
                            if (target.src !== track.fallbackThumbnail) {
                              target.src = track.fallbackThumbnail;
                            }
                          }}
                          className="w-full h-full object-cover opacity-94 group-hover:opacity-100 group-hover:scale-[1.04] transition-all duration-200"
                        />
                        <div className="absolute inset-0 crystal-sheen pointer-events-none" />
                        <div
                          className={`absolute inset-0 flex items-center justify-center transition-opacity ${
                            isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                          }`}
                        >
                          <span className="w-10 h-10 rounded-full crystal-orb text-[#0F172A] flex items-center justify-center">
                            {isCurrent && isPlaying ? (
                              <LiveEqBars playing={true} />
                            ) : (
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            )}
                          </span>
                        </div>
                      </div>
                      <div className="mt-1.5 px-0.5">
                        <div className="text-xs font-bold text-[#0F172A] line-clamp-1">
                          {track.title}
                        </div>
                        <div className="text-[11px] text-slate-700 truncate mt-0.5">
                          {track.channel}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Ultra-Transparent Unlimited Songs List */}
          <section className="crystal-sheer rounded-3xl p-2.5 sm:p-4 space-y-1.5">
            {!isSearchingView && (
              <div className="px-2 pb-2 flex items-center justify-between border-b border-white/35">
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-[#0F172A] truncate">
                    {selectedMood === 'All'
                      ? `${activeHub.name} · Unlimited Songs & Videos`
                      : `${activeHub.name} · ${selectedMood}`}
                  </h3>
                  <p className="text-[11px] text-slate-700 truncate">{activeHub.tagline}</p>
                </div>
                <span className="text-xs text-slate-700 tabular-nums font-semibold shrink-0">
                  {isLoading ? 'Loading...' : `${listTracks.length} tracks`}
                </span>
              </div>
            )}

            {isLoading ? (
              <div className="space-y-2 pt-1">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div key={idx} className="flex items-center gap-3 p-2 rounded-2xl animate-pulse">
                    <div className="w-12 h-12 rounded-2xl bg-white/22 shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 bg-white/25 rounded w-3/4" />
                      <div className="h-3 bg-white/16 rounded w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : listTracks.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-700">
                No matching song found. Try another song name, podcast, or artist above.
              </div>
            ) : (
              <div className="divide-y divide-white/25">
                {listTracks.map((track, idx) => {
                  const isCurrent = activeTrack?.id === track.id;
                  return (
                    <div
                      key={track.id}
                      className={`py-2 px-1.5 sm:px-2 rounded-2xl flex items-center gap-2.5 sm:gap-3 transition-colors ${
                        isCurrent ? 'bg-white/22' : 'hover:bg-white/14'
                      }`}
                    >
                      <span className="w-5 text-[11px] font-mono font-bold text-slate-600 text-center shrink-0 tabular-nums">
                        {isCurrent ? <LiveEqBars playing={isPlaying} /> : idx + 1}
                      </span>

                      <button
                        type="button"
                        onClick={() => handlePlayTrackGuarded(track)}
                        className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 text-left"
                      >
                        <TrackThumb track={track} active={isCurrent} playing={isPlaying} />
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-[13.5px] sm:text-sm font-bold truncate ${
                              isCurrent ? 'text-amber-900' : 'text-[#0F172A]'
                            }`}
                          >
                            {track.title}
                          </div>
                          <div className="text-xs text-slate-700 truncate mt-0.5">
                            {track.channel}
                            {track.views && track.views !== 'YT Music' ? ` · ${track.views}` : ''}
                          </div>
                        </div>
                      </button>

                      {onAddToQueue && (
                        <button
                          type="button"
                          onClick={() => onAddToQueue(track)}
                          className="w-8 h-8 rounded-full crystal-orb text-slate-800 hover:text-amber-900 flex items-center justify-center shrink-0"
                          title="Add to Queue"
                          aria-label="Add to Queue"
                        >
                          <ListPlus className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleWatchVideoGuarded(track)}
                        className="w-8 h-8 rounded-full crystal-orb text-slate-800 hover:text-amber-900 flex items-center justify-center shrink-0"
                        title="Watch Official Video in 4K Player"
                        aria-label="Watch video"
                      >
                        <Film className="w-3.5 h-3.5" />
                      </button>

                      <span className="text-[11px] font-mono tabular-nums font-semibold text-slate-700 shrink-0 min-w-[34px] text-right">
                        {track.duration}
                      </span>
                    </div>
                  );
                })}
                {listTracks.length > 0 && hasMore && (
                  <div ref={scrollSentinelRef} className="pt-2 space-y-2" aria-hidden="true">
                    {loadingMore &&
                      Array.from({ length: 3 }).map((_, idx) => (
                        <div
                          key={idx}
                          className="h-16 rounded-2xl bg-white/18 animate-pulse border border-white/40"
                        />
                      ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* SIGN-IN REQUIRED MODAL (Only when user is in Sign-In Mode and taps Play while logged out) */}
      {signInPromptTrack && requiresLoginToPlay && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="YouTube Sign-In Required"
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setSignInPromptTrack(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[1.75rem] crystal-glass-strong border border-white/80 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-[#0F172A]">
                  YouTube Sign-In Mode
                </h3>
                <p className="text-xs text-slate-700 leading-relaxed">
                  Sign in with your Google/YouTube account to play{' '}
                  <span className="font-bold text-[#0F172A]">
                    {signInPromptTrack.title}
                  </span>
                  , or switch to Guest Mode for instant playback.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSignInPromptTrack(null)}
                className="w-8 h-8 rounded-full crystal-orb text-slate-700 flex items-center justify-center shrink-0"
                aria-label="Close sign-in prompt"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={onRequestGoogleSignIn}
                className="h-11 rounded-full crystal-orb-active text-amber-950 font-extrabold text-sm inline-flex items-center justify-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign in with Google / YouTube</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeAccessMode('guest');
                  const target = signInPromptTrack;
                  setSignInPromptTrack(null);
                  if (target) onSelectTrack(target);
                }}
                className="h-11 rounded-full crystal-orb text-[#0F172A] font-extrabold text-sm inline-flex items-center justify-center gap-2"
              >
                <UserRound className="w-4 h-4" />
                <span>Continue in Guest Mode (Play Now)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
