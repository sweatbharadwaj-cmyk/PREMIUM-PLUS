import React, { useEffect, useState } from "react";
import { Check, ListPlus } from "lucide-react";
import { AcousticPreset } from "../model/acousticPresets";
import {
  VideoItem,
  WatchProgressEntry,
  fallbackVideoThumb,
  makeChannelAccentColor,
  makeChannelInitials,
  normalizeMediaThumb,
} from "../model/mediaModels";
import {
  GlobalAppTheme,
  RAINBOW_CRYSTAL_RIM,
  crystalGlassSheenGradient,
  getThemeDerivedColors,
  glossyFrostedPillGradient,
  glossyJewelBaseGradient,
  hexWithAlpha,
  mixHex,
} from "../theme/globalThemeCatalog";

/**
 * Four-point crystal star SVG used across pills, coins, cards, and dock buttons
 * for unified high-gloss jewel sparkle polish.
 */
export const CrystalSparkleStar: React.FC<{ size?: number; className?: string; opacity?: number }> = ({
  size = 12,
  className = "",
  opacity = 0.95,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="white"
    aria-hidden="true"
    style={{ opacity, filter: "drop-shadow(0 0 3px rgba(255,255,255,0.9))" }}
    className={`pointer-events-none ${className}`}
  >
    <path d="M12 0L14.5 9.5L24 12L14.5 14.5L12 24L9.5 14.5L0 12L9.5 9.5Z" />
  </svg>
);

export const CrystalSparkleOverlay: React.FC<{ variant?: "pill" | "coin" | "card" }> = ({ variant = "pill" }) => {
  if (variant === "coin") {
    return (
      <>
        <CrystalSparkleStar size={12} className="absolute -left-0.5 top-0.5 z-20" />
        <CrystalSparkleStar size={9} opacity={0.85} className="absolute -right-0.5 top-1 z-20" />
        <CrystalSparkleStar size={10} opacity={0.9} className="absolute bottom-0 right-0.5 z-20" />
      </>
    );
  }
  if (variant === "card") {
    return (
      <>
        <CrystalSparkleStar size={11} opacity={0.88} className="absolute left-2 top-2 z-20" />
        <CrystalSparkleStar size={9} opacity={0.78} className="absolute bottom-2 right-2 z-20" />
      </>
    );
  }
  return (
    <>
      <CrystalSparkleStar size={10} opacity={0.92} className="absolute -top-1 left-2 z-20" />
      <CrystalSparkleStar size={8} opacity={0.82} className="absolute -bottom-0.5 right-2.5 z-20" />
    </>
  );
};

export const CrystalBackdrop: React.FC<{
  theme: GlobalAppTheme;
  children: React.ReactNode;
}> = ({ theme, children }) => {
  return (
    <div
      className="relative min-h-screen w-full overflow-x-hidden transition-colors duration-300"
      style={{
        background: `linear-gradient(180deg, ${theme.pageBgStart} 0%, ${theme.pageBgMid} 50%, ${theme.pageBgEnd} 100%)`,
        color: theme.textPrimary,
      }}
    >
      {theme.isDark && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden">
          <div
            className="absolute -left-24 -top-24 h-[60vw] w-[60vw] max-h-[540px] max-w-[540px] rounded-full blur-3xl"
            style={{ background: hexWithAlpha(theme.accentPrimary, 0.16) }}
          />
          <div
            className="absolute -bottom-24 -right-24 h-[62vw] w-[62vw] max-h-[580px] max-w-[580px] rounded-full blur-3xl"
            style={{ background: hexWithAlpha(theme.accentSecondary, 0.14) }}
          />
        </div>
      )}
      <div className="relative z-10 flex min-h-screen flex-col">{children}</div>
    </div>
  );
};

interface CrystalPillProps {
  label: string;
  selected: boolean;
  onClick: () => void;
  theme: GlobalAppTheme;
  showDiamondsWhenSelected?: boolean;
  leadingIcon?: React.ReactNode;
  className?: string;
  disabled?: boolean;
  testId?: string;
}

