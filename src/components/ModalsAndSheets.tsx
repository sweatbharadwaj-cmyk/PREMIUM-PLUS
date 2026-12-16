import React, { useMemo, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronLeft,
  Clapperboard,
  Copy,
  Disc3,
  Globe,
  Headphones,
  Heart,
  History,
  Home,
  LayoutGrid,
  Link2,
  Mic2,
  Moon,
  Palette,
  Radio,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Tv,
  X,
  Zap,
} from "lucide-react";
import { useAppController } from "../context/AppStateContext";
import { ACOUSTIC_PRESETS } from "../model/acousticPresets";
import {
  MEDIA_CATALOG,
  VideoItem,
  fallbackVideoThumb,
  normalizeMediaThumb,
} from "../model/mediaModels";
import {
  GLOBAL_THEMES,
  OBSIDIAN_PRISM,
  RAINBOW_CRYSTAL,
  THEME_FAMILIES,
  getThemeDerivedColors,
  hexWithAlpha,
  mixHex,
} from "../theme/globalThemeCatalog";
import {
  CrystalIconButton,
  CrystalMenuCoin,
  CrystalPill,
  CrystalSparkleOverlay,
  CrystalTogglePillBar,
  GlossyCrystalActionButton,
} from "./CrystalSurfaces";

type MenuSectionId =
  | "Controls"
  | "Browse"
  | "Music"
  | "Radio"
  | "Playback"
  | "Algorithm"
  | "Queue"
  | "History"
  | "DNS"
  | "Themes";

const CompactVideoRow: React.FC<{
  video: VideoItem;
  onPlay: () => void;
  onRemove?: () => void;
}> = ({ video, onPlay, onRemove }) => {
  const { state } = useAppController();
  const theme = state.activeTheme;
  const derived = getThemeDerivedColors(theme);
  const [src, setSrc] = useState(() => normalizeMediaThumb(video.thumbnail, video.id));

  return (
    <div
      onClick={onPlay}
      className="flex min-h-[56px] cursor-pointer items-center gap-2.5 rounded-2xl p-2 transition active:scale-[0.99]"
      style={{
        backgroundColor: theme.glassBg,
        border: `1px solid ${theme.glassBorder}`,
      }}
    >
      <img
        src={src}
        alt={video.title}
        onError={() => {
          const fb = fallbackVideoThumb(video.id);
          if (src !== fb) setSrc(fb);
        }}
        style={{ backgroundColor: derived.thumbPlaceholderColor }}
        className="h-[46px] w-[72px] shrink-0 rounded-[10px] object-cover"
      />
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs font-bold" style={{ color: theme.textPrimary }}>
          {video.title}
        </div>
        <div className="truncate text-[11px]" style={{ color: theme.textSecondary }}>
          {video.channel}
        </div>
      </div>
      {onRemove && (
        <CrystalIconButton
          onClick={onRemove}
          theme={theme}
          size={36}
          title="Remove item"
        >
          <Trash2 className="h-4 w-4" style={{ color: theme.textSecondary }} />
        </CrystalIconButton>
      )}
    </div>
  );
};

