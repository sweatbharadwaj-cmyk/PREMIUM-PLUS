export interface GlobalAppTheme {
  id: string;
  index: number;
  name: string;
  family: ThemeFamily;
  isDark: boolean;
  pageBgColor: string;
  pageBg: string;
  deckBg: string;
  glassBg: string;
  glassBorder: string;
  glassActiveBg: string;
  glassActiveBorder: string;
  glassActiveGlow: string;
  swatchFrom: string;
  swatchTo: string;
  nebulaA: string;
  nebulaB: string;
  starTint: string;
  starPrimary: string;
  starSecondary: string;
  barTop: string;
  barMid: string;
  barBottom: string;
  wingGradient: string;
  wingGlow: string;
  ringGlow: string;
}

export type ThemeFamily =
  | 'All'
  | 'Glass'
  | 'Crystal'
  | 'Ocean'
  | 'Gold'
  | 'Sunset'
  | 'Emerald'
  | 'Midnight'
  | 'Violet'
  | 'Rose'
  | 'Neon'
  | 'Silk';

export const THEME_FAMILIES: ThemeFamily[] = [
  'All',
  'Glass',
  'Crystal',
  'Ocean',
  'Gold',
  'Sunset',
  'Emerald',
  'Midnight',
  'Violet',
  'Rose',
  'Neon',
  'Silk',
];

interface ThemeSeedSpec {
  family: Exclude<ThemeFamily, 'All'>;
  baseNames: string[];
  hueStart: number;
  hueStep: number;
  accentOffset: number;
  isDark?: boolean;
  pageSat: number;
  pageLight: number;
  darkHalfIndex?: number;
}

