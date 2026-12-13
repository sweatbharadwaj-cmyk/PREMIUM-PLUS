import { useEffect, useRef, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import {
  ACOUSTIC_PRESETS,
  getAcousticPreset,
  type AcousticPresetId,
} from '../lib/audioFxEngine';

interface AcousticFxButtonProps {
  activePresetId: AcousticPresetId;
  onSelectPreset: (id: AcousticPresetId) => void;
  ariaLabel?: string;
}

export function AcousticFxButton({
  activePresetId,
  onSelectPreset,
  ariaLabel = 'Sound FX presets',
}: AcousticFxButtonProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activePreset = getAcousticPreset(activePresetId);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (ev: MouseEvent | TouchEvent) => {
      const target = ev.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    };
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-flex flex-col items-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`${ariaLabel}: ${activePreset.label}`}
        title={`Sound FX: ${activePreset.label} — Tap to expand all 12 modes`}
        className="flex flex-col items-center gap-0.5 group"
      >
        <span
          className={`w-10 h-10 rounded-full flex flex-col items-center justify-center transition-all ${
            open
              ? 'vision-3d-orb-active text-white scale-105 ring-2 ring-cyan-300/75'
              : 'vision-3d-orb text-cyan-200 group-hover:scale-105'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5 mx-icon-shadow" />
          <span className="text-[8px] font-mono font-extrabold leading-none mt-0.5 tracking-tight">
            {activePreset.shortLabel}
          </span>
        </span>
        <span className="text-[9.5px] font-extrabold text-cyan-200/95 tracking-wide">
          FX
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Acoustic Sound FX Modes"
          className="absolute right-0 top-[calc(100%+10px)] z-50 w-[268px] sm:w-[296px] rounded-[1.5rem] p-3 border border-white/45 bg-slate-950/92 backdrop-blur-2xl shadow-[0_24px_60px_-14px_rgba(0,0,0,0.75)] text-white"
        >
          <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/15">
            <div className="min-w-0">
              <div className="text-xs font-extrabold tracking-tight text-white">
                Sound FX Studio · {activePreset.label}
              </div>
              <div className="text-[10px] text-cyan-200/85 truncate">
                {activePreset.tagline}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-7 h-7 rounded-full vision-3d-orb text-white flex items-center justify-center shrink-0"
              aria-label="Close Sound FX menu"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {ACOUSTIC_PRESETS.map((preset) => {
              const isActive = preset.id === activePresetId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onSelectPreset(preset.id);
                    setOpen(false);
                  }}
                  className="flex flex-col items-center gap-1 py-1 rounded-2xl hover:bg-white/10 transition-colors"
                  aria-label={`${preset.label} mode`}
                  title={`${preset.label} · ${preset.tagline}`}
                >
                  <span
                    className={`w-10 h-10 rounded-full flex items-center justify-center text-[9.5px] font-mono font-extrabold tracking-tight transition-all ${
                      isActive
                        ? 'vision-3d-orb-active text-white scale-105 ring-2 ring-cyan-300/70'
                        : 'vision-3d-orb text-white/90 hover:scale-105'
                    }`}
                  >
                    <span className="mx-icon-shadow">{preset.shortLabel}</span>
                  </span>
                  <span
                    className={`text-[9.5px] font-bold leading-none truncate max-w-full ${
                      isActive ? 'text-cyan-200' : 'text-white/75'
                    }`}
                  >
                    {preset.label.split(' ')[0]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
