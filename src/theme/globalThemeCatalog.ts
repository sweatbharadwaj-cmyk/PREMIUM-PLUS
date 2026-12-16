export interface GlobalAppTheme {
  id: string;
  name: string;
  family: string;
  isDark: boolean;
  pageBgStart: string;
  pageBgMid: string;
  pageBgEnd: string;
  accentPrimary: string;
  accentSecondary: string;
  glassBg: string;
  glassBorder: string;
  glassActiveBg: string;
  glassActiveBorder: string;
  textPrimary: string;
  textSecondary: string;
}

export const THEME_FAMILIES = ["All", "Night", "Prism", "Quartz", "Warm", "Botanical", "Silk"];

export const RAINBOW_CRYSTAL: GlobalAppTheme = {
  id: "rainbow-crystal",
  name: "Rainbow Crystal",
  family: "Prism",
  isDark: false,
  pageBgStart: "#FDFCFE",
  pageBgMid: "#FFFAF7",
  pageBgEnd: "#F6FBF9",
  accentPrimary: "#E11D48",
  accentSecondary: "#9333EA",
  glassBg: "rgba(255, 255, 255, 0.90)",
  glassBorder: "rgba(233, 229, 242, 0.96)",
  glassActiveBg: "rgba(225, 29, 72, 0.13)",
  glassActiveBorder: "rgba(225, 29, 72, 0.72)",
  textPrimary: "#111827",
  textSecondary: "#4B5563",
};

export const OBSIDIAN_PRISM: GlobalAppTheme = {
  id: "night-obsidian-prism",
  name: "Obsidian Prism",
  family: "Night",
  isDark: true,
  pageBgStart: "#070912",
  pageBgMid: "#0E1324",
  pageBgEnd: "#090C18",
  accentPrimary: "#F43F5E",
  accentSecondary: "#A855F7",
  glassBg: "rgba(19, 26, 45, 0.87)",
  glassBorder: "rgba(255, 255, 255, 0.24)",
  glassActiveBg: "rgba(244, 63, 94, 0.20)",
  glassActiveBorder: "rgba(244, 63, 94, 0.80)",
  textPrimary: "#F8FAFC",
  textSecondary: "#CBD5E1",
};

