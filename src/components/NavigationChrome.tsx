import React, { useEffect, useState } from "react";
import { Home, Music, Pause, Play, Radio, SkipForward, X } from "lucide-react";
import { RootTab, useAppController } from "../context/AppStateContext";
import { fallbackVideoThumb, normalizeMediaThumb } from "../model/mediaModels";
import {
  RAINBOW_CRYSTAL_RIM,
  crystalGlassSheenGradient,
  getThemeDerivedColors,
  glossyFrostedPillGradient,
  glossyJewelBaseGradient,
  hexWithAlpha,
} from "../theme/globalThemeCatalog";
import { CrystalIconButton, CrystalSparkleOverlay, CrystalSparkleStar } from "./CrystalSurfaces";

const CrystalFourDotIcon: React.FC<{ filled: boolean; className?: string }> = ({
  filled,
  className = "h-5 w-5",
}) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    {[
      { cx: 7.2, cy: 7.2, fill: "#FB7185" },
      { cx: 16.8, cy: 7.2, fill: "#38BDF8" },
      { cx: 7.2, cy: 16.8, fill: "#34D399" },
      { cx: 16.8, cy: 16.8, fill: "#FBBF24" },
    ].map((dot, idx) => (
      <g key={idx}>
        <circle
          cx={dot.cx}
          cy={dot.cy}
          r={filled ? 3.4 : 3.1}
          fill={dot.fill}
          stroke="rgba(255,255,255,0.9)"
          strokeWidth="0.9"
        />
        <circle cx={dot.cx - 0.9} cy={dot.cy - 0.9} r="0.95" fill="rgba(255,255,255,0.8)" />
      </g>
    ))}
  </svg>
);

