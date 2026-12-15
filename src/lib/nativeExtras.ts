export interface SyncedLyricLine {
  timeSec: number;
  text: string;
}

export interface RydVoteSummary {
  available: boolean;
  likes: number;
  dislikes: number;
  rating: number;
  viewCount?: number;
}

/**
 * Parses standard LRC synced lyrics ("[mm:ss.xx] line text") used by OuterTune,
 * SimpMusic, InnerTune, and LRCLIB into a sorted timestamped timeline.
 */
export function parseLrcLyrics(lrc: string): SyncedLyricLine[] {
  if (!lrc || typeof lrc !== 'string') return [];
  const lines: SyncedLyricLine[] = [];
  const tagRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const rawLine of lrc.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    tagRegex.lastIndex = 0;
    while ((match = tagRegex.exec(trimmed)) !== null) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fracRaw = match[3] ?? '0';
      const fracSec = Number(fracRaw) / Math.pow(10, fracRaw.length);
      if (Number.isFinite(minutes) && Number.isFinite(seconds)) {
        timestamps.push(minutes * 60 + seconds + (Number.isFinite(fracSec) ? fracSec : 0));
      }
    }

    const text = trimmed.replace(tagRegex, '').trim();
    if (!text || timestamps.length === 0) continue;

    for (const timeSec of timestamps) {
      lines.push({ timeSec, text });
    }
  }

  return lines.sort((a, b) => a.timeSec - b.timeSec);
}

/**
 * Finds the currently active lyric line index for a given playback position.
 * Returns -1 before the first lyric timestamp.
 */
export function getActiveLyricIndex(lines: SyncedLyricLine[], currentTimeSec: number): number {
  if (lines.length === 0 || !Number.isFinite(currentTimeSec)) return -1;
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].timeSec <= currentTimeSec + 0.25) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

/**
 * Compact YouTube-style formatter for likes/dislikes counts (e.g. 1.4M, 82.5K, 412).
 */
export function formatCompactCount(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return '0';
  if (count >= 1_000_000_000) return `${(count / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.round(count));
}

/**
 * Computes Return YouTube Dislike approval bar percentage (0–100).
 */
export function computeLikeRatioPercent(likes: number, dislikes: number): number {
  const safeLikes = Math.max(0, Number.isFinite(likes) ? likes : 0);
  const safeDislikes = Math.max(0, Number.isFinite(dislikes) ? dislikes : 0);
  const total = safeLikes + safeDislikes;
  if (total === 0) return 100;
  return Math.max(0, Math.min(100, Math.round((safeLikes / total) * 100)));
}

/**
 * Formats sleep timer remaining seconds into crisp MM:SS or H:MM:SS display.
 */
export function formatSleepTimerRemaining(remainingSec: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(remainingSec) ? remainingSec : 0));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Strips YouTube video fluff tags from song titles to maximize synced lyrics matches.
 */
export function cleanTrackSearchTitle(rawTitle: string): string {
  if (!rawTitle) return '';
  return rawTitle
    .replace(
      /\[[^\]]*\]|\([^)]*(?:official|video|audio|lyrical|lyrics|4k|hd|full|song|remix|status|live)[^)]*\)/gi,
      ' '
    )
    .replace(/\|.*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
