import type { VideoItem } from '../data/videos';

const YT_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const MAX_CACHED_IMAGES = 260;

/**
 * Persistent in-memory thumbnail registry so already-downloaded thumbnails
 * NEVER blink, reset, or disappear when scrolling fast down and back up.
 */
const verifiedUrlByVideoId = new Map<string, string>();
const loadedUrls = new Set<string>();
const failedUrls = new Set<string>();
const decodedImageLru = new Map<string, HTMLImageElement>();

export function buildThumbCandidates(
  video: Pick<VideoItem, 'id' | 'thumbnail' | 'fallbackThumbnail'>
): string[] {
  const candidates: string[] = [];

  const locked = verifiedUrlByVideoId.get(video.id);
  if (locked && !failedUrls.has(locked)) {
    candidates.push(locked);
  }

  if (video.thumbnail && !failedUrls.has(video.thumbnail) && !candidates.includes(video.thumbnail)) {
    candidates.push(video.thumbnail);
  }

  if (YT_ID_RE.test(video.id)) {
    const hq = `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`;
    const mq = `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`;
    if (!failedUrls.has(hq) && !candidates.includes(hq)) candidates.push(hq);
    if (!failedUrls.has(mq) && !candidates.includes(mq)) candidates.push(mq);
  } else if (
    video.fallbackThumbnail &&
    !failedUrls.has(video.fallbackThumbnail) &&
    !candidates.includes(video.fallbackThumbnail)
  ) {
    candidates.push(video.fallbackThumbnail);
  }

  if (candidates.length === 0 && video.thumbnail) {
    candidates.push(video.thumbnail);
  }
  return candidates;
}

export function needsYouTubeLetterboxCrop(url: string): boolean {
  return url.includes('/hqdefault.jpg') || url.includes('/sddefault.jpg');
}

export function getVerifiedThumbUrl(videoId: string): string | null {
  return verifiedUrlByVideoId.get(videoId) ?? null;
}

export function isThumbUrlLoaded(url: string): boolean {
  return loadedUrls.has(url);
}

export function markThumbLoaded(videoId: string, url: string): void {
  if (!url) return;
  verifiedUrlByVideoId.set(videoId, url);
  loadedUrls.add(url);
  failedUrls.delete(url);
}

export function markThumbFailed(videoId: string, url: string): void {
  if (!url) return;
  failedUrls.add(url);
  if (verifiedUrlByVideoId.get(videoId) === url) {
    verifiedUrlByVideoId.delete(videoId);
  }
}

function retainDecodedImage(url: string, img: HTMLImageElement): void {
  if (decodedImageLru.has(url)) {
    decodedImageLru.delete(url);
  }
  decodedImageLru.set(url, img);
  while (decodedImageLru.size > MAX_CACHED_IMAGES) {
    const oldestKey = decodedImageLru.keys().next().value;
    if (oldestKey === undefined) break;
    decodedImageLru.delete(oldestKey);
  }
}

/**
 * Pre-downloads and holds decoded Image objects in a bounded LRU cache so
 * scrolling down and rapidly flinging back up renders thumbnails in 0ms
 * with zero white flash and zero re-download blink.
 */
export function prewarmThumbnails(
  videos: ReadonlyArray<Pick<VideoItem, 'id' | 'thumbnail' | 'fallbackThumbnail'>>,
  limit = 24
): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;

  let warmed = 0;
  for (const video of videos) {
    if (warmed >= limit) break;
    const candidates = buildThumbCandidates(video);
    const primary = candidates[0];
    if (!primary) continue;
    if (loadedUrls.has(primary) && decodedImageLru.has(primary)) continue;

    warmed += 1;
    const probe = (index: number) => {
      const url = candidates[index];
      if (!url) return;
      if (decodedImageLru.has(url) && loadedUrls.has(url)) {
        markThumbLoaded(video.id, url);
        return;
      }
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.decoding = 'async';
      img.onload = () => {
        // YouTube returns a 120x90 gray placeholder when hq720/maxres does not exist
        if (img.naturalWidth <= 120 && index + 1 < candidates.length) {
          markThumbFailed(video.id, url);
          probe(index + 1);
          return;
        }
        markThumbLoaded(video.id, url);
        retainDecodedImage(url, img);
      };
      img.onerror = () => {
        markThumbFailed(video.id, url);
        if (index + 1 < candidates.length) {
          probe(index + 1);
        }
      };
      img.src = url;
    };

    probe(0);
  }
}

export function resetThumbnailCacheForTests(): void {
  verifiedUrlByVideoId.clear();
  loadedUrls.clear();
  failedUrls.clear();
  decodedImageLru.clear();
}
