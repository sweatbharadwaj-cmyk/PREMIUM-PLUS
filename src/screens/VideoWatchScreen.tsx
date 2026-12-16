import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  EyeOff,
  FastForward,
  Headphones,
  ListMusic,
  ListPlus,
  Lock,
  LockOpen,
  Maximize,
  Minimize,
  Pause,
  Play,
  RefreshCw,
  Rewind,
  Shield,
  SkipForward,
  Sun,
  Timer,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { useAppController } from "../context/AppStateContext";
import { fallbackVideoThumb, formatTimecode, normalizeMediaThumb } from "../model/mediaModels";
import {
  CrystalPill,
  CrystalSparkleOverlay,
  CrystalSparkleStar,
  VideoFeedCard,
} from "../components/CrystalSurfaces";
import {
  RAINBOW_CRYSTAL_RIM,
  crystalGlassSheenGradient,
  glossyJewelBaseGradient,
  hexWithAlpha,
} from "../theme/globalThemeCatalog";

const SPEED_CYCLE = [0.75, 1.0, 1.25, 1.5, 1.75, 2.0, 2.5];
const ASPECT_CYCLE: Array<"fit" | "fill" | "stretch"> = ["fit", "fill", "stretch"];

type DragAxis = "NONE" | "BRIGHTNESS" | "VOLUME" | "SEEK";

const MxHudCrystalPill: React.FC<{
  text: string;
  highlighted: boolean;
  onClick: () => void;
  accentPrimary: string;
  accentSecondary?: string;
  icon?: React.ReactNode;
  testId?: string;
}> = ({ text, highlighted, onClick, accentPrimary, accentSecondary = accentPrimary, icon, testId }) => (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
    data-testid={testId}
    className="relative inline-flex min-h-[34px] cursor-pointer items-center justify-center rounded-full p-[1.3px] transition active:scale-95"
    style={{
      background: highlighted
        ? RAINBOW_CRYSTAL_RIM
        : "linear-gradient(135deg, rgba(255,255,255,0.68), rgba(255,255,255,0.22), rgba(255,255,255,0.55))",
      boxShadow: highlighted ? `0 4px 14px ${hexWithAlpha(accentPrimary, 0.45)}` : "0 2px 8px rgba(0,0,0,0.35)",
    }}
  >
    {highlighted && <CrystalSparkleStar size={8} className="absolute -top-1 left-1.5 z-20" />}
    <span
      className="relative flex h-full w-full items-center gap-1 overflow-hidden rounded-full px-2.5 py-1 text-[11px] font-bold text-white"
      style={{
        background: highlighted
          ? glossyJewelBaseGradient(accentPrimary, accentSecondary)
          : "linear-gradient(180deg, rgba(30,41,59,0.78) 0%, rgba(15,23,42,0.86) 100%)",
      }}
    >
      <span
        className="pointer-events-none absolute inset-x-1 top-[1.5px] h-[46%] rounded-full"
        style={{
          background: "linear-gradient(180deg, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.06) 80%, transparent 100%)",
        }}
      />
      <span className="relative z-10 flex items-center gap-1">
        {icon}
        <span>{text}</span>
      </span>
    </span>
  </button>
);

const MxHudCircleButton: React.FC<{
  onClick: () => void;
  ariaLabel: string;
  title?: string;
  testId?: string;
  sizeClass?: string;
  children: React.ReactNode;
}> = ({ onClick, ariaLabel, title, testId, sizeClass = "h-9 w-9", children }) => (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation();
      onClick();
    }}
    data-testid={testId}
    title={title}
    aria-label={ariaLabel}
    className={`relative flex ${sizeClass} shrink-0 cursor-pointer items-center justify-center rounded-full text-white transition active:scale-90`}
    style={{
      background: "linear-gradient(180deg, rgba(30,41,59,0.72) 0%, rgba(15,23,42,0.82) 100%)",
      border: "1px solid rgba(255,255,255,0.45)",
      boxShadow: "0 2px 10px rgba(0,0,0,0.35)",
    }}
  >
    <span
      className="pointer-events-none absolute inset-x-[12%] top-[6%] h-[42%] rounded-full"
      style={{
        background: "linear-gradient(180deg, rgba(255,255,255,0.35) 0%, transparent 100%)",
      }}
    />
    <span className="relative z-10 flex items-center justify-center">{children}</span>
  </button>
);

