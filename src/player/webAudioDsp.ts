import { ACOUSTIC_PRESETS, AcousticPreset } from "../model/acousticPresets";

const EQ_FREQS = [60, 230, 910, 3600, 14000];
const BAR_COUNT = 20;

export class WebAudioDspEngine {
  private ctx: AudioContext | null = null;
  private connectedElements = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  private inputGain: GainNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private bassFilter: BiquadFilterNode | null = null;
  private panner: StereoPannerNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBuffer: Uint8Array<ArrayBuffer> | null = null;
  private activePreset: AcousticPreset = ACOUSTIC_PRESETS[0];
  private panPhaseRad = 0;
  private lastTickMs = performance.now();
  private rafId: number | null = null;
  private barsCallback: ((bars: number[]) => void) | null = null;
  private isPlayingGetter: () => boolean = () => false;

  private ensureContext() {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return null;
    const ctx = new AudioCtx();
    const inputGain = ctx.createGain();
    const bassFilter = ctx.createBiquadFilter();
    bassFilter.type = "lowshelf";
    bassFilter.frequency.value = 110;

    const eqFilters = EQ_FREQS.map((freq, idx) => {
      const f = ctx.createBiquadFilter();
      f.type = idx === 0 ? "lowshelf" : idx === EQ_FREQS.length - 1 ? "highshelf" : "peaking";
      f.frequency.value = freq;
      f.Q.value = 1.0;
      return f;
    });

    const panner = ctx.createStereoPanner();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.72;

    let prev: AudioNode = inputGain;
    prev.connect(bassFilter);
    prev = bassFilter;
    for (const eq of eqFilters) {
      prev.connect(eq);
      prev = eq;
    }
    prev.connect(panner);
    panner.connect(analyser);
    analyser.connect(ctx.destination);

    this.ctx = ctx;
    this.inputGain = inputGain;
    this.bassFilter = bassFilter;
    this.eqFilters = eqFilters;
    this.panner = panner;
    this.analyser = analyser;
    this.freqBuffer = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    this.applyPreset(this.activePreset);
    return ctx;
  }

  public attachElement(el: HTMLMediaElement | null) {
    if (!el) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.inputGain) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    if (!this.connectedElements.has(el)) {
      try {
        const src = ctx.createMediaElementSource(el);
        src.connect(this.inputGain);
        this.connectedElements.set(el, src);
      } catch {
        // Element may already be attached or blocked by CORS; visualizer falls back cleanly
      }
    }
  }

  public resume() {
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  public applyPreset(preset: AcousticPreset) {
    this.activePreset = preset;
    if (!this.ctx || !this.bassFilter || !this.panner) return;
    const now = this.ctx.currentTime;
    this.bassFilter.gain.setTargetAtTime((preset.bassBoostStrength / 1000) * 10, now, 0.05);
    this.eqFilters.forEach((f, idx) => {
      const mb = preset.eqBandsMb[idx] ?? 0;
      const db = Math.max(-12, Math.min(12, mb / 100));
      f.gain.setTargetAtTime(db, now, 0.05);
    });
    if (!preset.enable8DPanning) {
      this.panner.pan.setTargetAtTime(0, now, 0.08);
    }
  }

  public startVisualizerLoop(isPlayingGetter: () => boolean, onBars: (bars: number[]) => void) {
    this.isPlayingGetter = isPlayingGetter;
    this.barsCallback = onBars;
    if (this.rafId !== null) return;

    const step = (now: number) => {
      const dtSec = Math.min(0.1, Math.max(0.008, (now - this.lastTickMs) / 1000));
      this.lastTickMs = now;
      const playing = this.isPlayingGetter();

      if (playing && this.activePreset.enable8DPanning && this.panner && this.ctx) {
        const orbitHz = Math.max(0.18, this.activePreset.orbitSpeed || 0.22);
        this.panPhaseRad = (this.panPhaseRad + 2 * Math.PI * orbitHz * dtSec) % (2 * Math.PI);
        const panVal = Math.sin(this.panPhaseRad) * 0.78;
        this.panner.pan.setValueAtTime(panVal, this.ctx.currentTime);
      }

      const bars = new Array<number>(BAR_COUNT);
      if (!playing) {
        for (let i = 0; i < BAR_COUNT; i++) bars[i] = 0.12;
      } else {
        let hasSignal = false;
        if (this.analyser && this.freqBuffer) {
          this.analyser.getByteFrequencyData(this.freqBuffer);
          let sum = 0;
          for (let i = 0; i < this.freqBuffer.length; i++) sum += this.freqBuffer[i];
          hasSignal = sum > 20;
        }

        const weights = this.activePreset.barWeights;
        if (hasSignal && this.freqBuffer) {
          const bins = this.freqBuffer.length;
          for (let i = 0; i < BAR_COUNT; i++) {
            const distFromCenter = Math.abs(i - (BAR_COUNT - 1) / 2) / ((BAR_COUNT - 1) / 2);
            const binIdx = Math.min(bins - 1, Math.floor(distFromCenter * (bins * 0.65)));
            const raw = this.freqBuffer[binIdx] / 255;
            const w = weights[i % weights.length] ?? 1.0;
            bars[i] = Math.min(1.0, Math.max(0.1, 0.12 + raw * w * 0.88));
          }
        } else {
          // Smooth organic reactive fallback when stream cannot attach to AudioContext
          const t = now * 0.004;
          for (let i = 0; i < BAR_COUNT; i++) {
            const wave =
              0.42 +
              0.24 * Math.sin(t * 1.4 + i * 0.55) +
              0.16 * Math.cos(t * 2.3 - i * 0.35);
            const w = weights[i % weights.length] ?? 1.0;
            bars[i] = Math.min(1.0, Math.max(0.12, wave * w * 0.82));
          }
        }
      }

      this.barsCallback?.(bars);
      this.rafId = requestAnimationFrame(step);
    };

    this.rafId = requestAnimationFrame(step);
  }

  public stopVisualizerLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }
}

export const webAudioDsp = new WebAudioDspEngine();