export const CrystalPill: React.FC<CrystalPillProps> = ({
  label,
  selected,
  onClick,
  theme,
  showDiamondsWhenSelected = false,
  leadingIcon,
  className = "",
  disabled = false,
  testId,
}) => {
  const bg = selected
    ? glossyJewelBaseGradient(theme.accentPrimary, theme.accentSecondary)
    : glossyFrostedPillGradient(theme);

  const rimBg = selected
    ? RAINBOW_CRYSTAL_RIM
    : theme.isDark
    ? "linear-gradient(135deg, rgba(255,255,255,0.48), rgba(255,255,255,0.16), rgba(255,255,255,0.38))"
    : `linear-gradient(135deg, rgba(255,255,255,0.95), ${hexWithAlpha(theme.accentPrimary, 0.35)}, rgba(255,255,255,0.9))`;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      data-testid={testId}
      className={`group relative inline-flex min-h-[42px] shrink-0 cursor-pointer items-center justify-center rounded-full p-[1.4px] transition-transform active:scale-95 disabled:opacity-50 ${className}`}
      style={{
        background: rimBg,
        boxShadow: selected
          ? `0 6px 18px ${hexWithAlpha(theme.accentPrimary, 0.42)}, inset 0 1px 0 rgba(255,255,255,0.5)`
          : theme.isDark
          ? "0 4px 14px rgba(0,0,0,0.48)"
          : "0 4px 12px rgba(15,23,42,0.10)",
      }}
    >
      <CrystalSparkleOverlay variant="pill" />
      <span
        className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full px-4 py-2 text-[13px] font-bold tracking-tight"
        style={{
          background: bg,
          color: selected ? "#FFFFFF" : theme.textPrimary,
        }}
      >
        {/* Top glossy glass dome */}
        <span
          className="pointer-events-none absolute inset-x-1 top-[2px] h-1/2 rounded-full"
          style={{
            background: selected
              ? "linear-gradient(180deg, rgba(255,255,255,0.64) 0%, rgba(255,255,255,0.22) 68%, rgba(255,255,255,0.03) 100%)"
              : theme.isDark
              ? "linear-gradient(180deg, rgba(255,255,255,0.32) 0%, rgba(255,255,255,0.09) 70%, transparent 100%)"
              : "linear-gradient(180deg, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0.42) 70%, transparent 100%)",
          }}
        />
        {/* Bottom specular rim gleam */}
        <span
          className="pointer-events-none absolute bottom-[2px] left-3 right-3 h-[2px] rounded-full"
          style={{
            background: `linear-gradient(90deg, transparent, rgba(255,255,255,${
              selected ? 0.65 : theme.isDark ? 0.32 : 0.8
            }), transparent)`,
          }}
        />
        <span className="relative z-10 flex items-center gap-1.5 whitespace-nowrap">
          {leadingIcon ? (
            leadingIcon
          ) : selected && showDiamondsWhenSelected ? (
            <span className="text-[10px] text-amber-200">◆</span>
          ) : null}
          <span>{label}</span>
          {selected && showDiamondsWhenSelected && !leadingIcon && (
            <span className="text-[10px] text-amber-200">◆</span>
          )}
        </span>
      </span>
    </button>
  );
};

