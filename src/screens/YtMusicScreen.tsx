import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Film,
  Mic2,
  Music,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Timer,
} from "lucide-react";
import { useAppController } from "../context/AppStateContext";
import { ACOUSTIC_PRESETS, getAcousticPresetById } from "../model/acousticPresets";
import {
  MEDIA_CATALOG,
  fallbackVideoThumb,
  formatTimecode,
  normalizeMediaThumb,
} from "../model/mediaModels";
import {
  CosmicVisualizerCanvas,
  CrystalIconButton,
  CrystalPill,
  GlossyCrystalActionButton,
} from "../components/CrystalSurfaces";
import {
  RAINBOW_CRYSTAL_RIM,
  crystalGlassSheenGradient,
  getThemeDerivedColors,
  hexWithAlpha,
} from "../theme/globalThemeCatalog";

const TrackThumb: React.FC<{ id: string; url: string; className: string; alt: string; placeholderColor: string }> = ({
  id,
  url,
  className,
  alt,
  placeholderColor,
}) => {
  const [src, setSrc] = useState(() => normalizeMediaThumb(url, id));
  useEffect(() => {
    setSrc(normalizeMediaThumb(url, id));
  }, [id, url]);

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => {
        const fb = fallbackVideoThumb(id);
        if (src !== fb) setSrc(fb);
      }}
      style={{ backgroundColor: placeholderColor }}
      className={className}
    />
  );
};

