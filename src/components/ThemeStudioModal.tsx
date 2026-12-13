import { useEffect, useMemo, useState } from 'react';
import { Check, Palette, RefreshCw, Search, Shuffle, Sparkles, X } from 'lucide-react';
import {
  GLOBAL_APP_THEMES,
  THEME_FAMILIES,
  filterGlobalThemes,
  type GlobalAppTheme,
  type ThemeFamily,
} from '../lib/themeCatalog';

interface ThemeStudioModalProps {
  open: boolean;
  activeTheme: GlobalAppTheme;
  autoCycle: boolean;
  onSelectTheme: (themeId: string) => void;
  onToggleAutoCycle: () => void;
  onRandomTheme: () => void;
  onClose: () => void;
}

export function ThemeStudioModal({
  open,
  activeTheme,
  autoCycle,
  onSelectTheme,
  onToggleAutoCycle,
  onRandomTheme,
  onClose,
}: ThemeStudioModalProps) {
  const [family, setFamily] = useState<ThemeFamily>('All');
  const [query, setQuery] = useState('');

  const filteredThemes = useMemo(
    () => filterGlobalThemes(family, query),
    [family, query]
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center p-2 sm:p-4 bg-slate-950/35"
      role="dialog"
      aria-modal="true"
      aria-label="120+ Transparent Theme Studio"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[86dvh] flex flex-col rounded-[2rem] crystal-glass-strong overflow-hidden border border-white/75 shadow-[0_28px_72px_-16px_rgba(15,23,42,0.48)]">
        {/* Luxury 3D Sculpted Crystal Showcase Banner */}
        <div
          className="relative shrink-0 px-4 sm:px-6 py-4 sm:py-5 border-b border-white/40 overflow-hidden text-white"
          style={{ background: activeTheme.deckBg }}
        >
          {/* Specular Top Glass Bevel Glint */}
          <div
            className="pointer-events-none absolute inset-x-4 top-1 h-12 rounded-full opacity-35"
            style={{
              background:
                'linear-gradient(180deg, rgba(255,255,255,0.68) 0%, rgba(255,255,255,0) 100%)',
            }}
            aria-hidden="true"
          />

          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-12 h-12 rounded-full flex items-center justify-center text-white shrink-0 border-2 border-white/85 shadow-[0_12px_26px_-6px_rgba(2,6,23,0.55),inset_0_2.5px_4px_rgba(255,255,255,0.9)]"
                style={{
                  background: `radial-gradient(circle at 30% 22%, rgba(255,255,255,0.75) 0%, ${activeTheme.swatchFrom} 46%, ${activeTheme.swatchTo} 100%)`,
                }}
              >
                <Palette className="w-5 h-5 mx-icon-shadow" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base sm:text-lg font-display font-extrabold tracking-tight text-white drop-shadow truncate">
                    Crystal Theme Studio
                  </h2>
                  <span className="px-2 py-0.5 rounded-lg bg-white/18 border border-white/45 text-[10px] font-mono font-bold text-cyan-100">
                    {GLOBAL_APP_THEMES.length} Live Styles
                  </span>
                </div>
                <p className="text-[11.5px] font-medium text-white/85 truncate mt-0.5">
                  Active: <strong className="text-amber-200">{activeTheme.name}</strong> ·{' '}
                  {activeTheme.family} · {activeTheme.isDark ? 'Dark Crystal' : 'Light Crystal'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onRandomTheme}
                className="w-10 h-10 rounded-full vision-3d-orb text-white flex items-center justify-center"
                aria-label="Pick random theme"
                title="Surprise Theme"
              >
                <Shuffle className="w-4 h-4 mx-icon-shadow" />
              </button>
              <button
                type="button"
                onClick={onToggleAutoCycle}
                className={`w-10 h-10 rounded-full flex items-center justify-center ${
                  autoCycle ? 'vision-3d-orb-active text-amber-200' : 'vision-3d-orb text-white'
                }`}
                aria-label={autoCycle ? 'Turn off auto theme cycle' : 'Turn on auto theme cycle'}
                title={autoCycle ? 'Auto-Cycle: ON' : 'Auto-Cycle: OFF'}
              >
                <RefreshCw
                  className={`w-4 h-4 mx-icon-shadow ${autoCycle ? 'refresh-spin-fast' : ''}`}
                />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-10 h-10 rounded-full vision-3d-orb text-white flex items-center justify-center"
                aria-label="Close theme studio"
              >
                <X className="w-4 h-4 mx-icon-shadow" />
              </button>
            </div>
          </div>
        </div>

        {/* Search & 3D Glass Collection Tiles */}
        <div className="shrink-0 px-4 sm:px-5 pt-3 pb-2.5 space-y-2.5 border-b border-white/30">
          <div className="flex items-center gap-2 h-10 rounded-xl crystal-sheer px-3.5">
            <Search className="w-3.5 h-3.5 text-slate-700 shrink-0" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search themes (Glass, Crystal, Ocean, Gold, Midnight, Dark)..."
              className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm font-medium text-[#0F172A] placeholder:text-slate-600 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="w-6 h-6 rounded-full crystal-orb flex items-center justify-center text-slate-700"
                aria-label="Clear theme search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {THEME_FAMILIES.map((fam) => {
              const active = family === fam;
              return (
                <button
                  key={fam}
                  type="button"
                  onClick={() => setFamily(fam)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 transition-all ${
                    active
                      ? 'crystal-orb-active !rounded-xl text-amber-950'
                      : 'crystal-sheer text-[#0F172A] hover:border-white/90'
                  }`}
                >
                  {fam}
                </button>
              );
            })}
          </div>
        </div>

        {/* Transparent Theme Swatch Grid with 360° 3D Crystal Orb Preview */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-5">
          {filteredThemes.length === 0 ? (
            <div className="py-12 text-center text-sm font-medium text-slate-700">
              No themes matched &ldquo;{query}&rdquo;. Try Glass, Crystal, Gold, Ocean, or Midnight.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 sm:gap-3">
              {filteredThemes.map((theme) => {
                const isSelected = theme.id === activeTheme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onSelectTheme(theme.id)}
                    className={`group relative rounded-2xl p-2 text-left transition-all border ${
                      isSelected
                        ? 'border-sky-400 ring-2 ring-sky-400/60 scale-[1.02] shadow-lg crystal-glass'
                        : 'border-white/50 hover:border-white/90 hover:scale-[1.015] crystal-sheer'
                    }`}
                  >
                    {/* Live Mini Full-Background + 360° 3D Crystal Sphere Preview */}
                    <div
                      className="relative h-16 rounded-xl overflow-hidden border border-white/65 flex items-center justify-center shadow-inner"
                      style={{
                        backgroundColor: theme.pageBgColor,
                        backgroundImage: theme.pageBg,
                      }}
                    >
                      <div
                        className="w-10 h-10 rounded-full flex items-center justify-center border-2 shadow-[0_8px_16px_-4px_rgba(15,23,42,0.34),inset_0_2px_3px_rgba(255,255,255,0.92)]"
                        style={{
                          background: theme.glassActiveBg,
                          borderColor: theme.glassActiveBorder,
                          boxShadow: `${theme.glassActiveGlow}, inset 0 2px 3px rgba(255,255,255,0.9)`,
                        }}
                      >
                        {isSelected ? (
                          <Check
                            className={`w-4 h-4 ${theme.isDark ? 'text-white' : 'text-slate-900'}`}
                          />
                        ) : (
                          <Sparkles
                            className="w-3.5 h-3.5"
                            style={{ color: theme.starPrimary }}
                          />
                        )}
                      </div>
                      <span
                        className={`absolute bottom-1 right-1.5 text-[8.5px] font-mono font-semibold px-1.5 py-0.5 rounded-lg border ${
                          theme.isDark
                            ? 'bg-slate-950/45 border-white/25 text-cyan-200'
                            : 'bg-white/40 border-white/65 text-slate-800'
                        }`}
                      >
                        #{theme.index + 1}
                      </span>
                    </div>

                    <div className="mt-1.5 px-0.5">
                      <div className="text-[11.5px] font-bold text-[#0F172A] truncate">
                        {theme.name}
                      </div>
                      <div className="text-[9.5px] font-medium text-slate-600 truncate">
                        {theme.family} · {theme.isDark ? 'Dark Glass' : 'Light Glass'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