export const GlossyCrystalActionButton: React.FC<{
  onClick: () => void;
  theme: GlobalAppTheme;
  accentPrimary?: string;
  accentSecondary?: string;
  className?: string;
  disabled?: boolean;
  testId?: string;
  children: React.ReactNode;
}> = ({
  onClick,
  theme,
  accentPrimary = theme.accentPrimary,
  accentSecondary = theme.accentSecondary,
  className = "",
  disabled = false,
  testId,
  children,
}) => {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      data-testid={testId}
      className={`relative inline-flex min-h-[48px] cursor-pointer items-center justify-center rounded-full p-[1.6px] transition-transform active:scale-95 disabled:opacity-50 ${className}`}
      style={{
        background: RAINBOW_CRYSTAL_RIM,
        boxShadow: `0 8px 22px ${hexWithAlpha(accentPrimary, 0.42)}`,
      }}
    >
      <CrystalSparkleOverlay variant="pill" />
      <span
        className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full px-5 py-2.5 text-sm font-bold text-white"
        style={{ background: glossyJewelBaseGradient(accentPrimary, accentSecondary) }}
      >
        <span
          className="pointer-events-none absolute inset-x-1.5 top-[2px] h-1/2 rounded-full"
          style={{
            background:
              "linear-gradient(180deg, rgba(255,255,255,0.65) 0%, rgba(255,255,255,0.22) 65%, rgba(255,255,255,0.03) 100%)",
          }}
        />
        <span
          className="pointer-events-none absolute bottom-[2px] left-4 right-4 h-[2.5px] rounded-full"
          style={{
            background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.62), transparent)",
          }}
        />
        <span className="relative z-10 flex items-center justify-center gap-2">{children}</span>
      </span>
    </button>
  );
};

export const CrystalIconButton: React.FC<{
  onClick: () => void;
  theme: GlobalAppTheme;
  size?: number;
  highlighted?: boolean;
  title?: string;
  className?: string;
  testId?: string;
  children: React.ReactNode;
}> = ({
  onClick,
  theme,
  size = 44,
  highlighted = false,
  title,
  className = "",
  testId,
  children,
}) => {
  const bg = highlighted
    ? glossyJewelBaseGradient(theme.accentPrimary, theme.accentSecondary)
    : glossyFrostedPillGradient(theme);

  const rimBg = highlighted
    ? RAINBOW_CRYSTAL_RIM
    : theme.isDark
    ? "linear-gradient(135deg, rgba(255,255,255,0.52), rgba(255,255,255,0.16), rgba(255,255,255,0.42))"
    : `linear-gradient(135deg, rgba(255,255,255,0.96), ${hexWithAlpha(theme.accentPrimary, 0.34)}, rgba(255,255,255,0.9))`;

  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      data-testid={testId}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        background: rimBg,
        boxShadow: highlighted
          ? `0 6px 18px ${hexWithAlpha(theme.accentPrimary, 0.42)}`
          : theme.isDark
          ? "0 4px 12px rgba(0,0,0,0.48)"
          : "0 4px 12px rgba(15,23,42,0.10)",
      }}
      className={`relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full p-[1.5px] transition-transform active:scale-90 ${className}`}
    >
      <CrystalSparkleOverlay variant="coin" />
      <span
        className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full"
        style={{ background: bg }}
      >
        <span
          className="pointer-events-none absolute inset-x-[10%] top-[6%] h-[46%] rounded-full"
          style={{
            background: highlighted
              ? "linear-gradient(180deg, rgba(255,255,255,0.64) 0%, rgba(255,255,255,0.18) 70%, transparent 100%)"
              : theme.isDark
              ? "linear-gradient(180deg, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.10) 75%, transparent 100%)"
              : "linear-gradient(180deg, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0.40) 75%, transparent 100%)",
          }}
        />
        <span
          className="pointer-events-none absolute bottom-[3px] left-[22%] right-[22%] h-[2px] rounded-full"
          style={{
            background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.6), transparent)",
          }}
        />
        <span className="relative z-10 flex items-center justify-center">{children}</span>
      </span>
    </button>
  );
};

/**
 * Sparkling circular jewel coin for Menu & Settings grid and Quick 360 Launchers
 * matching the golden/emerald/ruby glossy circular buttons in the reference UI.
 */
