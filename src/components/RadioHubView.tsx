import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpToLine,
  ChevronUp,
  GripVertical,
  Heart,
  Loader2,
  Minus,
  Moon,
  Palette,
  Pause,
  Pin,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  RADIO_CATEGORIES,
  type RadioCategoryId,
  type RadioStation,
} from '../data/musicHubs';
import {
  getAcousticPreset,
  type AcousticPresetId,
} from '../lib/audioFxEngine';
import {
  formatCleanRadioSourceLabel,
  sortStationsWithFavorites,
} from '../lib/radioDirectory';
import type { GlobalAppTheme } from '../lib/themeCatalog';
import { formatSleepTimerRemaining } from '../lib/nativeExtras';
import { AcousticFxButton } from './AcousticFxButton';
import { FmRadioReceiverIcon } from './AppIcons';
import { RadioCategoryLogo } from './CategoryLogos';
import { CosmicMusicStage } from './CosmicMusicStage';

interface RadioHubViewProps {
  stations: RadioStation[];
  isLoading: boolean;
  selectedCategory: RadioCategoryId;
  searchQuery: string;
  activeStation: RadioStation | null;
  isPlaying: boolean;
  isBuffering: boolean;
  statusMessage: string | null;
  eqPresetId: AcousticPresetId;
  volume: number;
  favoriteIds: Set<string>;
  favoriteOrderIds: string[];
  activeTheme: GlobalAppTheme;
  onOpenThemeStudio: () => void;
  onSelectCategory: (category: RadioCategoryId) => void;
  onSearchRadio: (query: string) => void;
  onClearSearch: () => void;
  onPlayStation: (station: RadioStation) => void;
  onTogglePlay: () => void;
  onNextStation: () => void;
  onPrevStation: () => void;
  onToggleFavorite: (stationId: string) => void;
  onPromoteFavoriteTop: (stationId: string) => void;
  onMoveFavorite: (stationId: string, direction: 'up' | 'down') => void;
  onReorderFavorites: (fromId: string, toId: string) => void;
  onSelectEqPreset: (id: AcousticPresetId) => void;
  onChangeVolume: (vol: number) => void;
}

function LiveSignalBars({ active }: { active: boolean }) {
  return (
    <span className="inline-flex items-end gap-[2px] h-3.5" aria-hidden="true">
      <span
        className={`w-[2.5px] rounded-full bg-emerald-400 transition-all ${
          active ? 'animate-pulse h-3.5' : 'h-1.5'
        }`}
      />
      <span
        className={`w-[2.5px] rounded-full bg-cyan-300 transition-all ${
          active ? 'animate-bounce h-2.5' : 'h-2'
        }`}
      />
      <span
        className={`w-[2.5px] rounded-full bg-amber-300 transition-all ${
          active ? 'animate-pulse h-3' : 'h-1'
        }`}
      />
    </span>
  );
}