export const GLOBAL_THEMES: GlobalAppTheme[] = [
  RAINBOW_CRYSTAL,
  OBSIDIAN_PRISM,
  {
    id: "night-midnight-sapphire",
    name: "Midnight Sapphire",
    family: "Night",
    isDark: true,
    pageBgStart: "#050A17",
    pageBgMid: "#0B162D",
    pageBgEnd: "#060E1F",
    accentPrimary: "#38BDF8",
    accentSecondary: "#6366F1",
    glassBg: "rgba(15, 28, 54, 0.87)",
    glassBorder: "rgba(186, 230, 253, 0.25)",
    glassActiveBg: "rgba(56, 189, 248, 0.20)",
    glassActiveBorder: "rgba(56, 189, 248, 0.80)",
    textPrimary: "#F8FAFC",
    textSecondary: "#BAE6FD",
  },
  {
    id: "night-emerald-noir",
    name: "Emerald Night",
    family: "Night",
    isDark: true,
    pageBgStart: "#050F0B",
    pageBgMid: "#0A1F17",
    pageBgEnd: "#06130E",
    accentPrimary: "#10B981",
    accentSecondary: "#14B8A6",
    glassBg: "rgba(14, 33, 25, 0.87)",
    glassBorder: "rgba(167, 243, 208, 0.25)",
    glassActiveBg: "rgba(16, 185, 129, 0.20)",
    glassActiveBorder: "rgba(16, 185, 129, 0.80)",
    textPrimary: "#F0FDF4",
    textSecondary: "#A7F3D0",
  },
  {
    id: "night-crimson-noir",
    name: "Crimson Noir",
    family: "Night",
    isDark: true,
    pageBgStart: "#0F060A",
    pageBgMid: "#1D0B14",
    pageBgEnd: "#11070C",
    accentPrimary: "#FB7185",
    accentSecondary: "#F59E0B",
    glassBg: "rgba(33, 16, 25, 0.87)",
    glassBorder: "rgba(254, 205, 211, 0.25)",
    glassActiveBg: "rgba(251, 113, 133, 0.20)",
    glassActiveBorder: "rgba(251, 113, 133, 0.80)",
    textPrimary: "#FFF1F2",
    textSecondary: "#FECDD3",
  },
  {
    id: "night-amethyst-eclipse",
    name: "Amethyst Eclipse",
    family: "Night",
    isDark: true,
    pageBgStart: "#090612",
    pageBgMid: "#150E29",
    pageBgEnd: "#0C0818",
    accentPrimary: "#C084FC",
    accentSecondary: "#F472B6",
    glassBg: "rgba(24, 17, 45, 0.87)",
    glassBorder: "rgba(233, 213, 255, 0.25)",
    glassActiveBg: "rgba(192, 132, 252, 0.20)",
    glassActiveBorder: "rgba(192, 132, 252, 0.80)",
    textPrimary: "#FAF5FF",
    textSecondary: "#E9D5FF",
  },
  {
    id: "night-amber-void",
    name: "Amber Void",
    family: "Night",
    isDark: true,
    pageBgStart: "#0B0805",
    pageBgMid: "#1A130B",
    pageBgEnd: "#0E0A06",
    accentPrimary: "#FBBF24",
    accentSecondary: "#F97316",
    glassBg: "rgba(30, 22, 14, 0.87)",
    glassBorder: "rgba(253, 230, 138, 0.25)",
    glassActiveBg: "rgba(251, 191, 36, 0.20)",
    glassActiveBorder: "rgba(251, 191, 36, 0.80)",
    textPrimary: "#FFFBEB",
    textSecondary: "#FDE68A",
  },
  {
    id: "prism-diamond-dew",
    name: "Diamond Dew",
    family: "Prism",
    isDark: false,
    pageBgStart: "#FFFFFF",
    pageBgMid: "#FAF9FD",
    pageBgEnd: "#F8FAF9",
    accentPrimary: "#7C3AED",
    accentSecondary: "#EC4899",
    glassBg: "rgba(255, 255, 255, 0.92)",
    glassBorder: "#E5E7EB",
    glassActiveBg: "rgba(124, 58, 237, 0.12)",
    glassActiveBorder: "rgba(124, 58, 237, 0.70)",
    textPrimary: "#111827",
    textSecondary: "#4B5563",
  },
  {
    id: "prism-opal-quartz",
    name: "Opal Quartz",
    family: "Prism",
    isDark: false,
    pageBgStart: "#FFFBF8",
    pageBgMid: "#FCF9FF",
    pageBgEnd: "#F7FBF8",
    accentPrimary: "#D946EF",
    accentSecondary: "#F97316",
    glassBg: "rgba(255, 255, 255, 0.90)",
    glassBorder: "#F0E4F7",
    glassActiveBg: "rgba(217, 70, 239, 0.12)",
    glassActiveBorder: "rgba(217, 70, 239, 0.70)",
    textPrimary: "#18181B",
    textSecondary: "#52525B",
  },
  {
    id: "prism-aurora-pearl",
    name: "Aurora Pearl",
    family: "Prism",
    isDark: false,
    pageBgStart: "#FAFDFB",
    pageBgMid: "#FFFBF9",
    pageBgEnd: "#FBF8FE",
    accentPrimary: "#059669",
    accentSecondary: "#DB2777",
    glassBg: "rgba(255, 255, 255, 0.91)",
    glassBorder: "#E2EDE8",
    glassActiveBg: "rgba(5, 150, 105, 0.12)",
    glassActiveBorder: "rgba(5, 150, 105, 0.70)",
    textPrimary: "#111827",
    textSecondary: "#4B5563",
  },
  {
    id: "quartz-rose-quartz",
    name: "Rose Quartz",
    family: "Quartz",
    isDark: false,
    pageBgStart: "#FFF9FA",
    pageBgMid: "#FFF5F7",
    pageBgEnd: "#FFFBFC",
    accentPrimary: "#E11D48",
    accentSecondary: "#FB7185",
    glassBg: "rgba(255, 255, 255, 0.91)",
    glassBorder: "#FADAE2",
    glassActiveBg: "rgba(225, 29, 72, 0.13)",
    glassActiveBorder: "rgba(225, 29, 72, 0.72)",
    textPrimary: "#1F1218",
    textSecondary: "#6B4E57",
  },
  {
    id: "quartz-blush-pearl",
    name: "Blush Pearl",
    family: "Quartz",
    isDark: false,
    pageBgStart: "#FFFAF9",
    pageBgMid: "#FDF4F8",
    pageBgEnd: "#FFFFFF",
    accentPrimary: "#DB2777",
    accentSecondary: "#F43F5E",
    glassBg: "rgba(255, 255, 255, 0.92)",
    glassBorder: "#F5DDE8",
    glassActiveBg: "rgba(219, 39, 119, 0.12)",
    glassActiveBorder: "rgba(219, 39, 119, 0.70)",
    textPrimary: "#1F1620",
    textSecondary: "#645063",
  },
  {
    id: "quartz-champagne-crystal",
    name: "Champagne Crystal",
    family: "Quartz",
    isDark: false,
    pageBgStart: "#FFFCF7",
    pageBgMid: "#FFF7EC",
    pageBgEnd: "#FFFDF9",
    accentPrimary: "#B45309",
    accentSecondary: "#E11D48",
    glassBg: "rgba(255, 255, 255, 0.91)",
    glassBorder: "#F3E5D0",
    glassActiveBg: "rgba(180, 83, 9, 0.12)",
    glassActiveBorder: "rgba(180, 83, 9, 0.70)",
    textPrimary: "#1C1917",
    textSecondary: "#57534E",
  },
  {
    id: "quartz-orchid-glass",
    name: "Orchid Glass",
    family: "Quartz",
    isDark: false,
    pageBgStart: "#FDFBFF",
    pageBgMid: "#F8F2FF",
    pageBgEnd: "#FFFAFD",
    accentPrimary: "#9333EA",
    accentSecondary: "#EC4899",
    glassBg: "rgba(255, 255, 255, 0.92)",
    glassBorder: "#EBDDF9",
    glassActiveBg: "rgba(147, 51, 234, 0.12)",
    glassActiveBorder: "rgba(147, 51, 234, 0.70)",
    textPrimary: "#1A1424",
    textSecondary: "#5B4E70",
  },
  {
    id: "warm-solar-amber",
    name: "Solar Amber",
    family: "Warm",
    isDark: false,
    pageBgStart: "#FFFDF5",
    pageBgMid: "#FFF8E6",
    pageBgEnd: "#FFFCF2",
    accentPrimary: "#D97706",
    accentSecondary: "#EA580C",
    glassBg: "rgba(255, 255, 255, 0.91)",
    glassBorder: "#F5E6C4",
    glassActiveBg: "rgba(217, 119, 6, 0.13)",
    glassActiveBorder: "rgba(217, 119, 6, 0.72)",
    textPrimary: "#1C1917",
    textSecondary: "#57534E",
  },
  {
    id: "warm-coral-crystal",
    name: "Coral Crystal",
    family: "Warm",
    isDark: false,
    pageBgStart: "#FFFAF7",
    pageBgMid: "#FFF2EC",
    pageBgEnd: "#FFFBF8",
    accentPrimary: "#EA580C",
    accentSecondary: "#E11D48",
    glassBg: "rgba(255, 255, 255, 0.91)",
    glassBorder: "#F9E0D4",
    glassActiveBg: "rgba(234, 88, 12, 0.12)",
    glassActiveBorder: "rgba(234, 88, 12, 0.70)",
    textPrimary: "#1F1612",
    textSecondary: "#665147",
  },
  {
    id: "warm-honey-quartz",
    name: "Honey Quartz",
    family: "Warm",
    isDark: false,
    pageBgStart: "#FFFEF8",
    pageBgMid: "#FEF7E4",
    pageBgEnd: "#FFFDF6",
    accentPrimary: "#CA8A04",
    accentSecondary: "#D97706",
    glassBg: "rgba(255, 255, 255, 0.92)",
    glassBorder: "#F1E5BF",
    glassActiveBg: "rgba(202, 138, 4, 0.13)",
    glassActiveBorder: "rgba(202, 138, 4, 0.70)",
    textPrimary: "#1C1917",
    textSecondary: "#57534E",
  },
  {
    id: "botanical-mint-crystal",
    name: "Mint Crystal",
    family: "Botanical",
    isDark: false,
    pageBgStart: "#F8FDFA",
    pageBgMid: "#F0FAF5",
    pageBgEnd: "#FAFEFC",
    accentPrimary: "#059669",
    accentSecondary: "#0D9488",
    glassBg: "rgba(255, 255, 255, 0.92)",
    glassBorder: "#D5EFE3",
    glassActiveBg: "rgba(5, 150, 105, 0.12)",
    glassActiveBorder: "rgba(5, 150, 105, 0.70)",
    textPrimary: "#0F1F18",
    textSecondary: "#476256",
  },
  {
    id: "botanical-jade-dew",
    name: "Jade Dew",
    family: "Botanical",
    isDark: false,
    pageBgStart: "#F7FCFA",
    pageBgMid: "#EDF9F4",
    pageBgEnd: "#FFFFFF",
    accentPrimary: "#0D9488",
    accentSecondary: "#10B981",
    glassBg: "rgba(255, 255, 255, 0.92)",
    glassBorder: "#D1ECE5",
    glassActiveBg: "rgba(13, 148, 136, 0.12)",
    glassActiveBorder: "rgba(13, 148, 136, 0.70)",
    textPrimary: "#10201E",
    textSecondary: "#4A6360",
  },
  {
    id: "botanical-sage-quartz",
    name: "Sage Quartz",
    family: "Botanical",
    isDark: false,
    pageBgStart: "#FAFDF9",
    pageBgMid: "#F3F8F1",
    pageBgEnd: "#FCFEFB",
    accentPrimary: "#16A34A",
    accentSecondary: "#65A30D",
    glassBg: "rgba(255, 255, 255, 0.92)",
    glassBorder: "#DBE9D7",
    glassActiveBg: "rgba(22, 163, 74, 0.12)",
    glassActiveBorder: "rgba(22, 163, 74, 0.70)",
    textPrimary: "#141E14",
    textSecondary: "#4D5E4C",
  },
  {
    id: "silk-alabaster-crystal",
    name: "Alabaster Crystal",
    family: "Silk",
    isDark: false,
    pageBgStart: "#FFFFFF",
    pageBgMid: "#FAFAFA",
    pageBgEnd: "#F8F9FA",
    accentPrimary: "#DC2626",
    accentSecondary: "#EA580C",
    glassBg: "rgba(255, 255, 255, 0.94)",
    glassBorder: "#E5E7EB",
    glassActiveBg: "rgba(220, 38, 38, 0.11)",
    glassActiveBorder: "rgba(220, 38, 38, 0.70)",
    textPrimary: "#111827",
    textSecondary: "#4B5563",
  },
  {
    id: "silk-warm-linen",
    name: "Warm Linen",
    family: "Silk",
    isDark: false,
    pageBgStart: "#FEFDFB",
    pageBgMid: "#FAF7F2",
    pageBgEnd: "#FFFEFC",
    accentPrimary: "#9F1239",
    accentSecondary: "#D97706",
    glassBg: "rgba(255, 255, 255, 0.92)",
    glassBorder: "#EAE3D8",
    glassActiveBg: "rgba(159, 18, 57, 0.11)",
    glassActiveBorder: "rgba(159, 18, 57, 0.70)",
    textPrimary: "#1C1917",
    textSecondary: "#57534E",
  },
];