export const CrystalMenuCoin: React.FC<{
  label: string;
  sublabel?: string;
  selected?: boolean;
  onClick: () => void;
  accentFrom?: string;
  accentTo?: string;
  size?: number;
  icon: React.ReactNode;
  testId?: string;
}> = ({
  label,
  sublabel,
  selected = false,
  onClick,
  accentFrom = "#F59E0B",
  accentTo = "#B45309",
  size = 54,
  icon,
  testId,
}) => {
  const coinFill = selected
    ? `radial-gradient(circle at 32% 28%, ${mixHex(accentFrom, "#FFFFFF", 0.35)} 0%, ${accentFrom} 48%, ${accentTo} 100%)`
    : `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.28) 0%, ${hexWithAlpha(accentFrom, 0.36)} 52%, rgba(24,24,27,0.88) 100%)`;

  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className="group flex cursor-pointer flex-col items-center gap-1.5 text-center transition-transform active:scale-95"
    >
      <div
        className="relative flex items-center justify-center rounded-full p-[1.7px] transition-shadow"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          background: selected
            ? "linear-gradient(135deg, #FEF08A, #FFFFFF, #F59E0B, #FEF08A)"
            : "linear-gradient(135deg, rgba(255,255,255,0.85), rgba(253,224,71,0.45), rgba(255,255,255,0.65))",
          boxShadow: selected
            ? `0 0 18px ${hexWithAlpha(accentFrom, 0.65)}, 0 6px 14px rgba(0,0,0,0.45)`
            : "0 6px 14px rgba(0,0,0,0.4)",
        }}
      >
        <CrystalSparkleOverlay variant="coin" />
        <div
          className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full"
          style={{ background: coinFill }}
        >
          {/* Inner glossy curved glass cap */}
          <span
            className="pointer-events-none absolute inset-x-[10%] top-[6%] h-[46%] rounded-full"
            style={{
              background:
                "linear-gradient(180deg, rgba(255,255,255,0.68) 0%, rgba(255,255,255,0.18) 70%, transparent 100%)",
            }}
          />
          <span
            className="pointer-events-none absolute bottom-[3px] left-[22%] right-[22%] h-[2px] rounded-full"
            style={{
              background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.65), transparent)",
            }}
          />
          <span className="relative z-10 flex items-center justify-center text-white drop-shadow">
            {icon}
          </span>
        </div>
      </div>
      <div className="max-w-[78px]">
        <div
          className="truncate text-[11px] font-bold leading-tight"
          style={{ color: selected ? "#FEF08A" : "#F8FAFC" }}
        >
          {label}
        </div>
        {sublabel && (
          <div className="truncate text-[9.5px] font-semibold leading-tight text-sky-300">
            {sublabel}
          </div>
        )}
      </div>
    </button>
  );
};

/**
 * Glossy 3D illuminated toggle pill bar matching the green/accent pill switches
 * in the Menu & Settings reference screenshots.
 */