export const YtMusicScreen: React.FC = () => {
  const {
    state,
    playback,
    audioBars,
    playMusicTrack,
    openVideo,
    toggleUnifiedPlayPause,
    nextMusicTrack,
    prevMusicTrack,
    seekUnifiedTo,
    toggleMusicShuffle,
    toggleMusicRepeat,
    selectAcousticPreset,
    setSleepTimerMinutes,
    loadMusicFeed,
  } = useAppController();

  const theme = state.activeTheme;
  const derived = getThemeDerivedColors(theme);
  const activeHub = useMemo(
    () =>
      MEDIA_CATALOG.MUSIC_PLATFORM_HUBS.find((h) => h.id === state.selectedMusicPlatform) ||
      MEDIA_CATALOG.MUSIC_PLATFORM_HUBS[0],
    [state.selectedMusicPlatform]
  );
  const activePreset = useMemo(() => getAcousticPresetById(state.acousticPresetId), [state.acousticPresetId]);
  const isMusicPlaying = playback.mode === "MUSIC" && playback.isPlaying;
  const displayTrack = state.activeMusicTrack || state.musicTracks[0] || null;
  const [showLyrics, setShowLyrics] = useState(false);

  const musicError = playback.mode === "MUSIC" && playback.errorMessage ? playback.errorMessage : null;
  const sleepActive = state.playerSleepRemainingSec > 0;

  const activeLyricIdx = useMemo(() => {
    if (!state.syncedLyrics.length) return -1;
    let last = -1;
    for (let i = 0; i < state.syncedLyrics.length; i++) {
      if (state.syncedLyrics[i].timeMs <= playback.currentPositionMs) last = i;
    }
    return last;
  }, [state.syncedLyrics, playback.currentPositionMs]);

  const lyricWindowStart = useMemo(() => {
    if (activeLyricIdx <= 4) return 0;
    return Math.min(activeLyricIdx - 3, Math.max(0, state.syncedLyrics.length - 16));
  }, [activeLyricIdx, state.syncedLyrics.length]);

  const moodOrSearch = state.musicSearchQuery.trim()
    ? `Search: ${state.musicSearchQuery}`
    : state.selectedMusicMood;

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col px-4 pb-36 pt-3">
      {/* COSMIC MUSIC STAGE */}
      <div
        className="mb-3 rounded-[26px] p-[1.4px] shadow-md"
        style={{ background: RAINBOW_CRYSTAL_RIM }}
      >
        <div
          className="flex flex-col gap-3 rounded-[24.6px] p-4 backdrop-blur-xl"
          style={{
            background: `linear-gradient(135deg, ${hexWithAlpha(activeHub.accentFrom, 0.14)}, ${hexWithAlpha(
              activeHub.accentTo,
              0.08
            )}), ${theme.glassBg}`,
          }}
        >
          {/* Track Artwork & Title */}
          <div className="flex items-center gap-3">
            <div
              className="flex h-[72px] w-[72px] shrink-0 items-center justify-center overflow-hidden rounded-[18px]"
              style={{ backgroundColor: derived.thumbPlaceholderColor }}
            >
              {displayTrack ? (
                <TrackThumb
                  id={displayTrack.id}
                  url={displayTrack.thumbnail}
                  alt={displayTrack.title}
                  placeholderColor={derived.thumbPlaceholderColor}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Music className="h-8 w-8" style={{ color: theme.accentPrimary }} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[11px] font-bold" style={{ color: theme.accentPrimary }}>
                {activeHub.name} · {moodOrSearch} · {activePreset.label}
              </div>
              <div className="line-clamp-2 text-base font-bold leading-snug" style={{ color: theme.textPrimary }}>
                {displayTrack ? displayTrack.title : activeHub.tagline}
              </div>
              <div className="truncate text-xs" style={{ color: theme.textSecondary }}>
                {displayTrack ? displayTrack.channel : "Tap any track below to play"}
              </div>
            </div>
          </div>

          {/* Live Cosmic Frequency Bars */}
          <CosmicVisualizerCanvas
            isPlaying={isMusicPlaying}
            audioBars={audioBars}
            preset={activePreset}
            theme={theme}
            heightClass="h-[46px]"
          />

          {/* Error Banner */}
          {musicError && (
            <div
              data-testid="music_playback_error_banner"
              className="flex flex-col gap-2 rounded-2xl p-3"
              style={{
                backgroundColor: derived.errorContainerColor,
                border: `1px solid ${hexWithAlpha(theme.accentPrimary, 0.4)}`,
              }}
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" style={{ color: derived.errorContentColor }} />
                <span className="flex-1 text-xs" style={{ color: theme.textPrimary }}>
                  {musicError}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {displayTrack && (
                  <CrystalPill
                    label="Retry"
                    selected={true}
                    theme={theme}
                    onClick={() => playMusicTrack(displayTrack)}
                    leadingIcon={<RefreshCw className="h-3.5 w-3.5 text-white" />}
                  />
                )}
                <CrystalPill
                  label="Next"
                  selected={false}
                  theme={theme}
                  onClick={nextMusicTrack}
                  leadingIcon={<SkipForward className="h-3.5 w-3.5" style={{ color: theme.accentPrimary }} />}
                />
                {displayTrack && (
                  <CrystalPill
                    label="Watch Video"
                    selected={false}
                    theme={theme}
                    onClick={() => openVideo(displayTrack)}
                    leadingIcon={<Film className="h-3.5 w-3.5" style={{ color: theme.textPrimary }} />}
                  />
                )}
              </div>
            </div>
          )}

          {/* Seek Slider */}
          {playback.mode === "MUSIC" && playback.durationMs > 0 && (
            <div className="flex flex-col gap-1">
              <input
                type="range"
                min={0}
                max={playback.durationMs}
                value={Math.min(playback.currentPositionMs, playback.durationMs)}
                onChange={(e) => seekUnifiedTo(Number(e.target.value))}
                style={{ accentColor: theme.accentPrimary }}
                className="h-1.5 w-full cursor-pointer rounded-full"
              />
              <div className="flex justify-between text-[11px] font-medium" style={{ color: theme.textSecondary }}>
                <span>{formatTimecode(playback.currentPositionMs / 1000)}</span>
                <span>{formatTimecode(playback.durationMs / 1000)}</span>
              </div>
            </div>
          )}

          {/* Transport Controls */}
          <div className="flex items-center justify-evenly">
            <CrystalIconButton
              onClick={toggleMusicShuffle}
              theme={theme}
              size={42}
              highlighted={state.musicShuffle}
              title="Shuffle"
            >
              <Shuffle
                className="h-4 w-4"
                style={{ color: state.musicShuffle ? "#FFFFFF" : theme.textSecondary }}
              />
            </CrystalIconButton>
            <CrystalIconButton
              onClick={prevMusicTrack}
              theme={theme}
              size={44}
              title="Previous track"
            >
              <SkipBack className="h-5 w-5" style={{ color: theme.textPrimary }} />
            </CrystalIconButton>

            <CrystalIconButton
              onClick={() => {
                if (!state.activeMusicTrack && displayTrack) playMusicTrack(displayTrack);
                else toggleUnifiedPlayPause();
              }}
              theme={theme}
              size={58}
              highlighted={true}
              testId="music_play_pause_btn"
              title={isMusicPlaying ? "Pause" : "Play"}
            >
              {(playback.isBuffering && playback.mode === "MUSIC") ||
              (state.isResolvingStream && state.activeMusicTrack && !musicError) ? (
                <div className="h-6 w-6 animate-spin rounded-full border-[2.5px] border-white border-t-transparent" />
              ) : isMusicPlaying ? (
                <Pause className="h-7 w-7 text-white" />
              ) : (
                <Play className="h-7 w-7 translate-x-0.5 text-white" />
              )}
            </CrystalIconButton>

            <CrystalIconButton
              onClick={nextMusicTrack}
              theme={theme}
              size={44}
              title="Next track"
            >
              <SkipForward className="h-5 w-5" style={{ color: theme.textPrimary }} />
            </CrystalIconButton>
            <CrystalIconButton
              onClick={toggleMusicRepeat}
              theme={theme}
              size={42}
              highlighted={state.musicRepeat}
              title="Repeat"
            >
              <Repeat
                className="h-4 w-4"
                style={{ color: state.musicRepeat ? "#FFFFFF" : theme.textSecondary }}
              />
            </CrystalIconButton>
          </div>

          {/* Lyrics, Sleep & Video Strip */}
          <div className="flex flex-wrap gap-2">
            <CrystalPill
              label="Lyrics"
              selected={showLyrics}
              theme={theme}
              onClick={() => setShowLyrics((s) => !s)}
              leadingIcon={
                <Mic2
                  className="h-4 w-4"
                  style={{ color: showLyrics ? "#FFFFFF" : theme.accentPrimary }}
                />
              }
            />
            <CrystalPill
              label={sleepActive ? formatTimecode(state.playerSleepRemainingSec) : "Sleep"}
              selected={sleepActive}
              theme={theme}
              onClick={() => {
                const curMin = Math.ceil(state.playerSleepRemainingSec / 60);
                const nextMin =
                  state.playerSleepRemainingSec <= 0 ? 15 : curMin <= 15 ? 30 : curMin <= 30 ? 60 : 0;
                setSleepTimerMinutes(nextMin);
              }}
              leadingIcon={
                <Timer
                  className="h-4 w-4"
                  style={{ color: sleepActive ? "#FFFFFF" : theme.textPrimary }}
                />
              }
            />
            {displayTrack && (
              <CrystalPill
                label="Video"
                selected={false}
                theme={theme}
                onClick={() => openVideo(displayTrack)}
                leadingIcon={<Film className="h-4 w-4" style={{ color: theme.textPrimary }} />}
              />
            )}
          </div>

          {/* Synced Karaoke Lyrics Panel */}
          {showLyrics && (
            <div
              className="flex flex-col gap-1.5 rounded-2xl p-3"
              style={{ backgroundColor: theme.glassBg, border: `1px solid ${theme.glassBorder}` }}
            >
              <div className="text-[11px] font-bold" style={{ color: theme.accentPrimary }}>
                Synced Lyrics (LRCLIB)
              </div>
              {state.isLyricsLoading ? (
                <div className="text-xs" style={{ color: theme.textSecondary }}>
                  Fetching lyrics…
                </div>
              ) : state.syncedLyrics.length > 0 ? (
                state.syncedLyrics.slice(lyricWindowStart, lyricWindowStart + 16).map((line, offset) => {
                  const actualIdx = lyricWindowStart + offset;
                  const isActiveLine = actualIdx === activeLyricIdx;
                  return (
                    <button
                      key={`${line.timeMs}_${actualIdx}`}
                      type="button"
                      onClick={() => seekUnifiedTo(line.timeMs)}
                      className="cursor-pointer text-left text-sm transition"
                      style={{
                        fontWeight: isActiveLine ? 700 : 400,
                        color: isActiveLine ? theme.accentPrimary : theme.textSecondary,
                      }}
                    >
                      {line.text}
                    </button>
                  );
                })
              ) : state.plainLyrics.trim() ? (
                <pre
                  className="whitespace-pre-wrap font-sans text-xs leading-relaxed"
                  style={{ color: theme.textPrimary }}
                >
                  {state.plainLyrics.slice(0, 600)}
                </pre>
              ) : (
                <div className="text-xs" style={{ color: theme.textSecondary }}>
                  No synced lyrics found for this track yet.
                </div>
              )}
            </div>
          )}

          {/* 12 Acoustic FX Preset Strip */}
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            {ACOUSTIC_PRESETS.map((preset) => {
              const isSelected = preset.id === state.acousticPresetId;
              return (
                <CrystalPill
                  key={preset.id}
                  label={`${preset.shortLabel} · ${preset.label}`}
                  selected={isSelected}
                  theme={theme}
                  onClick={() => selectAcousticPreset(preset.id)}
                  leadingIcon={
                    <SlidersHorizontal
                      className="h-3.5 w-3.5"
                      style={{ color: isSelected ? "#FFFFFF" : theme.accentPrimary }}
                    />
                  }
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* TRACK LIST */}
      {state.isMusicLoading && state.musicTracks.length === 0 ? (
        <div className="flex justify-center py-12">
          <div
            className="h-8 w-8 animate-spin rounded-full border-[3px] border-t-transparent"
            style={{ borderColor: theme.accentPrimary, borderTopColor: "transparent" }}
          />
        </div>
      ) : state.musicTracks.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-12 text-center">
          <div className="text-sm font-semibold" style={{ color: theme.textPrimary }}>
            No tracks loaded yet
          </div>
          <GlossyCrystalActionButton
            onClick={() => loadMusicFeed(state.selectedMusicPlatform, state.selectedMusicMood)}
            theme={theme}
            testId="music_retry_btn"
          >
            Retry
          </GlossyCrystalActionButton>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {state.musicTracks.map((track) => {
            const isCurrent = state.activeMusicTrack?.id === track.id;
            return (
              <div
                key={track.id}
                onClick={() => playMusicTrack(track)}
                data-testid={`music_track_${track.id}`}
                className="cursor-pointer rounded-[20px] transition active:scale-[0.99]"
                style={{
                  padding: isCurrent ? "1.4px" : "1px",
                  background: isCurrent ? RAINBOW_CRYSTAL_RIM : theme.glassBorder,
                }}
              >
                <div
                  className="flex items-center gap-3 rounded-[19px] p-2.5"
                  style={{ background: crystalGlassSheenGradient(theme) }}
                >
                  <TrackThumb
                    id={track.id}
                    url={track.thumbnail}
                    alt={track.title}
                    placeholderColor={derived.thumbPlaceholderColor}
                    className="h-[54px] w-[54px] shrink-0 rounded-[14px] object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div
                      className="truncate text-sm font-bold"
                      style={{ color: isCurrent ? theme.accentPrimary : theme.textPrimary }}
                    >
                      {track.title}
                    </div>
                    <div className="truncate text-xs" style={{ color: theme.textSecondary }}>
                      {track.channel} · {track.duration}
                    </div>
                  </div>
                  <div onClick={(e) => e.stopPropagation()}>
                    <CrystalIconButton
                      onClick={() => openVideo(track)}
                      theme={theme}
                      size={40}
                      title="Watch music video"
                    >
                      <Film className="h-4 w-4" style={{ color: theme.textSecondary }} />
                    </CrystalIconButton>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