const THEME_FAMILY_SEEDS: ThemeSeedSpec[] = [
  {
    family: 'Glass',
    baseNames: [
      'Pure Air Glass',
      'Crystal Water',
      'Diamond Clear',
      'Aqua Veil Glass',
      'Silver Mist Glass',
      'Rose Quartz Glass',
      'Amber Dew Glass',
      'Emerald Air Glass',
      'Smoked Obsidian Glass',
      'Midnight Clear Glass',
      'Sapphire Shadow Glass',
      'Carbon Prism Glass',
    ],
    hueStart: 200,
    hueStep: 18,
    accentOffset: 44,
    isDark: false,
    darkHalfIndex: 8,
    pageSat: 48,
    pageLight: 93,
  },
  {
    family: 'Crystal',
    baseNames: [
      'Sky Prism',
      'Glacier Ice',
      'Diamond Dew',
      'Arctic Mist',
      'Aqua Quartz',
      'Frost Opal',
      'Cloud Pearl',
      'Celestial Glass',
      'Pure Sapphire',
      'Crystal Lagoon',
      'Silver Aurora',
      'Luminous Frost',
    ],
    hueStart: 196,
    hueStep: 9,
    accentOffset: 42,
    isDark: false,
    pageSat: 68,
    pageLight: 92,
  },
  {
    family: 'Ocean',
    baseNames: [
      'Pacific Wave',
      'Deep Lagoon',
      'Coral Reef',
      'Cobalt Tide',
      'Aegean Blue',
      'Turquoise Bay',
      'Marina Glow',
      'Azure Horizon',
      'Seafoam Breeze',
      'Atlantis Mist',
      'Bora Lagoon',
      'Indigo Current',
    ],
    hueStart: 178,
    hueStep: 7,
    accentOffset: 28,
    isDark: false,
    pageSat: 64,
    pageLight: 90,
  },
  {
    family: 'Gold',
    baseNames: [
      'Royal Champagne',
      'Solar Amber',
      'Honey Quartz',
      'Saffron Silk',
      'Gilded Sun',
      'Imperial Topaz',
      'Marigold Gleam',
      'Bronze Velvet',
      'Golden Hour',
      'Sunlit Citrine',
      'Palace Gold',
      'Aurelia Glow',
    ],
    hueStart: 34,
    hueStep: 4,
    accentOffset: 168,
    isDark: false,
    pageSat: 68,
    pageLight: 92,
  },
  {
    family: 'Sunset',
    baseNames: [
      'Coral Horizon',
      'Tangerine Flame',
      'Peach Mirage',
      'Crimson Dusk',
      'Mango Sherbet',
      'Apricot Dawn',
      'Flamingo Glow',
      'Sunkissed Ruby',
      'Terracotta Sky',
      'Malibu Sunset',
      'Cinnamon Rose',
      'Amber Twilight',
    ],
    hueStart: 4,
    hueStep: 5,
    accentOffset: 38,
    isDark: false,
    pageSat: 70,
    pageLight: 92,
  },
  {
    family: 'Emerald',
    baseNames: [
      'Mint Crystal',
      'Jade Garden',
      'Spring Matcha',
      'Emerald Mist',
      'Bamboo Dew',
      'Teal Oasis',
      'Pistachio Glow',
      'Rainforest Air',
      'Celadon Silk',
      'Verdant Pearl',
      'Sage Lagoon',
      'Malachite Shine',
    ],
    hueStart: 132,
    hueStep: 6,
    accentOffset: 44,
    isDark: false,
    pageSat: 58,
    pageLight: 92,
  },
  {
    family: 'Midnight',
    baseNames: [
      'Obsidian Sapphire',
      'Deep Nebula',
      'Midnight Indigo',
      'Cosmic Velvet',
      'Eclipse Slate',
      'Starlight Abyss',
      'Nocturne Blue',
      'Carbon Prism',
      'Dark Aurora',
      'Shadow Cobalt',
      'Galaxy Onyx',
      'Moonlit Trench',
    ],
    hueStart: 218,
    hueStep: 11,
    accentOffset: 155,
    isDark: true,
    pageSat: 44,
    pageLight: 10,
  },
  {
    family: 'Violet',
    baseNames: [
      'Amethyst Dream',
      'Lavender Mist',
      'Orchid Silk',
      'Lilac Prism',
      'Royal Plum',
      'Iris Crystal',
      'Wisteria Glow',
      'Violet Haze',
      'Twilight Berry',
      'Periwinkle Ice',
      'Mystic Mauve',
      'Ultraviolet Pearl',
    ],
    hueStart: 256,
    hueStep: 6,
    accentOffset: 48,
    isDark: false,
    pageSat: 62,
    pageLight: 92,
  },
  {
    family: 'Rose',
    baseNames: [
      'Rose Quartz',
      'Sakura Petal',
      'Blush Velvet',
      'Peony Crystal',
      'Magenta Pearl',
      'Berry Sorbet',
      'Hibiscus Mist',
      'Lotus Dawn',
      'Flamingo Silk',
      'Raspberry Glow',
      'Pink Champagne',
      'Velvet Camellia',
    ],
    hueStart: 320,
    hueStep: 4,
    accentOffset: 36,
    isDark: false,
    pageSat: 68,
    pageLight: 93,
  },
  {
    family: 'Neon',
    baseNames: [
      'Cyber Cyan',
      'Electric Magenta',
      'Hyper Lime',
      'Laser Violet',
      'Plasma Pulse',
      'Synthwave Dusk',
      'Neon Tokyo',
      'Voltage Mint',
      'Prism Arcade',
      'Turbo Cobalt',
      'Ultralight Acid',
      'Photon Storm',
    ],
    hueStart: 185,
    hueStep: 15,
    accentOffset: 125,
    isDark: true,
    pageSat: 52,
    pageLight: 9,
  },
  {
    family: 'Silk',
    baseNames: [
      'Ivory Pearl',
      'Porcelain Dew',
      'Cashmere Mist',
      'Alabaster Sky',
      'Warm Linen',
      'Silver Satin',
      'Opal Champagne',
      'Moonstone Glow',
      'Dove Feather',
      'Cloud Quartz',
      'Silk Glacier',
      'Platinum Veil',
    ],
    hueStart: 202,
    hueStep: 14,
    accentOffset: 35,
    isDark: false,
    pageSat: 28,
    pageLight: 94,
  },
];