export function getThemeById(id?: string | null): GlobalAppTheme {
  if (!id) return RAINBOW_CRYSTAL;
  return GLOBAL_THEMES.find((t) => t.id === id) || RAINBOW_CRYSTAL;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  const num = parseInt(clean.slice(0, 6), 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function mixHex(hexA: string, hexB: string, ratio: number): string {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const r = Math.round(r1 + (r2 - r1) * ratio);
  const g = Math.round(g1 + (g2 - g1) * ratio);
  const b = Math.round(b1 + (b2 - b1) * ratio);
  return `rgb(${r}, ${g}, ${b})`;
}

export function hexWithAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getThemeDerivedColors(theme: GlobalAppTheme) {
  return {
    sheetContainerColor: theme.isDark ? "rgba(14, 20, 36, 0.96)" : "rgba(255, 255, 255, 0.99)",
    thumbPlaceholderColor: theme.isDark ? "#161E31" : "#F1F5F9",
    errorContainerColor: theme.isDark ? "rgba(244, 63, 94, 0.20)" : "rgba(225, 29, 72, 0.10)",
    errorContentColor: theme.isDark ? "#FDA4AF" : "#9F1239",
    liveBadgeColor: theme.isDark ? "#34D399" : "#059669",
  };
}

export const RAINBOW_CRYSTAL_RIM =
  "linear-gradient(135deg, #F43F5E, #F59E0B, #10B981, #A855F7, #EC4899)";

export function crystalGlassSheenGradient(theme: GlobalAppTheme): string {
  if (theme.isDark) {
    return `linear-gradient(180deg, rgba(28, 37, 62, 0.94) 0%, ${theme.glassBg} 50%, rgba(14, 19, 36, 0.95) 100%)`;
  }
  return `linear-gradient(180deg, rgba(255, 255, 255, 0.99) 0%, rgba(255, 255, 255, 0.92) 55%, rgba(248, 250, 252, 0.88) 100%)`;
}

export function glossyJewelBaseGradient(accentPrimary: string, accentSecondary: string): string {
  const topGlow = mixHex(accentPrimary, "#FFFFFF", 0.14);
  const midJewel = mixHex(accentPrimary, "#2B061E", 0.28);
  const deepBase = mixHex(accentSecondary, "#1B0314", 0.56);
  const bottomBounce = mixHex(accentPrimary, "#3A0828", 0.36);
  return `linear-gradient(180deg, ${topGlow} 0%, ${midJewel} 46%, ${deepBase} 55%, ${bottomBounce} 100%)`;
}

export function glossyFrostedPillGradient(theme: GlobalAppTheme): string {
  if (theme.isDark) {
    const mid = mixHex("#131A2C", theme.accentPrimary, 0.18);
    const lower = mixHex("#0E1322", theme.accentSecondary, 0.22);
    const bottom = mixHex("#161E32", theme.accentPrimary, 0.16);
    return `linear-gradient(180deg, rgba(28, 37, 59, 0.94) 0%, ${mid} 48%, ${lower} 55%, ${bottom} 100%)`;
  }
  const mid = mixHex("#F6F2F8", theme.accentPrimary, 0.14);
  const lower = mixHex("#EDE6F2", theme.accentSecondary, 0.18);
  const bottom = mixHex("#F8F4FA", theme.accentPrimary, 0.12);
  return `linear-gradient(180deg, rgba(255, 255, 255, 0.99) 0%, ${mid} 48%, ${lower} 55%, ${bottom} 100%)`;
}