export const ThemeStudioDialog: React.FC = () => {
  const { state, selectTheme, setShowThemeStudio } = useAppController();
  const theme = state.activeTheme;
  const derived = getThemeDerivedColors(theme);
  const [selectedFamily, setSelectedFamily] = useState("All");

  const filtered = useMemo(
    () => (selectedFamily === "All" ? GLOBAL_THEMES : GLOBAL_THEMES.filter((t) => t.family === selectedFamily)),
    [selectedFamily]
  );

  if (!state.showThemeStudio) return null;

  return (
    <div
      onClick={() => setShowThemeStudio(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3.5 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex h-[84vh] w-full max-w-[540px] flex-col rounded-[28px] p-[1.5px] shadow-2xl"
        style={{
          background: "linear-gradient(135deg, rgba(255,255,255,0.75), rgba(253,224,71,0.5), rgba(255,255,255,0.65))",
        }}
      >
        <CrystalSparkleOverlay variant="card" />
        <div
          className="flex h-full w-full flex-col rounded-[26.5px] p-4 backdrop-blur-xl"
          style={{ backgroundColor: derived.sheetContainerColor }}
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-extrabold" style={{ color: theme.textPrimary }}>
                Theme Studio
              </h2>
              <p className="text-xs" style={{ color: theme.textSecondary }}>
                {GLOBAL_THEMES.length} Light &amp; Dark Crystal Glass Themes
              </p>
            </div>
            <CrystalIconButton
              onClick={() => setShowThemeStudio(false)}
              theme={theme}
              size={40}
              title="Close theme studio"
            >
              <X className="h-5 w-5" style={{ color: theme.textPrimary }} />
            </CrystalIconButton>
          </div>

          <div className="no-scrollbar mt-2.5 flex gap-2 overflow-x-auto pb-1">
            {THEME_FAMILIES.map((fam) => (
              <CrystalPill
                key={fam}
                label={fam}
                selected={selectedFamily === fam}
                theme={theme}
                onClick={() => setSelectedFamily(fam)}
              />
            ))}
          </div>

          <div className="mt-3 grid flex-1 grid-cols-2 content-start gap-2.5 overflow-y-auto pr-0.5">
            {filtered.map((candidate) => {
              const isSelected = candidate.id === theme.id;
              return (
                <div
                  key={candidate.id}
                  onClick={() => selectTheme(candidate)}
                  data-testid={`theme_item_${candidate.id}`}
                  className="relative flex cursor-pointer flex-col gap-2 rounded-[18px] p-3 transition active:scale-95"
                  style={{
                    background: `linear-gradient(135deg, ${candidate.pageBgStart}, ${candidate.pageBgMid}, ${candidate.pageBgEnd})`,
                    border: `${isSelected ? "2px" : "1px"} solid ${
                      isSelected ? theme.accentPrimary : theme.glassBorder
                    }`,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <div
                      className="h-5 w-5 rounded-full"
                      style={{
                        background: `linear-gradient(135deg, ${candidate.accentPrimary}, ${candidate.accentSecondary})`,
                      }}
                    />
                    {isSelected && <Check className="h-4 w-4" style={{ color: candidate.accentPrimary }} />}
                  </div>
                  <div className="truncate text-sm font-bold" style={{ color: candidate.textPrimary }}>
                    {candidate.name}
                  </div>
                  <div className="text-[11px]" style={{ color: candidate.textSecondary }}>
                    {candidate.family}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export const YouSettingsSheet: React.FC = () => {
  const {
    state,
    selectTab,
    loadHomeCategory,
    selectLiveSubtopic,
    updateSearchSuggestions,
    searchHome,
    selectMusicPlatform,
    selectMusicMood,
    searchMusic,
    loadRadioStations,
    openVideo,
    toggleQueueItem,
    clearQueue,
    clearWatchHistory,
    updateMediaPrefs,
    selectAcousticPreset,
    togglePinnedTopic,
    resetAlgorithmSignals,
    clearRecentSearches,
    unblockChannel,
    selectTheme,
    setShowThemeStudio,
    setShowYouHub,
    showToast,
  } = useAppController();

  const theme = state.activeTheme;
  const derived = getThemeDerivedColors(theme);
  const [selectedSection, setSelectedSection] = useState<MenuSectionId>("Controls");
  const [searchTarget, setSearchTarget] = useState<"Videos" | "Music" | "Radio">(() =>
    state.selectedTab === "MUSIC" ? "Music" : state.selectedTab === "RADIO" ? "Radio" : "Videos"
  );
  const [searchDraft, setSearchDraft] = useState("");
  const [selectedThemeFamily, setSelectedThemeFamily] = useState("All");
  const [copiedDnsId, setCopiedDnsId] = useState<string | null>(null);

  const filteredThemes = useMemo(
    () =>
      selectedThemeFamily === "All"
        ? GLOBAL_THEMES
        : GLOBAL_THEMES.filter((t) => t.family === selectedThemeFamily),
    [selectedThemeFamily]
  );

  if (!state.showYouHub) return null;

  const quickThemeTarget = theme.isDark ? RAINBOW_CRYSTAL : OBSIDIAN_PRISM;

  const submitUnifiedSearch = (q: string) => {
    const clean = q.trim();
    if (searchTarget === "Music") {
      selectTab("MUSIC");
      searchMusic(clean);
      setShowYouHub(false);
    } else if (searchTarget === "Radio") {
      selectTab("RADIO");
      loadRadioStations(state.selectedRadioCategory, clean);
      setShowYouHub(false);
    } else if (clean) {
      searchHome(clean);
      setShowYouHub(false);
    }
  };

  const activeHub =
    MEDIA_CATALOG.MUSIC_PLATFORM_HUBS.find((h) => h.id === state.selectedMusicPlatform) ||
    MEDIA_CATALOG.MUSIC_PLATFORM_HUBS[0];

  const topChannels = Object.entries(state.channelWatchCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const topKeywords = Object.entries(state.keywordWatchCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  const hasActiveFilters =
    searchTarget === "Music"
      ? state.musicSearchQuery.trim() !== ""
      : searchTarget === "Radio"
      ? state.radioSearchQuery.trim() !== ""
      : state.homeSearchQuery.trim() !== "" || state.selectedCategory !== "For You";

  const leftMenuCoins: {
    id: MenuSectionId;
    label: string;
    from: string;
    to: string;
    icon: React.ReactNode;
  }[] = [
    { id: "Controls", label: "Controls", from: "#F59E0B", to: "#B45309", icon: <Home className="h-5 w-5" /> },
    { id: "Browse", label: "Browse", from: "#FB7185", to: "#E11D48", icon: <LayoutGrid className="h-5 w-5" /> },
    { id: "Music", label: "Music", from: "#EF4444", to: "#991B1B", icon: <Disc3 className="h-5 w-5" /> },
    { id: "Radio", label: "Radio", from: "#EC4899", to: "#BE185D", icon: <Radio className="h-5 w-5" /> },
    { id: "Playback", label: "Playback", from: "#64748B", to: "#334155", icon: <Settings className="h-5 w-5" /> },
    { id: "Algorithm", label: "Algorithm", from: "#0EA5E9", to: "#0369A1", icon: <Sparkles className="h-5 w-5" /> },
    { id: "Queue", label: "Queue", from: "#10B981", to: "#047857", icon: <Bookmark className="h-5 w-5" /> },
    { id: "History", label: "History", from: "#8B5CF6", to: "#5B21B6", icon: <History className="h-5 w-5" /> },
    { id: "DNS", label: "Private DNS", from: "#06B6D4", to: "#0E7490", icon: <Globe className="h-5 w-5" /> },
    { id: "Themes", label: "Themes", from: "#F43F5E", to: "#9F1239", icon: <Heart className="h-5 w-5" /> },
  ];

  const sectionTitleMap: Record<MenuSectionId, string> = {
    Controls: "Controls & Quick Hub",
    Browse: "Search & Video Categories",
    Music: "YT Music & Audio Hubs",
    Radio: "Live Radio Stations",
    Playback: "Playback & Acoustic FX",
    Algorithm: "Smart Interest Algorithm",
    Queue: "Watch Later Queue",
    History: "Watch History",
    DNS: "Private DNS Presets",
    Themes: "Crystal Theme Studio",
  };

  const panelGlassBg = theme.isDark
    ? "linear-gradient(160deg, rgba(32,33,24,0.86) 0%, rgba(18,20,28,0.92) 100%)"
    : `linear-gradient(160deg, ${mixHex(theme.pageBgStart, "#1E293B", 0.72)} 0%, ${mixHex(
        theme.pageBgEnd,
        "#0F172A",
        0.78
      )} 100%)`;

  const subCardBg = "linear-gradient(160deg, rgba(62,64,46,0.48) 0%, rgba(28,30,36,0.72) 100%)";

  return (
    <div
      onClick={() => setShowYouHub(false)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 backdrop-blur-md sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex h-[90vh] w-full max-w-[780px] rounded-[28px] p-[1.5px] shadow-2xl"
        style={{
          background:
            "linear-gradient(135deg, rgba(255,255,255,0.82), rgba(253,224,71,0.55), rgba(255,255,255,0.72))",
        }}
      >
        <CrystalSparkleOverlay variant="card" />
        <div
          className="flex h-full w-full overflow-hidden rounded-[26.5px] text-white backdrop-blur-2xl"
          style={{ background: panelGlassBg }}
        >
          {/* LEFT PANE: Menu & Settings Coins */}
          <div className="flex w-[144px] shrink-0 flex-col border-r border-white/15 p-2.5 sm:w-[218px] sm:p-3.5">
            <div className="mb-2 px-1 text-xs font-extrabold tracking-wide text-white sm:text-sm">
              Menu &amp; Settings
            </div>

            <div
              className="no-scrollbar grid flex-1 grid-cols-2 content-start gap-x-1.5 gap-y-3 overflow-y-auto rounded-[22px] border border-white/25 p-2 sm:gap-3 sm:p-3"
              style={{ background: subCardBg }}
            >
              {leftMenuCoins.map((coin) => (
                <CrystalMenuCoin
                  key={coin.id}
                  label={coin.label}
                  selected={selectedSection === coin.id}
                  onClick={() => setSelectedSection(coin.id)}
                  accentFrom={coin.from}
                  accentTo={coin.to}
                  size={48}
                  icon={coin.icon}
                  testId={`menu_coin_${coin.id.toLowerCase()}`}
                />
              ))}
            </div>

            {/* Bottom Back & Close Jewel Coins */}
            <div className="mt-2.5 flex items-center justify-center gap-3 pt-0.5">
              <CrystalIconButton
                onClick={() => setSelectedSection("Controls")}
                theme={theme}
                size={38}
                highlighted={selectedSection !== "Controls"}
                title="Back to Controls"
              >
                <ChevronLeft className="h-4 w-4 text-white" />
              </CrystalIconButton>
              <CrystalIconButton
                onClick={() => setShowYouHub(false)}
                theme={theme}
                size={38}
                title="Close menu"
                testId="menu_close_btn"
              >
                <X className="h-4 w-4 text-white" />
              </CrystalIconButton>
            </div>
          </div>

          {/* RIGHT PANE: Dynamic Hub Content */}
          <div className="flex min-w-0 flex-1 flex-col p-2.5 sm:p-4">
            {/* Right Header */}
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-extrabold text-white sm:text-base">
                  {sectionTitleMap[selectedSection]}
                </h2>
                <p className="truncate text-[10px] text-slate-300">
                  Alpha Premium Plus · {state.savedQueue.length} Queue · {state.watchHistory.length} History
                </p>
              </div>
              <CrystalPill
                label={theme.isDark ? "Light" : "Dark"}
                selected={theme.isDark}
                theme={theme}
                onClick={() => selectTheme(quickThemeTarget)}
                testId="menu_quick_theme_toggle"
                leadingIcon={
                  theme.isDark ? (
                    <Sun className="h-3.5 w-3.5 text-white" />
                  ) : (
                    <Moon className="h-3.5 w-3.5" style={{ color: theme.accentPrimary }} />
                  )
                }
              />
            </div>

            {/* Scrollable Section Body */}
            <div className="flex-1 space-y-3 overflow-y-auto pr-0.5">
              {selectedSection === "Controls" && (
                <>
                  {/* Top Dual Search Action Pills */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTarget("Videos");
                        setSelectedSection("Browse");
                      }}
                      className="relative flex cursor-pointer items-center gap-2.5 rounded-full border border-white/35 px-3 py-2 text-left transition active:scale-95"
                      style={{ background: subCardBg }}
                    >
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-900 shadow"
                        style={{ background: "radial-gradient(circle at 30% 30%, #FEF08A, #F59E0B)" }}
                      >
                        <Search className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-white">Quick Search</div>
                        <div className="truncate text-[10px] text-slate-300">Find videos, music &amp; radio</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSearchTarget("Videos");
                        setSelectedSection("Browse");
                      }}
                      className="relative flex cursor-pointer items-center gap-2.5 rounded-full border border-white/35 px-3 py-2 text-left transition active:scale-95"
                      style={{ background: subCardBg }}
                    >
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-900 shadow"
                        style={{ background: "radial-gradient(circle at 30% 30%, #BAE6FD, #38BDF8)" }}
                      >
                        <Link2 className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-white">Paste Link / URL</div>
                        <div className="truncate text-[10px] text-slate-300">Open directly in Banana Player</div>
                      </div>
                    </button>
                  </div>

                  {/* Quick 360 Launchers Card */}
                  <div
                    className="rounded-[22px] border border-white/25 p-3"
                    style={{ background: subCardBg }}
                  >
                    <div className="mb-2.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-200">
                      Quick 360° Launchers (For You, Music, Radio &amp; 4K)
                    </div>
                    <div className="grid grid-cols-3 gap-x-2 gap-y-3 sm:grid-cols-4">
                      <CrystalMenuCoin
                        label="For You"
                        sublabel="Algorithm"
                        selected={state.selectedCategory === "For You" && state.selectedTab === "HOME"}
                        onClick={() => {
                          selectTab("HOME");
                          loadHomeCategory("For You");
                          setShowYouHub(false);
                        }}
                        accentFrom="#EF4444"
                        accentTo="#991B1B"
                        size={48}
                        icon={<Tv className="h-5 w-5" />}
                      />
                      <CrystalMenuCoin
                        label="YT Music"
                        sublabel="Audio"
                        selected={state.selectedTab === "MUSIC"}
                        onClick={() => {
                          selectTab("MUSIC");
                          setShowYouHub(false);
                        }}
                        accentFrom="#FB7185"
                        accentTo="#BE123C"
                        size={48}
                        icon={<Disc3 className="h-5 w-5" />}
                      />
                      <CrystalMenuCoin
                        label="Radio"
                        sublabel="Live FM"
                        selected={state.selectedTab === "RADIO"}
                        onClick={() => {
                          selectTab("RADIO");
                          setShowYouHub(false);
                        }}
                        accentFrom="#F472B6"
                        accentTo="#9D174D"
                        size={48}
                        icon={<Radio className="h-5 w-5" />}
                      />
                      <CrystalMenuCoin
                        label="Live TV"
                        sublabel="24/7"
                        selected={state.selectedCategory === "Live"}
                        onClick={() => {
                          selectTab("HOME");
                          loadHomeCategory("Live");
                          setShowYouHub(false);
                        }}
                        accentFrom="#38BDF8"
                        accentTo="#0369A1"
                        size={48}
                        icon={<Zap className="h-5 w-5" />}
                      />
                      <CrystalMenuCoin
                        label="4K Cinema"
                        sublabel="Ultra HD"
                        selected={state.selectedCategory === "4K Cinema"}
                        onClick={() => {
                          selectTab("HOME");
                          loadHomeCategory("4K Cinema");
                          setShowYouHub(false);
                        }}
                        accentFrom="#F59E0B"
                        accentTo="#92400E"
                        size={48}
                        icon={<Clapperboard className="h-5 w-5" />}
                      />
                      <CrystalMenuCoin
                        label="Cricket"
                        sublabel="Highlights"
                        selected={state.selectedCategory === "Cricket & Sports"}
                        onClick={() => {
                          selectTab("HOME");
                          loadHomeCategory("Cricket & Sports");
                          setShowYouHub(false);
                        }}
                        accentFrom="#10B981"
                        accentTo="#065F46"
                        size={48}
                        icon={<Sparkles className="h-5 w-5" />}
                      />
                      <CrystalMenuCoin
                        label="Podcasts"
                        sublabel="Talks"
                        onClick={() => {
                          selectTab("MUSIC");
                          selectMusicPlatform("podcasts");
                          setShowYouHub(false);
                        }}
                        accentFrom="#8B5CF6"
                        accentTo="#4C1D95"
                        size={48}
                        icon={<Mic2 className="h-5 w-5" />}
                      />
                      <CrystalMenuCoin
                        label="Themes"
                        sublabel="Crystal"
                        onClick={() => setSelectedSection("Themes")}
                        accentFrom="#EC4899"
                        accentTo="#831843"
                        size={48}
                        icon={<Palette className="h-5 w-5" />}
                      />
                    </div>
                  </div>

                  {/* Playback & Smart Toggles Card */}
                  <div
                    className="space-y-2 rounded-[22px] border border-white/25 p-3"
                    style={{ background: subCardBg }}
                  >
                    <div className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-200">
                      Playback &amp; Smart Algorithm Controls
                    </div>
                    <CrystalTogglePillBar
                      title="SponsorBlock Auto-Skip"
                      subtitle="Auto-skip sponsors inside Banana Player"
                      checked={state.mediaPrefs.sponsorBlock}
                      theme={theme}
                      onChange={(checked) => updateMediaPrefs((p) => ({ ...p, sponsorBlock: checked }))}
                    />
                    <CrystalTogglePillBar
                      title="Autoplay Up Next"
                      subtitle="Play matching recommended videos automatically"
                      checked={state.mediaPrefs.autoplayNext}
                      theme={theme}
                      onChange={(checked) => updateMediaPrefs((p) => ({ ...p, autoplayNext: checked }))}
                    />
                    <CrystalTogglePillBar
                      title="Background Audio"
                      subtitle="Keep playback active across tabs & mini-player"
                      checked={state.mediaPrefs.backgroundAudio}
                      theme={theme}
                      onChange={(checked) => updateMediaPrefs((p) => ({ ...p, backgroundAudio: checked }))}
                    />
                    <CrystalTogglePillBar
                      title="Dark Crystal Glass"
                      subtitle={`Active theme: ${theme.name}`}
                      checked={theme.isDark}
                      theme={theme}
                      onChange={() => selectTheme(quickThemeTarget)}
                    />
                  </div>
                </>
              )}

              {selectedSection === "Browse" && (
                <>
                  {/* Unified Search Box */}
                  <div
                    className="flex flex-col gap-2.5 rounded-[20px] border border-white/25 p-3.5"
                    style={{ background: subCardBg }}
                  >
                    <div className="text-sm font-bold text-white">Search Videos, Music &amp; Radio</div>
                    <div className="flex flex-wrap gap-2">
                      {(["Videos", "Music", "Radio"] as const).map((mode) => (
                        <CrystalPill
                          key={mode}
                          label={mode}
                          selected={searchTarget === mode}
                          showDiamondsWhenSelected={true}
                          theme={theme}
                          testId={`menu_search_target_${mode.toLowerCase()}`}
                          onClick={() => {
                            setSearchTarget(mode);
                            if (mode !== "Videos") updateSearchSuggestions("");
                          }}
                        />
                      ))}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        submitUnifiedSearch(searchDraft);
                      }}
                      className="relative flex items-center"
                    >
                      <Search className="pointer-events-none absolute left-3 h-4 w-4 text-amber-300" />
                      <input
                        type="text"
                        value={searchDraft}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSearchDraft(val);
                          if (searchTarget === "Videos") updateSearchSuggestions(val);
                        }}
                        placeholder={
                          searchTarget === "Music"
                            ? "Search songs, podcasts, artists…"
                            : searchTarget === "Radio"
                            ? "Search radio station or language…"
                            : "Search YouTube or paste video link…"
                        }
                        data-testid="menu_unified_search_input"
                        className="w-full rounded-2xl border border-white/25 bg-black/35 py-2.5 pl-9 pr-9 text-sm text-white placeholder-slate-400 outline-none focus:ring-2"
                      />
                      {searchDraft && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchDraft("");
                            if (searchTarget === "Videos") updateSearchSuggestions("");
                          }}
                          className="absolute right-2.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-slate-300"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </form>

                    {searchTarget === "Videos" &&
                      searchDraft.trim().length >= 2 &&
                      state.searchSuggestions.length > 0 && (
                        <div className="flex flex-col gap-1">
                          {state.searchSuggestions.slice(0, 5).map((suggestion) => (
                            <button
                              key={suggestion}
                              type="button"
                              onClick={() => submitUnifiedSearch(suggestion)}
                              className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-white/10 px-3 py-2 text-left text-sm text-white hover:bg-white/15"
                            >
                              <Search className="h-4 w-4 shrink-0 text-amber-300" />
                              <span className="truncate">{suggestion}</span>
                            </button>
                          ))}
                        </div>
                      )}

                    <GlossyCrystalActionButton
                      onClick={() => submitUnifiedSearch(searchDraft)}
                      theme={theme}
                      className="w-full"
                      testId="menu_search_submit_btn"
                    >
                      <Search className="h-4 w-4 text-white" />
                      <span>Search {searchTarget}</span>
                    </GlossyCrystalActionButton>

                    {hasActiveFilters && (
                      <CrystalPill
                        label="Reset Active Filters"
                        selected={false}
                        theme={theme}
                        testId="menu_reset_filters_btn"
                        onClick={() => {
                          setSearchDraft("");
                          updateSearchSuggestions("");
                          if (searchTarget === "Music") searchMusic("");
                          else if (searchTarget === "Radio") loadRadioStations(state.selectedRadioCategory, "");
                          else {
                            selectTab("HOME");
                            loadHomeCategory("For You");
                          }
                          setShowYouHub(false);
                        }}
                      />
                    )}

                    {searchTarget === "Videos" && state.recentSearches.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-300">Recent Searches</span>
                          <CrystalPill
                            label="Clear"
                            selected={false}
                            theme={theme}
                            onClick={clearRecentSearches}
                            testId="clear_recent_searches_btn"
                          />
                        </div>
                        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                          {state.recentSearches.slice(0, 10).map((item) => (
                            <CrystalPill
                              key={item}
                              label={item}
                              selected={false}
                              theme={theme}
                              onClick={() => submitUnifiedSearch(item)}
                              leadingIcon={<History className="h-3.5 w-3.5" />}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Home Video Categories */}
                  <div
                    className="flex flex-col gap-2 rounded-[20px] border border-white/25 p-3.5"
                    style={{ background: subCardBg }}
                  >
                    <div className="text-sm font-bold text-white">Home Video Categories</div>
                    <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                      {MEDIA_CATALOG.VIDEO_CATEGORIES.map((cat) => (
                        <CrystalPill
                          key={cat}
                          label={MEDIA_CATALOG.shortCategoryLabel(cat)}
                          selected={state.selectedCategory === cat && !state.homeSearchQuery.trim()}
                          showDiamondsWhenSelected={true}
                          theme={theme}
                          testId={`menu_home_cat_${cat.toLowerCase().replace(/\s+/g, "_")}`}
                          onClick={() => {
                            selectTab("HOME");
                            loadHomeCategory(cat);
                            setShowYouHub(false);
                          }}
                        />
                      ))}
                    </div>
                    {state.selectedCategory === "Live" && (
                      <>
                        <div className="text-xs font-semibold text-slate-300">Live Topics</div>
                        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                          {MEDIA_CATALOG.LIVE_SUBTOPICS.map((topic) => (
                            <CrystalPill
                              key={topic}
                              label={topic}
                              selected={state.selectedLiveTopic === topic}
                              showDiamondsWhenSelected={true}
                              theme={theme}
                              onClick={() => {
                                selectTab("HOME");
                                selectLiveSubtopic(topic);
                                setShowYouHub(false);
                              }}
                            />
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </>
              )}

              {selectedSection === "Music" && (
                <div
                  className="flex flex-col gap-2.5 rounded-[20px] border border-white/25 p-3.5"
                  style={{ background: subCardBg }}
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Headphones className="h-4 w-4 text-rose-400" />
                    <span>Music &amp; Audio Hubs</span>
                  </div>
                  <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                    {MEDIA_CATALOG.MUSIC_PLATFORM_HUBS.map((hub) => (
                      <CrystalPill
                        key={hub.id}
                        label={hub.name}
                        selected={state.selectedMusicPlatform === hub.id}
                        showDiamondsWhenSelected={true}
                        theme={theme}
                        testId={`menu_music_hub_${hub.id}`}
                        onClick={() => {
                          selectTab("MUSIC");
                          selectMusicPlatform(hub.id);
                          setShowYouHub(false);
                        }}
                      />
                    ))}
                  </div>
                  <div className="text-xs font-semibold text-slate-300">{activeHub.name} Moods</div>
                  <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                    {activeHub.moods.map((mood) => (
                      <CrystalPill
                        key={mood}
                        label={mood}
                        selected={state.selectedMusicMood === mood && !state.musicSearchQuery.trim()}
                        showDiamondsWhenSelected={true}
                        theme={theme}
                        onClick={() => {
                          selectTab("MUSIC");
                          selectMusicMood(mood);
                          setShowYouHub(false);
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}

              {selectedSection === "Radio" && (
                <div
                  className="flex flex-col gap-2.5 rounded-[20px] border border-white/25 p-3.5"
                  style={{ background: subCardBg }}
                >
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Radio className="h-4 w-4 text-pink-400" />
                    <span>Live Radio Stations</span>
                  </div>
                  <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                    {MEDIA_CATALOG.RADIO_CATEGORIES.map((cat) => (
                      <CrystalPill
                        key={cat}
                        label={cat}
                        selected={state.selectedRadioCategory === cat && !state.radioSearchQuery.trim()}
                        showDiamondsWhenSelected={true}
                        theme={theme}
                        testId={`menu_radio_cat_${cat.toLowerCase().replace(/\s+/g, "_")}`}
                        onClick={() => {
                          selectTab("RADIO");
                          loadRadioStations(cat, "");
                          setShowYouHub(false);
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}

              {selectedSection === "Playback" && (
                <>
                  <div
                    className="space-y-2 rounded-[20px] border border-white/25 p-3.5"
                    style={{ background: subCardBg }}
                  >
                    <CrystalTogglePillBar
                      title="SponsorBlock Auto-Skip"
                      subtitle="Skip sponsored segments automatically"
                      checked={state.mediaPrefs.sponsorBlock}
                      theme={theme}
                      onChange={(checked) => updateMediaPrefs((p) => ({ ...p, sponsorBlock: checked }))}
                    />
                    <CrystalTogglePillBar
                      title="Autoplay Up Next"
                      subtitle="Automatically play the next recommended video"
                      checked={state.mediaPrefs.autoplayNext}
                      theme={theme}
                      onChange={(checked) => updateMediaPrefs((p) => ({ ...p, autoplayNext: checked }))}
                    />
                    <CrystalTogglePillBar
                      title="Background Audio"
                      subtitle="Keep Video, Music & Radio active"
                      checked={state.mediaPrefs.backgroundAudio}
                      theme={theme}
                      onChange={(checked) => updateMediaPrefs((p) => ({ ...p, backgroundAudio: checked }))}
                    />
                  </div>

                  <div
                    className="flex flex-col gap-2 rounded-[20px] border border-white/25 p-3.5"
                    style={{ background: subCardBg }}
                  >
                    <div className="text-sm font-bold text-white">Default Playback Speed</div>
                    <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                      {[0.75, 1.0, 1.25, 1.5, 2.0].map((spd) => (
                        <CrystalPill
                          key={spd}
                          label={`${spd}x`}
                          selected={Math.abs(state.mediaPrefs.playbackSpeed - spd) < 0.05}
                          theme={theme}
                          onClick={() => updateMediaPrefs((p) => ({ ...p, playbackSpeed: spd }))}
                        />
                      ))}
                    </div>
                  </div>

                  <div
                    className="flex flex-col gap-2 rounded-[20px] border border-white/25 p-3.5"
                    style={{ background: subCardBg }}
                  >
                    <div className="text-sm font-bold text-white">Cinema Aspect Ratio</div>
                    <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                      {([
                        ["fit", "Fit"],
                        ["fill", "Fill"],
                        ["stretch", "Stretch"],
                      ] as const).map(([mode, label]) => (
                        <CrystalPill
                          key={mode}
                          label={label}
                          selected={state.mediaPrefs.aspectMode === mode}
                          theme={theme}
                          onClick={() => updateMediaPrefs((p) => ({ ...p, aspectMode: mode }))}
                        />
                      ))}
                    </div>
                  </div>

                  <div
                    className="flex flex-col gap-2 rounded-[20px] border border-white/25 p-3.5"
                    style={{ background: subCardBg }}
                  >
                    <div className="text-sm font-bold text-white">Preferred Video Quality</div>
                    <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                      {["Auto", "1080p", "720p", "480p", "360p"].map((q) => (
                        <CrystalPill
                          key={q}
                          label={q}
                          selected={state.mediaPrefs.preferredQuality === q}
                          theme={theme}
                          onClick={() => updateMediaPrefs((p) => ({ ...p, preferredQuality: q }))}
                        />
                      ))}
                    </div>
                  </div>

                  <div
                    className="flex flex-col gap-2 rounded-[20px] border border-white/25 p-3.5"
                    style={{ background: subCardBg }}
                  >
                    <div className="flex items-center gap-2">
                      <SlidersHorizontal className="h-4 w-4 text-amber-300" />
                      <span className="text-sm font-bold text-white">Acoustic FX Preset</span>
                    </div>
                    <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                      {ACOUSTIC_PRESETS.map((preset) => (
                        <CrystalPill
                          key={preset.id}
                          label={preset.label}
                          selected={state.acousticPresetId === preset.id}
                          showDiamondsWhenSelected={true}
                          theme={theme}
                          testId={`settings_acoustic_${preset.id}`}
                          onClick={() => selectAcousticPreset(preset.id)}
                        />
                      ))}
                    </div>
                  </div>
                </>
              )}

              {selectedSection === "Algorithm" && (
                <>
                  <div
                    className="flex flex-col gap-2.5 rounded-[20px] border border-white/25 p-3.5"
                    style={{ background: subCardBg }}
                  >
                    <div className="text-sm font-bold text-white">Smart Watch Algorithm</div>
                    <div className="text-xs text-slate-300">
                      The more you watch a creator or topic, the faster For You learns and brings matching videos right to the top.
                    </div>
                    {topChannels.length > 0 && (
                      <div className="text-xs font-semibold text-amber-300">
                        Top Watched Creators: {topChannels.map(([k, v]) => `${k} (${v}×)`).join(", ")}
                      </div>
                    )}
                    {topKeywords.length > 0 && (
                      <div className="text-[11px] text-sky-300">
                        Learned Interests: {topKeywords.map(([k]) => k).join(" · ")}
                      </div>
                    )}
                    <GlossyCrystalActionButton
                      onClick={() => {
                        setShowYouHub(false);
                        selectTab("HOME");
                        loadHomeCategory("For You", true);
                      }}
                      theme={theme}
                      className="w-full"
                    >
                      Refresh For You Feed Now
                    </GlossyCrystalActionButton>
                    {(topChannels.length > 0 || topKeywords.length > 0 || state.pinnedTopics.length > 0) && (
                      <CrystalPill
                        label="Reset Algorithm"
                        selected={false}
                        theme={theme}
                        onClick={resetAlgorithmSignals}
                        testId="reset_algorithm_btn"
                      />
                    )}
                  </div>

                  <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Pin Topics for Your For You Feed
                  </div>
                  <div className="space-y-2">
                    {MEDIA_CATALOG.QUICK_INTEREST_TOPICS.map((topic) => (
                      <CrystalTogglePillBar
                        key={topic}
                        title={topic}
                        checked={state.pinnedTopics.includes(topic)}
                        theme={theme}
                        onChange={() => togglePinnedTopic(topic)}
                      />
                    ))}
                  </div>

                  {state.blockedChannels.length > 0 && (
                    <>
                      <div className="pt-2 text-sm font-bold text-white">Blocked Channels</div>
                      {state.blockedChannels.map((ch) => (
                        <div key={ch} className="flex items-center justify-between py-1">
                          <span className="text-sm text-slate-300">{ch}</span>
                          <CrystalPill
                            label="Unblock"
                            selected={false}
                            theme={theme}
                            onClick={() => unblockChannel(ch)}
                          />
                        </div>
                      ))}
                    </>
                  )}
                </>
              )}

              {selectedSection === "Queue" && (
                <>
                  {state.savedQueue.length === 0 ? (
                    <div className="rounded-2xl border border-white/20 p-4 text-sm text-slate-300" style={{ background: subCardBg }}>
                      Your Watch Later queue is empty.
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-end">
                        <CrystalPill label="Clear Queue" selected={false} theme={theme} onClick={clearQueue} />
                      </div>
                      {state.savedQueue.map((item) => (
                        <CompactVideoRow
                          key={item.id}
                          video={item}
                          onPlay={() => {
                            setShowYouHub(false);
                            openVideo(item);
                          }}
                          onRemove={() => toggleQueueItem(item)}
                        />
                      ))}
                    </>
                  )}
                </>
              )}

              {selectedSection === "History" && (
                <>
                  {state.watchHistory.length === 0 ? (
                    <div className="rounded-2xl border border-white/20 p-4 text-sm text-slate-300" style={{ background: subCardBg }}>
                      No watch history yet.
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-end">
                        <CrystalPill
                          label="Clear History"
                          selected={false}
                          theme={theme}
                          onClick={clearWatchHistory}
                        />
                      </div>
                      {state.watchHistory.map((item) => (
                        <CompactVideoRow
                          key={item.id}
                          video={item}
                          onPlay={() => {
                            setShowYouHub(false);
                            openVideo(item);
                          }}
                        />
                      ))}
                    </>
                  )}
                </>
              )}

              {selectedSection === "DNS" && (
                <>
                  <div
                    className="flex flex-col gap-2 rounded-[20px] border border-white/25 p-3.5"
                    style={{ background: subCardBg }}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Globe className="h-5 w-5 text-cyan-300" />
                        <span className="text-sm font-bold text-white">Private DNS Presets</span>
                      </div>
                      <span className="rounded-full bg-sky-500/25 px-2.5 py-0.5 text-[11px] font-bold text-sky-200">
                        Web Mode
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">
                      Copy any hostname below to apply in your Android Network Settings or browser Secure DNS configuration.
                    </p>
                  </div>

                  {MEDIA_CATALOG.PRIVATE_DNS_PRESETS.map((dns) => {
                    const isCopied = copiedDnsId === dns.id;
                    return (
                      <div
                        key={dns.id}
                        className="flex flex-col gap-1.5 rounded-2xl border border-white/20 p-3.5"
                        style={{ background: subCardBg }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-white">{dns.provider}</span>
                          <CrystalIconButton
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(dns.hostname);
                                setCopiedDnsId(dns.id);
                                showToast(`Copied ${dns.hostname}`);
                              } catch {
                                showToast(dns.hostname);
                              }
                            }}
                            theme={theme}
                            size={36}
                            highlighted={isCopied}
                            title={isCopied ? "Copied DNS hostname" : "Copy DNS hostname"}
                          >
                            {isCopied ? <Check className="h-4 w-4 text-white" /> : <Copy className="h-4 w-4 text-white" />}
                          </CrystalIconButton>
                        </div>
                        <div className="text-xs font-semibold text-amber-300">
                          {isCopied ? `${dns.hostname} · Copied` : dns.hostname}
                        </div>
                        <div className="text-xs text-slate-300">{dns.bestFor}</div>
                      </div>
                    );
                  })}
                </>
              )}

              {selectedSection === "Themes" && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-white">Theme Studio</div>
                      <div className="text-xs text-slate-300">
                        Active: {theme.name} · {GLOBAL_THEMES.length} Themes
                      </div>
                    </div>
                    <CrystalPill
                      label="Full Grid"
                      selected={false}
                      theme={theme}
                      onClick={() => {
                        setShowYouHub(false);
                        setShowThemeStudio(true);
                      }}
                      leadingIcon={<Palette className="h-4 w-4" />}
                    />
                  </div>

                  <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                    {THEME_FAMILIES.map((fam) => (
                      <CrystalPill
                        key={fam}
                        label={fam}
                        selected={selectedThemeFamily === fam}
                        theme={theme}
                        onClick={() => setSelectedThemeFamily(fam)}
                      />
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {filteredThemes.map((candidate) => {
                      const isSelected = candidate.id === theme.id;
                      return (
                        <div
                          key={candidate.id}
                          onClick={() => selectTheme(candidate)}
                          data-testid={`you_theme_item_${candidate.id}`}
                          className="flex cursor-pointer flex-col gap-1.5 rounded-[18px] p-3 transition active:scale-95"
                          style={{
                            background: `linear-gradient(135deg, ${candidate.pageBgStart}, ${candidate.pageBgMid}, ${candidate.pageBgEnd})`,
                            border: `${isSelected ? "2px" : "1px"} solid ${
                              isSelected ? theme.accentPrimary : hexWithAlpha("#FFFFFF", 0.35)
                            }`,
                          }}
                        >
                          <div className="flex items-center justify-between">
                            <div
                              className="h-5 w-5 rounded-full"
                              style={{
                                background: `linear-gradient(135deg, ${candidate.accentPrimary}, ${candidate.accentSecondary})`,
                              }}
                            />
                            {isSelected && <Check className="h-4 w-4" style={{ color: candidate.accentPrimary }} />}
                          </div>
                          <div className="truncate text-sm font-bold" style={{ color: candidate.textPrimary }}>
                            {candidate.name}
                          </div>
                          <div className="text-[11px]" style={{ color: candidate.textSecondary }}>
                            {candidate.family}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