function wrapHue(h: number): number {
  return ((Math.round(h) % 360) + 360) % 360;
}

function buildGlobalThemes(): GlobalAppTheme[] {
  const list: GlobalAppTheme[] = [];
  let idx = 0;

  for (const spec of THEME_FAMILY_SEEDS) {
    for (let i = 0; i < spec.baseNames.length; i++) {
      const h1 = wrapHue(spec.hueStart + i * spec.hueStep);
      const h2 = wrapHue(h1 + spec.accentOffset);
      const h3 = wrapHue(h1 - 24);
      const isDark =
        typeof spec.darkHalfIndex === 'number'
          ? i >= spec.darkHalfIndex
          : Boolean(spec.isDark);
      const name = spec.baseNames[i];
      const slug = `${spec.family.toLowerCase()}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

      const pageBgColor = isDark
        ? `hsl(${h1} ${Math.min(48, spec.pageSat)}% 9%)`
        : `hsl(${h1} ${spec.pageSat}% ${spec.pageLight}%)`;

      const pageBg = isDark
        ? [
            `radial-gradient(circle at 12% 10%, hsla(${h1}, 92%, 58%, 0.28) 0%, transparent 44%)`,
            `radial-gradient(circle at 88% 12%, hsla(${h2}, 94%, 60%, 0.22) 0%, transparent 42%)`,
            `radial-gradient(circle at 78% 86%, hsla(${h3}, 88%, 54%, 0.20) 0%, transparent 46%)`,
            `linear-gradient(145deg, hsl(${h1} 38% 8%) 0%, hsl(${wrapHue(h1 + 14)} 36% 12%) 52%, hsl(${h2} 34% 9%) 100%)`,
          ].join(', ')
        : [
            `radial-gradient(circle at 8% 8%, hsla(${h1}, 84%, 68%, 0.26) 0%, transparent 44%)`,
            `radial-gradient(circle at 92% 10%, hsla(${h2}, 82%, 72%, 0.22) 0%, transparent 40%)`,
            `radial-gradient(circle at 84% 82%, hsla(${h3}, 80%, 68%, 0.22) 0%, transparent 46%)`,
            `radial-gradient(circle at 48% 46%, rgba(255, 255, 255, 0.68) 0%, transparent 58%)`,
            `linear-gradient(135deg, hsl(${h1} ${spec.pageSat}% ${spec.pageLight}%) 0%, hsl(${wrapHue(h1 + 10)} ${Math.max(18, spec.pageSat - 14)}% ${Math.min(98, spec.pageLight + 4)}%) 52%, hsl(${h2} ${Math.max(22, spec.pageSat - 6)}% ${spec.pageLight}%) 100%)`,
          ].join(', ');

      // Translucent optical glass deck background (never heavy opaque block!)
      const deckBg = [
        `radial-gradient(circle at 22% 16%, hsla(${h1}, 92%, 58%, 0.30), transparent 48%)`,
        `radial-gradient(circle at 82% 84%, hsla(${h2}, 92%, 56%, 0.26), transparent 50%)`,
        `linear-gradient(148deg, hsl(${h1} 44% 12% / 0.56) 0%, hsl(${wrapHue(h1 + 18)} 40% 16% / 0.48) 52%, hsl(${h2} 42% 12% / 0.56) 100%)`,
      ].join(', ');

      // True Transparent Glass Surface Tokens for Pills, Orbs, Cards & Bars
      const glassBg = isDark
        ? `linear-gradient(160deg, hsla(${h1}, 60%, 88%, 0.11) 0%, hsla(${h2}, 48%, 70%, 0.04) 100%)`
        : `linear-gradient(160deg, rgba(255, 255, 255, 0.22) 0%, hsla(${h1}, 75%, 96%, 0.08) 100%)`;

      const glassBorder = isDark
        ? `hsla(${h1}, 78%, 82%, 0.26)`
        : `rgba(255, 255, 255, 0.64)`;

      const glassActiveBg = isDark
        ? `linear-gradient(160deg, hsla(${h1}, 90%, 66%, 0.22) 0%, hsla(${h2}, 86%, 62%, 0.10) 100%)`
        : `linear-gradient(160deg, rgba(255, 255, 255, 0.34) 0%, hsla(${h1}, 90%, 68%, 0.14) 100%)`;

      const glassActiveBorder = isDark
        ? `hsla(${h1}, 94%, 72%, 0.80)`
        : `hsla(${h1}, 84%, 44%, 0.72)`;

      const glassActiveGlow = isDark
        ? `0 6px 18px -6px hsla(${h1}, 92%, 62%, 0.46)`
        : `0 6px 16px -6px hsla(${h1}, 84%, 46%, 0.28)`;

      const swatchFrom = isDark ? `hsl(${h1} 82% 52%)` : `hsl(${h1} 80% 62%)`;
      const swatchTo = isDark ? `hsl(${h2} 84% 50%)` : `hsl(${h2} 82% 64%)`;

      list.push({
        id: slug,
        index: idx,
        name,
        family: spec.family,
        isDark,
        pageBgColor,
        pageBg,
        deckBg,
        glassBg,
        glassBorder,
        glassActiveBg,
        glassActiveBorder,
        glassActiveGlow,
        swatchFrom,
        swatchTo,
        nebulaA: `hsla(${h1}, 92%, 62%, 0.38)`,
        nebulaB: `hsla(${h2}, 90%, 60%, 0.32)`,
        starTint: `hsl(${h1} 96% 88%)`,
        starPrimary: `hsl(${h1} 96% 74%)`,
        starSecondary: `hsl(${h2} 95% 76%)`,
        barTop: `hsl(${h1} 95% 68%)`,
        barMid: `hsl(${wrapHue((h1 + h2) / 2)} 92% 72%)`,
        barBottom: `hsl(${h2} 95% 66%)`,
        wingGradient: `linear-gradient(180deg, hsla(${h1}, 95%, 72%, 0.68) 0%, hsla(${h2}, 92%, 66%, 0.50) 100%)`,
        wingGlow: `0 0 28px hsla(${h1}, 92%, 62%, 0.50)`,
        ringGlow: `0 0 38px hsla(${h1}, 95%, 64%, 0.52), 0 0 64px hsla(${h2}, 92%, 58%, 0.28)`,
      });
      idx++;
    }
  }

  return list;
}

export const GLOBAL_APP_THEMES: GlobalAppTheme[] = buildGlobalThemes();

export function getGlobalThemeById(id: string | null | undefined): GlobalAppTheme {
  if (!id) return GLOBAL_APP_THEMES[0];
  return GLOBAL_APP_THEMES.find((t) => t.id === id) || GLOBAL_APP_THEMES[0];
}

export function getGlobalThemeByIndex(index: number): GlobalAppTheme {
  const safe =
    ((index % GLOBAL_APP_THEMES.length) + GLOBAL_APP_THEMES.length) %
    GLOBAL_APP_THEMES.length;
  return GLOBAL_APP_THEMES[safe];
}

export function filterGlobalThemes(family: ThemeFamily, query = ''): GlobalAppTheme[] {
  const needle = query.trim().toLowerCase();
  return GLOBAL_APP_THEMES.filter((theme) => {
    if (family !== 'All' && theme.family !== family) return false;
    if (!needle) return true;
    return (
      theme.name.toLowerCase().includes(needle) ||
      theme.family.toLowerCase().includes(needle) ||
      'transparent glass'.includes(needle) ||
      (theme.isDark ? 'dark night transparent' : 'light bright transparent').includes(needle)
    );
  });
}
