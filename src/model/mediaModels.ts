export interface VideoItem {
  id: string;
  title: string;
  channel: string;
  channelId?: string | null;
  channelAvatar?: string | null;
  views: string;
  publishedAt: string;
  duration: string;
  category: string;
  thumbnail: string;
  kind: "video" | "music";
  isLive: boolean;
}

export interface StreamQualityOption {
  label: string;
  height: number;
  videoUrl: string;
  audioUrl?: string | null;
  isHls: boolean;
}

export interface StreamManifest {
  videoId: string;
  title: string;
  author: string;
  streamUrl?: string | null;
  audioOnlyUrl?: string | null;
  hlsManifestUrl?: string | null;
  qualities: StreamQualityOption[];
  userAgent: string;
  durationSec: number;
  isLive: boolean;
  sourceTag: string;
}

export interface SponsorSegment {
  startSec: number;
  endSec: number;
  category: string;
}

export interface VideoChapter {
  title: string;
  startSec: number;
  timeLabel: string;
}

export interface SyncedLyricLine {
  timeMs: number;
  text: string;
}

export interface RadioStation {
  id: string;
  name: string;
  frequency: string;
  category: string;
  language: string;
  tagline: string;
  streamUrl: string;
  favicon?: string | null;
  bitrate: number;
  country: string;
  accentFromHex: number;
  accentToHex: number;
}

export interface MusicPlatformHub {
  id: string;
  name: string;
  shortLabel: string;
  tagline: string;
  accentFrom: string;
  accentTo: string;
  moods: string[];
}

export interface WatchProgressEntry {
  currentSec: number;
  durationSec: number;
  updatedAt: number;
}

export interface MediaPrefs {
  playbackSpeed: number;
  brightness: number;
  volume: number;
  aspectMode: "fit" | "fill" | "stretch";
  preferredQuality: string;
  autoplayNext: boolean;
  backgroundAudio: boolean;
  sponsorBlock: boolean;
}

export const DEFAULT_MEDIA_PREFS: MediaPrefs = {
  playbackSpeed: 1.0,
  brightness: 1.0,
  volume: 0.85,
  aspectMode: "fit",
  preferredQuality: "Auto",
  autoplayNext: true,
  backgroundAudio: true,
  sponsorBlock: true,
};

export interface PrivateDnsPreset {
  id: string;
  provider: string;
  hostname: string;
  blocks: string;
  bestFor: string;
}

export const MEDIA_CATALOG = {
  VIDEO_CATEGORIES: [
    "For You",
    "Motivation",
    "AI",
    "Tech & Mobile",
    "Coding",
    "News & Current Affairs",
    "Education",
    "Music",
    "4K Cinema",
    "Live",
    "Movies & Trailers",
    "Cricket & Sports",
    "Podcasts",
    "Gaming",
    "Science & Space",
    "Finance & Business",
    "Health & Fitness",
  ],
  LIVE_SUBTOPICS: [
    "All Live",
    "News India",
    "24/7 Music",
    "Sports & Cricket",
    "4K Space & Earth",
    "Gaming Live",
  ],
  QUICK_INTEREST_TOPICS: [
    "Motivation · Osho & Premanand Ji",
    "AI & Future Tech",
    "Tech & Smartphones",
    "Coding & Dev",
    "UPSC PCS SSC & Exams",
    "Current Affairs & News",
    "Bollywood & Music",
    "Cricket & Sports",
    "4K Cinema & Travel",
    "Movies & Trailers",
    "Podcasts & Finance",
    "Gaming 4K",
    "Science & Space",
  ],
  MUSIC_PLATFORM_HUBS: [
    {
      id: "ytmusic",
      name: "Crystal Music",
      shortLabel: "Music",
      tagline: "Trending Charts · Official Audio & Live Sessions",
      accentFrom: "#E11D48",
      accentTo: "#9333EA",
      moods: [
        "Trending",
        "Bollywood",
        "Romance",
        "Lo-Fi",
        "Workout",
        "Party",
        "Indie",
        "Punjabi",
        "Bhakti",
        "Ghazal",
        "English",
      ],
    },
    {
      id: "podcasts",
      name: "Podcasts",
      shortLabel: "Pod",
      tagline: "Full Episodes, Interviews & Hindi Audiobooks",
      accentFrom: "#D97706",
      accentTo: "#EA580C",
      moods: ["Trending", "Motivation", "Self-Help", "Business", "Stories", "Tech", "Spirituality"],
    },
    {
      id: "devotional",
      name: "Devotional",
      shortLabel: "Calm",
      tagline: "Bhakti, Satsang, Meditation & Peaceful Audio",
      accentFrom: "#059669",
      accentTo: "#0D9488",
      moods: ["Bhakti", "Meditation", "Satsang", "Mantra", "Sufi", "Instrumental"],
    },
    {
      id: "lofi",
      name: "Focus & Lo-Fi",
      shortLabel: "Lo-Fi",
      tagline: "Deep Study Beats, Ambient & Rain Mixes",
      accentFrom: "#7C3AED",
      accentTo: "#EC4899",
      moods: ["Study", "Coding", "Sleep", "Bollywood Lo-Fi", "Piano", "Rain"],
    },
  ] as MusicPlatformHub[],
  RADIO_CATEGORIES: [
    "Hindi Music",
    "All India Radio",
    "Music FM",
    "Remix",
    "Bhakti",
    "Ghazal",
    "Pakistani Music",
    "News & Sports",
    "Bhojpuri",
    "Haryanvi",
    "Regional",
    "English",
    "All",
  ],
  PRIVATE_DNS_PRESETS: [
    {
      id: "adguard-default",
      provider: "AdGuard DNS (Recommended)",
      hostname: "dns.adguard-dns.com",
      blocks: "Ads, trackers, popups, in-app banners",
      bestFor: "Everyday system-wide Android ad blocking with zero battery drain.",
    },
    {
      id: "mullvad-base",
      provider: "Mullvad Base Filter",
      hostname: "base.dns.mullvad.net",
      blocks: "Ads, trackers, malware domains",
      bestFor: "Privacy-first users wanting zero telemetry and clean DNS.",
    },
    {
      id: "controld-p2",
      provider: "Control D (Ads & Trackers)",
      hostname: "p2.freedns.controld.com",
      blocks: "Ads, tracking beacons, mobile telemetry",
      bestFor: "Balanced mobile filtering with low false positives.",
    },
    {
      id: "adguard-family",
      provider: "AdGuard Family Shield",
      hostname: "family.adguard-dns.com",
      blocks: "Ads, trackers, adult domains, safe search",
      bestFor: "Family devices needing ad blocking plus content filtering.",
    },
  ] as PrivateDnsPreset[],
  shortCategoryLabel(cat: string): string {
    switch (cat) {
      case "Tech & Mobile":
        return "Tech";
      case "News & Current Affairs":
        return "News";
      case "Movies & Trailers":
        return "Movies";
      case "Cricket & Sports":
        return "Sports";
      case "Science & Space":
        return "Space";
      case "Finance & Business":
        return "Finance";
      case "Health & Fitness":
        return "Fitness";
      default:
        return cat;
    }
  },
};

