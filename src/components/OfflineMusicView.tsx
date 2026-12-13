import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FolderSearch,
  Headphones,
  Loader2,
  Minus,
  Music,
  Palette,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  getAcousticPreset,
  playAcousticModeEngagePulse,
  type AcousticPresetId,
} from '../lib/audioFxEngine';
import {
  clearOfflineTracks,
  convertFilesToOfflineTracks,
  deleteOfflineTrack,
  formatFileSize,
  formatOfflineDuration,
  isSupportedAudioFile,
  loadLastDirectoryHandle,
  loadOfflineTracks,
  saveLastDirectoryHandle,
  saveOfflineTracks,
  type OfflineAudioTrack,
} from '../lib/offlineAudioStore';
import type { GlobalAppTheme } from '../lib/themeCatalog';
import { AcousticFxButton } from './AcousticFxButton';
import { OfflinePlayerIcon } from './AppIcons';
import { CosmicMusicStage } from './CosmicMusicStage';

interface OfflineMusicViewProps {
  activeTheme: GlobalAppTheme;
  onOpenThemeStudio: () => void;
  onStartOfflinePlayback?: () => void;
  rescanTrigger?: number;
}

type RepeatMode = 'off' | 'all' | 'one';

interface FileSystemHandleLike {
  kind: 'file' | 'directory';
  name: string;
}

interface FileSystemFileHandleLike extends FileSystemHandleLike {
  kind: 'file';
  getFile: () => Promise<File>;
}

interface FileSystemDirectoryHandleLike extends FileSystemHandleLike {
  kind: 'directory';
  values: () => AsyncIterable<FileSystemHandleLike>;
  queryPermission?: (desc?: { mode?: 'read' }) => Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission?: (desc?: { mode?: 'read' }) => Promise<'granted' | 'denied' | 'prompt'>;
}

async function scanDirectoryRecursive(
  dirHandle: FileSystemDirectoryHandleLike,
  prefix = '',
  depth = 0,
  collected: Array<{ file: File; folderPath: string }> = []
): Promise<Array<{ file: File; folderPath: string }>> {
  if (depth > 5 || collected.length >= 600) return collected;
  const folderPath = prefix ? `${prefix}/${dirHandle.name}` : dirHandle.name;

  try {
    for await (const entry of dirHandle.values()) {
      if (collected.length >= 600) break;
      if (entry.kind === 'file') {
        if (isSupportedAudioFile(entry.name)) {
          try {
            const file = await (entry as FileSystemFileHandleLike).getFile();
            collected.push({ file, folderPath });
          } catch {
            // Skip unreadable file
          }
        }
      } else if (entry.kind === 'directory') {
        await scanDirectoryRecursive(
          entry as FileSystemDirectoryHandleLike,
          folderPath,
          depth + 1,
          collected
        );
      }
    }
  } catch {
    // Ignore permission errors in protected subdirectories
  }
  return collected;
}

function LiveEqBars({ playing }: { playing: boolean }) {
  return (
    <span className="inline-flex items-end gap-[2px] h-3.5" aria-hidden="true">
      <span
        className={`w-[2.5px] rounded-full bg-amber-400 transition-all ${
          playing ? 'animate-pulse h-3.5' : 'h-1.5'
        }`}
      />
      <span
        className={`w-[2.5px] rounded-full bg-cyan-400 transition-all ${
          playing ? 'animate-bounce h-2.5' : 'h-2'
        }`}
      />
      <span
        className={`w-[2.5px] rounded-full bg-amber-300 transition-all ${
          playing ? 'animate-pulse h-3' : 'h-1'
        }`}
      />
    </span>
  );
}

