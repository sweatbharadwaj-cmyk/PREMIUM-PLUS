import type { VideoItem } from '../data/videos';

/**
 * Pure append-only deduplicator that STRICTLY preserves the exact order and identity
 * of already-rendered video items so fast scrolling NEVER shuffles or blanks cards.
 */
export function appendUniqueStable(existing: VideoItem[], incoming: VideoItem[]): VideoItem[] {
  if (incoming.length === 0) return existing;
  const seen = new Set(existing.map((item) => item.id));
  const additions: VideoItem[] = [];
  for (const item of incoming) {
    if (item && item.id && !seen.has(item.id)) {
      seen.add(item.id);
      additions.push(item);
    }
  }
  if (additions.length === 0) return existing;
  return [...existing, ...additions];
}

/**
 * Filters hidden videos and blocked channels while preserving the exact render order.
 * Never re-sorts already rendered items mid-scroll.
 */
export function filterStableVideos(
  videos: VideoItem[],
  hiddenVideoIds: string[],
  blockedChannels: string[]
): VideoItem[] {
  if (hiddenVideoIds.length === 0 && blockedChannels.length === 0) return videos;
  const hiddenSet = new Set(hiddenVideoIds);
  const blockedSet = new Set(blockedChannels.map((c) => c.toLowerCase()));
  return videos.filter(
    (v) => !hiddenSet.has(v.id) && !blockedSet.has((v.channel || '').toLowerCase())
  );
}

/**
 * Deterministic check for whether rapid scrolling is within the prefetch/append threshold.
 */
export function shouldTriggerScrollAppend(params: {
  scrollTop: number;
  viewportHeight: number;
  scrollHeight: number;
  thresholdPx?: number;
}): boolean {
  const { scrollTop, viewportHeight, scrollHeight, thresholdPx = 2200 } = params;
  if (scrollHeight <= 0 || viewportHeight <= 0) return false;
  const remaining = scrollHeight - (scrollTop + viewportHeight);
  return remaining <= thresholdPx;
}

/**
 * Splits prefetched buffered items cleanly: returns only items not already visible.
 */
export function consumeBufferedItems(
  existing: VideoItem[],
  buffered: VideoItem[]
): { merged: VideoItem[]; addedCount: number } {
  const merged = appendUniqueStable(existing, buffered);
  return {
    merged,
    addedCount: merged.length - existing.length,
  };
}
