import React, { useMemo } from "react";
import {
  AlertCircle,
  Heart,
  Pause,
  Play,
  Radio,
  RefreshCw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Timer,
} from "lucide-react";
import { useAppController } from "../context/AppStateContext";
import { ACOUSTIC_PRESETS, getAcousticPresetById } from "../model/acousticPresets";
import { argbNumberToHex, formatTimecode } from "../model/mediaModels";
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

export const RadioHubScreen: React.FC = () => {
  const {
    state,
    playback,
    audioBars,
    orderedRadioStations,
    playRadioStation,
    toggleUnifiedPlayPause,
    nextRadioStation,
    prevRadioStation,
    toggleFavoriteRadio,
    selectAcousticPreset,
    setSleepTimerMinutes,
    loadRadioStations,
  } = useAppController();

  const theme = state.activeTheme;
  const derived = getThemeDerivedColors(theme);
  const activePreset = useMemo(() => getAcousticPresetById(state.acousticPresetId), [state.acousticPresetId]);
  const stations = useMemo(
    () => orderedRadioStations(),
    [orderedRadioStations, state.radioStations, state.favoriteRadioIds]
  );
  const favSet = useMemo(() => new Set(state.favoriteRadioIds), [state.favoriteRadioIds]);
  const displayStation = state.activeRadioStation || stations[0] || null;
  const isRadioPlaying = playback.mode === "RADIO" && playback.isPlaying;
  const radioError = playback.mode === "RADIO" && playback.errorMessage ? playback.errorMessage : null;
  const sleepActive = state.playerSleepRemainingSec > 0;

  const stageFrom = displayStation ? argbNumberToHex(displayStation.accentFromHex) : theme.accentPrimary;
  const stageTo = displayStation ? argbNumberToHex(displayStation.accentToHex) : theme.accentSecondary;

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col px-4 pb-36 pt-3">
      {/* LIVE FM STUDIO STAGE */}
      <div
        className="mb-3 rounded-[26px] p-[1.4px] shadow-md"
        style={{ background: RAINBOW_CRYSTAL_RIM }}
      >
        <div
          className="flex flex-col gap-3 rounded-[24.6px] p-4 backdrop-blur-xl"
          style={{
            background: `linear-gradient(135deg, ${hexWithAlpha(stageFrom, 0.14)}, ${hexWithAlpha(
              stageTo,
              0.08
            )}), ${theme.glassBg}`,
          }}
        >
          <div className="flex items-center gap-3">
            <div
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[18px] text-white"
              style={{ background: `linear-gradient(135deg, ${stageFrom}, ${stageTo})` }}
            >
              <Radio className="h-7 w-7" />
            </div>

            <div className="min-w-0 flex-1">
              <div
                className="truncate text-[11px] font-bold"
                style={{ color: isRadioPlaying ? derived.liveBadgeColor : theme.accentPrimary }}
              >
                {isRadioPlaying
                  ? `● LIVE ON AIR · ${displayStation?.frequency || "FM"}`
                  : `LIVE FM · ${displayStation?.frequency || "INDIA"}`}
              </div>
              <div className="truncate text-base font-bold" style={{ color: theme.textPrimary }}>
                {displayStation?.name || "All India Live Radio"}
              </div>
              <div className="truncate text-xs" style={{ color: theme.textSecondary }}>
                {displayStation?.tagline || "Select a live station below"}
              </div>
            </div>

            {displayStation && (
              <CrystalIconButton
                onClick={() => toggleFavoriteRadio(displayStation.id)}
                theme={theme}
                size={44}
                highlighted={favSet.has(displayStation.id)}
                title={favSet.has(displayStation.id) ? "Remove favorite" : "Pin favorite station"}
              >
                <Heart
                  className="h-5 w-5"
                  fill={favSet.has(displayStation.id) ? "#FFFFFF" : "none"}
                  style={{ color: favSet.has(displayStation.id) ? "#FFFFFF" : theme.textSecondary }}
                />
              </CrystalIconButton>
            )}
          </div>

          <CosmicVisualizerCanvas
            isPlaying={isRadioPlaying}
            audioBars={audioBars}
            preset={activePreset}
            theme={theme}
            heightClass="h-[42px]"
          />

          {radioError && (
            <div
              data-testid="radio_playback_error_banner"
              className="flex flex-col gap-2 rounded-2xl p-3"
              style={{
                backgroundColor: derived.errorContainerColor,
                border: `1px solid ${hexWithAlpha(theme.accentPrimary, 0.4)}`,
              }}
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" style={{ color: derived.errorContentColor }} />
                <span className="flex-1 text-xs" style={{ color: theme.textPrimary }}>
                  {radioError}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {displayStation && (
                  <CrystalPill
                    label="Retry"
                    selected={true}
                    theme={theme}
                    onClick={() => playRadioStation(displayStation)}
                    leadingIcon={<RefreshCw className="h-3.5 w-3.5 text-white" />}
                  />
                )}
                <CrystalPill
                  label="Next Station"
                  selected={false}
                  theme={theme}
                  onClick={nextRadioStation}
                  leadingIcon={<SkipForward className="h-3.5 w-3.5" style={{ color: theme.accentPrimary }} />}
                />
              </div>
            </div>
          )}

          {/* Transport Row */}
          <div className="flex items-center justify-evenly">
            <CrystalIconButton
              onClick={prevRadioStation}
              theme={theme}
              size={44}
              title="Previous station"
            >
              <SkipBack className="h-5 w-5" style={{ color: theme.textPrimary }} />
            </CrystalIconButton>

            <CrystalIconButton
              onClick={() => {
                if (!state.activeRadioStation && displayStation) playRadioStation(displayStation);
                else toggleUnifiedPlayPause();
              }}
              theme={theme}
              size={58}
              highlighted={true}
              testId="radio_play_pause_btn"
              title={isRadioPlaying ? "Pause radio" : "Play radio"}
            >
              {(playback.isBuffering && playback.mode === "RADIO") ||
              (state.isResolvingStream && state.activeRadioStation && !radioError) ? (
                <div className="h-6 w-6 animate-spin rounded-full border-[2.5px] border-white border-t-transparent" />
              ) : isRadioPlaying ? (
                <Pause className="h-7 w-7 text-white" />
              ) : (
                <Play className="h-7 w-7 translate-x-0.5 text-white" />
              )}
            </CrystalIconButton>

            <CrystalIconButton
              onClick={nextRadioStation}
              theme={theme}
              size={44}
              title="Next station"
            >
              <SkipForward className="h-5 w-5" style={{ color: theme.textPrimary }} />
            </CrystalIconButton>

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
          </div>

          {/* Acoustic FX Strip */}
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

      {/* STATION DIRECTORY */}
      {state.isRadioLoading && stations.length === 0 ? (
        <div className="flex justify-center py-12">
          <div
            className="h-8 w-8 animate-spin rounded-full border-[3px] border-t-transparent"
            style={{ borderColor: theme.accentPrimary, borderTopColor: "transparent" }}
          />
        </div>
      ) : stations.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-12 text-center">
          <div className="text-sm" style={{ color: theme.textSecondary }}>
            No live radio stations matched
          </div>
          <GlossyCrystalActionButton
            onClick={() => loadRadioStations(state.selectedRadioCategory, state.radioSearchQuery)}
            theme={theme}
            testId="radio_retry_btn"
          >
            Retry
          </GlossyCrystalActionButton>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {stations.map((station) => {
            const isActive = state.activeRadioStation?.id === station.id;
            const isFav = favSet.has(station.id);
            const fromHex = argbNumberToHex(station.accentFromHex);
            const toHex = argbNumberToHex(station.accentToHex);

            return (
              <div
                key={station.id}
                onClick={() => playRadioStation(station)}
                data-testid={`radio_station_${station.id}`}
                className="cursor-pointer rounded-[20px] transition active:scale-[0.99]"
                style={{
                  padding: isActive ? "1.4px" : "1px",
                  background: isActive ? RAINBOW_CRYSTAL_RIM : theme.glassBorder,
                }}
              >
                <div
                  className="flex items-center gap-3 rounded-[19px] px-3 py-2.5"
                  style={{ background: crystalGlassSheenGradient(theme) }}
                >
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] text-white"
                    style={{ background: `linear-gradient(135deg, ${fromHex}, ${toHex})` }}
                  >
                    <Radio className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div
                      className="truncate text-sm font-bold"
                      style={{ color: isActive ? theme.accentPrimary : theme.textPrimary }}
                    >
                      {station.name}
                    </div>
                    <div className="truncate text-xs" style={{ color: theme.textSecondary }}>
                      {station.category} · {station.frequency} · {station.language}
                    </div>
                  </div>
                  <div onClick={(e) => e.stopPropagation()}>
                    <CrystalIconButton
                      onClick={() => toggleFavoriteRadio(station.id)}
                      theme={theme}
                      size={40}
                      highlighted={isFav}
                      title={isFav ? "Unpin station" : "Pin station"}
                    >
                      <Heart
                        className="h-4 w-4"
                        fill={isFav ? "#FFFFFF" : "none"}
                        style={{ color: isFav ? "#FFFFFF" : theme.textSecondary }}
                      />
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
