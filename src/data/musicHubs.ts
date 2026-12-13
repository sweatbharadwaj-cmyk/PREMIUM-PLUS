export type MusicPlatformId =
  | 'ytmusic'
  | 'kukufm'
  | 'spotify'
  | 'jiosaavn'
  | 'gaana'
  | 'wynk'
  | 'applemusic';

export interface MusicPlatformHub {
  id: MusicPlatformId;
  name: string;
  shortLabel: string;
  tagline: string;
  accentFrom: string;
  accentTo: string;
  moods: string[];
}

export const MUSIC_PLATFORM_HUBS: MusicPlatformHub[] = [
  {
    id: 'ytmusic',
    name: 'YT Music',
    shortLabel: 'YTM',
    tagline: 'Motivation · Trending Charts · Official Audio & Video',
    accentFrom: '#FF0033',
    accentTo: '#FF5E3A',
    moods: [
      'Motivation',
      'All',
      'Trending',
      'Podcasts',
      'Bollywood',
      'Romance',
      'Party',
      'Lo-Fi',
      'Workout',
      'Indie',
      'Remix',
      'Punjabi',
      'Bhojpuri',
      'Haryanvi',
      'Bhakti',
      'English',
    ],
  },
  {
    id: 'kukufm',
    name: 'Kuku FM',
    shortLabel: 'Kuku',
    tagline: 'Free Hindi Audiobooks, Stories & Podcasts',
    accentFrom: '#F97316',
    accentTo: '#EA580C',
    moods: ['Motivation', 'All', 'Trending', 'Podcasts', 'Stories', 'Self-Help', 'Biography', 'Horror', 'Spirituality'],
  },
  {
    id: 'spotify',
    name: 'Spotify',
    shortLabel: 'SPT',
    tagline: 'Viral 50 India · Today’s Hits · Podcasts',
    accentFrom: '#1DB954',
    accentTo: '#16A34A',
    moods: ['Motivation', 'All', 'Trending', 'Podcasts', 'Viral 50', 'Bollywood', 'Romance', 'Party', 'Lo-Fi', 'Workout', 'Remix', 'Indie', 'Bhojpuri', 'Haryanvi'],
  },
  {
    id: 'jiosaavn',
    name: 'JioSaavn',
    shortLabel: 'Jio',
    tagline: 'Bollywood Superhits · Regional · Jukeboxes',
    accentFrom: '#2BC5B4',
    accentTo: '#0D9488',
    moods: ['Motivation', 'All', 'Trending', 'Bollywood', 'Romance', 'Party', 'Lo-Fi', 'Remix', '90s Gold', 'Punjabi', 'Bhojpuri', 'Haryanvi', 'Bhakti'],
  },
  {
    id: 'gaana',
    name: 'Gaana',
    shortLabel: 'Gna',
    tagline: 'Gaana Originals · Retro · Ghazal & Sufi',
    accentFrom: '#E72C30',
    accentTo: '#B91C1C',
    moods: ['Motivation', 'All', 'Trending', 'Podcasts', 'Bollywood', 'Romance', 'Party', 'Ghazal', 'Sufi', 'Remix', 'Bhojpuri', 'Haryanvi', 'Bhakti'],
  },
  {
    id: 'wynk',
    name: 'Wynk',
    shortLabel: 'Wynk',
    tagline: 'Wynk Top 20 · Hellotunes · Workout Beats',
    accentFrom: '#EC4899',
    accentTo: '#8B5CF6',
    moods: ['Motivation', 'All', 'Trending', 'Bollywood', 'Romance', 'Party', 'Lo-Fi', 'Workout', 'Remix', 'Punjabi', 'Bhojpuri', 'Haryanvi'],
  },
  {
    id: 'applemusic',
    name: 'Apple Music',
    shortLabel: 'AM',
    tagline: 'Top 100 Spatial Audio · Global Essentials',
    accentFrom: '#FB7185',
    accentTo: '#E11D48',
    moods: ['Motivation', 'All', 'Trending', 'Podcasts', 'Bollywood', 'Romance', 'Party', 'Lo-Fi', 'Workout', 'Indie', 'Spatial 3D', 'English'],
  },
];

export type RadioCategoryId =
  | 'All'
  | 'Hindi Music'
  | 'All India Radio'
  | 'Music TV'
  | 'YouTube Live'
  | 'Music FM'
  | 'Remix'
  | 'Bhakti'
  | 'Ghazal'
  | 'Pakistani Music'
  | 'News & Sports'
  | 'Bhojpuri'
  | 'Haryanvi'
  | 'Regional'
  | 'English';

export interface RadioCategoryMeta {
  id: RadioCategoryId;
  label: string;
  shortLabel: string;
}

export const RADIO_CATEGORIES: RadioCategoryMeta[] = [
  { id: 'Hindi Music', label: 'Hindi Music', shortLabel: 'Hindi' },
  { id: 'All India Radio', label: 'All India Radio', shortLabel: 'AIR' },
  { id: 'Music TV', label: 'Music TV Audio', shortLabel: 'Music TV' },
  { id: 'YouTube Live', label: 'YouTube Live Radio', shortLabel: 'YT Live' },
  { id: 'Music FM', label: 'Music FM', shortLabel: 'FM' },
  { id: 'Remix', label: 'Remix', shortLabel: 'Remix' },
  { id: 'Bhakti', label: 'Hindi Bhakti', shortLabel: 'Bhakti' },
  { id: 'Ghazal', label: 'India & Pak Ghazal', shortLabel: 'Ghazal' },
  { id: 'Pakistani Music', label: 'Pakistani Music', shortLabel: 'Pakistan' },
  { id: 'News & Sports', label: 'News & Sports', shortLabel: 'News' },
  { id: 'Bhojpuri', label: 'Bhojpuri', shortLabel: 'Bhojpuri' },
  { id: 'Haryanvi', label: 'Haryanvi', shortLabel: 'Haryanvi' },
  { id: 'Regional', label: 'Regional', shortLabel: 'Regional' },
  { id: 'English', label: 'English', shortLabel: 'English' },
  { id: 'All', label: 'All Channels', shortLabel: 'All' },
];

export interface RadioStation {
  id: string;
  name: string;
  frequency: string;
  category: RadioCategoryId;
  language: string;
  tagline: string;
  streamUrl: string;
  backupStreamUrl?: string;
  favicon?: string;
  bitrate?: number;
  country?: string;
  accentFrom: string;
  accentTo: string;
  sourceType?: 'radio' | 'air' | 'github-tv-audio' | 'youtube-live';
  youtubeVideoId?: string;
  viewsLabel?: string;
}
