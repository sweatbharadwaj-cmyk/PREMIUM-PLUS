import React from "react";
import { AppStateProvider, useAppController } from "./context/AppStateContext";
import { CrystalBackdrop } from "./components/CrystalSurfaces";
import {
  FloatingCrystalBottomDock,
  FloatingMiniPlayer,
  FloatingToastBanner,
} from "./components/NavigationChrome";
import { ThemeStudioDialog, YouSettingsSheet } from "./components/ModalsAndSheets";
import { HomeFeedScreen } from "./screens/HomeFeedScreen";
import { YtMusicScreen } from "./screens/YtMusicScreen";
import { RadioHubScreen } from "./screens/RadioHubScreen";
import { VideoWatchScreen } from "./screens/VideoWatchScreen";

import { RAINBOW_CRYSTAL_RIM } from "./theme/globalThemeCatalog";

const MusicEmbedBridge: React.FC = () => {
  const { state, attachEmbedContainer, retryActiveStream, unmuteEmbedFallback } = useAppController();
  if (state.playbackSourceMode !== "embed" || state.embedSession?.mode !== "MUSIC" || !state.activeMusicTrack) {
    return null;
  }
  const onMusicTab = state.selectedTab === "MUSIC" && !state.showYouHub && !state.showThemeStudio;

  return (
    <div
      className={
        onMusicTab
          ? "fixed bottom-[154px] right-4 z-30 w-[212px] overflow-hidden rounded-[18px] p-[1.3px] shadow-2xl transition-opacity"
          : "pointer-events-none fixed bottom-2 right-2 -z-20 h-[118px] w-[210px] overflow-hidden opacity-[0.01]"
      }
      style={{ background: RAINBOW_CRYSTAL_RIM }}
    >
      <div className="flex flex-col overflow-hidden rounded-[16.7px] bg-slate-950">
        <div
          key={`${state.embedSession.videoId}_${state.embedSession.nonce}`}
          ref={attachEmbedContainer}
          className="pointer-events-none h-[118px] w-[210px]"
        />
        {onMusicTab && (
          <div className="flex items-center justify-between gap-2 bg-slate-900/95 px-2.5 py-1 text-[10px] text-white">
            <span className="font-semibold text-slate-300">Banana Audio</span>
            {state.isEmbedMutedFallback ? (
              <button
                type="button"
                onClick={unmuteEmbedFallback}
                className="cursor-pointer font-bold text-amber-300 hover:underline"
              >
                Tap for Sound
              </button>
            ) : (
              <button
                type="button"
                onClick={retryActiveStream}
                className="cursor-pointer font-bold text-rose-400 hover:underline"
              >
                Retry Direct
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const AlphaPremiumAppShell: React.FC = () => {
  const { state } = useAppController();
  const hasMiniPlayer =
    (state.activeVideo !== null && state.isPlayerMinimized) ||
    state.activeMusicTrack !== null ||
    state.activeRadioStation !== null;

  return (
    <CrystalBackdrop theme={state.activeTheme}>
      <main className="flex flex-1 flex-col">
        {state.selectedTab === "HOME" && <HomeFeedScreen />}
        {state.selectedTab === "MUSIC" && <YtMusicScreen />}
        {state.selectedTab === "RADIO" && <RadioHubScreen />}
      </main>

      {/* Bottom Floating Dock + Mini Player */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40">
        <div className="pointer-events-auto flex flex-col">
          {hasMiniPlayer && <FloatingMiniPlayer />}
          <FloatingCrystalBottomDock />
        </div>
      </div>

      {/* Persistent Music Embed Bridge */}
      <MusicEmbedBridge />

      {/* Full-Screen Cinema Video Overlay (stays mounted when minimized) */}
      {state.activeVideo !== null && <VideoWatchScreen />}

      {/* Modals & Sheets */}
      <ThemeStudioDialog />
      <YouSettingsSheet />

      {/* Top Floating Toast */}
      <FloatingToastBanner />
    </CrystalBackdrop>
  );
};

export function App() {
  return (
    <AppStateProvider>
      <AlphaPremiumAppShell />
    </AppStateProvider>
  );
}

export default App;
