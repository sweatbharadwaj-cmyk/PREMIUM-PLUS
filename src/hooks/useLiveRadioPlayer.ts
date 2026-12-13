import { useCallback, useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import type { RadioStation } from '../data/musicHubs';
import {
  getAcousticPreset,
  playAcousticModeEngagePulse,
  type AcousticPresetId,
} from '../lib/audioFxEngine';
import { pickLowestBitrateHlsLevel } from '../lib/radioDirectory';

export interface LiveRadioController {
  activeStation: RadioStation | null;
  isPlaying: boolean;
  isBuffering: boolean;
  statusMessage: string | null;
  eqPresetId: AcousticPresetId;
  playStation: (station: RadioStation, stationList?: RadioStation[]) => void;
  togglePlay: () => void;
  stop: () => void;
  selectEqPreset: (id: AcousticPresetId) => void;
}

function isHlsStreamUrl(url: string): boolean {
  return /\.m3u8(\?|$)/i.test(url) || /\/hls\//i.test(url) || /smil:/i.test(url);
}

export function useLiveRadioPlayer(volume: number): LiveRadioController {
  const [activeStation, setActiveStation] = useState<RadioStation | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [eqPresetId, setEqPresetId] = useState<AcousticPresetId>('8D Audio');

  // Direct <audio> for MP3/AAC/OGG streams + hidden off-screen audio-only decoder for HLS TV/AIR streams (NEVER displays video!)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hlsAudioHostRef = useRef<HTMLVideoElement | null>(null);
  const hlsInstanceRef = useRef<Hls | null>(null);
  const activeElementRef = useRef<HTMLMediaElement | null>(null);

  const activeStationRef = useRef<RadioStation | null>(null);
  const stationListRef = useRef<RadioStation[]>([]);
  const playTokenRef = useRef(0);
  const stallTimerRef = useRef<number | null>(null);
  const triedBackupRef = useRef(false);
  const triedDirectRef = useRef(false);
  const volumeRef = useRef(volume);
  const eqPresetRef = useRef<AcousticPresetId>(eqPresetId);

  // Real Web Audio API live EQ + 8D/3D/Dolby/Club Stereo Panner chain
  const audioCtxRef = useRef<AudioContext | null>(null);
  const bassFilterRef = useRef<BiquadFilterNode | null>(null);
  const midFilterRef = useRef<BiquadFilterNode | null>(null);
  const trebleFilterRef = useRef<BiquadFilterNode | null>(null);
  const pannerRef = useRef<StereoPannerNode | null>(null);
  const panRafRef = useRef<number | null>(null);
  const connectedMediaElementsRef = useRef<WeakSet<HTMLMediaElement>>(new WeakSet());

  activeStationRef.current = activeStation;
  volumeRef.current = volume;
  eqPresetRef.current = eqPresetId;

  const clearStallTimer = () => {
    if (stallTimerRef.current) {
      window.clearTimeout(stallTimerRef.current);
      stallTimerRef.current = null;
    }
  };

  const destroyHls = () => {
    if (hlsInstanceRef.current) {
      try {
        hlsInstanceRef.current.destroy();
      } catch {
        // Ignore
      }
      hlsInstanceRef.current = null;
    }
  };

  const pauseAllMedia = () => {
    destroyHls();
    const audio = audioRef.current;
    if (audio) {
      try {
        audio.onplaying = null;
        audio.oncanplay = null;
        audio.onwaiting = null;
        audio.onerror = null;
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      } catch {
        // Ignore
      }
    }
    const hlsHost = hlsAudioHostRef.current;
    if (hlsHost) {
      try {
        hlsHost.onplaying = null;
        hlsHost.oncanplay = null;
        hlsHost.onwaiting = null;
        hlsHost.onerror = null;
        hlsHost.pause();
        hlsHost.removeAttribute('src');
        hlsHost.load();
      } catch {
        // Ignore
      }
    }
  };

  const applyEqToGraph = useCallback((presetId: AcousticPresetId) => {
    const bass = bassFilterRef.current;
    const mid = midFilterRef.current;
    const treble = trebleFilterRef.current;
    const panner = pannerRef.current;
    const ctx = audioCtxRef.current;
    if (!ctx || !bass || !mid || !treble || !panner) return;

    const now = ctx.currentTime;
    switch (presetId) {
      case 'Bass Boost':
        bass.gain.setTargetAtTime(11, now, 0.08);
        mid.gain.setTargetAtTime(-1.5, now, 0.08);
        treble.gain.setTargetAtTime(2.5, now, 0.08);
        panner.pan.setTargetAtTime(0, now, 0.12);
        break;
      case '3D Spatial':
        bass.gain.setTargetAtTime(5.5, now, 0.08);
        mid.gain.setTargetAtTime(2.5, now, 0.08);
        treble.gain.setTargetAtTime(6, now, 0.08);
        break;
      case 'Studio':
        bass.gain.setTargetAtTime(1.5, now, 0.08);
        mid.gain.setTargetAtTime(1.5, now, 0.08);
        treble.gain.setTargetAtTime(4.5, now, 0.08);
        panner.pan.setTargetAtTime(0, now, 0.12);
        break;
      case 'Concert':
        bass.gain.setTargetAtTime(6.5, now, 0.08);
        mid.gain.setTargetAtTime(-1, now, 0.08);
        treble.gain.setTargetAtTime(7.5, now, 0.08);
        break;
      case 'Vocal':
        bass.gain.setTargetAtTime(-2.5, now, 0.08);
        mid.gain.setTargetAtTime(7.5, now, 0.08);
        treble.gain.setTargetAtTime(3.5, now, 0.08);
        panner.pan.setTargetAtTime(0, now, 0.12);
        break;
      case 'Dolby':
        bass.gain.setTargetAtTime(7.5, now, 0.08);
        mid.gain.setTargetAtTime(2.2, now, 0.08);
        treble.gain.setTargetAtTime(6.5, now, 0.08);
        break;
      case 'Club':
        bass.gain.setTargetAtTime(9.5, now, 0.08);
        mid.gain.setTargetAtTime(-1.2, now, 0.08);
        treble.gain.setTargetAtTime(5.5, now, 0.08);
        break;
      case 'Lo-Fi':
        bass.gain.setTargetAtTime(4.5, now, 0.08);
        mid.gain.setTargetAtTime(1.5, now, 0.08);
        treble.gain.setTargetAtTime(-6.5, now, 0.08);
        panner.pan.setTargetAtTime(0, now, 0.12);
        break;
      case 'Night':
        bass.gain.setTargetAtTime(-1.5, now, 0.08);
        mid.gain.setTargetAtTime(2, now, 0.08);
        treble.gain.setTargetAtTime(-3.5, now, 0.08);
        panner.pan.setTargetAtTime(0, now, 0.12);
        break;
      case 'Treble':
        bass.gain.setTargetAtTime(0, now, 0.08);
        mid.gain.setTargetAtTime(2.5, now, 0.08);
        treble.gain.setTargetAtTime(9.5, now, 0.08);
        panner.pan.setTargetAtTime(0, now, 0.12);
        break;
      case 'Car':
        bass.gain.setTargetAtTime(8.5, now, 0.08);
        mid.gain.setTargetAtTime(3.5, now, 0.08);
        treble.gain.setTargetAtTime(4.5, now, 0.08);
        panner.pan.setTargetAtTime(0, now, 0.12);
        break;
      case '8D Audio':
      default:
        bass.gain.setTargetAtTime(5, now, 0.08);
        mid.gain.setTargetAtTime(1, now, 0.08);
        treble.gain.setTargetAtTime(5, now, 0.08);
        break;
    }
  }, []);

  const ensureWebAudioGraph = useCallback(
    (mediaEl: HTMLMediaElement) => {
      try {
        let ctx = audioCtxRef.current;
        if (!ctx) {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (!AudioCtx) return;

          ctx = new AudioCtx();
          const bass = ctx.createBiquadFilter();
          bass.type = 'lowshelf';
          bass.frequency.value = 115;

          const mid = ctx.createBiquadFilter();
          mid.type = 'peaking';
          mid.frequency.value = 1400;
          mid.Q.value = 1.1;

          const treble = ctx.createBiquadFilter();
          treble.type = 'highshelf';
          treble.frequency.value = 4800;

          const panner = ctx.createStereoPanner();
          panner.pan.value = 0;

          bass.connect(mid);
          mid.connect(treble);
          treble.connect(panner);
          panner.connect(ctx.destination);

          audioCtxRef.current = ctx;
          bassFilterRef.current = bass;
          midFilterRef.current = mid;
          trebleFilterRef.current = treble;
          pannerRef.current = panner;
        }

        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => undefined);
        }

        if (!connectedMediaElementsRef.current.has(mediaEl) && bassFilterRef.current) {
          const source = ctx.createMediaElementSource(mediaEl);
          source.connect(bassFilterRef.current);
          connectedMediaElementsRef.current.add(mediaEl);
        }

        applyEqToGraph(eqPresetRef.current);
      } catch {
        // Fallback cleanly to native media output
      }
    },
    [applyEqToGraph]
  );

  // Smooth 8D / 3D / Concert / Dolby / Club live orbital stereo panning (throttled ~20fps to keep mobile cool)
  useEffect(() => {
    if (!isPlaying) {
      if (panRafRef.current) {
        window.cancelAnimationFrame(panRafRef.current);
        panRafRef.current = null;
      }
      return;
    }

    const startTime = performance.now();
    let lastTick = 0;
    const tick = (now: number) => {
      if (now - lastTick >= 50) {
        lastTick = now;
        const panner = pannerRef.current;
        const preset = eqPresetRef.current;
        if (panner && audioCtxRef.current) {
          const elapsed = (now - startTime) / 1000;
          if (preset === '8D Audio') {
            panner.pan.setTargetAtTime(Math.sin(elapsed * 0.85) * 0.72, audioCtxRef.current.currentTime, 0.06);
          } else if (preset === '3D Spatial') {
            panner.pan.setTargetAtTime(Math.sin(elapsed * 0.45) * 0.42, audioCtxRef.current.currentTime, 0.07);
          } else if (preset === 'Concert') {
            panner.pan.setTargetAtTime(Math.sin(elapsed * 0.28) * 0.25, audioCtxRef.current.currentTime, 0.08);
          } else if (preset === 'Dolby') {
            panner.pan.setTargetAtTime(Math.sin(elapsed * 0.36) * 0.34, audioCtxRef.current.currentTime, 0.07);
          } else if (preset === 'Club') {
            panner.pan.setTargetAtTime(Math.sin(elapsed * 0.65) * 0.45, audioCtxRef.current.currentTime, 0.06);
          }
        }
      }
      panRafRef.current = window.requestAnimationFrame(tick);
    };

    panRafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (panRafRef.current) {
        window.cancelAnimationFrame(panRafRef.current);
        panRafRef.current = null;
      }
    };
  }, [isPlaying]);

  const stop = useCallback(() => {
    playTokenRef.current += 1;
    clearStallTimer();
    pauseAllMedia();
    activeElementRef.current = null;
    setIsPlaying(false);
    setIsBuffering(false);
    setStatusMessage(null);
  }, []);

  const ensureHiddenHlsDecoder = (): HTMLVideoElement => {
    if (hlsAudioHostRef.current) return hlsAudioHostRef.current;
    // Hidden off-screen audio-only decoder for HLS TV/AIR streams — NEVER renders visible video
    const el = document.createElement('video');
    el.playsInline = true;
    el.preload = 'none';
    el.muted = false;
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('tabindex', '-1');
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    el.style.top = '-9999px';
    el.style.width = '1px';
    el.style.height = '1px';
    el.style.opacity = '0';
    el.style.pointerEvents = 'none';
    document.body.appendChild(el);
    hlsAudioHostRef.current = el;
    return el;
  };

  const loadAndStartUrl = useCallback(
    (url: string, token: number, useProxy: boolean) => {
      pauseAllMedia();
      clearStallTimer();
      setIsBuffering(true);

      const hlsMode = isHlsStreamUrl(url);

      const handleFailover = () => {
        if (playTokenRef.current !== token) return;
        const st = activeStationRef.current;
        if (!st) return;

        // 1. Try direct HTTPS stream if proxy hit upstream block (common for Akamai/CloudFront tokened HLS)
        if (useProxy && !triedDirectRef.current && /^https:\/\//i.test(url)) {
          triedDirectRef.current = true;
          setStatusMessage('Connecting direct HD audio...');
          loadAndStartUrl(url, token, false);
          return;
        }

        // 2. Try verified same-channel mirror via proxy (never another channel!)
        if (!triedBackupRef.current && st.backupStreamUrl && st.backupStreamUrl !== url) {
          triedBackupRef.current = true;
          triedDirectRef.current = false;
          setStatusMessage(`Switching to ${st.name} mirror...`);
          loadAndStartUrl(st.backupStreamUrl, token, true);
          return;
        }

        // Never silently auto-hop to a different channel (user must always hear the exact channel clicked)
        setIsBuffering(false);
        setIsPlaying(false);
        setStatusMessage(`${st.name} stream temporarily busy · Tap Next`);
      };

      const attachCommonHandlers = (mediaEl: HTMLMediaElement) => {
        mediaEl.onplaying = () => {
          if (playTokenRef.current !== token) return;
          clearStallTimer();
          setIsBuffering(false);
          setIsPlaying(true);
          setStatusMessage(null);
        };

        mediaEl.oncanplay = () => {
          if (playTokenRef.current !== token) return;
          clearStallTimer();
          setIsBuffering(false);
        };

        mediaEl.onwaiting = () => {
          if (playTokenRef.current !== token) return;
          setIsBuffering(true);
        };

        mediaEl.onerror = () => {
          handleFailover();
        };

        // Stall guard: allow HLS multi-variant manifest + first audio segment up to 10.5s
        stallTimerRef.current = window.setTimeout(() => {
          if (playTokenRef.current !== token) return;
          if (mediaEl.readyState < 2) {
            handleFailover();
          }
        }, hlsMode ? 10500 : 7500);
      };

      if (hlsMode) {
        const decoder = ensureHiddenHlsDecoder();
        activeElementRef.current = decoder;
        decoder.crossOrigin = useProxy ? 'anonymous' : null;
        decoder.volume = Math.max(0, Math.min(1, volumeRef.current / 100));
        attachCommonHandlers(decoder);

        const hlsUrl = useProxy ? `/api/radio/hls-proxy?url=${encodeURIComponent(url)}` : url;

        if (Hls.isSupported()) {
          try {
            const hls = new Hls({
              enableWorker: true,
              lowLatencyMode: true,
              startLevel: -1, // Select true lowest bitrate on MANIFEST_PARSED (index 0 can be 1080p!)
              capLevelToPlayerSize: false,
              maxBufferLength: 16,
              manifestLoadingTimeOut: 9000,
              levelLoadingTimeOut: 9000,
              fragLoadingTimeOut: 10000,
            });
            hlsInstanceRef.current = hls;

            hls.on(Hls.Events.MANIFEST_PARSED, () => {
              if (playTokenRef.current !== token) return;
              // Lock to true lowest bitrate level (e.g. 502kbps instead of 4Mbps 1080p) for instant audio-only startup
              if (hls.levels && hls.levels.length > 1) {
                const lowestIdx = pickLowestBitrateHlsLevel(hls.levels);
                hls.currentLevel = lowestIdx;
                hls.loadLevel = lowestIdx;
                hls.autoLevelCapping = lowestIdx;
              }
              if (useProxy) {
                ensureWebAudioGraph(decoder);
              }
              const playPromise = decoder.play();
              if (playPromise && typeof playPromise.catch === 'function') {
                playPromise.catch(() => {
                  if (playTokenRef.current === token) {
                    setIsBuffering(false);
                    setIsPlaying(false);
                  }
                });
              }
            });

            hls.on(Hls.Events.ERROR, (_ev, data) => {
              if (playTokenRef.current !== token) return;
              if (data.fatal) {
                if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
                  hls.recoverMediaError();
                } else {
                  handleFailover();
                }
              }
            });

            hls.loadSource(hlsUrl);
            hls.attachMedia(decoder);
            return;
          } catch {
            handleFailover();
            return;
          }
        } else if (decoder.canPlayType('application/vnd.apple.mpegurl')) {
          // Safari / iOS native HLS audio playback
          try {
            decoder.src = hlsUrl;
            decoder.load();
            if (useProxy) {
              ensureWebAudioGraph(decoder);
            }
            const playPromise = decoder.play();
            if (playPromise && typeof playPromise.catch === 'function') {
              playPromise.catch(() => {
                if (playTokenRef.current === token) {
                  setIsBuffering(false);
                  setIsPlaying(false);
                }
              });
            }
            return;
          } catch {
            handleFailover();
            return;
          }
        }
      }

      // Direct MP3 / AAC / OGG audio stream
      let audio = audioRef.current;
      if (!audio) {
        audio = new Audio();
        audio.preload = 'none';
        audio.crossOrigin = 'anonymous';
        audioRef.current = audio;
      }

      activeElementRef.current = audio;
      const finalUrl = useProxy ? `/api/radio/stream?url=${encodeURIComponent(url)}` : url;
      attachCommonHandlers(audio);

      try {
        audio.pause();
        audio.crossOrigin = useProxy ? 'anonymous' : null;
        audio.volume = Math.max(0, Math.min(1, volumeRef.current / 100));
        audio.src = finalUrl;
        audio.load();
        if (useProxy) {
          ensureWebAudioGraph(audio);
        }
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            if (playTokenRef.current === token) {
              setIsBuffering(false);
              setIsPlaying(false);
            }
          });
        }
      } catch {
        handleFailover();
      }
    },
    [ensureWebAudioGraph]
  );

  const playStation = useCallback(
    (station: RadioStation, stationList?: RadioStation[]) => {
      if (stationList && stationList.length > 0) {
        stationListRef.current = stationList;
      }
      playTokenRef.current += 1;
      const token = playTokenRef.current;
      triedBackupRef.current = false;
      triedDirectRef.current = false;

      setActiveStation(station);
      setIsPlaying(true);
      setStatusMessage(
        station.sourceType === 'github-tv-audio'
          ? `Connecting audio-only ${station.name}...`
          : `Tuning ${station.frequency}...`
      );
      loadAndStartUrl(station.streamUrl, token, true);
    },
    [loadAndStartUrl]
  );

  const togglePlay = useCallback(() => {
    const media = activeElementRef.current;
    const st = activeStationRef.current;
    if (!st) return;

    if (isPlaying && media) {
      clearStallTimer();
      try {
        media.pause();
      } catch {
        // Ignore
      }
      setIsPlaying(false);
      setIsBuffering(false);
    } else {
      playStation(st, stationListRef.current);
    }
  }, [isPlaying, playStation]);

  const selectEqPreset = useCallback(
    (id: AcousticPresetId) => {
      setEqPresetId(id);
      const preset = getAcousticPreset(id);
      playAcousticModeEngagePulse(preset);
      applyEqToGraph(id);
    },
    [applyEqToGraph]
  );

  useEffect(() => {
    const vol = Math.max(0, Math.min(1, volume / 100));
    if (audioRef.current) audioRef.current.volume = vol;
    if (hlsAudioHostRef.current) hlsAudioHostRef.current.volume = vol;
  }, [volume]);

  useEffect(() => {
    return () => {
      clearStallTimer();
      if (panRafRef.current) window.cancelAnimationFrame(panRafRef.current);
      pauseAllMedia();
      if (hlsAudioHostRef.current && hlsAudioHostRef.current.parentNode) {
        hlsAudioHostRef.current.parentNode.removeChild(hlsAudioHostRef.current);
        hlsAudioHostRef.current = null;
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => undefined);
      }
    };
  }, []);

  return {
    activeStation,
    isPlaying,
    isBuffering,
    statusMessage,
    eqPresetId,
    playStation,
    togglePlay,
    stop,
    selectEqPreset,
  };
}
