export type NavSection =
  | 'youtube'
  | 'music'
  | 'radio'
  | 'native-android'
  | 'private-dns';

export type UpstreamDnsId = 'adguard' | 'cloudflare' | 'quad9' | 'mullvad';

export type AndroidTargetType = 'library' | 'application';

export type NativeThemeMode = 'dark' | 'light' | 'system';

export interface FilterListOption {
  id: string;
  name: string;
  category: 'Ads' | 'Trackers' | 'Mobile Apps' | 'Annoyances' | 'Malware';
  description: string;
  domainCount: number;
  estimatedRamKb: number;
  sampleDomains: string[];
}

export interface UpstreamDnsOption {
  id: UpstreamDnsId;
  name: string;
  primaryIp: string;
  secondaryIp: string;
  dohEndpoint: string;
  dotHostname: string;
  latencyNote: string;
  summary: string;
}

export interface ProjectConfig {
  appName: string;
  packageName: string;
  moduleName: string;
  targetType: AndroidTargetType;
  themeMode: NativeThemeMode;
  enableNewPipeExtractor: boolean;
  enableSponsorBlock: boolean;
  enableReturnYouTubeDislike: boolean;
  enableDeArrow: boolean;
  enableSyncedLyrics: boolean;
  enableOledBlack: boolean;
  enableSleepTimer: boolean;
  enableBackgroundAudio: boolean;
  enablePiP: boolean;
  enableGestureControls: boolean;
  enableRadioModule: boolean;
  defaultPlaybackSpeed: number;
  preferredQuality: '2160p' | '1440p' | '1080p' | '720p';
  minSdk: number;
  targetSdk: number;
}

export interface GeneratedFile {
  path: string;
  language: 'kotlin' | 'xml' | 'gradle' | 'markdown' | 'text' | 'properties';
  category: 'Gradle' | 'Manifest & Res' | 'Native API' | 'ExoPlayer' | 'Compose UI' | 'Docs';
  summary: string;
  content: string;
}