const CHANNEL_ACCENT_HEXES = ["#D97706", "#0284C7", "#0F766E", "#4F46E5", "#059669", "#E11D48"];

export function makeChannelInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "BP";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function makeChannelAccentColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return CHANNEL_ACCENT_HEXES[Math.abs(hash) % CHANNEL_ACCENT_HEXES.length];
}

export function argbNumberToHex(argb: number): string {
  const rgb = (argb >>> 0) & 0xffffff;
  return `#${rgb.toString(16).padStart(6, "0")}`;
}

export function fallbackVideoThumb(id: string): string {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

export function normalizeMediaThumb(url: string | undefined | null, id: string): string {
  const raw = (url || "").trim();
  if (raw.startsWith("https://")) return raw;
  if (raw.startsWith("//")) return `https:${raw}`;
  if (raw.startsWith("http://")) return raw.replace(/^http:\/\//, "https://");
  return fallbackVideoThumb(id);
}

const YT_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const YT_URL_PATTERN = /(?:youtube\.com\/watch\?.*v=|youtu\.be\/|youtube\.com\/(?:embed|live|shorts)\/)([a-zA-Z0-9_-]{11})/;

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (YT_ID_REGEX.test(trimmed)) return trimmed;
  const match = trimmed.match(YT_URL_PATTERN);
  return match ? match[1] : null;
}

export function formatTimecode(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function selectBestQualityOption(
  qualities: StreamQualityOption[],
  preferred: string
): StreamQualityOption | null {
  if (qualities.length === 0) return null;
  if (preferred.toLowerCase() === "auto") {
    return (
      qualities.find((q) => !q.isHls && !q.audioUrl && q.height >= 360 && q.height <= 720) ||
      qualities.find((q) => !q.isHls && !q.audioUrl && q.height <= 720) ||
      qualities.find((q) => q.isHls) ||
      qualities.find((q) => q.height <= 720) ||
      qualities[qualities.length - 1]
    );
  }
  let targetHeight = 720;
  if (preferred.includes("1080")) targetHeight = 1080;
  else if (preferred.includes("720")) targetHeight = 720;
  else if (preferred.includes("480")) targetHeight = 480;
  else if (preferred.includes("360")) targetHeight = 360;

  const matching = qualities
    .filter((q) => q.height <= targetHeight)
    .sort((a, b) => {
      if (b.height !== a.height) return b.height - a.height;
      const aSimple = !a.isHls && !a.audioUrl ? 1 : 0;
      const bSimple = !b.isHls && !b.audioUrl ? 1 : 0;
      return bSimple - aSimple;
    });
  return matching[0] || qualities[qualities.length - 1] || null;
}