export function RadioHubView({
  stations,
  isLoading,
  selectedCategory,
  searchQuery,
  activeStation,
  isPlaying,
  isBuffering,
  statusMessage,
  eqPresetId,
  volume,
  favoriteIds,
  favoriteOrderIds,
  activeTheme,
  onOpenThemeStudio,
  onSelectCategory,
  onSearchRadio,
  onClearSearch,
  onPlayStation,
  onTogglePlay,
  onNextStation,
  onPrevStation,
  onToggleFavorite,
  onPromoteFavoriteTop,
  onMoveFavorite,
  onReorderFavorites,
  onSelectEqPreset,
  onChangeVolume,
}: RadioHubViewProps) {
  const [localQuery, setLocalQuery] = useState(searchQuery);
  const [wingStyleIndex, setWingStyleIndex] = useState(1);
  const [fxFeedback, setFxFeedback] = useState<string | null>(null);
  const [draggedFavId, setDraggedFavId] = useState<string | null>(null);
  const [radioSleepSec, setRadioSleepSec] = useState(0);
  const [sleepMenuOpen, setSleepMenuOpen] = useState(false);

  // RadioDroid Sleep Timer: auto-pauses live FM stream cleanly when countdown finishes
  useEffect(() => {
    if (radioSleepSec <= 0) return;
    const id = window.setInterval(() => {
      setRadioSleepSec((prev) => {
        if (prev <= 1) {
          if (isPlaying) onTogglePlay();
          setFxFeedback('Radio Sleep Timer finished · Stream paused');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [radioSleepSec, isPlaying, onTogglePlay]);

  const fxTimerRef = useRef<number | null>(null);
  const lastWheelTuneRef = useRef<number>(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const orderedStations = useMemo(
    () => sortStationsWithFavorites(stations, favoriteOrderIds),
    [stations, favoriteOrderIds]
  );

  const pinnedFavCount = useMemo(
    () => orderedStations.filter((s) => favoriteIds.has(s.id)).length,
    [orderedStations, favoriteIds]
  );

  const activePreset = getAcousticPreset(eqPresetId);

  useEffect(() => {
    setLocalQuery(searchQuery);
  }, [searchQuery]);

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

  // Shift wings immediately when tuning to a new Radio station
  useEffect(() => {
    if (!activeStation) return;
    setWingStyleIndex((prev) => (prev + 1) % 5);
  }, [activeStation?.id]);

  // Scroll / Wheel on the Radio Studio Stage tunes Next / Previous Channel smoothly
  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (stations.length < 2) return;
    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (Math.abs(delta) < 26) return;
    const now = Date.now();
    if (now - lastWheelTuneRef.current < 420) return;
    lastWheelTuneRef.current = now;
    e.preventDefault();
    if (delta > 0) {
      onNextStation();
    } else {
      onPrevStation();
    }
  };

  // Touch Swipe (up/down or left/right) on the Radio Studio Stage tunes Next / Previous Channel
  const handleStageTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleStageTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || stations.length < 2) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (Math.max(absX, absY) < 44) return;
    if (absY >= absX) {
      if (dy < 0) onNextStation();
      else onPrevStation();
    } else {
      if (dx < 0) onNextStation();
      else onPrevStation();
    }
  };

  const handlePickEq = (id: AcousticPresetId) => {
    onSelectEqPreset(id);
    const preset = getAcousticPreset(id);
    setWingStyleIndex((prev) => (prev + 1) % 5);
    setFxFeedback(`${preset.label} · ${preset.tagline}`);
    if (fxTimerRef.current) window.clearTimeout(fxTimerRef.current);
    fxTimerRef.current = window.setTimeout(() => setFxFeedback(null), 2200);
  };

  const displayStation = activeStation || orderedStations[0] || null;
  const currentStationIdx = displayStation
    ? orderedStations.findIndex((s) => s.id === displayStation.id)
    : -1;
  const isFav = displayStation ? favoriteIds.has(displayStation.id) : false;

  return (
    <div className="relative space-y-3.5 sm:space-y-4">
      {/* COMPACT CRYSTAL RADIO SEARCH BAR + CATEGORY ORB STRIP */}
      <div className="space-y-2.5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const clean = localQuery.trim();
            if (!clean) onClearSearch();
            else onSearchRadio(clean);
          }}
          className="flex items-center gap-2 h-11 rounded-full crystal-sheer px-3 focus-within:border-white/95 shadow-[0_10px_24px_-12px_rgba(14,116,144,0.28)] transition-all"
        >
          <FmRadioReceiverIcon className="w-4 h-4 text-rose-600 shrink-0" />
          <input
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            value={localQuery}
            onChange={(e) => setLocalQuery(e.target.value)}
            placeholder="Search AIR, YouTube Live, Pakistani Music, Hindi Bhakti, Ghazal, News..."
            className="flex-1 min-w-0 bg-transparent text-[15px] sm:text-sm font-medium text-[#0F172A] placeholder:text-slate-600 focus:outline-none select-text touch-auto"
          />
          {localQuery && (
            <button
              type="button"
              onClick={() => {
                setLocalQuery('');
                onClearSearch();
              }}
              className="w-8 h-8 rounded-full crystal-orb text-slate-700 flex items-center justify-center shrink-0"
              aria-label="Clear radio search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="submit"
            disabled={isLoading || !localQuery.trim()}
            className="w-8 h-8 rounded-full crystal-orb-active text-amber-950 flex items-center justify-center shrink-0 disabled:opacity-45"
            aria-label="Search radio stations"
            title="Search Radio Stations"
          >
            {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
          </button>
        </form>

        {/* 360° ROUND 3D CRYSTAL-GLASS BALL RADIO CATEGORY ORBS (ZERO CAPSULE PILLS!) */}
        <div
          className="flex items-start gap-3 sm:gap-3.5 overflow-x-auto no-scrollbar px-1 py-1.5"
          aria-label="Radio categories"
        >
          {RADIO_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id && !searchQuery.trim();
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setLocalQuery('');
                  onSelectCategory(cat.id);
                }}
                className="group flex flex-col items-center gap-1.5 shrink-0 min-w-[54px] sm:min-w-[58px] focus:outline-none"
                aria-label={cat.label}
                title={cat.label}
              >
                <span
                  className={`w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-full flex items-center justify-center transition-all ${
                    active ? 'crystal-orb-active scale-105' : 'crystal-orb group-hover:scale-105'
                  }`}
                >
                  <RadioCategoryLogo category={cat.id} className="w-8 h-8 sm:w-9 sm:h-9 relative z-10" />
                </span>
                <span
                  className={`text-[11px] leading-tight whitespace-nowrap tracking-[-0.01em] ${
                    active ? 'font-extrabold text-amber-900 dark:text-amber-200' : 'font-semibold text-[#0F172A]'
                  }`}
                >
                  {cat.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* COSMIC RADIO FM TUNER DECK + LIVE STATIONS DIRECTORY */}
      <div className="grid grid-cols-1 min-[900px]:grid-cols-12 gap-4 lg:gap-6 items-start">
        <section
          onWheel={handleStageWheel}
          onTouchStart={handleStageTouchStart}
          onTouchEnd={handleStageTouchEnd}
          className="order-1 min-[900px]:col-span-5 min-[900px]:sticky min-[900px]:top-2.5 relative rounded-[1.75rem] sm:rounded-[2rem] overflow-visible p-3.5 sm:p-4 border border-white/65 shadow-[0_24px_56px_-18px_rgba(15,23,42,0.52)] transition-all duration-[1200ms] touch-pan-x"
          style={{ background: activeTheme.deckBg }}
          aria-label="Live FM Radio Tuner Deck — Scroll or swipe to change channel"
        >
          <div className="relative z-10 space-y-2.5 sm:space-y-3 text-white">
            {/* Top Frequency Readout + Favorite + Single Expandable FX + 120+ Themes */}
            <div className="flex items-center justify-between gap-2">
              <div className="leading-tight min-w-0 pl-1">
                <div className="flex items-center gap-1.5 text-[11px] font-mono font-extrabold text-cyan-200 tracking-wider whitespace-nowrap">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isPlaying ? 'bg-emerald-400 animate-pulse' : 'bg-amber-300'
                    }`}
                  />
                  <span>{displayStation ? formatCleanRadioSourceLabel(displayStation) : '98.3 FM'}</span>
                  <span className="text-white/50">·</span>
                  <span>LIVE</span>
                </div>
                <div className="text-[10px] font-semibold text-white/75 truncate">
                  {activeTheme.name} · Swipe to tune
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {displayStation && (
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(displayStation.id)}
                    className="flex flex-col items-center gap-0.5 group"
                    aria-label={isFav ? 'Remove favorite station' : 'Save favorite station'}
                    title={isFav ? 'Favorited' : 'Favorite Station'}
                  >
                    <span
                      className={`w-10 h-10 rounded-full flex items-center justify-center transition-transform ${
                        isFav ? 'vision-3d-orb-active text-rose-300' : 'vision-3d-orb text-white'
                      }`}
                    >
                      <Heart className={`w-4 h-4 mx-icon-shadow ${isFav ? 'fill-current' : ''}`} />
                    </span>
                    <span className="text-[9px] font-bold text-white/80">Fav</span>
                  </button>
                )}

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setSleepMenuOpen((v) => !v)}
                    className="flex flex-col items-center gap-0.5 group"
                    aria-label="Radio Sleep Timer"
                    title="RadioDroid Sleep Timer (Auto-Pause FM)"
                  >
                    <span
                      className={`w-10 h-10 rounded-full flex items-center justify-center group-hover:scale-105 transition-transform ${
                        radioSleepSec > 0
                          ? 'vision-3d-orb-active text-amber-200'
                          : 'vision-3d-orb text-white'
                      }`}
                    >
                      <Moon className="w-4 h-4 mx-icon-shadow" />
                    </span>
                    <span className="text-[9px] font-extrabold text-white/85 font-mono">
                      {radioSleepSec > 0 ? formatSleepTimerRemaining(radioSleepSec) : 'Sleep'}
                    </span>
                  </button>
                  {sleepMenuOpen && (
                    <div className="absolute right-0 top-[calc(100%+6px)] z-30 w-36 rounded-2xl bg-slate-950/92 border border-white/25 backdrop-blur-xl p-1.5 shadow-xl space-y-1">
                      {[15, 30, 45, 60].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => {
                            setRadioSleepSec(mins * 60);
                            setSleepMenuOpen(false);
                            setFxFeedback(`Radio Sleep Timer · ${mins}m`);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-bold text-white hover:bg-white/15 flex items-center justify-between"
                        >
                          <span>{mins} min</span>
                          <span className="text-[10px] text-cyan-300">Auto-off</span>
                        </button>
                      ))}
                      {radioSleepSec > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setRadioSleepSec(0);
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

                <AcousticFxButton
                  activePresetId={eqPresetId}
                  onSelectPreset={handlePickEq}
                  ariaLabel="Radio Sound FX"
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
                  <span className="text-[9px] font-extrabold text-white/85">Themes</span>
                </button>
              </div>
            </div>

            {/* ROTATING HEADPHONE DISC + COSMIC WINGS */}
            <CosmicMusicStage
              artworkUrl={displayStation?.favicon}
              title={displayStation?.name || 'India Live FM Radio'}
              isPlaying={isPlaying}
              preset={activePreset}
              theme={activeTheme}
              wingStyleIndex={wingStyleIndex}
              compact={true}
            />

            {/* Station Name & Live Status */}
            <div className="text-center space-y-1 px-2">
              <h2 className="text-base sm:text-xl font-extrabold text-white leading-tight line-clamp-1 tracking-tight drop-shadow">
                {displayStation?.name || 'India Live FM Radio'}
              </h2>
              <p className="text-xs font-semibold text-white/80 line-clamp-1">
                {displayStation
                  ? `${displayStation.category} · ${displayStation.language}${
                      displayStation.viewsLabel ? ` · ${displayStation.viewsLabel}` : ''
                    }`
                  : 'Hindi, Pakistani Music, Hindi Bhakti, Ghazal, News & YouTube Live'}
              </p>
              <div className="text-[11px] font-mono font-bold text-cyan-200/95 h-4 truncate">
                {statusMessage ||
                  fxFeedback ||
                  (isBuffering
                    ? 'Connecting instant HD audio...'
                    : `${activePreset.label} · ${
                        currentStationIdx >= 0
                          ? `CH ${currentStationIdx + 1}/${stations.length}`
                          : 'Ready'
                      }`)}
              </div>
            </div>

            {/* Visual Analog FM Frequency Dial Strip */}
            <div className="px-2 py-0.5">
              <div className="flex items-end justify-between gap-[3px] h-5 opacity-80" aria-hidden="true">
                {Array.from({ length: 29 }).map((_, idx) => {
                  const activeTick =
                    stations.length > 0 && currentStationIdx >= 0
                      ? Math.round((currentStationIdx / Math.max(1, stations.length - 1)) * 28)
                      : 14;
                  const isCenter = idx === activeTick;
                  const isMajor = idx % 4 === 0;
                  return (
                    <span
                      key={idx}
                      className={`flex-1 rounded-full transition-all duration-300 ${
                        isCenter
                          ? 'h-5 bg-cyan-300 shadow-[0_0_10px_rgba(34,211,238,0.95)]'
                          : isMajor
                            ? 'h-3 bg-white/55'
                            : 'h-1.5 bg-white/25'
                      }`}
                    />
                  );
                })}
              </div>
              <div className="flex justify-between text-[9.5px] font-mono text-white/60 pt-1">
                <span>88.0</span>
                <span>93.5</span>
                <span>98.3</span>
                <span>104.0</span>
                <span>108.8 MHz</span>
              </div>
            </div>

            {/* SYMMETRICAL 3D VISION TRANSPORT ORBS */}
            <div className="flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={onPrevStation}
                className="w-11 h-11 rounded-full vision-3d-orb text-white flex items-center justify-center shrink-0"
                aria-label="Previous radio station"
                title="Previous Station"
              >
                <SkipBack className="w-4 h-4 fill-current mx-icon-shadow" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (activeStation) {
                    onTogglePlay();
                  } else if (orderedStations[0]) {
                    onPlayStation(orderedStations[0]);
                  }
                }}
                className="w-14 h-14 rounded-full vision-3d-orb-active text-white flex items-center justify-center shrink-0"
                aria-label={isPlaying ? 'Pause radio' : 'Play radio'}
                title={isPlaying ? 'Pause' : 'Play Live Radio'}
              >
                {isBuffering ? (
                  <Loader2 className="w-6 h-6 animate-spin mx-icon-shadow" />
                ) : isPlaying ? (
                  <Pause className="w-6 h-6 fill-current mx-icon-shadow" />
                ) : (
                  <Play className="w-6 h-6 fill-current ml-0.5 mx-icon-shadow" />
                )}
              </button>

              <button
                type="button"
                onClick={onNextStation}
                className="w-11 h-11 rounded-full vision-3d-orb text-white flex items-center justify-center shrink-0"
                aria-label="Next radio station"
                title="Next Station"
              >
                <SkipForward className="w-4 h-4 fill-current mx-icon-shadow" />
              </button>
            </div>

            {/* CLEAN VOLUME ORB CONSOLE (No cluttered 12-button FX grid!) */}
            <div className="pt-2 border-t border-white/20 flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => onChangeVolume(volume === 0 ? 85 : 0)}
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center shrink-0 ${
                  volume === 0 ? 'vision-3d-orb-active text-rose-300' : 'vision-3d-orb text-white'
                }`}
                aria-label="Toggle radio mute"
              >
                {volume === 0 ? (
                  <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 mx-icon-shadow" />
                ) : volume < 45 ? (
                  <Volume1 className="w-3.5 h-3.5 sm:w-4 sm:h-4 mx-icon-shadow" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 mx-icon-shadow" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onChangeVolume(Math.max(0, volume - 10))}
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full vision-3d-orb text-white flex items-center justify-center shrink-0"
                aria-label="Volume down"
              >
                <Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5 mx-icon-shadow" />
              </button>
              <div className="relative flex-1 flex items-center h-8 min-w-[60px]">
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
                  onChange={(e) => onChangeVolume(Number(e.target.value))}
                  aria-label="Radio volume"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
              <button
                type="button"
                onClick={() => onChangeVolume(Math.min(100, volume + 10))}
                className="w-7 h-7 sm:w-8 sm:h-8 rounded-full vision-3d-orb text-white flex items-center justify-center shrink-0"
                aria-label="Volume up"
              >
                <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5 mx-icon-shadow" />
              </button>
              <span className="text-[11px] font-mono tabular-nums font-extrabold text-white/90 min-w-[32px] text-right shrink-0">
                {volume}%
              </span>
            </div>
          </div>
        </section>

        {/* LIVE STATIONS DIRECTORY */}
        <div className="order-2 min-[900px]:col-span-7 space-y-4 min-w-0">
          <section className="crystal-sheer rounded-3xl p-2.5 sm:p-4 space-y-1.5">
            <div className="px-2 pb-2 flex items-center justify-between gap-2 border-b border-white/35">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-[#0F172A] truncate">
                  {searchQuery.trim()
                    ? `Radio Results · ${searchQuery}`
                    : selectedCategory === 'Bhakti'
                      ? 'Hindi Bhakti Live Audio'
                      : selectedCategory === 'YouTube Live'
                        ? 'YouTube Live Audio'
                        : `${selectedCategory} Live Audio`}
                </h3>
                <p className="text-[11px] text-slate-700 truncate">
                  {selectedCategory === 'Bhakti'
                    ? '100% Hindi Bhakti · Aastha, Sanskar, Shraddha, AIR & YouTube Live Audio'
                    : selectedCategory === 'Pakistani Music'
                      ? 'Pakistan Live FM · Coke Studio, Sufi, Urdu Ghazal & YouTube Live'
                      : selectedCategory === 'YouTube Live'
                        ? 'High-View Live Audio Channels · Music, Hindi Bhakti, News & Ghazal'
                        : 'Hindi First · All India Radio · YouTube Live Audio & Pakistani Music'}
                </p>
              </div>
              <span className="text-xs text-slate-700 tabular-nums font-semibold shrink-0">
                {isLoading ? 'Tuning...' : `${orderedStations.length} live`}
              </span>
            </div>

            {pinnedFavCount > 0 && !isLoading && (
              <div className="px-2 py-1 flex items-center justify-between text-[10.5px] font-semibold text-amber-900 dark:text-amber-200">
                <span className="inline-flex items-center gap-1">
                  <Pin className="w-3 h-3 text-rose-600" />
                  <span>Pinned Favorites at Top ({pinnedFavCount}) · Tap ↑ or drag to reorder</span>
                </span>
              </div>
            )}

            {isLoading ? (
              <div className="space-y-2 pt-1">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div key={idx} className="flex items-center gap-3 p-2 rounded-2xl animate-pulse">
                    <div className="w-12 h-12 rounded-full bg-white/25 shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 bg-white/25 rounded w-2/3" />
                      <div className="h-3 bg-white/16 rounded w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : orderedStations.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-700">
                No live radio stations matched. Try another Hindi, AIR, Bhakti, or Ghazal search.
              </div>
            ) : (
              <div className="divide-y divide-white/25">
                {orderedStations.map((station, idx) => {
                  const isCurrent = activeStation?.id === station.id;
                  const fav = favoriteIds.has(station.id);
                  const cleanSource = formatCleanRadioSourceLabel(station);
                  return (
                    <div
                      key={station.id}
                      draggable={fav}
                      onDragStart={() => {
                        if (fav) setDraggedFavId(station.id);
                      }}
                      onDragOver={(e) => {
                        if (fav && draggedFavId && draggedFavId !== station.id) {
                          e.preventDefault();
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (fav && draggedFavId && draggedFavId !== station.id) {
                          onReorderFavorites(draggedFavId, station.id);
                        }
                        setDraggedFavId(null);
                      }}
                      onDragEnd={() => setDraggedFavId(null)}
                      className={`py-2.5 px-1.5 sm:px-2 rounded-2xl flex items-center gap-2 sm:gap-2.5 transition-colors ${
                        isCurrent
                          ? 'bg-white/26'
                          : fav
                            ? 'bg-amber-200/12 hover:bg-white/16'
                            : 'hover:bg-white/14'
                      } ${draggedFavId === station.id ? 'opacity-60' : ''}`}
                    >
                      {fav && (
                        <span
                          className="text-slate-600 cursor-grab active:cursor-grabbing shrink-0 hidden sm:flex items-center"
                          title="Drag to reorder favorite"
                          aria-hidden="true"
                        >
                          <GripVertical className="w-3.5 h-3.5" />
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => onPlayStation(station)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <div
                          className="relative w-12 h-12 rounded-full shrink-0 flex items-center justify-center text-white font-mono text-[9px] font-extrabold text-center leading-[1.08] px-1 border border-white/75 shadow-[0_8px_18px_-6px_rgba(14,116,144,0.42)] overflow-hidden"
                          style={{
                            background: `linear-gradient(135deg, ${station.accentFrom}, ${station.accentTo})`,
                          }}
                        >
                          {station.favicon ? (
                            <img
                              src={station.favicon}
                              alt=""
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="leading-tight tracking-tight">
                              {station.sourceType === 'air'
                                ? 'AIR'
                                : station.sourceType === 'youtube-live'
                                  ? '24×7'
                                  : /^\d{2,3}\.\d/.test(station.frequency)
                                    ? station.frequency.replace(/\s*FM/i, '')
                                    : 'LIVE'}
                            </span>
                          )}
                          {isCurrent && (
                            <div className="absolute inset-0 bg-slate-950/45 flex items-center justify-center">
                              {isBuffering ? (
                                <Loader2 className="w-4 h-4 animate-spin text-white" />
                              ) : (
                                <LiveSignalBars active={isPlaying} />
                              )}
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {fav && (
                              <span
                                className="text-[9.5px] font-mono font-extrabold text-rose-600 shrink-0"
                                title="Pinned Favorite"
                              >
                                #{idx + 1}
                              </span>
                            )}
                            <span
                              className={`text-[13.5px] sm:text-sm font-bold truncate ${
                                isCurrent ? 'text-amber-950' : 'text-[#0F172A]'
                              }`}
                            >
                              {station.name}
                            </span>
                          </div>
                          <div className="text-xs text-slate-700 truncate mt-0.5">
                            {cleanSource} · {station.language}
                            {station.viewsLabel ? ` · ${station.viewsLabel}` : ''} · {station.tagline}
                          </div>
                        </div>
                      </button>

                      {fav && idx > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => onMoveFavorite(station.id, 'up')}
                            className="w-8 h-8 rounded-full crystal-orb text-slate-700 flex items-center justify-center shrink-0"
                            aria-label={`Move ${station.name} up`}
                            title="Move up"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onPromoteFavoriteTop(station.id)}
                            className="w-8 h-8 rounded-full crystal-orb-active text-amber-950 flex items-center justify-center shrink-0"
                            aria-label={`Push ${station.name} to #1 top`}
                            title="Push to #1 Top"
                          >
                            <ArrowUpToLine className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => onToggleFavorite(station.id)}
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                          fav ? 'crystal-orb-active text-rose-600' : 'crystal-orb text-slate-700'
                        }`}
                        aria-label={fav ? `Remove ${station.name} from favorites` : `Favorite ${station.name}`}
                        title={fav ? 'Favorited (Pinned at Top)' : 'Favorite & Pin to Top'}
                      >
                        <Heart className={`w-3.5 h-3.5 ${fav ? 'fill-current' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          isCurrent ? onTogglePlay() : onPlayStation(station)
                        }
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                          isCurrent && isPlaying
                            ? 'crystal-orb-active text-amber-950'
                            : 'crystal-orb text-[#0F172A]'
                        }`}
                        aria-label={isCurrent && isPlaying ? `Pause ${station.name}` : `Play ${station.name}`}
                      >
                        {isCurrent && isBuffering ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : isCurrent && isPlaying ? (
                          <Pause className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