export const CrystalTogglePillBar: React.FC<{
  title: string;
  subtitle?: string;
  checked: boolean;
  theme: GlobalAppTheme;
  onChange: (checked: boolean) => void;
}> = ({ title, subtitle, checked, theme, onChange }) => {
  const barGradient = checked
    ? `linear-gradient(90deg, ${mixHex("#65A30D", theme.accentPrimary, 0.16)} 0%, ${mixHex(
        "#84CC16",
        theme.accentSecondary,
        0.12
      )} 100%)`
    : theme.isDark
    ? "linear-gradient(90deg, rgba(46,48,38,0.88) 0%, rgba(34,36,28,0.92) 100%)"
    : glossyFrostedPillGradient(theme);

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="relative flex w-full cursor-pointer items-center justify-between gap-3 rounded-full p-[1.3px] text-left transition-transform active:scale-[0.99]"
      style={{
        background: checked
          ? "linear-gradient(90deg, rgba(255,255,255,0.88), rgba(217,249,157,0.92), rgba(255,255,255,0.85))"
          : "linear-gradient(90deg, rgba(255,255,255,0.45), rgba(255,255,255,0.18), rgba(255,255,255,0.4))",
        boxShadow: checked ? "0 4px 16px rgba(132,204,22,0.32)" : "0 4px 12px rgba(0,0,0,0.3)",
      }}
    >
      <div
        className="relative flex w-full items-center justify-between gap-3 overflow-hidden rounded-full px-3.5 py-2.5"
        style={{ background: barGradient }}
      >
        {/* Top dome reflection */}
        <span
          className="pointer-events-none absolute inset-x-2 top-[2px] h-[46%] rounded-full"
          style={{
            background: "linear-gradient(180deg, rgba(255,255,255,0.38) 0%, rgba(255,255,255,0.06) 80%, transparent 100%)",
          }}
        />
        <div className="relative z-10 flex min-w-0 flex-1 items-center gap-2.5">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{
              backgroundColor: checked ? "#FEF08A" : "rgba(255,255,255,0.4)",
              boxShadow: checked ? "0 0 8px #FEF08A" : "none",
            }}
          />
          <div className="min-w-0 flex-1">
            <div
              className="truncate text-[13px] font-bold"
              style={{ color: checked || theme.isDark ? "#FFFFFF" : theme.textPrimary }}
            >
              {title}
            </div>
            {subtitle && (
              <div
                className="truncate text-[10.5px]"
                style={{ color: checked ? "rgba(255,255,255,0.85)" : theme.textSecondary }}
              >
                {subtitle}
              </div>
            )}
          </div>
        </div>

        {/* Glossy 3D thumb pill */}
        <span
          className="relative z-10 flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors"
          style={{
            backgroundColor: checked ? "rgba(255,255,255,0.28)" : "rgba(0,0,0,0.35)",
            border: "1px solid rgba(255,255,255,0.65)",
          }}
        >
          <span
            className={`h-5 w-5 rounded-full bg-white shadow-md transition-transform ${
              checked ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </span>
      </div>
    </button>
  );
};

export const BrandLogoHeader: React.FC<{ theme: GlobalAppTheme }> = ({ theme }) => {
  const derived = getThemeDerivedColors(theme);
  return (
    <div className="flex items-center gap-2.5">
      <div
        className="relative h-10 w-10 shrink-0 rounded-full p-[1.5px]"
        style={{ background: RAINBOW_CRYSTAL_RIM }}
      >
        <CrystalSparkleOverlay variant="coin" />
        <div
          className="h-full w-full overflow-hidden rounded-full"
          style={{ backgroundColor: derived.thumbPlaceholderColor }}
        >
          <img
            src="/assets/rainbow_crystal_icon.jpg"
            alt="Alpha Premium Plus emblem"
            className="h-full w-full object-cover"
          />
        </div>
      </div>
      <div className="min-w-0">
        <div className="truncate text-base font-extrabold leading-tight" style={{ color: theme.textPrimary }}>
          Alpha Premium Plus
        </div>
        <div
          className="truncate text-[10px] font-bold uppercase tracking-wider"
          style={{ color: theme.accentPrimary }}
        >
          Banana Crystal Cinema · Music · Live FM
        </div>
      </div>
    </div>
  );
};

export const CosmicVisualizerCanvas: React.FC<{
  isPlaying: boolean;
  audioBars: number[];
  preset: AcousticPreset;
  theme: GlobalAppTheme;
  heightClass?: string;
}> = ({ isPlaying, audioBars, preset, theme, heightClass = "h-12" }) => {
  const barCount = Math.max(12, preset.barWeights.length);
  return (
    <div className={`flex w-full items-end gap-1 ${heightClass}`} aria-hidden="true">
      {Array.from({ length: barCount }).map((_, idx) => {
        const raw = isPlaying && idx < audioBars.length ? Math.min(1, Math.max(0, audioBars[idx])) : 0.08;
        const weight = preset.barWeights[idx % preset.barWeights.length] ?? 1.0;
        const hPct = isPlaying ? Math.min(100, Math.max(10, (12 + raw * 88) * weight)) : 12;
        return (
          <div
            key={idx}
            className="flex-1 rounded-full transition-[height] duration-75"
            style={{
              height: `${hPct}%`,
              background: `linear-gradient(180deg, ${theme.accentPrimary}, ${theme.accentSecondary})`,
            }}
          />
        );
      })}
    </div>
  );
};

export const VideoFeedCard: React.FC<{
  video: VideoItem;
  progress?: WatchProgressEntry;
  inQueue: boolean;
  theme: GlobalAppTheme;
  tasteReason?: string | null;
  onPlay: () => void;
  onToggleQueue: () => void;
}> = ({ video, progress, inQueue, theme, tasteReason, onPlay, onToggleQueue }) => {
  const initialThumb = normalizeMediaThumb(video.thumbnail, video.id);
  const [thumbUrl, setThumbUrl] = useState(initialThumb);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setThumbUrl(normalizeMediaThumb(video.thumbnail, video.id));
    setAvatarFailed(false);
  }, [video.id, video.thumbnail, video.channelAvatar]);

  const progressRatio =
    progress && progress.durationSec > 10
      ? Math.min(1, Math.max(0.03, progress.currentSec / progress.durationSec))
      : null;

  return (
    <div
      onClick={onPlay}
      data-testid={`video_card_${video.id}`}
      className="relative w-full max-w-[640px] cursor-pointer rounded-[25px] p-[1.3px] transition-transform active:scale-[0.99]"
      style={{
        background: tasteReason ? RAINBOW_CRYSTAL_RIM : theme.glassBorder,
        boxShadow: theme.isDark ? "0 8px 22px rgba(0,0,0,0.48)" : "0 6px 20px rgba(15,23,42,0.09)",
      }}
    >
      <div
        className="overflow-hidden rounded-[23.7px]"
        style={{ background: crystalGlassSheenGradient(theme) }}
      >
        <div className="p-1.5">
          <div className="relative aspect-video w-full overflow-hidden rounded-[18px] bg-slate-900">
            <img
              src={thumbUrl}
              alt={video.title}
              loading="lazy"
              onError={() => {
                const fb = fallbackVideoThumb(video.id);
                if (thumbUrl !== fb) setThumbUrl(fb);
              }}
              className="h-full w-full object-cover"
            />
            {tasteReason && (
              <span
                className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold text-white backdrop-blur-md"
                style={{
                  background: glossyJewelBaseGradient(theme.accentPrimary, theme.accentSecondary),
                  border: "1px solid rgba(255,255,255,0.75)",
                }}
              >
                <CrystalSparkleStar size={8} />
                <span>{tasteReason}</span>
              </span>
            )}
            <span
              className="absolute bottom-2.5 right-2.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-md"
              style={{
                background: video.isLive
                  ? "linear-gradient(180deg, rgba(244,63,94,0.95), rgba(190,18,60,0.95))"
                  : "linear-gradient(180deg, rgba(30,41,59,0.88), rgba(15,23,42,0.92))",
                border: "1px solid rgba(255,255,255,0.55)",
              }}
            >
              {video.duration}
            </span>
            {progressRatio !== null && (
              <div className="absolute inset-x-0 bottom-0 h-1 bg-white/40">
                <div
                  className="h-full"
                  style={{ width: `${progressRatio * 100}%`, background: RAINBOW_CRYSTAL_RIM }}
                />
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 px-3 pb-2.5 pt-1.5">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold text-white"
            style={{
              backgroundColor: makeChannelAccentColor(video.channel),
              border: "1.4px solid rgba(255,255,255,0.85)",
            }}
          >
            {video.channelAvatar && !avatarFailed ? (
              <img
                src={video.channelAvatar}
                alt={video.channel}
                onError={() => setAvatarFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              makeChannelInitials(video.channel)
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h3
              className="line-clamp-2 text-sm font-bold leading-snug"
              style={{ color: theme.textPrimary }}
            >
              {video.title}
            </h3>
            <p className="mt-0.5 truncate text-xs" style={{ color: theme.textSecondary }}>
              {video.channel} · {video.views} · {video.publishedAt}
            </p>
          </div>

          <div onClick={(e) => e.stopPropagation()}>
            <CrystalIconButton
              onClick={onToggleQueue}
              theme={theme}
              size={42}
              highlighted={inQueue}
              title={inQueue ? "Remove from queue" : "Add to watch later"}
              testId={`queue_btn_${video.id}`}
            >
              {inQueue ? (
                <Check className="h-5 w-5 text-white" />
              ) : (
                <ListPlus className="h-5 w-5" style={{ color: theme.textSecondary }} />
              )}
            </CrystalIconButton>
          </div>
        </div>
      </div>
    </div>
  );
};
