/**
 * Real Web Speech API helper with feature detection, live interim feedback,
 * and honest user-facing error messages (never renders dead/fake mic buttons).
 */

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  0?: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

export interface SpeechRecognitionController {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous?: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecCtor = new () => SpeechRecognitionController;

function getSpeechRecognitionCtor(): SpeechRecCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecCtor;
    webkitSpeechRecognition?: SpeechRecCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor());
}

export function formatSpeechError(code?: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone blocked — tap the search box to type';
    case 'audio-capture':
      return 'No microphone detected — tap to type';
    case 'no-speech':
      return 'No voice heard — try again or type';
    case 'network':
      return 'Voice search needs internet — tap to type';
    default:
      return 'Voice search unavailable — tap to type';
  }
}

export function startVoiceRecognition(opts: {
  lang?: string;
  onInterim?: (text: string) => void;
  onFinal: (text: string) => void;
  onError?: (message: string) => void;
  onEnd?: () => void;
}): SpeechRecognitionController | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    opts.onError?.('Voice search is not supported in this browser');
    return null;
  }

  let deliveredFinal = false;
  let latestTranscript = '';

  try {
    const rec = new Ctor();
    rec.lang = opts.lang || 'hi-IN';
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onresult = (ev) => {
      let combined = '';
      let isFinal = false;
      for (let i = 0; i < ev.results.length; i++) {
        const res = ev.results[i];
        const piece = res?.[0]?.transcript || '';
        if (piece) combined += piece;
        if (res?.isFinal) isFinal = true;
      }
      const clean = combined.trim();
      if (!clean) return;
      latestTranscript = clean;
      opts.onInterim?.(clean);
      if (isFinal && !deliveredFinal) {
        deliveredFinal = true;
        opts.onFinal(clean);
      }
    };

    rec.onerror = (ev) => {
      if (ev?.error !== 'aborted') {
        opts.onError?.(formatSpeechError(ev?.error));
      }
    };

    rec.onend = () => {
      if (!deliveredFinal && latestTranscript) {
        deliveredFinal = true;
        opts.onFinal(latestTranscript);
      }
      opts.onEnd?.();
    };

    rec.start();
    return rec;
  } catch {
    opts.onError?.('Could not start microphone — tap to type');
    return null;
  }
}