const MxVerticalMeterHud: React.FC<{
  icon: React.ReactNode;
  value: number;
  label: string;
}> = ({ icon, value, label }) => (
  <div
    className="rounded-[20px] p-[1.3px] shadow-2xl"
    style={{ background: RAINBOW_CRYSTAL_RIM }}
  >
    <div
      className="flex flex-col items-center gap-2 rounded-[18.7px] px-3 py-3.5 text-white"
      style={{ backgroundColor: "rgba(15,23,42,0.88)" }}
    >
      {icon}
      <div className="relative h-24 w-2 overflow-hidden rounded-full bg-white/25">
        <div
          className="absolute inset-x-0 bottom-0 rounded-full"
          style={{
            height: `${Math.min(100, Math.max(0, value * 100))}%`,
            background: RAINBOW_CRYSTAL_RIM,
          }}
        />
      </div>
      <span className="text-[11px] font-bold">{label}</span>
    </div>
  </div>
);

export const VideoWatchScreen: React.FC = () => {
  const {
    state,
    playback,
    attachVideoElement,
    attachEmbedContainer,
    minimizePlayer,
    closePlayer,
    toggleUnifiedPlayPause,
    seekUnifiedTo,
    seekUnifiedRelative,
    setBoostSpeed,
    unmuteEmbedFallback,
    getVideoTasteReason,
    selectStreamQuality,
    playNextRelatedVideo,
    retryActiveStream,
    openVideo,
    switchToAudioMode,
    toggleQueueItem,
    blockChannel,
    updateMediaPrefs,
    setSleepTimerMinutes,
  } = useAppController();

  const video = state.activeVideo;
  const theme = state.activeTheme;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isLocked, setIsLocked] = useState(false);
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [showLandscapeUpNext, setShowLandscapeUpNext] = useState(false);
  const [brightnessLevel, setBrightnessLevel] = useState(() =>
    Math.min(1, Math.max(0.2, state.mediaPrefs.brightness))
  );
  const [volumeLevel, setVolumeLevel] = useState(() =>
    Math.min(1, Math.max(0, state.mediaPrefs.volume))
  );

  const [dragAxis, setDragAxis] = useState<DragAxis>("NONE");
  const [scrubDeltaMs, setScrubDeltaMs] = useState(0);
  const [scrubStartPosMs, setScrubStartPosMs] = useState(0);
  const [quickHudBadge, setQuickHudBadge] = useState<string | null>(null);

  const gestureStateRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
    axis: DragAxis;
    scrubDelta: number;
    scrubStart: number;
    bright: number;
    vol: number;
    longPressTimer: number | null;
    longPressed: boolean;
    lastTapAt: number;
    lastTapX: number;
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
    axis: "NONE",
    scrubDelta: 0,
    scrubStart: 0,
    bright: brightnessLevel,
    vol: volumeLevel,
    longPressTimer: null,
    longPressed: false,
    lastTapAt: 0,
    lastTapX: 0,
  });

  // Sync Browser Fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs) setShowLandscapeUpNext(false);
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Auto-hide Banana Player HUD while playing
  useEffect(() => {
    if (showControls && playback.isPlaying && !showQualityMenu && !showLandscapeUpNext && dragAxis === "NONE") {
      const id = window.setTimeout(() => setShowControls(false), 3600);
      return () => window.clearTimeout(id);
    }
  }, [showControls, playback.isPlaying, showQualityMenu, showLandscapeUpNext, dragAxis]);

  // Keep Banana Player HUD open when paused or waiting to play (never leave raw embed exposed)
  useEffect(() => {
    if (!playback.isPlaying && !playback.isBuffering && !state.streamError && !playback.errorMessage) {
      setShowControls(true);
    }
  }, [playback.isPlaying, playback.isBuffering, state.streamError, playback.errorMessage]);

  // Quick badge auto clear
  useEffect(() => {
    if (!quickHudBadge) return;
    const id = window.setTimeout(() => setQuickHudBadge(null), 950);
    return () => window.clearTimeout(id);
  }, [quickHudBadge]);

  // Reset boost on unmount
  useEffect(() => {
    return () => setBoostSpeed(false);
  }, [setBoostSpeed]);

  const toggleFullscreen = async () => {
    const el = stageRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    } else if (el.requestFullscreen) {
      try {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } catch {
        setIsFullscreen((prev) => !prev);
      }
    } else {
      setIsFullscreen((prev) => !prev);
    }
  };

  const exitFullscreen = async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    }
    setIsFullscreen(false);
    setShowLandscapeUpNext(false);
  };

  const stageThumb = useMemo(() => {
    if (!video) return "";
    return normalizeMediaThumb(video.thumbnail, video.id);
  }, [video]);
  const [backdropSrc, setBackdropSrc] = useState(stageThumb);
  useEffect(() => {
    setBackdropSrc(stageThumb);
  }, [stageThumb]);

  if (!video) return null;

  const isEmbedMode = state.playbackSourceMode === "embed" && state.embedSession?.mode === "VIDEO";
  const qualities = state.activeManifest?.qualities || [];
  const errMsg = state.streamError || playback.errorMessage;
  const aspectLabel =
    state.mediaPrefs.aspectMode === "fill"
      ? "ZOOM"
      : state.mediaPrefs.aspectMode === "stretch"
      ? "STRETCH"
      : "FIT";
  const objectFitClass =
    state.mediaPrefs.aspectMode === "fill"
      ? "object-cover"
      : state.mediaPrefs.aspectMode === "stretch"
      ? "object-fill"
      : "object-contain";

  const embedAspectTransform =
    state.mediaPrefs.aspectMode === "fill"
      ? "scale(1.34)"
      : state.mediaPrefs.aspectMode === "stretch"
      ? "scaleX(1.24)"
      : "scale(1)";

  const totalMs = Math.max(1, playback.durationMs);
  const scrubTargetMs = Math.min(totalMs, Math.max(0, scrubStartPosMs + scrubDeltaMs));
  const scrubDeltaSec = Math.floor(scrubDeltaMs / 1000);
  const sleepActive = state.playerSleepRemainingSec > 0;
  const queueIds = new Set(state.savedQueue.map((q) => q.id));
  const inQueue = queueIds.has(video.id);

  const clearLongPress = () => {
    if (gestureStateRef.current.longPressTimer) {
      window.clearTimeout(gestureStateRef.current.longPressTimer);
      gestureStateRef.current.longPressTimer = null;
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const g = gestureStateRef.current;
    g.pointerId = e.pointerId;
    g.startX = e.clientX;
    g.startY = e.clientY;
    g.lastX = e.clientX;
    g.lastY = e.clientY;
    g.moved = false;
    g.axis = "NONE";
    g.scrubDelta = 0;
    g.scrubStart = playback.currentPositionMs;
    g.bright = brightnessLevel;
    g.vol = volumeLevel;
    g.longPressed = false;

    clearLongPress();
    if (!isLocked) {
      g.longPressTimer = window.setTimeout(() => {
        if (!g.moved) {
          g.longPressed = true;
          setBoostSpeed(true);
        }
      }, 480);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureStateRef.current;
    if (g.pointerId !== e.pointerId || isLocked || g.longPressed) return;
    const dx = e.clientX - g.lastX;
    const dy = e.clientY - g.lastY;
    const totalDist = Math.hypot(e.clientX - g.startX, e.clientY - g.startY);
    if (!g.moved && totalDist > 10) {
      g.moved = true;
      clearLongPress();
    }
    if (!g.moved) return;

    const rect = e.currentTarget.getBoundingClientRect();
    if (g.axis === "NONE") {
      if (Math.abs(dx) > Math.abs(dy) * 1.15) g.axis = "SEEK";
      else if (e.clientX - rect.left < rect.width / 2) g.axis = "BRIGHTNESS";
      else g.axis = "VOLUME";
      setDragAxis(g.axis);
      setScrubStartPosMs(g.scrubStart);
    }

    if (g.axis === "BRIGHTNESS") {
      const delta = -dy / Math.max(180, rect.height * 0.72);
      g.bright = Math.min(1, Math.max(0.15, g.bright + delta));
      setBrightnessLevel(g.bright);
    } else if (g.axis === "VOLUME") {
      const delta = -dy / Math.max(180, rect.height * 0.72);
      g.vol = Math.min(1, Math.max(0, g.vol + delta));
      setVolumeLevel(g.vol);
      updateMediaPrefs((p) => ({ ...p, volume: g.vol }));
    } else if (g.axis === "SEEK") {
      const msPerPx = isFullscreen ? 120 : 150;
      g.scrubDelta += Math.round(dx * msPerPx);
      setScrubDeltaMs(g.scrubDelta);
    }

    g.lastX = e.clientX;
    g.lastY = e.clientY;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureStateRef.current;
    if (g.pointerId !== e.pointerId) return;
    g.pointerId = null;
    clearLongPress();

    if (g.longPressed) {
      setBoostSpeed(false);
      g.longPressed = false;
      return;
    }

    if (g.axis !== "NONE") {
      if (g.axis === "BRIGHTNESS") {
        updateMediaPrefs((p) => ({ ...p, brightness: g.bright }));
      } else if (g.axis === "SEEK" && g.scrubDelta !== 0) {
        const target = Math.min(totalMs, Math.max(0, g.scrubStart + g.scrubDelta));
        seekUnifiedTo(target);
      }
      g.axis = "NONE";
      setDragAxis("NONE");
      setScrubDeltaMs(0);
      return;
    }

    if (!g.moved) {
      const now = Date.now();
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      const isDoubleTap = now - g.lastTapAt < 280 && Math.abs(e.clientX - g.lastTapX) < 80;
      if (isDoubleTap && !isLocked) {
        g.lastTapAt = 0;
        if (relX < rect.width / 2) {
          seekUnifiedRelative(-10_000);
          setQuickHudBadge("-10s");
        } else {
          seekUnifiedRelative(10_000);
          setQuickHudBadge("+10s");
        }
      } else {
        g.lastTapAt = now;
        g.lastTapX = e.clientX;
        if (showQualityMenu) setShowQualityMenu(false);
        else if (showLandscapeUpNext) setShowLandscapeUpNext(false);
        else setShowControls((s) => !s);
      }
    }
  };

  return (
    <div
      aria-hidden={state.isPlayerMinimized}
      className={
        state.isPlayerMinimized
          ? "pointer-events-none fixed left-0 top-0 -z-20 h-[200px] w-[356px] overflow-hidden opacity-0"
          : "fixed inset-0 z-50 flex flex-col overflow-hidden"
      }
      style={{ backgroundColor: isFullscreen ? "#000000" : theme.pageBgStart }}
    >
      {/* BANANA PLAYER STAGE (Unified Direct + Chromeless Engine) */}
      <div
        ref={stageRef}
        className={`relative w-full select-none overflow-hidden bg-black ${
          isFullscreen ? "h-full flex-1" : "mx-auto aspect-video max-h-[55vh] max-w-[960px]"
        }`}
      >
        {isEmbedMode && state.embedSession ? (
          <div
            key={`${state.embedSession.videoId}_${state.embedSession.nonce}`}
            className="pointer-events-none h-full w-full overflow-hidden transition-transform duration-200"
            style={{
              filter: `brightness(${brightnessLevel})`,
              transform: embedAspectTransform,
            }}
          >
            <div ref={attachEmbedContainer} className="h-full w-full" />
          </div>
        ) : (
          <video
            ref={attachVideoElement}
            playsInline
            className={`h-full w-full ${objectFitClass}`}
            style={{ filter: `brightness(${brightnessLevel})` }}
          />
        )}

        {/* Crisp thumbnail backdrop while resolving, initial buffering, or waiting to start embed */}
        {(state.isResolvingStream ||
          (playback.currentPositionMs === 0 && !playback.isPlaying && !errMsg && (playback.isBuffering || isEmbedMode))) && (
          <div className="pointer-events-none absolute inset-0">
            <img
              src={backdropSrc}
              alt={video.title}
              onError={() => {
                const fb = fallbackVideoThumb(video.id);
                if (backdropSrc !== fb) setBackdropSrc(fb);
              }}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-black/40" />
          </div>
        )}

        {/* Frosted Banana pause scrim in embed mode so native YouTube pause clutter stays hidden */}
        {isEmbedMode && !playback.isPlaying && playback.currentPositionMs > 0 && !playback.isBuffering && !errMsg && (
          <div className="pointer-events-none absolute inset-0 bg-black/45 backdrop-blur-[3px]" />
        )}

        {/* Full Banana Player MX Gesture Layer (Always active in Direct & Banana Cinema mode) */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          data-testid="banana_gesture_stage"
          className="absolute inset-0 touch-none"
        />

        {/* Muted Autoplay Recovery Pill when Browser Requires Gesture */}
        {isEmbedMode && state.isEmbedMutedFallback && !errMsg && (
          <div className="absolute bottom-14 left-1/2 z-20 -translate-x-1/2">
            <MxHudCrystalPill
              text="Tap for Sound"
              highlighted={true}
              accentPrimary={theme.accentPrimary}
              accentSecondary={theme.accentSecondary}
              icon={<VolumeX className="h-3.5 w-3.5" />}
              onClick={unmuteEmbedFallback}
              testId="banana_unmute_pill"
            />
          </div>
        )}

        {/* 2.0x Hold Boost Top Pill */}
        {playback.isBoostActive && (
          <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center">
            <div className="relative rounded-full p-[1.3px]" style={{ background: RAINBOW_CRYSTAL_RIM }}>
              <CrystalSparkleStar size={10} className="absolute -top-1 left-2 z-20" />
              <div className="flex items-center gap-1.5 rounded-full bg-slate-900/90 px-3.5 py-1.5 text-xs font-bold text-white">
                <Zap className="h-4 w-4 text-amber-400" />
                <span>2.0x Boost</span>
              </div>
            </div>
          </div>
        )}

        {/* MX Vertical Brightness Meter */}
        {dragAxis === "BRIGHTNESS" && (
          <div className="pointer-events-none absolute left-4 top-1/2 z-20 -translate-y-1/2">
            <MxVerticalMeterHud
              icon={<Sun className="h-5 w-5" />}
              value={brightnessLevel}
              label={`${Math.round(brightnessLevel * 100)}%`}
            />
          </div>
        )}

        {/* MX Vertical Volume Meter */}
        {dragAxis === "VOLUME" && (
          <div className="pointer-events-none absolute right-4 top-1/2 z-20 -translate-y-1/2">
            <MxVerticalMeterHud
              icon={<Volume2 className="h-5 w-5" />}
              value={volumeLevel}
              label={`${Math.round(volumeLevel * 100)}%`}
            />
          </div>
        )}

        {/* MX Horizontal Scrub Seek Preview Pill */}
        {dragAxis === "SEEK" && (
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2">
            <div className="rounded-[18px] p-[1.3px]" style={{ background: RAINBOW_CRYSTAL_RIM }}>
              <div className="flex flex-col items-center rounded-[16.7px] bg-slate-900/90 px-5 py-2.5 text-white">
                <span className="text-base font-extrabold">
                  {scrubDeltaSec >= 0 ? "+" : "-"}
                  {formatTimecode(Math.abs(scrubDeltaSec))}
                </span>
                <span className="text-xs text-slate-300">
                  {formatTimecode(scrubTargetMs / 1000)} / {formatTimecode(totalMs / 1000)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Quick Double-Tap Skip Badge */}
        {quickHudBadge && dragAxis === "NONE" && (
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2">
            <div className="rounded-full p-[1.3px]" style={{ background: RAINBOW_CRYSTAL_RIM }}>
              <div className="rounded-full bg-slate-900/90 px-5 py-2.5 text-base font-extrabold text-white">
                {quickHudBadge}
              </div>
            </div>
          </div>
        )}

        {/* Buffering / Resolving Loader */}
        {!errMsg && (state.isResolvingStream || playback.isBuffering) && (
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2">
            <div className="h-10 w-10 animate-spin rounded-full border-[3px] border-white border-t-transparent" />
            {state.isResolvingStream && (
              <span className="text-xs font-semibold text-white drop-shadow">Opening Banana Player…</span>
            )}
          </div>
        )}

        {/* Native Retry + Up Next Error Overlay */}
        {errMsg && !state.isResolvingStream && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/90 p-5 text-center text-white">
            <h3 className="text-base font-bold">Stream could not be loaded</h3>
            <p className="mt-1.5 max-w-md text-xs text-slate-300">{errMsg}</p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <CrystalPill
                label="Retry"
                selected={true}
                theme={theme}
                onClick={retryActiveStream}
                testId="player_retry_btn"
                leadingIcon={<RefreshCw className="h-4 w-4 text-white" />}
              />
              {(state.relatedVideos.length > 0 || state.savedQueue.length > 0) && (
                <CrystalPill
                  label="Up Next"
                  selected={false}
                  theme={theme}
                  onClick={playNextRelatedVideo}
                  testId="player_error_up_next_btn"
                  leadingIcon={<SkipForward className="h-4 w-4" />}
                />
              )}
              <MxHudCircleButton
                onClick={() => (isFullscreen ? exitFullscreen() : minimizePlayer())}
                ariaLabel="Close error overlay"
                testId="player_error_minimize_btn"
                sizeClass="h-11 w-11"
              >
                <X className="h-5 w-5" />
              </MxHudCircleButton>
            </div>
          </div>
        )}

        {/* BANANA CRYSTAL MX CINEMA HUD CONTROLS (Always rendered regardless of stream mode) */}
        {showControls && !errMsg && dragAxis === "NONE" && (
          <div
            onClick={() => setShowControls(false)}
            className="absolute inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-4"
            style={{
              background:
                "linear-gradient(180deg, rgba(9,13,22,0.72) 0%, rgba(9,13,22,0.12) 50%, rgba(9,13,22,0.84) 100%)",
            }}
          >
            {/* TOP BAR */}
            <div className="flex items-center justify-between gap-2" onClick={(e) => e.stopPropagation()}>
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <MxHudCircleButton
                  onClick={() => (isFullscreen ? exitFullscreen() : minimizePlayer())}
                  testId="player_minimize_btn"
                  ariaLabel={isFullscreen ? "Exit fullscreen" : "Minimize player"}
                  sizeClass="h-10 w-10"
                >
                  {isFullscreen ? <Minimize className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
                </MxHudCircleButton>
                {!isLocked && (
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-white">
                      {isFullscreen ? video.title : video.channel}
                    </div>
                    <div className="truncate text-[10px] font-semibold text-amber-200/90">
                      {isFullscreen ? video.channel : "Banana Player · MX Gestures Active"}
                    </div>
                  </div>
                )}
              </div>

              {!isLocked && (
                <div className="flex shrink-0 items-center gap-1.5">
                  {qualities.length > 0 ? (
                    <MxHudCrystalPill
                      text={state.selectedQualityLabel}
                      highlighted={showQualityMenu}
                      accentPrimary={theme.accentPrimary}
                      accentSecondary={theme.accentSecondary}
                      onClick={() => setShowQualityMenu((s) => !s)}
                      testId="player_quality_btn"
                    />
                  ) : (
                    <MxHudCrystalPill
                      text="Banana HD"
                      highlighted={false}
                      accentPrimary={theme.accentPrimary}
                      accentSecondary={theme.accentSecondary}
                      icon={<RefreshCw className="h-3 w-3" />}
                      onClick={retryActiveStream}
                      testId="player_retry_direct_pill"
                    />
                  )}
                  <MxHudCrystalPill
                    text={state.mediaPrefs.sponsorBlock ? "SB On" : "SB Off"}
                    highlighted={state.mediaPrefs.sponsorBlock}
                    accentPrimary={theme.accentPrimary}
                    accentSecondary={theme.accentSecondary}
                    onClick={() => updateMediaPrefs((p) => ({ ...p, sponsorBlock: !p.sponsorBlock }))}
                    icon={<Shield className="h-3.5 w-3.5" />}
                  />
                  <MxHudCircleButton
                    onClick={() => switchToAudioMode(video)}
                    testId="player_audio_mode_btn"
                    title="Audio Mode"
                    ariaLabel="Audio Mode"
                  >
                    <Headphones className="h-4 w-4" />
                  </MxHudCircleButton>
                  {isFullscreen && state.relatedVideos.length > 0 && (
                    <MxHudCircleButton
                      onClick={() => setShowLandscapeUpNext((s) => !s)}
                      testId="player_landscape_up_next_btn"
                      title="Up Next list"
                      ariaLabel="Up Next list"
                    >
                      <ListMusic className="h-4 w-4" />
                    </MxHudCircleButton>
                  )}
                  {!isFullscreen && (
                    <MxHudCircleButton
                      onClick={closePlayer}
                      testId="player_close_btn"
                      ariaLabel="Close player"
                    >
                      <X className="h-4 w-4" />
                    </MxHudCircleButton>
                  )}
                </div>
              )}
            </div>

            {/* CENTER TRANSPORT ROW */}
            {!isLocked && (
              <div
                className="flex items-center justify-center gap-6 sm:gap-9"
                onClick={(e) => e.stopPropagation()}
              >
                <MxHudCircleButton
                  onClick={() => seekUnifiedRelative(-10_000)}
                  ariaLabel="Rewind 10 seconds"
                  sizeClass="h-12 w-12"
                >
                  <Rewind className="h-6 w-6" />
                </MxHudCircleButton>

                <button
                  type="button"
                  onClick={toggleUnifiedPlayPause}
                  data-testid="player_play_pause_btn"
                  aria-label={playback.isPlaying ? "Pause" : "Play"}
                  className="relative flex h-[62px] w-[62px] cursor-pointer items-center justify-center rounded-full p-[1.7px] shadow-2xl transition-transform active:scale-90 sm:h-[68px] sm:w-[68px]"
                  style={{ background: RAINBOW_CRYSTAL_RIM }}
                >
                  <CrystalSparkleOverlay variant="coin" />
                  <span
                    className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full"
                    style={{
                      background: glossyJewelBaseGradient(theme.accentPrimary, theme.accentSecondary),
                    }}
                  >
                    <span
                      className="pointer-events-none absolute inset-x-[10%] top-[6%] h-[46%] rounded-full"
                      style={{
                        background:
                          "linear-gradient(180deg, rgba(255,255,255,0.65) 0%, rgba(255,255,255,0.18) 70%, transparent 100%)",
                      }}
                    />
                    <span className="relative z-10 flex items-center justify-center">
                      {playback.isPlaying ? (
                        <Pause className="h-8 w-8 text-white" />
                      ) : (
                        <Play className="h-8 w-8 translate-x-0.5 text-white" />
                      )}
                    </span>
                  </span>
                </button>

                <MxHudCircleButton
                  onClick={() => seekUnifiedRelative(10_000)}
                  ariaLabel="Forward 10 seconds"
                  sizeClass="h-12 w-12"
                >
                  <FastForward className="h-6 w-6" />
                </MxHudCircleButton>
              </div>
            )}

            {/* BOTTOM CONTROLS ROW */}
            <div className="flex flex-col gap-1.5" onClick={(e) => e.stopPropagation()}>
              {!isLocked ? (
                <>
                  <input
                    type="range"
                    min={0}
                    max={totalMs}
                    value={Math.min(playback.currentPositionMs, totalMs)}
                    onChange={(e) => seekUnifiedTo(Number(e.target.value))}
                    style={{ accentColor: theme.accentPrimary }}
                    className="h-1.5 w-full cursor-pointer rounded-full"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="rounded-full bg-black/45 px-2.5 py-0.5 text-[11px] font-bold backdrop-blur-sm"
                        style={{
                          color: video.isLive ? "#FDA4AF" : "#FFFFFF",
                          border: "1px solid rgba(255,255,255,0.3)",
                        }}
                      >
                        {video.isLive
                          ? "LIVE"
                          : `${formatTimecode(playback.currentPositionMs / 1000)} / ${formatTimecode(
                              totalMs / 1000
                            )}`}
                      </span>
                      <MxHudCrystalPill
                        text={`${state.mediaPrefs.playbackSpeed}x`}
                        highlighted={Math.abs(state.mediaPrefs.playbackSpeed - 1.0) > 0.05}
                        accentPrimary={theme.accentPrimary}
                        accentSecondary={theme.accentSecondary}
                        onClick={() => {
                          const idx = SPEED_CYCLE.findIndex(
                            (s) => Math.abs(s - state.mediaPrefs.playbackSpeed) < 0.05
                          );
                          const next = SPEED_CYCLE[(idx + 1) % SPEED_CYCLE.length];
                          updateMediaPrefs((p) => ({ ...p, playbackSpeed: next }));
                        }}
                      />
                      <MxHudCrystalPill
                        text={aspectLabel}
                        highlighted={state.mediaPrefs.aspectMode !== "fit"}
                        accentPrimary={theme.accentPrimary}
                        accentSecondary={theme.accentSecondary}
                        onClick={() => {
                          const idx = ASPECT_CYCLE.indexOf(state.mediaPrefs.aspectMode);
                          const next = ASPECT_CYCLE[(idx + 1) % ASPECT_CYCLE.length];
                          updateMediaPrefs((p) => ({ ...p, aspectMode: next }));
                        }}
                      />
                    </div>

                    <div className="flex items-center gap-1.5">
                      <MxHudCrystalPill
                        text={sleepActive ? formatTimecode(state.playerSleepRemainingSec) : "Sleep"}
                        highlighted={sleepActive}
                        accentPrimary={theme.accentPrimary}
                        accentSecondary={theme.accentSecondary}
                        icon={<Timer className="h-3.5 w-3.5" />}
                        onClick={() => {
                          const curMin = Math.ceil(state.playerSleepRemainingSec / 60);
                          const nextMin =
                            state.playerSleepRemainingSec <= 0
                              ? 15
                              : curMin <= 15
                              ? 30
                              : curMin <= 30
                              ? 60
                              : 0;
                          setSleepTimerMinutes(nextMin);
                        }}
                      />
                      <MxHudCircleButton
                        onClick={() => setIsLocked(true)}
                        testId="player_lock_btn"
                        ariaLabel="Lock screen"
                      >
                        <LockOpen className="h-4 w-4" />
                      </MxHudCircleButton>
                      <MxHudCircleButton
                        onClick={toggleFullscreen}
                        testId="player_fullscreen_btn"
                        ariaLabel={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                      >
                        {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                      </MxHudCircleButton>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex justify-end">
                  <MxHudCrystalPill
                    text="Unlock"
                    highlighted={true}
                    accentPrimary={theme.accentPrimary}
                    accentSecondary={theme.accentSecondary}
                    icon={<Lock className="h-3.5 w-3.5" />}
                    onClick={() => setIsLocked(false)}
                    testId="player_unlock_btn"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Quality Selector Popup */}
        {showQualityMenu && qualities.length > 0 && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute right-4 top-14 z-30 w-40 rounded-[18px] p-[1.2px] shadow-2xl"
            style={{ background: RAINBOW_CRYSTAL_RIM }}
          >
            <div className="flex flex-col gap-1 rounded-[16.8px] bg-slate-900/95 p-2.5 text-white">
              <div className="px-2 py-0.5 text-[11px] font-semibold text-slate-400">Stream Quality</div>
              {qualities.map((opt) => {
                const selected = opt.label === state.selectedQualityLabel;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => {
                      setShowQualityMenu(false);
                      selectStreamQuality(opt);
                    }}
                    className="flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-xs"
                    style={{
                      backgroundColor: selected ? `${theme.accentPrimary}4D` : "transparent",
                      fontWeight: selected ? 700 : 400,
                    }}
                  >
                    <span>{opt.label}</span>
                    {selected && <Check className="h-4 w-4 text-white" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Fullscreen Slide-In Up Next Drawer */}
        {isFullscreen && showLandscapeUpNext && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-y-0 right-0 z-30 flex w-[300px] flex-col bg-slate-900/92 p-3 text-white backdrop-blur-xl"
            style={{ borderLeft: "1px solid rgba(255,255,255,0.2)" }}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-base font-bold">Up Next</span>
              <MxHudCircleButton
                onClick={() => setShowLandscapeUpNext(false)}
                ariaLabel="Close up next"
              >
                <X className="h-4 w-4" />
              </MxHudCircleButton>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto">
              {state.relatedVideos.map((rel) => (
                <div
                  key={rel.id}
                  onClick={() => {
                    setShowLandscapeUpNext(false);
                    openVideo(rel);
                  }}
                  className="flex cursor-pointer items-center gap-2 rounded-2xl bg-white/10 p-2 hover:bg-white/15"
                >
                  <img
                    src={normalizeMediaThumb(rel.thumbnail, rel.id)}
                    alt={rel.title}
                    className="h-[54px] w-[92px] shrink-0 rounded-xl bg-black object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 text-xs font-semibold text-white">{rel.title}</div>
                    <div className="truncate text-[11px] text-slate-400">{rel.channel}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* PORTRAIT DETAILS + CHAPTERS + UP NEXT */}
      {!isFullscreen && (
        <div className="mx-auto w-full max-w-[720px] flex-1 overflow-y-auto px-4 py-3">
          <div className="flex flex-col gap-3 pb-10">
            {/* Video Info Header Card */}
            <div
              className="rounded-[23px] p-[1.3px]"
              style={{
                background: RAINBOW_CRYSTAL_RIM,
                boxShadow: theme.isDark ? "0 6px 18px rgba(0,0,0,0.4)" : "0 4px 14px rgba(15,23,42,0.08)",
              }}
            >
              <div
                className="rounded-[21.7px] p-3.5"
                style={{ background: crystalGlassSheenGradient(theme) }}
              >
                <h2 className="text-base font-bold leading-snug" style={{ color: theme.textPrimary }}>
                  {video.title}
                </h2>
                <p className="mt-1 text-xs" style={{ color: theme.textSecondary }}>
                  {video.channel} · {video.views} · {video.publishedAt}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <CrystalPill
                    label={inQueue ? "In Queue" : "Watch Later"}
                    selected={inQueue}
                    theme={theme}
                    onClick={() => toggleQueueItem(video)}
                    leadingIcon={
                      inQueue ? (
                        <Check className="h-4 w-4 text-white" />
                      ) : (
                        <ListPlus className="h-4 w-4" style={{ color: theme.accentPrimary }} />
                      )
                    }
                  />
                  <CrystalPill
                    label="Audio Mode"
                    selected={false}
                    theme={theme}
                    onClick={() => switchToAudioMode(video)}
                    leadingIcon={<Headphones className="h-4 w-4" style={{ color: theme.accentPrimary }} />}
                  />
                  <CrystalPill
                    label="Hide Channel"
                    selected={false}
                    theme={theme}
                    onClick={() => blockChannel(video.channel)}
                    leadingIcon={<EyeOff className="h-4 w-4" style={{ color: theme.textSecondary }} />}
                  />
                </div>
              </div>
            </div>

            {/* Chapters */}
            {state.chapters.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="text-sm font-bold" style={{ color: theme.textPrimary }}>
                  Chapters
                </div>
                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                  {state.chapters.map((ch) => (
                    <CrystalPill
                      key={`${ch.startSec}_${ch.title}`}
                      label={`${ch.timeLabel} · ${ch.title}`}
                      selected={false}
                      theme={theme}
                      onClick={() => seekUnifiedTo(ch.startSec * 1000)}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Up Next */}
            {state.relatedVideos.length > 0 && (
              <div className="flex flex-col gap-3">
                <div className="text-sm font-bold" style={{ color: theme.textPrimary }}>
                  Up Next
                </div>
                {state.relatedVideos.map((rel) => (
                  <VideoFeedCard
                    key={rel.id}
                    video={rel}
                    progress={state.watchProgress[rel.id]}
                    inQueue={queueIds.has(rel.id)}
                    tasteReason={getVideoTasteReason(rel)}
                    theme={theme}
                    onPlay={() => openVideo(rel)}
                    onToggleQueue={() => toggleQueueItem(rel)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
