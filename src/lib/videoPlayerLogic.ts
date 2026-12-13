export const QUALITY_HIERARCHY = [
  'highres',
  'hd2160',
  'hd1440',
  'hd1080',
  'hd720',
  'large',
  'medium',
  'small',
] as const;

export type QualityTier = (typeof QUALITY_HIERARCHY)[number] | 'default';

export interface ResolvedQualityPlan {
  requested: string;
  effectiveQuality: string;
  minQuality: string;
  maxQuality: string;
  exactMatch: boolean;
  maxAvailable: string | null;
}

function qualityRank(q: string): number {
  const normalized = q === 'highres' ? 'hd2160' : q;
  const idx = QUALITY_HIERARCHY.indexOf(normalized as (typeof QUALITY_HIERARCHY)[number]);
  return idx === -1 ? 999 : idx;
}

/**
 * Resolves the exact YouTube IFrame quality level & range to apply for a requested
 * tier (4K hd2160, 2K hd1440, 1080p, 720p, 480p, Auto) given the video's reported
 * available quality levels. Never requests an impossible min==max lock that stalls
 * playback, and honestly reports whether the exact tier is available on the video.
 */
export function resolveTargetQuality(
  requested: string,
  availableLevels: readonly string[] = []
): ResolvedQualityPlan {
  const cleanAvailable = availableLevels.filter((q) => q && q !== 'auto' && q !== 'default');
  const sortedAvailable = [...cleanAvailable].sort((a, b) => qualityRank(a) - qualityRank(b));
  const maxAvailable = sortedAvailable[0] ?? null;

  if (!requested || requested === 'default' || requested === 'auto') {
    return {
      requested: 'default',
      effectiveQuality: 'default',
      minQuality: 'small',
      maxQuality: 'highres',
      exactMatch: true,
      maxAvailable,
    };
  }

  // When YouTube has not yet populated available levels (before stream metadata arrives),
  // eagerly request the user's chosen tier and allow upward ceiling for 4K/2K.
  if (sortedAvailable.length === 0) {
    const isUltra = requested === 'hd2160' || requested === 'highres';
    return {
      requested,
      effectiveQuality: requested,
      minQuality: requested,
      maxQuality: isUltra ? 'highres' : requested,
      exactMatch: true,
      maxAvailable: null,
    };
  }

  // Check for direct match (treat highres as satisfying 4K hd2160)
  if (requested === 'hd2160' || requested === 'highres') {
    const has4k = sortedAvailable.find((q) => q === 'highres' || q === 'hd2160');
    if (has4k) {
      return {
        requested,
        effectiveQuality: has4k,
        minQuality: 'hd2160',
        maxQuality: 'highres',
        exactMatch: true,
        maxAvailable,
      };
    }
    const best = sortedAvailable[0];
    return {
      requested,
      effectiveQuality: best,
      minQuality: best,
      maxQuality: 'highres',
      exactMatch: false,
      maxAvailable,
    };
  }

  if (sortedAvailable.includes(requested)) {
    return {
      requested,
      effectiveQuality: requested,
      minQuality: requested,
      maxQuality: requested,
      exactMatch: true,
      maxAvailable,
    };
  }

  // Pick closest available quality at or below requested tier; otherwise lowest available
  const targetRank = qualityRank(requested);
  const atOrBelow = sortedAvailable.find((q) => qualityRank(q) >= targetRank);
  const fallback = atOrBelow ?? sortedAvailable[0];

  return {
    requested,
    effectiveQuality: fallback,
    minQuality: fallback,
    maxQuality: fallback,
    exactMatch: false,
    maxAvailable,
  };
}

export interface AdShieldCheckInput {
  activeId?: string | null;
  expectedId?: string | null;
  fallbackId?: string | null;
  previousId?: string | null;
  nowMs: number;
  switchGraceUntilMs: number;
  lastAdSkipMs: number;
  cooldownMs?: number;
}

/**
 * Prevents false-positive Ad-Shield triggers during legitimate video switches
 * (which previously muted normal videos and left them permanently silent).
 */
export function shouldTriggerAdShield({
  activeId,
  expectedId,
  fallbackId,
  previousId,
  nowMs,
  switchGraceUntilMs,
  lastAdSkipMs,
  cooldownMs = 1200,
}: AdShieldCheckInput): boolean {
  if (!activeId || !expectedId) return false;
  if (nowMs < switchGraceUntilMs) return false;
  if (nowMs - lastAdSkipMs < cooldownMs) return false;
  if (activeId === expectedId) return false;
  if (fallbackId && activeId === fallbackId) return false;
  if (previousId && activeId === previousId) return false;
  return true;
}

/**
 * Determines whether the player should automatically unmute and restore user volume
 * when playback starts or recovers.
 */
export function shouldRestoreAudioOnPlay(volume: number, isPlayerMuted: boolean): boolean {
  return volume > 0 && isPlayerMuted;
}

export function clampBrightness(value: number): number {
  return Math.round(Math.max(30, Math.min(150, value)));
}

export function clampVolume(value: number): number {
  return Math.round(Math.max(0, Math.min(100, value)));
}

export function computeBrightnessPercent(brightness: number): number {
  const clamped = clampBrightness(brightness);
  return Math.round(((clamped - 30) / 120) * 100);
}
