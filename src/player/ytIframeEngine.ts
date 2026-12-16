export interface YTPlayerHandle {
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setVolume: (vol: number) => void;
  setPlaybackRate: (rate: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  getIframe: () => HTMLIFrameElement;
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player?: new (
        element: HTMLElement | string,
        options: {
          width?: string | number;
          height?: string | number;
          videoId: string;
          host?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayerHandle }) => void;
            onStateChange?: (event: { target: YTPlayerHandle; data: number }) => void;
            onError?: (event: { target: YTPlayerHandle; data: number }) => void;
          };
        }
      ) => YTPlayerHandle;
      PlayerState?: {
        UNSTARTED: number;
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<NonNullable<Window["YT"]>> | null = null;

export function loadYouTubeIframeApi(): Promise<NonNullable<Window["YT"]>> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Window unavailable"));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (apiPromise) return apiPromise;

  apiPromise = new Promise((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    const finish = () => {
      if (window.YT?.Player) {
        resolve(window.YT);
        return true;
      }
      return false;
    };

    window.onYouTubeIframeAPIReady = () => {
      if (prevReady) {
        try {
          prevReady();
        } catch {
          // ignore
        }
      }
      finish();
    };

    const existing = document.querySelector('script[src*="youtube.com/iframe_api"]');
    if (!existing) {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      tag.async = true;
      tag.onerror = () => {
        apiPromise = null;
        reject(new Error("Could not load YouTube IFrame API"));
      };
      document.head.appendChild(tag);
    }

    const poll = window.setInterval(() => {
      if (finish()) {
        window.clearInterval(poll);
        window.clearTimeout(timeout);
      }
    }, 80);

    const timeout = window.setTimeout(() => {
      window.clearInterval(poll);
      if (!finish()) {
        apiPromise = null;
        reject(new Error("YouTube IFrame API load timeout"));
      }
    }, 8000);
  });

  return apiPromise;
}

export function preloadYouTubeIframeApi() {
  if (typeof window === "undefined") return;
  loadYouTubeIframeApi().catch(() => {});
}
