import React, { useEffect, useMemo, useRef } from "react";
import { RefreshCw, Sparkles, X } from "lucide-react";
import { useAppController } from "../context/AppStateContext";
import {
  BrandLogoHeader,
  CrystalIconButton,
  CrystalPill,
  GlossyCrystalActionButton,
  VideoFeedCard,
} from "../components/CrystalSurfaces";

export const HomeFeedScreen: React.FC = () => {
  const {
    state,
    loadHomeCategory,
    clearHomeSearch,
    loadMoreHomeVideos,
    openVideo,
    toggleQueueItem,
    searchHome,
    getVideoTasteReason,
  } = useAppController();

  const theme = state.activeTheme;
  const queueIds = useMemo(() => new Set(state.savedQueue.map((v) => v.id)), [state.savedQueue]);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const learnedTopicPills = useMemo(() => {
    const topics: string[] = [];
    Object.entries(state.channelWatchCounts)
      .filter(([ch]) => ch && ch !== "YouTube" && ch !== "Direct Link")
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .forEach(([ch]) => topics.push(ch));
    Object.entries(state.keywordWatchCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .forEach(([kw]) => {
        const cap = kw.charAt(0).toUpperCase() + kw.slice(1);
        if (!topics.some((t) => t.toLowerCase() === kw.toLowerCase())) {
          topics.push(cap);
        }
      });
    return topics.slice(0, 5);
  }, [state.channelWatchCounts, state.keywordWatchCounts]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          loadMoreHomeVideos();
        }
      },
      { rootMargin: "320px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMoreHomeVideos, state.homeVideos.length]);

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col">
      {/* Clean Brand Header */}
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-3">
        <div className="min-w-0 flex-1">
          <BrandLogoHeader theme={theme} />
        </div>
        <div className="flex items-center gap-2">
          {state.selectedCategory !== "For You" && !state.homeSearchQuery.trim() && (
            <CrystalPill
              label={state.selectedCategory}
              selected={true}
              showDiamondsWhenSelected={true}
              theme={theme}
              onClick={() => loadHomeCategory("For You")}
            />
          )}
          <CrystalIconButton
            onClick={() => loadHomeCategory(state.selectedCategory, true)}
            theme={theme}
            size={42}
            highlighted={state.isHomeRefreshing}
            title="Refresh feed"
          >
            <RefreshCw
              className={`h-4 w-4 ${state.isHomeRefreshing ? "animate-spin text-white" : ""}`}
              style={!state.isHomeRefreshing ? { color: theme.accentPrimary } : undefined}
            />
          </CrystalIconButton>
        </div>
      </div>

      {/* Top Learned Interests Strip on For You */}
      {state.selectedCategory === "For You" &&
        state.homeSearchQuery.trim() === "" &&
        learnedTopicPills.length > 0 && (
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto px-4 pb-2 pt-0.5">
            <CrystalPill
              label="For You"
              selected={true}
              showDiamondsWhenSelected={true}
              theme={theme}
              onClick={() => loadHomeCategory("For You", true)}
              leadingIcon={<Sparkles className="h-3.5 w-3.5 text-amber-200" />}
            />
            {learnedTopicPills.map((topic) => (
              <CrystalPill
                key={topic}
                label={topic}
                selected={false}
                theme={theme}
                onClick={() => searchHome(`${topic} latest`)}
              />
            ))}
          </div>
        )}

      {/* Active Search Banner */}
      {state.homeSearchQuery.trim() !== "" && (
        <div className="px-4 py-1">
          <div
            className="flex items-center justify-between gap-2 rounded-full py-1.5 pl-4 pr-1.5"
            style={{
              backgroundColor: theme.glassActiveBg,
              border: `1.2px solid ${theme.glassActiveBorder}`,
            }}
          >
            <span className="truncate text-sm font-semibold" style={{ color: theme.textPrimary }}>
              Results for &ldquo;{state.homeSearchQuery}&rdquo;
            </span>
            <CrystalIconButton
              onClick={clearHomeSearch}
              theme={theme}
              size={36}
              testId="clear_search_button"
              title="Clear search"
            >
              <X className="h-4 w-4" style={{ color: theme.textPrimary }} />
            </CrystalIconButton>
          </div>
        </div>
      )}

      {/* Video Feed Body */}
      <div className="flex-1 px-4 pb-36 pt-2">
        {state.isHomeLoading && state.homeVideos.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-24">
            <div
              className="h-9 w-9 animate-spin rounded-full border-[3px] border-t-transparent"
              style={{ borderColor: theme.accentPrimary, borderTopColor: "transparent" }}
            />
            <p className="text-sm" style={{ color: theme.textSecondary }}>
              Loading Banana Crystal Cinema feed…
            </p>
          </div>
        ) : state.homeVideos.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-24 text-center">
            <RefreshCw className="h-12 w-12" style={{ color: theme.accentPrimary }} />
            <h2 className="text-base font-bold" style={{ color: theme.textPrimary }}>
              Could not load video feed
            </h2>
            <p className="max-w-xs text-sm" style={{ color: theme.textSecondary }}>
              Check your connection or tap Retry to fetch fresh streams.
            </p>
            <GlossyCrystalActionButton
              onClick={() => loadHomeCategory(state.selectedCategory, true)}
              theme={theme}
              testId="retry_feed_button"
            >
              Retry
            </GlossyCrystalActionButton>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3.5">
            {state.homeVideos.map((video) => (
              <VideoFeedCard
                key={video.id}
                video={video}
                progress={state.watchProgress[video.id]}
                inQueue={queueIds.has(video.id)}
                tasteReason={state.selectedCategory === "For You" ? getVideoTasteReason(video) : null}
                theme={theme}
                onPlay={() => openVideo(video)}
                onToggleQueue={() => toggleQueueItem(video)}
              />
            ))}

            <div ref={sentinelRef} className="h-4 w-full" />

            {state.isHomeAppending && (
              <div className="flex justify-center py-4">
                <div
                  className="h-7 w-7 animate-spin rounded-full border-[3px] border-t-transparent"
                  style={{ borderColor: theme.accentPrimary, borderTopColor: "transparent" }}
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
