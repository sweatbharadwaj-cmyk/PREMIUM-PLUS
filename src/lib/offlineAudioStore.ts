export interface OfflineAudioTrack {
  id: string;
  title: string;
  artist: string;
  fileName: string;
  folderPath: string;
  format: string;
  sizeBytes: number;
  durationSec: number;
  addedAt: number;
  blob: Blob;
}

export interface OfflineTrackMeta {
  id: string;
  title: string;
  artist: string;
  fileName: string;
  folderPath: string;
  format: string;
  sizeBytes: number;
  durationSec: number;
  addedAt: number;
}

const AUDIO_EXT_REGEX = /\.(mp3|m4a|wav|flac|ogg|aac|opus|wma|webm)$/i;

export function isSupportedAudioFile(fileName: string, mimeType = ''): boolean {
  const lowerMime = (mimeType || '').toLowerCase();
  if (lowerMime.startsWith('audio/')) return true;
  return AUDIO_EXT_REGEX.test((fileName || '').trim());
}

export function parseAudioFilename(fileName: string): {
  title: string;
  artist: string;
  format: string;
} {
  const trimmed = (fileName || 'Unknown Track.mp3').trim();
  const extMatch = trimmed.match(/\.([a-z0-9]{2,5})$/i);
  const format = extMatch ? extMatch[1].toUpperCase() : 'MP3';
  let base = extMatch ? trimmed.slice(0, -extMatch[0].length) : trimmed;

  // Clean underscores and leading track numbers like "01 - ", "02. ", "05_"
  base = base
    .replace(/^\s*\d{1,3}\s*[-._)]\s*/, '')
    .replace(/_/g, ' ')
    .replace(/^\s*\d{1,3}\s*[-.)]\s*/, '')
    .replace(/\[(320\s*kbps|128\s*kbps|pagalworld|djpunjab|mr-jatt|songs\.pk|mp3)[^\]]*\]/gi, '')
    .replace(/\((official\s*(video|audio)|full\s*song|lyrics|hd|4k)[^)]*\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!base) {
    return { title: 'Untitled Audio', artist: 'Local Storage', format };
  }

  const dashParts = base.split(/\s+[-–—]\s+/);
  if (dashParts.length >= 2 && dashParts[0].length <= 42) {
    const artist = dashParts[0].trim() || 'Local Storage';
    const title = dashParts.slice(1).join(' - ').trim() || base;
    return { title, artist, format };
  }

  return { title: base, artist: 'Local Storage', format };
}

export function formatOfflineDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

// IndexedDB Persistence for Offline Local Audio Library
const DB_NAME = 'premium_plus_offline_audio_v1';
const DB_VERSION = 1;
const TRACKS_STORE = 'tracks';
const META_STORE = 'meta';

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(TRACKS_STORE)) {
        db.createObjectStore(TRACKS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open offline DB'));
  });
}

export async function loadOfflineTracks(): Promise<OfflineAudioTrack[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(TRACKS_STORE, 'readonly');
      const req = tx.objectStore(TRACKS_STORE).getAll();
      req.onsuccess = () => {
        const list = (req.result as OfflineAudioTrack[]) || [];
        list.sort((a, b) => b.addedAt - a.addedAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveOfflineTracks(tracks: OfflineAudioTrack[]): Promise<void> {
  if (!tracks.length) return;
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(TRACKS_STORE, 'readwrite');
      const store = tx.objectStore(TRACKS_STORE);
      for (const track of tracks) {
        store.put(track);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export async function deleteOfflineTrack(id: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(TRACKS_STORE, 'readwrite');
      tx.objectStore(TRACKS_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function clearOfflineTracks(): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(TRACKS_STORE, 'readwrite');
      tx.objectStore(TRACKS_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function saveLastDirectoryHandle(handle: unknown): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readwrite');
      tx.objectStore(META_STORE).put({ key: 'lastDirectoryHandle', value: handle });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Some browsers disallow serializing handles in IDB
  }
}

export async function loadLastDirectoryHandle(): Promise<unknown | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(META_STORE, 'readonly');
      const req = tx.objectStore(META_STORE).get('lastDirectoryHandle');
      req.onsuccess = () => resolve(req.result?.value ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function probeAudioDuration(blob: Blob): Promise<number> {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return 0;
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    const timer = window.setTimeout(() => {
      URL.revokeObjectURL(url);
      resolve(0);
    }, 3000);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      URL.revokeObjectURL(url);
      resolve(dur);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(0);
    };
    audio.src = url;
  });
}

export async function convertFilesToOfflineTracks(
  files: Array<{ file: File; folderPath?: string }>
): Promise<OfflineAudioTrack[]> {
  const valid = files.filter(({ file }) => isSupportedAudioFile(file.name, file.type));
  const now = Date.now();
  const tracks: OfflineAudioTrack[] = [];

  for (let i = 0; i < valid.length; i++) {
    const { file, folderPath } = valid[i];
    const parsed = parseAudioFilename(file.name);
    const id = `local-${file.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${file.size}`;
    const durationSec = await probeAudioDuration(file);
    tracks.push({
      id,
      title: parsed.title,
      artist: parsed.artist,
      fileName: file.name,
      folderPath: folderPath || 'Device Storage',
      format: parsed.format,
      sizeBytes: file.size,
      durationSec,
      addedAt: now + i,
      blob: file,
    });
  }

  return tracks;
}