export function OfflineMusicView({
  activeTheme,
  onOpenThemeStudio,
  onStartOfflinePlayback,
  rescanTrigger = 0,
}: OfflineMusicViewProps) {
  const [tracks, setTracks] = useState<OfflineAudioTrack[]>([]);
  const [activeTrackId, setActiveTrackId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(90);
  const [shuffleMode, setShuffleMode] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('all');
  const [eqPresetId, setEqPresetId] = useState<AcousticPresetId>('8D Audio');
  const [fxFeedback, setFxFeedback] = useState<string | null>(null);
  const [wingStyleIndex, setWingStyleIndex] = useState(2);
  const [savedFolderName, setSavedFolderName] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const filesInputRef = useRef<HTMLInputElement | null>(null);
  const fxTimerRef = useRef<number | null>(null);
  const savedDirHandleRef = useRef<FileSystemDirectoryHandleLike | null>(null);

  // Web Audio API DSP graph refs for real local MP3 EQ + 8D Panning
  const audioCtxRef = useRef<AudioContext | null>(null);
  const bassNodeRef = useRef<BiquadFilterNode | null>(null);
  const midNodeRef = useRef<BiquadFilterNode | null>(null);
  const trebleNodeRef = useRef<BiquadFilterNode | null>(null);
  const pannerNodeRef = useRef<StereoPannerNode | null>(null);
  const pannerRafRef = useRef<number | null>(null);

  const activePreset = getAcousticPreset(eqPresetId);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tracks;
    return tracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.folderPath.toLowerCase().includes(q) ||
        t.format.toLowerCase().includes(q)
    );
  }, [tracks, searchQuery]);

  const activeTrack = useMemo(
    () => tracks.find((t) => t.id === activeTrackId) || null,
    [tracks, activeTrackId]
  );

  // Load previously auto-detected offline tracks from IndexedDB on mount
  useEffect(() => {
    let cancelled = false;
    loadOfflineTracks().then((saved) => {
      if (cancelled) return;
      if (saved.length > 0) {
        setTracks(saved);
        setActiveTrackId((prev) => prev || saved[0].id);
      }
    });
    loadLastDirectoryHandle().then((handle) => {
      if (cancelled || !handle) return;
      const dir = handle as FileSystemDirectoryHandleLike;
      if (dir && dir.kind === 'directory') {
        savedDirHandleRef.current = dir;
        setSavedFolderName(dir.name);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-morph crystal wings only while playing
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setWingStyleIndex((prev) => (prev + 1) % 5);
      }
    }, 4500);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  // Initialize Web Audio DSP chain when playing local audio
  const ensureWebAudioChain = () => {
    const audioEl = audioRef.current;
    if (!audioEl || audioCtxRef.current) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(audioEl);
      const bass = ctx.createBiquadFilter();
      bass.type = 'lowshelf';
      bass.frequency.value = 110;

      const mid = ctx.createBiquadFilter();
      mid.type = 'peaking';
      mid.frequency.value = 1100;
      mid.Q.value = 1.0;

      const treble = ctx.createBiquadFilter();
      treble.type = 'highshelf';
      treble.frequency.value = 4800;

      const panner = ctx.createStereoPanner();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.ratio.value = 3;

      source
        .connect(bass)
        .connect(mid)
        .connect(treble)
        .connect(panner)
        .connect(compressor)
        .connect(ctx.destination);

      audioCtxRef.current = ctx;
      bassNodeRef.current = bass;
      midNodeRef.current = mid;
      trebleNodeRef.current = treble;
      pannerNodeRef.current = panner;
    } catch {
      // Fallback to direct HTMLAudioElement output
    }
  };

  // Apply real EQ gains + throttled 8D Orbit panner (only while playing!)
  useEffect(() => {
    const bassMap: Record<AcousticPresetId, [number, number, number, boolean]> = {
      '8D Audio': [5, 1, 3.5, true],
      'Bass Boost': [11, -1.5, 2, false],
      '3D Spatial': [4, 2, 5, true],
      Studio: [1.5, 1, 2.5, false],
      Concert: [4.5, 2.5, 3, false],
      Vocal: [-1.5, 6.5, 3.5, false],
      Dolby: [6, 2.5, 4.5, true],
      Club: [9.5, 0.5, 4, false],
      'Lo-Fi': [4.5, -2, -5.5, false],
      Night: [2, 3, 2, false],
      Treble: [-1, 1.5, 8.5, false],
      Car: [12, 0.5, 3, false],
    };
    const [b, m, t, orbit] = bassMap[eqPresetId] || [0, 0, 0, false];

    if (bassNodeRef.current) bassNodeRef.current.gain.value = b;
    if (midNodeRef.current) midNodeRef.current.gain.value = m;
    if (trebleNodeRef.current) trebleNodeRef.current.gain.value = t;

    if (pannerRafRef.current) {
      cancelAnimationFrame(pannerRafRef.current);
      pannerRafRef.current = null;
    }
    if (orbit && isPlaying && pannerNodeRef.current) {
      const start = performance.now();
      let lastUpdate = 0;
      const tick = (now: number) => {
        if (now - lastUpdate >= 50) {
          lastUpdate = now;
          const elapsed = (now - start) / 1000;
          if (pannerNodeRef.current) {
            pannerNodeRef.current.pan.value = Math.sin(elapsed * 0.65) * 0.78;
          }
        }
        pannerRafRef.current = requestAnimationFrame(tick);
      };
      pannerRafRef.current = requestAnimationFrame(tick);
    } else if (pannerNodeRef.current) {
      pannerNodeRef.current.pan.value = 0;
    }

    return () => {
      if (pannerRafRef.current) {
        cancelAnimationFrame(pannerRafRef.current);
        pannerRafRef.current = null;
      }
    };
  }, [eqPresetId, isPlaying]);

  // Sync volume to <audio>
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, volume / 100));
    }
  }, [volume]);

  // Cleanup object URL on unmount
  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      if (pannerRafRef.current) cancelAnimationFrame(pannerRafRef.current);
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const playTrack = (track: OfflineAudioTrack) => {
    onStartOfflinePlayback?.();
    const audioEl = audioRef.current;
    if (!audioEl) return;

    ensureWebAudioChain();
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    const url = URL.createObjectURL(track.blob);
    objectUrlRef.current = url;
    setActiveTrackId(track.id);
    setCurrentTime(0);
    setDuration(track.durationSec || 0);
    setWingStyleIndex((prev) => (prev + 1) % 5);

    audioEl.src = url;
    audioEl.volume = Math.max(0, Math.min(1, volume / 100));
    audioEl
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  };

  const handleTogglePlay = () => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    if (!activeTrack && tracks[0]) {
      playTrack(tracks[0]);
      return;
    }
    if (!activeTrack) return;

    if (!audioEl.src) {
      playTrack(activeTrack);
      return;
    }

    if (isPlaying) {
      audioEl.pause();
      setIsPlaying(false);
    } else {
      onStartOfflinePlayback?.();
      ensureWebAudioChain();
      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      audioEl
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const handleNext = () => {
    const list = filteredTracks.length > 0 ? filteredTracks : tracks;
    if (!list.length) return;
    if (shuffleMode && list.length > 1) {
      const others = list.filter((t) => t.id !== activeTrackId);
      const pick = others[Math.floor(Math.random() * others.length)] || list[0];
      playTrack(pick);
      return;
    }
    const idx = list.findIndex((t) => t.id === activeTrackId);
    const next = list[(idx + 1 + list.length) % list.length];
    if (next) playTrack(next);
  };

  const handlePrev = () => {
    const list = filteredTracks.length > 0 ? filteredTracks : tracks;
    if (!list.length) return;
    const idx = list.findIndex((t) => t.id === activeTrackId);
    const prev = list[(idx - 1 + list.length) % list.length];
    if (prev) playTrack(prev);
  };

  const handleSeek = (sec: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = sec;
      setCurrentTime(sec);
    }
  };

  const ingestFileList = async (files: Array<{ file: File; folderPath?: string }>, sourceLabel: string) => {
    setIsScanning(true);
    setScanMessage(`Scanning ${sourceLabel} for MP3 & audio files...`);
    try {
      const parsed = await convertFilesToOfflineTracks(files);
      if (parsed.length === 0) {
        setScanMessage('No MP3 / M4A / FLAC / WAV audio files found in that selection.');
        return;
      }
      await saveOfflineTracks(parsed);
      setTracks((prev) => {
        const map = new Map<string, OfflineAudioTrack>();
        for (const t of prev) map.set(t.id, t);
        for (const t of parsed) map.set(t.id, t);
        return Array.from(map.values()).sort((a, b) => b.addedAt - a.addedAt);
      });
      setScanMessage(`Auto-detected ${parsed.length} offline audio track${parsed.length > 1 ? 's' : ''} ready to play.`);
      if (!activeTrackId && parsed[0]) {
        setActiveTrackId(parsed[0].id);
      }
    } finally {
      setIsScanning(false);
    }
  };

  // Auto-Detect Device Storage Folder using File System Access API (with universal webkitdirectory fallback)
  const handleAutoDetectFolder = async () => {
    const w = window as unknown as {
      showDirectoryPicker?: (opts?: { mode?: 'read' }) => Promise<FileSystemDirectoryHandleLike>;
    };

    if (typeof w.showDirectoryPicker === 'function') {
      try {
        const dirHandle = await w.showDirectoryPicker({ mode: 'read' });
        savedDirHandleRef.current = dirHandle;
        setSavedFolderName(dirHandle.name);
        void saveLastDirectoryHandle(dirHandle);
        setIsScanning(true);
        setScanMessage(`Auto-scanning "${dirHandle.name}" & subfolders for MP3 files...`);
        const found = await scanDirectoryRecursive(dirHandle);
        await ingestFileList(found, `"${dirHandle.name}"`);
        return;
      } catch (err) {
        const name = (err as { name?: string })?.name;
        if (name === 'AbortError') return;
        // Fall through to webkitdirectory input if File System Access is blocked in iframe
      }
    }
    folderInputRef.current?.click();
  };

  const handleRescanSavedFolder = async () => {
    const dir = savedDirHandleRef.current;
    if (!dir) {
      void handleAutoDetectFolder();
      return;
    }
    try {
      if (dir.requestPermission) {
        const perm = await dir.requestPermission({ mode: 'read' });
        if (perm !== 'granted') {
          void handleAutoDetectFolder();
          return;
        }
      }
      setIsScanning(true);
      setScanMessage(`Re-scanning "${dir.name}" for new MP3 files...`);
      const found = await scanDirectoryRecursive(dir);
      await ingestFileList(found, `"${dir.name}"`);
    } catch {
      void handleAutoDetectFolder();
    }
  };

  const handleRescanRef = useRef(handleRescanSavedFolder);
  handleRescanRef.current = handleRescanSavedFolder;

  useEffect(() => {
    if (rescanTrigger > 0) {
      void handleRescanRef.current();
    }
  }, [rescanTrigger]);

  const handleInputFilesSelected = (e: React.ChangeEvent<HTMLInputElement>, label: string) => {
    const list = e.target.files;
    if (!list || list.length === 0) return;
    const files: Array<{ file: File; folderPath?: string }> = [];
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || '';
      const folder = rel.includes('/') ? rel.split('/').slice(0, -1).join('/') : 'Device Storage';
      files.push({ file: f, folderPath: folder });
    }
    e.target.value = '';
    void ingestFileList(files, label);
  };

  const handleRemoveTrack = async (id: string) => {
    await deleteOfflineTrack(id);
    setTracks((prev) => prev.filter((t) => t.id !== id));
    if (activeTrackId === id) {
      audioRef.current?.pause();
      setIsPlaying(false);
      setActiveTrackId(null);
      setCurrentTime(0);
    }
  };

  const handleClearLibrary = async () => {
    await clearOfflineTracks();
    audioRef.current?.pause();
    setIsPlaying(false);
    setTracks([]);
    setActiveTrackId(null);
    setCurrentTime(0);
    setScanMessage('Offline library cleared.');
  };

  const handleSelectPreset = (id: AcousticPresetId) => {
    const preset = getAcousticPreset(id);
    setEqPresetId(id);
    playAcousticModeEngagePulse(preset);
    setWingStyleIndex((prev) => (prev + 1) % 5);
    setFxFeedback(`${preset.label} · ${preset.tagline}`);
    if (fxTimerRef.current) window.clearTimeout(fxTimerRef.current);
    fxTimerRef.current = window.setTimeout(() => setFxFeedback(null), 2200);
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="relative space-y-4 sm:space-y-5">
      {/* Hidden local HTML5 audio element */}
      <audio
        ref={audioRef}
        preload="metadata"
        onTimeUpdate={() => {
          if (audioRef.current) setCurrentTime(audioRef.current.currentTime);
        }}
        onLoadedMetadata={() => {
          if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
            setDuration(audioRef.current.duration);
          }
        }}
        onEnded={() => {
          if (repeatMode === 'one' && audioRef.current) {
            audioRef.current.currentTime = 0;
            audioRef.current.play().catch(() => {});
          } else if (repeatMode === 'all' || shuffleMode) {
            handleNext();
          } else {
            setIsPlaying(false);
          }
        }}
      />

      {/* Hidden inputs for universal folder & file auto-detection */}
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg,.aac,.opus"
        onChange={(e) => handleInputFilesSelected(e, 'Storage Folder')}
        className="hidden"
        aria-hidden="true"
      />
      <input
        ref={filesInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg,.aac,.opus"
        onChange={(e) => handleInputFilesSelected(e, 'Selected MP3 Files')}
        className="hidden"
        aria-hidden="true"
      />

      {/* COMPACT TOP STORAGE AUTO-DETECT & LOCAL SEARCH BAR */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex-1 min-w-[210px] flex items-center gap-2 h-11 rounded-full crystal-sheer px-3.5 shadow-[0_10px_24px_-12px_rgba(14,116,144,0.28)]">
          <Search className="w-4 h-4 text-slate-700 shrink-0" />
          <input
            type="search"
            inputMode="search"
            enterKeyHint="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search your songs..."
            aria-label="Search offline songs"
            className="flex-1 min-w-0 bg-transparent text-[15px] sm:text-sm font-medium text-[#0F172A] placeholder:text-slate-600 focus:outline-none select-text touch-auto"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="w-7 h-7 rounded-full crystal-orb text-slate-700 flex items-center justify-center shrink-0"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleAutoDetectFolder()}
          disabled={isScanning}
          className="h-11 px-4 rounded-full crystal-orb-active text-amber-950 font-extrabold text-xs inline-flex items-center gap-2 shrink-0 hover:scale-[1.02] transition-transform disabled:opacity-60"
          aria-label="Scan music folder"
        >
          {isScanning ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <FolderSearch className="w-4 h-4" />
          )}
          <span>Scan Folder</span>
        </button>

        <button
          type="button"
          onClick={() => filesInputRef.current?.click()}
          disabled={isScanning}
          className="h-11 px-3.5 rounded-full crystal-orb text-[#0F172A] font-extrabold text-xs inline-flex items-center gap-1.5 shrink-0 hover:scale-[1.02] transition-transform"
          aria-label="Add songs from device"
        >
          <Upload className="w-4 h-4" />
          <span>Add Songs</span>
        </button>

        {savedFolderName && (
          <button
            type="button"
            onClick={() => void handleRescanSavedFolder()}
            disabled={isScanning}
            className="w-11 h-11 rounded-full crystal-orb text-[#0F172A] flex items-center justify-center shrink-0"
            title={`Re-scan "${savedFolderName}"`}
            aria-label={`Re-scan ${savedFolderName}`}
          >
            <RefreshCw className={`w-4 h-4 ${isScanning ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      {/* MAIN TWO-COLUMN COSMIC OFFLINE PLAYER + LOCAL MP3 LIBRARY */}
      <div className="grid grid-cols-1 min-[900px]:grid-cols-12 gap-4 lg:gap-6 items-start">
        <section
          className="order-1 min-[900px]:col-span-5 min-[900px]:sticky min-[900px]:top-2.5 relative rounded-[1.75rem] sm:rounded-[2rem] overflow-visible p-3.5 sm:p-5 border border-white/65 shadow-[0_24px_56px_-18px_rgba(15,23,42,0.52)] transition-all duration-[1200ms]"
          style={{ background: activeTheme.deckBg }}
          aria-label="Offline Local MP3 Cosmic Player"
        >
          <div className="relative z-10 space-y-3.5 text-white">
            {/* Top Header Row: Clean Player Title + Single Expandable FX Button + Themes */}
            <div className="flex items-center justify-between gap-2">
              <div className="leading-tight min-w-0 pl-1">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-cyan-200 tracking-wide whitespace-nowrap">
                  <OfflinePlayerIcon className="w-4 h-4 text-cyan-200 shrink-0" />
                  <span>Offline Player</span>
                </div>
                <div className="text-[10.5px] font-semibold text-white/75 truncate">
                  {tracks.length > 0
                    ? `${tracks.length} ${tracks.length === 1 ? 'song' : 'songs'}`
                    : activeTheme.name}
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <AcousticFxButton
                  activePresetId={eqPresetId}
                  onSelectPreset={handleSelectPreset}
                  ariaLabel="Offline player Sound FX"
                />
                <button
                  type="button"
                  onClick={onOpenThemeStudio}
                  className="flex flex-col items-center gap-0.5 group"
                  aria-label="Open Themes"
                  title="Themes"
                >
                  <span className="w-10 h-10 rounded-full vision-3d-orb text-amber-200 flex items-center justify-center group-hover:scale-105 transition-transform">
                    <Palette className="w-4 h-4 mx-icon-shadow" />
                  </span>
                  <span className="text-[9.5px] font-extrabold text-white/85 tracking-wide">
                    Themes
                  </span>
                </button>
              </div>
            </div>

            {/* Rotating Headphone Disc + Cosmic Wings */}
            <CosmicMusicStage
              title={activeTrack?.title || 'Offline Player'}
              isPlaying={isPlaying}
              preset={activePreset}
              theme={activeTheme}
              wingStyleIndex={wingStyleIndex}
              compact={true}
            />

            {/* Track Title & Active Acoustic Status */}
            <div className="text-center space-y-1 px-2">
              <h2 className="text-base sm:text-xl font-extrabold text-white leading-tight line-clamp-1 tracking-tight drop-shadow">
                {activeTrack?.title || 'Offline Player'}
              </h2>
              <p className="text-xs font-semibold text-white/80 flex items-center gap-1.5 justify-center max-w-full min-w-0">
                <Headphones className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                <span className="truncate">
                  {activeTrack
                    ? `${activeTrack.artist} · ${activeTrack.format}`
                    : 'Play songs from your device'}
                </span>
              </p>
              <div className="text-[11px] font-mono font-bold text-cyan-200/95 h-4 truncate">
                {fxFeedback || scanMessage || `${activePreset.label} · ${activePreset.tagline}`}
              </div>
            </div>

            {/* Seek Timeline */}
            <div className="space-y-1">
              <div className="relative flex items-center h-6">
                <div className="w-full h-1.5 rounded-full bg-white/25 relative">
                  <div
                    className="h-full rounded-full neon-progress-fill transition-[width] duration-150"
                    style={{ width: `${progressPct}%` }}
                  />
                  <span
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full neon-progress-thumb pointer-events-none"
                    style={{ left: `${progressPct}%` }}
                    aria-hidden="true"
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={duration || 100}
                  step={0.5}
                  value={Math.min(currentTime, duration || 100)}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  aria-label="Offline track timeline"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
              <div className="flex justify-between text-[11px] font-mono tabular-nums font-bold text-white/85">
                <span>{formatOfflineDuration(currentTime)}</span>
                <span>{formatOfflineDuration(duration)}</span>
              </div>
            </div>

            {/* Symmetrical 3D Vision Transport Orbs */}
            <div className="flex items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={() => setShuffleMode((v) => !v)}
                className={`w-10 h-10 rounded-full flex items-center justify-center ${
                  shuffleMode ? 'vision-3d-orb-active text-white' : 'vision-3d-orb text-white/90'
                }`}
                aria-label="Shuffle offline tracks"
                title="Shuffle"
              >
                <Shuffle className="w-4 h-4 mx-icon-shadow" />
              </button>

              <button
                type="button"
                onClick={handlePrev}
                className="w-11 h-11 rounded-full vision-3d-orb text-white flex items-center justify-center"
                aria-label="Previous offline song"
                title="Previous"
              >
                <SkipBack className="w-5 h-5 fill-current mx-icon-shadow" />
              </button>

              <button
                type="button"
                onClick={handleTogglePlay}
                className="w-15 h-15 rounded-full vision-3d-orb-active text-white flex items-center justify-center"
                aria-label={isPlaying ? 'Pause offline song' : 'Play offline song'}
                title={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? (
                  <Pause className="w-6 h-6 fill-current mx-icon-shadow" />
                ) : (
                  <Play className="w-6 h-6 fill-current ml-0.5 mx-icon-shadow" />
                )}
              </button>

              <button
                type="button"
                onClick={handleNext}
                className="w-11 h-11 rounded-full vision-3d-orb text-white flex items-center justify-center"
                aria-label="Next offline song"
                title="Next"
              >
                <SkipForward className="w-5 h-5 fill-current mx-icon-shadow" />
              </button>

              <button
                type="button"
                onClick={() =>
                  setRepeatMode((m) => (m === 'all' ? 'one' : m === 'one' ? 'off' : 'all'))
                }
                className={`w-10 h-10 rounded-full flex items-center justify-center ${
                  repeatMode !== 'off'
                    ? 'vision-3d-orb-active text-white'
                    : 'vision-3d-orb text-white/90'
                }`}
                aria-label={`Repeat mode: ${repeatMode}`}
                title={`Repeat: ${repeatMode}`}
              >
                {repeatMode === 'one' ? (
                  <Repeat1 className="w-4 h-4 mx-icon-shadow" />
                ) : (
                  <Repeat className="w-4 h-4 mx-icon-shadow" />
                )}
              </button>
            </div>

            {/* Glossy Volume Console */}
            <div className="pt-2 border-t border-white/20 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setVolume((v) => (v === 0 ? 90 : 0))}
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  volume === 0 ? 'vision-3d-orb-active text-rose-300' : 'vision-3d-orb text-white'
                }`}
                aria-label="Toggle offline mute"
              >
                {volume === 0 ? (
                  <VolumeX className="w-4 h-4 mx-icon-shadow" />
                ) : volume < 45 ? (
                  <Volume1 className="w-4 h-4 mx-icon-shadow" />
                ) : (
                  <Volume2 className="w-4 h-4 mx-icon-shadow" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setVolume((v) => Math.max(0, v - 10))}
                className="w-7 h-7 rounded-full vision-3d-orb text-white flex items-center justify-center shrink-0"
                aria-label="Volume down"
              >
                <Minus className="w-3.5 h-3.5 mx-icon-shadow" />
              </button>
              <div className="relative flex-1 flex items-center h-7">
                <div className="w-full h-2 rounded-full bg-white/22 relative">
                  <div
                    className="h-full rounded-full neon-progress-fill transition-[width] duration-150"
                    style={{ width: `${volume}%` }}
                  />
                  <span
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full neon-progress-thumb pointer-events-none"
                    style={{ left: `${volume}%` }}
                    aria-hidden="true"
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={volume}
                  onChange={(e) => setVolume(Number(e.target.value))}
                  aria-label="Offline player volume"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>
              <button
                type="button"
                onClick={() => setVolume((v) => Math.min(100, v + 10))}
                className="w-7 h-7 rounded-full vision-3d-orb text-white flex items-center justify-center shrink-0"
                aria-label="Volume up"
              >
                <Plus className="w-3.5 h-3.5 mx-icon-shadow" />
              </button>
              <span className="text-[11px] font-mono tabular-nums font-extrabold text-white/90 min-w-[32px] text-right">
                {volume}%
              </span>
            </div>
          </div>
        </section>

        {/* LOCAL STORAGE MP3 SONGS LIST */}
        <div className="order-2 min-[900px]:col-span-7 min-w-0">
          <section className="crystal-sheer rounded-3xl p-3 sm:p-4 space-y-2">
            <div className="px-2 pb-2 flex items-center justify-between gap-2 border-b border-white/35">
              <h3 className="text-sm font-extrabold text-[#0F172A] truncate">My Songs</h3>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs text-slate-700 font-semibold tabular-nums">
                  {filteredTracks.length} {filteredTracks.length === 1 ? 'song' : 'songs'}
                </span>
                {tracks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleClearLibrary()}
                    className="w-8 h-8 rounded-full crystal-orb text-rose-700 flex items-center justify-center"
                    aria-label="Clear all songs"
                    title="Clear All Songs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {filteredTracks.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-4">
                <div className="w-16 h-16 mx-auto rounded-full crystal-orb-active text-amber-950 flex items-center justify-center">
                  <Music className="w-7 h-7" />
                </div>
                <div className="space-y-1 max-w-sm mx-auto">
                  <h4 className="text-base font-extrabold text-[#0F172A]">
                    {tracks.length === 0 ? 'Add Your Songs' : 'No matching song'}
                  </h4>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {tracks.length === 0
                      ? 'Scan your Music folder or pick audio files from your device.'
                      : 'Clear your search to see all songs.'}
                  </p>
                </div>
                {tracks.length === 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleAutoDetectFolder()}
                      className="h-11 px-5 rounded-full crystal-orb-active text-amber-950 font-extrabold text-xs inline-flex items-center gap-2"
                    >
                      <FolderSearch className="w-4 h-4" />
                      <span>Scan Folder</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => filesInputRef.current?.click()}
                      className="h-11 px-4 rounded-full crystal-orb text-[#0F172A] font-extrabold text-xs inline-flex items-center gap-2"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Add Songs</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="divide-y divide-white/25">
                {filteredTracks.map((track, idx) => {
                  const isCurrent = activeTrackId === track.id;
                  return (
                    <div
                      key={track.id}
                      className={`py-2.5 px-2 rounded-2xl flex items-center gap-3 transition-colors ${
                        isCurrent ? 'bg-white/26' : 'hover:bg-white/14'
                      }`}
                    >
                      <span className="w-5 text-[11px] font-mono font-bold text-slate-600 text-center shrink-0 tabular-nums">
                        {isCurrent ? <LiveEqBars playing={isPlaying} /> : idx + 1}
                      </span>

                      <button
                        type="button"
                        onClick={() => (isCurrent ? handleTogglePlay() : playTrack(track))}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <div className="w-11 h-11 rounded-2xl crystal-orb-active text-amber-950 font-mono text-[10px] font-extrabold flex items-center justify-center shrink-0">
                          {track.format}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-sm font-bold truncate ${
                              isCurrent ? 'text-amber-950' : 'text-[#0F172A]'
                            }`}
                          >
                            {track.title}
                          </div>
                          <div className="text-xs text-slate-700 truncate mt-0.5">
                            {track.artist} · {track.folderPath} · {formatFileSize(track.sizeBytes)}
                          </div>
                        </div>
                      </button>

                      <span className="text-[11px] font-mono tabular-nums font-semibold text-slate-700 shrink-0">
                        {track.durationSec > 0 ? formatOfflineDuration(track.durationSec) : '--:--'}
                      </span>

                      <button
                        type="button"
                        onClick={() => void handleRemoveTrack(track.id)}
                        className="w-8 h-8 rounded-full crystal-orb text-slate-700 hover:text-rose-700 flex items-center justify-center shrink-0"
                        aria-label={`Remove ${track.title}`}
                        title="Remove from Offline Library"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