export const FloatingMiniPlayer: React.FC = () => {
  const {
    state,
    playback,
    expandPlayer,
    selectTab,
    toggleUnifiedPlayPause,
    playNextRelatedVideo,
    nextMusicTrack,
    nextRadioStation,
    closePlayer,
  } = useAppController();

  const theme = state.activeTheme;

  let title = "";
  let subtitle = "";
  let thumbUrl: string | null = null;
  let fallbackUrl: string | null = null;

  if (state.activeVideo) {
    title = state.activeVideo.title;
    subtitle = playback.errorMessage || state.streamError || `Banana Player · ${state.activeVideo.channel}`;
    thumbUrl = normalizeMediaThumb(state.activeVideo.thumbnail, state.activeVideo.id);
    fallbackUrl = fallbackVideoThumb(state.activeVideo.id);
  } else if (state.activeMusicTrack) {
    title = state.activeMusicTrack.title;
    subtitle = playback.errorMessage || `Crystal Music · ${state.activeMusicTrack.channel}`;
    thumbUrl = normalizeMediaThumb(state.activeMusicTrack.thumbnail, state.activeMusicTrack.id);
    fallbackUrl = fallbackVideoThumb(state.activeMusicTrack.id);
  } else if (state.activeRadioStation) {
    title = state.activeRadioStation.name;
    subtitle = playback.errorMessage || `Live FM · ${state.activeRadioStation.frequency}`;
  } else {
    return null;
  }

  const [imgSrc, setImgSrc] = useState(thumbUrl);
  useEffect(() => {
    setImgSrc(thumbUrl);
  }, [thumbUrl]);

  const handleExpand = () => {
    if (state.activeVideo && state.isPlayerMinimized) expandPlayer();
    else if (state.activeMusicTrack) selectTab("MUSIC");
    else if (state.activeRadioStation) selectTab("RADIO");
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (playback.mode === "VIDEO") playNextRelatedVideo();
    else if (playback.mode === "MUSIC") nextMusicTrack();
    else if (playback.mode === "RADIO") nextRadioStation();
  };

  return (
    <div className="mx-auto w-full max-w-[668px] px-3.5 pb-1">
      <div
        onClick={handleExpand}
        data-testid="floating_mini_player"
        className="relative cursor-pointer rounded-[24px] p-[1.4px] shadow-xl"
        style={{ background: RAINBOW_CRYSTAL_RIM }}
      >
        <CrystalSparkleOverlay variant="pill" />
        <div
          className="flex items-center gap-2.5 rounded-[22.6px] px-2.5 py-2 backdrop-blur-xl"
          style={{ background: crystalGlassSheenGradient(theme) }}
        >
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl"
            style={{
              backgroundColor: hexWithAlpha(theme.accentPrimary, 0.22),
              border: "1px solid rgba(255,255,255,0.45)",
            }}
          >
            {imgSrc ? (
              <img
                src={imgSrc}
                alt={title}
                onError={() => {
                  if (fallbackUrl && imgSrc !== fallbackUrl) setImgSrc(fallbackUrl);
                }}
                className="h-full w-full object-cover"
              />
            ) : (
              <Radio className="h-5 w-5" style={{ color: theme.accentPrimary }} />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold" style={{ color: theme.textPrimary }}>
              {title}
            </div>
            <div className="truncate text-xs" style={{ color: theme.textSecondary }}>
              {subtitle}
            </div>
          </div>

          <div onClick={(e) => e.stopPropagation()} className="flex shrink-0 items-center gap-1.5">
            <CrystalIconButton
              onClick={toggleUnifiedPlayPause}
              theme={theme}
              size={40}
              highlighted={true}
              testId="mini_play_pause_btn"
              title={playback.isPlaying ? "Pause" : "Play"}
            >
              {playback.isPlaying ? (
                <Pause className="h-4 w-4 text-white" />
              ) : (
                <Play className="h-4 w-4 translate-x-0.5 text-white" />
              )}
            </CrystalIconButton>

            {playback.mode !== "NONE" && (
              <CrystalIconButton
                onClick={() => handleNext({ stopPropagation: () => {} } as React.MouseEvent)}
                theme={theme}
                size={38}
                title="Next"
              >
                <SkipForward className="h-4 w-4" style={{ color: theme.textPrimary }} />
              </CrystalIconButton>
            )}

            <CrystalIconButton
              onClick={closePlayer}
              theme={theme}
              size={38}
              testId="mini_close_btn"
              title="Close mini player"
            >
              <X className="h-4 w-4" style={{ color: theme.textSecondary }} />
            </CrystalIconButton>
          </div>
        </div>
      </div>
    </div>
  );
};

export const FloatingCrystalBottomDock: React.FC = () => {
  const { state, selectTab, setShowYouHub } = useAppController();
  const theme = state.activeTheme;

  const items: {
    key: string;
    label: string;
    selected: boolean;
    onClick: () => void;
    testId: string;
    isMenu?: boolean;
    renderIcon: (selected: boolean) => React.ReactNode;
  }[] = [
    {
      key: "HOME",
      label: "Home",
      selected: state.selectedTab === "HOME" && !state.showYouHub,
      onClick: () => selectTab("HOME" as RootTab),
      testId: "nav_home",
      renderIcon: (sel) => <Home className={`h-[19px] w-[19px] ${sel ? "fill-white" : ""}`} />,
    },
    {
      key: "MUSIC",
      label: "Music",
      selected: state.selectedTab === "MUSIC" && !state.showYouHub,
      onClick: () => selectTab("MUSIC" as RootTab),
      testId: "nav_music",
      renderIcon: (sel) => <Music className={`h-[19px] w-[19px] ${sel ? "stroke-[2.5]" : ""}`} />,
    },
    {
      key: "RADIO",
      label: "Radio",
      selected: state.selectedTab === "RADIO" && !state.showYouHub,
      onClick: () => selectTab("RADIO" as RootTab),
      testId: "nav_radio",
      renderIcon: (sel) => <Radio className={`h-[19px] w-[19px] ${sel ? "stroke-[2.5]" : ""}`} />,
    },
    {
      key: "MENU",
      label: "Menu",
      selected: state.showYouHub,
      onClick: () => setShowYouHub(!state.showYouHub),
      testId: "nav_menu",
      isMenu: true,
      renderIcon: (sel) => <CrystalFourDotIcon filled={sel} className="h-[22px] w-[22px]" />,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[460px] px-4 pb-2.5 pt-1.5">
      <div
        className="relative flex w-full items-center justify-evenly rounded-full p-[1.4px] shadow-2xl"
        style={{
          background: RAINBOW_CRYSTAL_RIM,
          boxShadow: theme.isDark ? "0 12px 30px rgba(0,0,0,0.6)" : "0 10px 26px rgba(15,23,42,0.14)",
        }}
      >
        <div
          className="flex w-full items-center justify-evenly rounded-full px-2.5 py-2 backdrop-blur-xl"
          style={{ background: crystalGlassSheenGradient(theme) }}
        >
          {items.map((item) => {
            const bg = item.selected
              ? glossyJewelBaseGradient(theme.accentPrimary, theme.accentSecondary)
              : item.isMenu
              ? theme.isDark
                ? "radial-gradient(circle at 30% 25%, rgba(255,255,255,0.28) 0%, rgba(15,23,42,0.85) 100%)"
                : "radial-gradient(circle at 30% 25%, rgba(255,255,255,0.98) 0%, rgba(226,232,240,0.92) 100%)"
              : glossyFrostedPillGradient(theme);

            const rim = item.selected || item.isMenu
              ? RAINBOW_CRYSTAL_RIM
              : theme.isDark
              ? "linear-gradient(135deg, rgba(255,255,255,0.5), rgba(255,255,255,0.16), rgba(255,255,255,0.42))"
              : `linear-gradient(135deg, rgba(255,255,255,0.96), ${hexWithAlpha(
                  theme.accentPrimary,
                  0.34
                )}, rgba(255,255,255,0.9))`;

            return (
              <button
                key={item.key}
                type="button"
                onClick={item.onClick}
                data-testid={item.testId}
                className="relative flex h-[60px] w-[60px] cursor-pointer items-center justify-center rounded-full p-[1.5px] transition-transform active:scale-90"
                style={{
                  background: rim,
                  color: item.selected ? "#FFFFFF" : theme.textPrimary,
                  boxShadow: item.selected
                    ? `0 6px 18px ${hexWithAlpha(theme.accentPrimary, 0.45)}`
                    : theme.isDark
                    ? "0 4px 12px rgba(0,0,0,0.45)"
                    : "0 4px 12px rgba(15,23,42,0.1)",
                }}
              >
                <CrystalSparkleOverlay variant="coin" />
                <span
                  className="relative flex h-full w-full flex-col items-center justify-center gap-0.5 overflow-hidden rounded-full"
                  style={{ background: bg }}
                >
                  <span
                    className="pointer-events-none absolute inset-x-[10%] top-[6%] h-[46%] rounded-full"
                    style={{
                      background: item.selected
                        ? "linear-gradient(180deg, rgba(255,255,255,0.64) 0%, rgba(255,255,255,0.18) 70%, transparent 100%)"
                        : theme.isDark
                        ? "linear-gradient(180deg, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.10) 75%, transparent 100%)"
                        : "linear-gradient(180deg, rgba(255,255,255,0.94) 0%, rgba(255,255,255,0.38) 75%, transparent 100%)",
                    }}
                  />
                  <span
                    className="pointer-events-none absolute bottom-[3px] left-[22%] right-[22%] h-[2px] rounded-full"
                    style={{
                      background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.65), transparent)",
                    }}
                  />
                  <span className="relative z-10 flex flex-col items-center">
                    {item.renderIcon(item.selected)}
                    <span className="text-[9.5px] font-bold leading-tight">{item.label}</span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const FloatingToastBanner: React.FC = () => {
  const { state } = useAppController();
  const theme = state.activeTheme;
  const derived = getThemeDerivedColors(theme);

  if (!state.toastMessage) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-6 z-[90] flex justify-center px-5">
      <div
        className="relative rounded-full p-[1.4px] shadow-2xl"
        style={{ background: RAINBOW_CRYSTAL_RIM }}
      >
        <CrystalSparkleStar size={10} className="absolute -top-1 left-3 z-20" />
        <CrystalSparkleStar size={9} className="absolute -bottom-0.5 right-3 z-20" />
        <div
          className="rounded-full px-5 py-2.5 text-sm font-semibold backdrop-blur-xl"
          style={{
            backgroundColor: derived.sheetContainerColor,
            color: theme.textPrimary,
          }}
        >
          {state.toastMessage}
        </div>
      </div>
    </div>
  );
};
