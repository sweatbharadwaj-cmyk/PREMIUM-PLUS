import dns from "node:dns";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Readable } from "node:stream";

dns.setDefaultResultOrder("ipv4first");

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36";
const MOBILE_CHROME_UA =
  "Mozilla/5.0 (Linux; Android 15; Pixel 9 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36";

const WEB_CLIENT_CONTEXT = {
  client: {
    clientName: "WEB",
    clientVersion: "2.20261201.01.00",
    hl: "en",
    gl: "IN",
  },
};

const MUSIC_CLIENT_CONTEXT = {
  client: {
    clientName: "WEB_REMIX",
    clientVersion: "1.20261201.01.00",
    hl: "en",
    gl: "IN",
  },
};

const CHANNEL_ACCENTS = [
  0xffd97706,
  0xff0284c7,
  0xff0f766e,
  0xff4f46e5,
  0xff059669,
  0xffe11d48,
];

const STATION_ACCENTS: [number, number][] = [
  [0xffe11d48, 0xfff97316],
  [0xff7c3aed, 0xffec4899],
  [0xff059669, 0xff0d9488],
  [0xffd97706, 0xffea580c],
  [0xffdb2777, 0xff9333ea],
  [0xff0d9488, 0xff10b981],
];

const PIPED_FALLBACK_BASES = [
  "https://api.piped.private.coffee",
  "https://pipedapi.kavin.rocks",
  "https://pipedapi.darkness.services",
  "https://pipedapi.ducks.party",
  "https://watchapi.whatever.social",
];

const INVIDIOUS_FALLBACK_BASES = [
  "https://invidious.tiekoetter.com",
  "https://yt.chocolatemoo53.com",
  "https://inv.nadeko.net",
  "https://yewtu.be",
  "https://invidious.nerdvpn.de",
  "https://invidious.perennialte.ch",
  "https://iv.melmac.space",
];

let cachedVisitorData: string | null = null;
let dynamicInvidiousBases: string[] = [];
let dynamicPipedBases: string[] = [];
let lastInstanceDiscoveryMs = 0;

function makeChannelAccentHex(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return CHANNEL_ACCENTS[Math.abs(hash) % CHANNEL_ACCENTS.length];
}

function formatTimecode(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function extractText(node: any): string {
  if (!node || typeof node !== "object") return "";
  if (typeof node.simpleText === "string") return node.simpleText;
  if (typeof node.content === "string") return node.content;
  if (Array.isArray(node.runs)) {
    return node.runs.map((r: any) => (typeof r?.text === "string" ? r.text : "")).join("");
  }
  return "";
}

function normalizeOptionalUrl(raw: string | undefined | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  if (trimmed.startsWith("http://")) return trimmed.replace(/^http:\/\//, "https://");
  if (trimmed.startsWith("https://")) return trimmed;
  return null;
}

function normalizeThumbUrl(raw: string | undefined | null, videoId: string): string {
  return normalizeOptionalUrl(raw) || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

function cacheVisitorDataFromRoot(root: any) {
  const vd = root?.responseContext?.visitorData;
  if (typeof vd === "string" && vd.trim()) {
    cachedVisitorData = vd.trim();
  }
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<Response> {
  const { timeoutMs = 8000, ...rest } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...rest, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function ensureVisitorData(): Promise<string | null> {
  if (cachedVisitorData) return cachedVisitorData;
  try {
    const resp = await fetchWithTimeout("https://www.youtube.com/youtubei/v1/visitor_id?prettyPrint=false", {
      method: "POST",
      timeoutMs: 3500,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "User-Agent": BROWSER_UA,
        Origin: "https://www.youtube.com",
        Referer: "https://www.youtube.com/",
      },
      body: JSON.stringify({ context: WEB_CLIENT_CONTEXT }),
    });
    if (resp.ok) {
      const data: any = await resp.json();
      cacheVisitorDataFromRoot(data);
    }
  } catch {
    // ignore
  }
  return cachedVisitorData;
}

function parseVideoRenderers(root: any, category: string, limit: number, forceLiveOnly: boolean) {
  const out: any[] = [];
  const seen = new Set<string>();

  function tryParseStandardVideo(vr: any) {
    const id = typeof vr?.videoId === "string" ? vr.videoId : "";
    const navUrl = vr?.navigationEndpoint?.commandMetadata?.webCommandMetadata?.url || "";
    if (id.length !== 11 || navUrl.startsWith("/shorts/") || seen.has(id)) return;
    seen.add(id);

    const lengthText = extractText(vr.lengthText);
    const isLive = !lengthText.trim();
    if (forceLiveOnly && !isLive) return;

    const title = extractText(vr.title).trim() || "Featured Video";
    const channel =
      extractText(vr.ownerText).trim() ||
      extractText(vr.longBylineText).trim() ||
      extractText(vr.shortBylineText).trim() ||
      "Creator";
    const views =
      extractText(vr.shortViewCountText).trim() ||
      extractText(vr.viewCountText).trim() ||
      (isLive ? "Live Now" : "HD");
    const publishedAt = extractText(vr.publishedTimeText).trim() || (isLive ? "LIVE" : "Recent");
    const thumbs = vr?.thumbnail?.thumbnails;
    const bestThumb = normalizeThumbUrl(Array.isArray(thumbs) ? thumbs[thumbs.length - 1]?.url : null, id);
    const avatarThumbs = vr?.channelThumbnailSupportedRenderers?.channelThumbnailWithLinkRenderer?.thumbnail?.thumbnails;
    const channelAvatar = normalizeOptionalUrl(
      Array.isArray(avatarThumbs) ? avatarThumbs[avatarThumbs.length - 1]?.url : null
    );

    out.push({
      id,
      title,
      channel,
      channelAvatar,
      views,
      publishedAt,
      duration: isLive ? "LIVE" : lengthText,
      category,
      thumbnail: bestThumb,
      kind: "video",
      isLive,
    });
  }

  function tryParseLockupViewModel(lvm: any) {
    const id = typeof lvm?.contentId === "string" ? lvm.contentId : "";
    if (id.length !== 11 || seen.has(id)) return;
    const meta = lvm?.metadata?.lockupMetadataViewModel;
    if (!meta) return;
    const title = extractText(meta.title).trim();
    if (!title) return;
    seen.add(id);

    const rows = meta?.metadata?.contentMetadataViewModel?.metadataRows;
    const rowTexts: string[][] = Array.isArray(rows)
      ? rows
          .map((row: any) =>
            Array.isArray(row?.metadataParts)
              ? row.metadataParts.map((p: any) => extractText(p?.text).trim()).filter(Boolean)
              : []
          )
          .filter((r: string[]) => r.length > 0)
      : [];

    const channel = rowTexts[0]?.[0] || "Creator";
    const metaLine = rowTexts[1] || [];
    const views = metaLine[0] || "HD";
    const publishedAt = metaLine[1] || "Recent";

    const avatarSources = meta?.image?.decoratedAvatarViewModel?.avatar?.avatarViewModel?.image?.sources;
    const channelAvatar = normalizeOptionalUrl(
      Array.isArray(avatarSources) ? avatarSources[avatarSources.length - 1]?.url : null
    );
    const thumbSources = lvm?.contentImage?.thumbnailViewModel?.image?.sources;
    const thumbnail = normalizeThumbUrl(
      Array.isArray(thumbSources) ? thumbSources[thumbSources.length - 1]?.url : null,
      id
    );
    const overlays = lvm?.contentImage?.thumbnailViewModel?.overlays;
    let duration = "";
    if (Array.isArray(overlays)) {
      for (const ov of overlays) {
        const text = ov?.thumbnailOverlayBadgeViewModel?.thumbnailBadges?.[0]?.thumbnailBadgeViewModel?.text;
        if (typeof text === "string" && text.trim()) {
          duration = text.trim();
          break;
        }
      }
    }
    const isLive = duration.toLowerCase() === "live";
    if (forceLiveOnly && !isLive) return;

    out.push({
      id,
      title,
      channel,
      channelAvatar,
      views,
      publishedAt,
      duration: duration || "HD",
      category,
      thumbnail,
      kind: "video",
      isLive,
    });
  }

  function walk(el: any) {
    if (out.length >= limit || !el || typeof el !== "object") return;
    if (Array.isArray(el)) {
      for (const item of el) walk(item);
      return;
    }
    if (el.videoRenderer) {
      tryParseStandardVideo(el.videoRenderer);
      return;
    }
    if (el.gridVideoRenderer) {
      tryParseStandardVideo(el.gridVideoRenderer);
      return;
    }
    if (el.lockupViewModel) {
      tryParseLockupViewModel(el.lockupViewModel);
      return;
    }
    for (const val of Object.values(el)) {
      walk(val);
    }
  }

  walk(root);
  return out;
}

function parseYouTubeMusicData(root: any, category: string, limit: number) {
  const out: any[] = [];
  const seen = new Set<string>();

  function upgradeThumb(url: string | undefined | null, vid: string): string {
    if (!url) return `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
    return url
      .replace(/=w\d+-h\d+[^&]*/i, "=w544-h544-l90-rj")
      .replace(/=s\d+[^&]*/i, "=s544-c-k-c0x00ffffff-no-rj");
  }

  function walk(el: any) {
    if (out.length >= limit || !el || typeof el !== "object") return;
    if (Array.isArray(el)) {
      for (const item of el) walk(item);
      return;
    }
    const m = el.musicResponsiveListItemRenderer;
    if (m) {
      const vid = m?.playlistItemData?.videoId;
      if (typeof vid === "string" && vid && !seen.has(vid)) {
        seen.add(vid);
        const cols: string[] = Array.isArray(m.flexColumns)
          ? m.flexColumns
              .map((col: any) => extractText(col?.musicResponsiveListItemFlexColumnRenderer?.text).trim())
              .filter(Boolean)
          : [];
        const title = cols[0] || "Music Track";
        const subParts = cols
          .slice(1)
          .join(" • ")
          .split(/\s*[•·]\s*/)
          .map((s) => s.trim())
          .filter(Boolean);
        const duration = subParts.find((s) => /^\d{1,2}:\d{2}(:\d{2})?$/.test(s)) || "Audio";
        const artist =
          subParts.find(
            (s) => !/^\d{1,2}:\d{2}/.test(s) && s.toLowerCase() !== "song" && s.toLowerCase() !== "video"
          ) || "Artist";
        const thumbs = m?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails;
        const bestThumb = upgradeThumb(Array.isArray(thumbs) ? thumbs[thumbs.length - 1]?.url : null, vid);

        out.push({
          id: vid,
          title,
          channel: artist,
          views: "Crystal Audio",
          publishedAt: category,
          duration,
          category,
          thumbnail: bestThumb,
          kind: "music",
          isLive: false,
        });
      }
      return;
    }
    for (const val of Object.values(el)) walk(val);
  }

  walk(root);
  return out;
}

function isChallengeOrBotPage(body: string): boolean {
  if (!body.trim()) return true;
  const lower = body.toLowerCase();
  return (
    lower.includes("checking your browser") ||
    lower.includes("automated verification failed") ||
    lower.includes("anubis") ||
    lower.includes("cf-browser-verification") ||
    lower.includes("just a moment...") ||
    lower.includes("sign in to confirm you") ||
    lower.includes("video player configuration error")
  );
}

function resolveStreamUrl(baseUrl: string, raw: string | undefined | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const cleanBase = baseUrl.replace(/\/+$/, "");
  if (trimmed.startsWith("https://")) return trimmed;
  if (trimmed.startsWith("http://")) return trimmed.replace(/^http:\/\//, "https://");
  if (trimmed.startsWith("//")) return `https:${trimmed}`;
  if (trimmed.startsWith("/")) return `${cleanBase}${trimmed}`;
  return `${cleanBase}/${trimmed}`;
}

async function isStreamReachable(url: string, ua: string): Promise<boolean> {
  const isHls = url.toLowerCase().includes(".m3u8") || url.toLowerCase().includes("manifest/hls");
  try {
    const headers: Record<string, string> = { "User-Agent": ua };
    if (!isHls) headers["Range"] = "bytes=0-8191";
    const resp = await fetchWithTimeout(url, { headers, timeoutMs: 2000 });
    if (resp.status < 200 || resp.status >= 300) return false;
    const ctype = (resp.headers.get("content-type") || "").toLowerCase();
    if (ctype.includes("text/html")) return false;
    const buf = await resp.arrayBuffer();
    if (buf.byteLength <= 0) return false;
    if (isHls) {
      const snippet = new TextDecoder().decode(buf.slice(0, 256)).trimStart();
      return snippet.startsWith("#EXTM3U") || (!snippet.startsWith("<") && !isChallengeOrBotPage(snippet));
    }
    return true;
  } catch {
    return false;
  }
}

function parsePlayerResponseObject(root: any, videoId: string, ua: string, sourceTag: string) {
  const status = root?.playabilityStatus?.status;
  if (status && status !== "OK" && status !== "LIVE_STREAM_OFFLINE") return null;
  const details = root?.videoDetails;
  const streaming = root?.streamingData;
  if (!streaming) return null;

  const hlsUrl: string | null = streaming.hlsManifestUrl || null;
  const formats: any[] = Array.isArray(streaming.formats) ? streaming.formats : [];
  const adaptive: any[] = Array.isArray(streaming.adaptiveFormats) ? streaming.adaptiveFormats : [];

  const bestAudioUrl: string | null =
    adaptive
      .filter((f) => typeof f?.mimeType === "string" && f.mimeType.startsWith("audio/"))
      .sort((a, b) => {
        const aMp4 = String(a.mimeType).includes("mp4a") ? 1 : 0;
        const bMp4 = String(b.mimeType).includes("mp4a") ? 1 : 0;
        if (aMp4 !== bMp4) return bMp4 - aMp4;
        return (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0);
      })
      .map((f) => (typeof f?.url === "string" && f.url ? f.url : null))
      .find(Boolean) || null;

  const muxedOptions = formats
    .filter((f) => typeof f?.url === "string" && f.url)
    .map((f) => {
      const height = Number(f.height) || 360;
      const label = (typeof f.qualityLabel === "string" && f.qualityLabel) || `${height}p`;
      return { label, height, videoUrl: f.url as string, audioUrl: null as string | null, isHls: false };
    })
    .sort((a, b) => b.height - a.height);

  const adaptiveVideoOptions = bestAudioUrl
    ? adaptive
        .filter((f) => {
          const mime = String(f?.mimeType || "");
          return (mime.startsWith("video/mp4") || mime.startsWith("video/webm")) && typeof f?.url === "string" && f.url;
        })
        .map((f) => {
          const height = Number(f.height) || 0;
          if (!height || height > 2160) return null;
          const isMp4 = String(f.mimeType).startsWith("video/mp4");
          return {
            height,
            isMp4,
            opt: { label: `${height}p`, height, videoUrl: f.url as string, audioUrl: bestAudioUrl, isHls: false },
          };
        })
        .filter(Boolean)
        .sort((a: any, b: any) => b.height - a.height || Number(b.isMp4) - Number(a.isMp4))
        .filter((item: any, idx: number, arr: any[]) => arr.findIndex((x: any) => x.height === item.height) === idx)
        .map((item: any) => item.opt)
    : [];

  const qualities: any[] = [];
  if (hlsUrl) {
    qualities.push({ label: "Auto HD", height: 1080, videoUrl: hlsUrl, audioUrl: null, isHls: true });
  }
  const seenHeights = new Set<number>();
  for (const opt of muxedOptions) {
    if (!seenHeights.has(opt.height)) {
      seenHeights.add(opt.height);
      qualities.push(opt);
    }
  }
  for (const opt of adaptiveVideoOptions) {
    if (!seenHeights.has(opt.height)) {
      seenHeights.add(opt.height);
      qualities.push(opt);
    }
  }

  const bestMuxedUrl = muxedOptions[0]?.videoUrl || null;
  const bestAdaptiveUrl = adaptiveVideoOptions[0]?.videoUrl || null;
  const usableVideo = hlsUrl || bestMuxedUrl || bestAdaptiveUrl;
  const usableAudio = bestAudioUrl || bestMuxedUrl || hlsUrl;
  if (!usableVideo && !usableAudio) return null;

  return {
    videoId,
    title: details?.title || "Video",
    author: details?.author || "Creator",
    streamUrl: usableVideo,
    audioOnlyUrl: usableAudio,
    hlsManifestUrl: hlsUrl,
    qualities,
    userAgent: ua,
    durationSec: Number(details?.lengthSeconds) || 0,
    isLive: details?.isLive === true || details?.isLive === "true",
    sourceTag,
  };
}

const PLAYER_CLIENT_SPECS = [
  {
    name: "ANDROID_VR",
    clientIdHeader: "28",
    clientVersionHeader: "1.71.26",
    userAgent:
      "com.google.android.apps.youtube.vr.oculus/1.71.26 (Linux; U; Android 14; eureka-user Build/UP1A.231005.007) gzip",
    buildContext: (vd: string | null) => ({
      client: {
        clientName: "ANDROID_VR",
        clientVersion: "1.71.26",
        deviceMake: "Oculus",
        deviceModel: "Quest 3",
        osName: "Android",
        osVersion: "14",
        androidSdkVersion: 34,
        hl: "en",
        gl: "IN",
        ...(vd ? { visitorData: vd } : {}),
      },
    }),
  },
  {
    name: "IOS",
    clientIdHeader: "5",
    clientVersionHeader: "21.05.3",
    userAgent: "com.google.ios.youtube/21.05.3 (iPhone17,2; U; CPU iOS 19_2 like Mac OS X;)",
    buildContext: (vd: string | null) => ({
      client: {
        clientName: "IOS",
        clientVersion: "21.05.3",
        deviceMake: "Apple",
        deviceModel: "iPhone17,2",
        osName: "iOS",
        osVersion: "19.2.23C54",
        hl: "en",
        gl: "IN",
        ...(vd ? { visitorData: vd } : {}),
      },
    }),
  },
  {
    name: "MWEB",
    clientIdHeader: "2",
    clientVersionHeader: "2.20261201.01.00",
    userAgent: MOBILE_CHROME_UA,
    buildContext: (vd: string | null) => ({
      client: {
        clientName: "MWEB",
        clientVersion: "2.20261201.01.00",
        osName: "Android",
        osVersion: "15",
        hl: "en",
        gl: "IN",
        ...(vd ? { visitorData: vd } : {}),
      },
    }),
  },
  {
    name: "WEB_EMBEDDED_PLAYER",
    clientIdHeader: "56",
    clientVersionHeader: "1.20261201.01.00",
    userAgent: BROWSER_UA,
    buildContext: (vd: string | null) => ({
      client: {
        clientName: "WEB_EMBEDDED_PLAYER",
        clientVersion: "1.20261201.01.00",
        hl: "en",
        gl: "IN",
        ...(vd ? { visitorData: vd } : {}),
      },
      thirdParty: { embedUrl: "https://www.youtube.com/" },
    }),
  },
  {
    name: "TVHTML5_SIMPLY_EMBEDDED_PLAYER",
    clientIdHeader: "85",
    clientVersionHeader: "2.0",
    userAgent: BROWSER_UA,
    buildContext: (vd: string | null) => ({
      client: {
        clientName: "TVHTML5_SIMPLY_EMBEDDED_PLAYER",
        clientVersion: "2.0",
        hl: "en",
        gl: "IN",
        ...(vd ? { visitorData: vd } : {}),
      },
      thirdParty: { embedUrl: "https://www.youtube.com/" },
    }),
  },
  {
    name: "ANDROID",
    clientIdHeader: "3",
    clientVersionHeader: "21.05.38",
    userAgent: "com.google.android.youtube/21.05.38 (Linux; U; Android 15) gzip",
    buildContext: (vd: string | null) => ({
      client: {
        clientName: "ANDROID",
        clientVersion: "21.05.38",
        androidSdkVersion: 35,
        hl: "en",
        gl: "IN",
        ...(vd ? { visitorData: vd } : {}),
      },
    }),
  },
];

async function fetchFromPlayerClientSpec(spec: (typeof PLAYER_CLIENT_SPECS)[number], videoId: string, vd: string | null) {
  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json; charset=utf-8",
      "User-Agent": spec.userAgent,
      "Accept-Language": "en-IN,en;q=0.9",
      "X-YouTube-Client-Name": spec.clientIdHeader,
      "X-YouTube-Client-Version": spec.clientVersionHeader,
      Origin: "https://www.youtube.com",
      Referer: `https://www.youtube.com/watch?v=${videoId}`,
    };
    if (vd) headers["X-Goog-Visitor-Id"] = vd;
    const resp = await fetchWithTimeout("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
      method: "POST",
      timeoutMs: 1900,
      headers,
      body: JSON.stringify({
        context: spec.buildContext(vd),
        videoId,
        contentCheckOk: true,
        racyCheckOk: true,
      }),
    });
    if (!resp.ok) return null;
    const root = await resp.json();
    const parsed = parsePlayerResponseObject(root, videoId, spec.userAgent, `client:${spec.name}`);
    if (!parsed) return null;
    const probeOpt = parsed.qualities.find((q: any) => !q.isHls && !q.audioUrl) || parsed.qualities[0];
    const probeUrl = probeOpt?.videoUrl || parsed.streamUrl;
    if (!probeUrl) return null;
    const ok = await isStreamReachable(probeUrl, parsed.userAgent);
    if (!ok) return null;
    if (probeOpt?.audioUrl && !(await isStreamReachable(probeOpt.audioUrl, parsed.userAgent))) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function fetchFromPiped(baseUrl: string, videoId: string) {
  try {
    const resp = await fetchWithTimeout(`${baseUrl}/streams/${videoId}`, {
      timeoutMs: 2100,
      headers: { "User-Agent": BROWSER_UA, Accept: "application/json" },
    });
    if (!resp.ok) return null;
    const raw = await resp.text();
    if (isChallengeOrBotPage(raw) || !raw.trimStart().startsWith("{")) return null;
    const obj = JSON.parse(raw);
    const hlsUrl = resolveStreamUrl(baseUrl, obj.hls);
    const audioStreams: any[] = Array.isArray(obj.audioStreams) ? obj.audioStreams : [];
    const bestAudio =
      audioStreams
        .sort((a, b) => (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0))
        .map((a) => resolveStreamUrl(baseUrl, a.url))
        .find(Boolean) || null;
    const videoStreams: any[] = Array.isArray(obj.videoStreams) ? obj.videoStreams : [];
    const qualities: any[] = [];
    if (hlsUrl) qualities.push({ label: "Auto HD", height: 1080, videoUrl: hlsUrl, audioUrl: null, isHls: true });
    const seen = new Set<number>();
    videoStreams
      .map((v) => {
        const url = resolveStreamUrl(baseUrl, v.url);
        if (!url) return null;
        const videoOnly = v.videoOnly === true || v.videoOnly === "true";
        if (videoOnly && !bestAudio) return null;
        const m = String(v.quality || "").match(/(\d{3,4})/);
        const height = m ? Number(m[1]) : 360;
        return { label: `${height}p`, height, videoUrl: url, audioUrl: videoOnly ? bestAudio : null, isHls: false };
      })
      .filter(Boolean)
      .sort((a: any, b: any) => b.height - a.height)
      .forEach((opt: any) => {
        if (!seen.has(opt.height)) {
          seen.add(opt.height);
          qualities.push(opt);
        }
      });

    const probeOpt = qualities.find((q) => !q.isHls && !q.audioUrl) || qualities[0];
    const probeUrl = probeOpt?.videoUrl || bestAudio || hlsUrl;
    if (!probeUrl || !(await isStreamReachable(probeUrl, BROWSER_UA))) return null;
    return {
      videoId,
      title: obj.title || "Video",
      author: obj.uploader || "Creator",
      streamUrl: qualities[0]?.videoUrl || null,
      audioOnlyUrl: bestAudio || hlsUrl,
      hlsManifestUrl: hlsUrl,
      qualities,
      userAgent: BROWSER_UA,
      durationSec: Number(obj.duration) || 0,
      isLive: obj.livestream === true || obj.livestream === "true",
      sourceTag: `piped:${baseUrl}`,
    };
  } catch {
    return null;
  }
}

async function fetchFromInvidious(baseUrl: string, videoId: string) {
  try {
    const resp = await fetchWithTimeout(`${baseUrl}/api/v1/videos/${videoId}?local=true`, {
      timeoutMs: 2100,
      headers: { "User-Agent": BROWSER_UA, Accept: "application/json" },
    });
    if (!resp.ok) return null;
    const raw = await resp.text();
    if (isChallengeOrBotPage(raw) || !raw.trimStart().startsWith("{")) return null;
    const obj = JSON.parse(raw);
    const hlsUrl = resolveStreamUrl(baseUrl, obj.hlsUrl);
    const formatStreams: any[] = Array.isArray(obj.formatStreams) ? obj.formatStreams : [];
    const adaptive: any[] = Array.isArray(obj.adaptiveFormats) ? obj.adaptiveFormats : [];

    const proxyIfNeeded = (f: any): string | null => {
      const resolved = resolveStreamUrl(baseUrl, f?.url);
      if (!resolved) return null;
      if (resolved.includes("googlevideo.com") && !resolved.includes("local=true")) {
        const itag = f?.itag ? String(f.itag) : "";
        if (itag) return `${baseUrl.replace(/\/+$/, "")}/latest_version?id=${videoId}&itag=${itag}&local=true`;
      }
      return resolved;
    };

    const bestAudio =
      adaptive
        .filter((f) => typeof f?.type === "string" && f.type.startsWith("audio/"))
        .map(proxyIfNeeded)
        .find(Boolean) || null;

    const muxedOptions = formatStreams
      .map((f) => {
        const url = proxyIfNeeded(f);
        if (!url) return null;
        const m = String(f.resolution || "").match(/(\d{3,4})/);
        const height = m ? Number(m[1]) : 360;
        return { label: `${height}p`, height, videoUrl: url, audioUrl: null, isHls: false };
      })
      .filter(Boolean)
      .sort((a: any, b: any) => b.height - a.height);

    const adaptiveVideos = bestAudio
      ? adaptive
          .filter((f) => typeof f?.type === "string" && f.type.startsWith("video/"))
          .map((f) => {
            const url = proxyIfNeeded(f);
            const m = String(f.resolution || "").match(/(\d{3,4})/);
            const height = m ? Number(m[1]) : 0;
            if (!url || !height || height > 2160) return null;
            return { label: `${height}p`, height, videoUrl: url, audioUrl: bestAudio, isHls: false };
          })
          .filter(Boolean)
          .sort((a: any, b: any) => b.height - a.height)
      : [];

    const qualities: any[] = [];
    if (hlsUrl) qualities.push({ label: "Auto HD", height: 1080, videoUrl: hlsUrl, audioUrl: null, isHls: true });
    const seen = new Set<number>();
    for (const opt of [...muxedOptions, ...adaptiveVideos] as any[]) {
      if (!seen.has(opt.height)) {
        seen.add(opt.height);
        qualities.push(opt);
      }
    }

    const probeOpt = qualities.find((q) => !q.isHls && !q.audioUrl) || qualities[0];
    const probeUrl = probeOpt?.videoUrl || bestAudio || hlsUrl;
    if (!probeUrl || !(await isStreamReachable(probeUrl, BROWSER_UA))) return null;

    return {
      videoId,
      title: obj.title || "Video",
      author: obj.author || "Creator",
      streamUrl: qualities[0]?.videoUrl || null,
      audioOnlyUrl: bestAudio || qualities[0]?.videoUrl || null,
      hlsManifestUrl: hlsUrl,
      qualities,
      userAgent: BROWSER_UA,
      durationSec: Number(obj.lengthSeconds) || 0,
      isLive: obj.liveNow === true || obj.liveNow === "true",
      sourceTag: `invidious:${baseUrl}`,
    };
  } catch {
    return null;
  }
}

async function discoverLiveInstancesIfStale() {
  const now = Date.now();
  if (now - lastInstanceDiscoveryMs < 20 * 60 * 1000 && (dynamicInvidiousBases.length || dynamicPipedBases.length)) {
    return;
  }
  lastInstanceDiscoveryMs = now;
  await Promise.allSettled([
    (async () => {
      const resp = await fetchWithTimeout("https://api.invidious.io/instances.json?sort_by=health", {
        timeoutMs: 4000,
        headers: { "User-Agent": BROWSER_UA },
      });
      if (resp.ok) {
        const arr: any[] = await resp.json();
        dynamicInvidiousBases = arr
          .map((entry) => {
            const obj = entry?.[1];
            if (
              obj?.type === "https" &&
              obj?.api === true &&
              typeof obj?.uri === "string" &&
              !obj.uri.includes(".onion")
            ) {
              return obj.uri.replace(/\/+$/, "");
            }
            return null;
          })
          .filter(Boolean)
          .slice(0, 8) as string[];
      }
    })(),
    (async () => {
      const resp = await fetchWithTimeout("https://piped-instances.kavin.rocks/", {
        timeoutMs: 4000,
        headers: { "User-Agent": BROWSER_UA },
      });
      if (resp.ok) {
        const arr: any[] = await resp.json();
        dynamicPipedBases = arr
          .map((entry) => (typeof entry?.api_url === "string" ? entry.api_url.replace(/\/+$/, "") : null))
          .filter((u): u is string => Boolean(u && u.startsWith("https://")))
          .slice(0, 8);
      }
    })(),
  ]);
}

async function raceFirstNonNull<T>(tasks: Array<() => Promise<T | null>>): Promise<T | null> {
  if (tasks.length === 0) return null;
  return new Promise((resolve) => {
    let settled = false;
    let remaining = tasks.length;
    for (const task of tasks) {
      task()
        .then((res) => {
          if (!settled && res !== null) {
            settled = true;
            resolve(res);
          }
        })
        .catch(() => {})
        .finally(() => {
          remaining -= 1;
          if (!settled && remaining === 0) {
            resolve(null);
          }
        });
    }
  });
}

function isAllowedRemoteUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const host = u.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      host === "::1"
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function classifyRadioStation(name: string, tags: string, fallback: string): string {
  const hay = `${name} ${tags}`.toLowerCase();
  if (hay.includes("akashvani") || hay.includes("vividh bharati") || /\bair\b/.test(hay)) return "All India Radio";
  if (hay.includes("bhakti") || hay.includes("bhajan") || hay.includes("devotional") || hay.includes("krishna")) return "Bhakti";
  if (hay.includes("ghazal") || hay.includes("sufi")) return "Ghazal";
  if (hay.includes("remix") || hay.includes("dj") || hay.includes("club")) return "Remix";
  if (hay.includes("news") || hay.includes("sports")) return "News & Sports";
  if (hay.includes("bhojpuri")) return "Bhojpuri";
  if (hay.includes("haryanvi")) return "Haryanvi";
  if (hay.includes("mirchi") || hay.includes("red fm") || hay.includes("big fm") || hay.includes("bollywood")) return "Hindi Music";
  return fallback === "All" ? "Hindi Music" : fallback;
}

function extractYtInitialDataFromHtml(html: string): any | null {
  const markers = ["var ytInitialData = ", 'window["ytInitialData"] = '];
  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx < 0) continue;
    const start = html.indexOf("{", idx);
    if (start < 0) continue;
    const end = html.indexOf(";</script>", start);
    if (end < 0) continue;
    try {
      return JSON.parse(html.slice(start, end));
    } catch {
      // try next marker
    }
  }
  return null;
}

async function fetchYouTubeSearchHtml(
  query: string,
  category: string,
  limit: number,
  liveOnly: boolean,
  spParam?: string
) {
  try {
    const spPart = spParam ? `&sp=${spParam}` : "";
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}${spPart}`;
    const resp = await fetchWithTimeout(url, {
      timeoutMs: 6500,
      headers: {
        "User-Agent": BROWSER_UA,
        "Accept-Language": "en-IN,en;q=0.9,hi;q=0.8",
      },
    });
    if (!resp.ok) return [];
    const html = await resp.text();
    const root = extractYtInitialDataFromHtml(html);
    if (!root) return [];
    cacheVisitorDataFromRoot(root);
    return parseVideoRenderers(root, category, limit, liveOnly);
  } catch {
    return [];
  }
}

async function fetchYouTubeBrowseHtml(category: string, limit: number) {
  try {
    const resp = await fetchWithTimeout("https://www.youtube.com/feed/trending", {
      timeoutMs: 6500,
      headers: {
        "User-Agent": BROWSER_UA,
        "Accept-Language": "en-IN,en;q=0.9,hi;q=0.8",
      },
    });
    if (resp.ok) {
      const html = await resp.text();
      const root = extractYtInitialDataFromHtml(html);
      if (root) {
        cacheVisitorDataFromRoot(root);
        const items = parseVideoRenderers(root, category, limit, false);
        if (items.length > 0) return items;
      }
    }
  } catch {
    // fallback to HTML search
  }
  return fetchYouTubeSearchHtml("trending popular videos today india", category, limit, false);
}

function parseChaptersAndRelatedFromRoot(root: any, videoId: string) {
  const chapters: any[] = [];
  const seenCh = new Set<number>();
  const walkChapters = (el: any) => {
    if (chapters.length >= 40 || !el || typeof el !== "object") return;
    if (Array.isArray(el)) return el.forEach(walkChapters);
    if (el.chapterRenderer) {
      const title = extractText(el.chapterRenderer.title).trim();
      const ms = Number(el.chapterRenderer.timeRangeStartMillis);
      if (title && !Number.isNaN(ms)) {
        const sec = Math.floor(ms / 1000);
        if (!seenCh.has(sec)) {
          seenCh.add(sec);
          chapters.push({ title, startSec: sec, timeLabel: formatTimecode(sec) });
        }
      }
      return;
    }
    Object.values(el).forEach(walkChapters);
  };
  walkChapters(root);
  chapters.sort((a, b) => a.startSec - b.startSec);

  const relatedVideos: any[] = [];
  const seenRel = new Set<string>([videoId]);
  const tryCompact = (obj: any) => {
    const id = typeof obj?.videoId === "string" ? obj.videoId : "";
    const navUrl = obj?.navigationEndpoint?.commandMetadata?.webCommandMetadata?.url || "";
    if (navUrl.startsWith("/shorts/") || id.length !== 11 || seenRel.has(id)) return;
    const title = extractText(obj.title).trim();
    if (!title) return;
    seenRel.add(id);
    const channel =
      extractText(obj.longBylineText).trim() ||
      extractText(obj.shortBylineText).trim() ||
      extractText(obj.ownerText).trim() ||
      "Creator";
    const views = extractText(obj.shortViewCountText).trim() || extractText(obj.viewCountText).trim() || "HD";
    const publishedAt = extractText(obj.publishedTimeText).trim() || "Recent";
    const lengthText = extractText(obj.lengthText).trim();
    const isLive = !lengthText || lengthText.toLowerCase() === "live";
    const thumbs = obj?.thumbnail?.thumbnails;
    const thumbnail = normalizeThumbUrl(Array.isArray(thumbs) ? thumbs[thumbs.length - 1]?.url : null, id);
    const avThumbs = obj?.channelThumbnail?.thumbnails;
    const channelAvatar = normalizeOptionalUrl(
      Array.isArray(avThumbs) ? avThumbs[avThumbs.length - 1]?.url : null
    );
    relatedVideos.push({
      id,
      title,
      channel,
      channelAvatar,
      views,
      publishedAt,
      duration: isLive ? "LIVE" : lengthText,
      category: "Related",
      thumbnail,
      kind: "video",
      isLive,
    });
  };

  const walkRel = (el: any) => {
    if (relatedVideos.length >= 20 || !el || typeof el !== "object") return;
    if (Array.isArray(el)) return el.forEach(walkRel);
    if (el.compactVideoRenderer) return tryCompact(el.compactVideoRenderer);
    if (el.videoRenderer) return tryCompact(el.videoRenderer);
    if (el.gridVideoRenderer) return tryCompact(el.gridVideoRenderer);
    if (el.lockupViewModel) {
      const parsed = parseVideoRenderers({ lockupViewModel: el.lockupViewModel }, "Related", 1, false);
      if (parsed[0] && parsed[0].id !== videoId && !seenRel.has(parsed[0].id)) {
        seenRel.add(parsed[0].id);
        relatedVideos.push(parsed[0]);
      }
      return;
    }
    Object.values(el).forEach(walkRel);
  };
  walkRel(root);
  return { chapters, relatedVideos };
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // 1. YouTube Browse Feed (FEwhat_to_watch, FEtrending)
  app.get("/api/youtube/browse", async (req, res) => {
    const browseId = String(req.query.browseId || "FEtrending");
    const category = String(req.query.category || "For You");
    const limit = Math.min(40, Math.max(1, Number(req.query.limit) || 28));
    try {
      const postTask = async (): Promise<any[] | null> => {
        const resp = await fetchWithTimeout("https://www.youtube.com/youtubei/v1/browse?prettyPrint=false", {
          method: "POST",
          timeoutMs: 3200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "User-Agent": BROWSER_UA,
            Origin: "https://www.youtube.com",
            Referer: "https://www.youtube.com/",
            "Accept-Language": "en-IN,en;q=0.9,hi;q=0.8",
          },
          body: JSON.stringify({ context: WEB_CLIENT_CONTEXT, browseId }),
        });
        if (!resp.ok) return null;
        const root = await resp.json();
        cacheVisitorDataFromRoot(root);
        const items = parseVideoRenderers(root, category, limit, false);
        return items.length > 0 ? items : null;
      };
      const htmlTask = async (): Promise<any[] | null> => {
        const items = await fetchYouTubeBrowseHtml(category, limit);
        return items.length > 0 ? items : null;
      };
      const items = (await raceFirstNonNull([postTask, htmlTask])) || [];
      res.json({ items });
    } catch {
      res.json({ items: [] });
    }
  });

  // 2. YouTube Video Search
  app.get("/api/youtube/search", async (req, res) => {
    const query = String(req.query.q || "").trim();
    if (!query) return res.json({ items: [] });
    const category = String(req.query.category || "For You");
    const limit = Math.min(40, Math.max(1, Number(req.query.limit) || 24));
    const liveOnly = req.query.liveOnly === "true";
    const freshOnly = req.query.freshOnly === "true";
    const sortByNewest = req.query.sortByNewest === "true";

    const spParam = liveOnly
      ? "EgJAAQ%3D%3D"
      : sortByNewest
      ? "CAISAhAB"
      : freshOnly
      ? "EgIIBA%3D%3D"
      : undefined;

    try {
      const postTask = async (): Promise<any[] | null> => {
        const payload: any = { context: WEB_CLIENT_CONTEXT, query };
        if (spParam) payload.params = spParam;
        const resp = await fetchWithTimeout("https://www.youtube.com/youtubei/v1/search?prettyPrint=false", {
          method: "POST",
          timeoutMs: 3200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "User-Agent": BROWSER_UA,
            Origin: "https://www.youtube.com",
            Referer: "https://www.youtube.com/",
            "Accept-Language": "en-IN,en;q=0.9,hi;q=0.8",
          },
          body: JSON.stringify(payload),
        });
        if (!resp.ok) return null;
        const root = await resp.json();
        cacheVisitorDataFromRoot(root);
        const items = parseVideoRenderers(root, category, limit, liveOnly);
        return items.length > 0 ? items : null;
      };
      const htmlTask = async (): Promise<any[] | null> => {
        const items = await fetchYouTubeSearchHtml(query, category, limit, liveOnly, spParam);
        return items.length > 0 ? items : null;
      };
      const items = (await raceFirstNonNull([postTask, htmlTask])) || [];
      res.json({ items });
    } catch {
      res.json({ items: [] });
    }
  });

  // 3. YouTube Search Suggestions
  app.get("/api/youtube/suggest", async (req, res) => {
    const q = String(req.query.q || "").trim();
    if (q.length < 2) return res.json({ suggestions: [] });
    try {
      const url = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(q)}`;
      const resp = await fetchWithTimeout(url, {
        timeoutMs: 4000,
        headers: { "User-Agent": BROWSER_UA },
      });
      if (!resp.ok) return res.json({ suggestions: [] });
      const arr: any = await resp.json();
      const list = Array.isArray(arr?.[1]) ? arr[1].filter((s: any) => typeof s === "string" && s.trim()).slice(0, 8) : [];
      res.json({ suggestions: list });
    } catch {
      res.json({ suggestions: [] });
    }
  });

  // 4. YouTube Music Search
  app.get("/api/youtube/music", async (req, res) => {
    const query = String(req.query.q || "").trim();
    if (!query) return res.json({ items: [] });
    const category = String(req.query.category || "All");
    const limit = Math.min(40, Math.max(1, Number(req.query.limit) || 28));
    try {
      const musicPostTask = async (): Promise<any[] | null> => {
        const resp = await fetchWithTimeout("https://music.youtube.com/youtubei/v1/search?prettyPrint=false", {
          method: "POST",
          timeoutMs: 3200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "User-Agent": BROWSER_UA,
            Origin: "https://music.youtube.com",
            Referer: "https://music.youtube.com/",
          },
          body: JSON.stringify({
            context: MUSIC_CLIENT_CONTEXT,
            query,
            params: "EgWKAQIIAWoMEAMQBBAJEA4QChAF",
          }),
        });
        if (!resp.ok) return null;
        const root = await resp.json();
        const musicItems = parseYouTubeMusicData(root, category, limit);
        return musicItems.length > 0 ? musicItems : null;
      };
      const htmlMusicTask = async (): Promise<any[] | null> => {
        const items = await fetchYouTubeSearchHtml(`${query} audio song`, category, limit, false);
        if (!items.length) return null;
        return items.map((v) => ({ ...v, kind: "music" }));
      };
      const items = (await raceFirstNonNull([musicPostTask, htmlMusicTask])) || [];
      res.json({ items });
    } catch {
      res.json({ items: [] });
    }
  });

  // 5. Playable Stream Resolver
  app.get("/api/youtube/stream/:videoId", async (req, res) => {
    const videoId = String(req.params.videoId || "").trim();
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      return res.status(400).json({ error: "Invalid videoId" });
    }
    const excludeRaw = String(req.query.exclude || "");
    const excludeSet = new Set(excludeRaw.split(",").map((s) => s.trim()).filter(Boolean));
    const vd = cachedVisitorData;
    if (!vd) ensureVisitorData().catch(() => {});
    discoverLiveInstancesIfStale().catch(() => {});

    const invPool = Array.from(new Set([...dynamicInvidiousBases, ...INVIDIOUS_FALLBACK_BASES]))
      .filter((b) => !excludeSet.has(`invidious:${b}`))
      .slice(0, 4);
    const pipedPool = Array.from(new Set([...dynamicPipedBases, ...PIPED_FALLBACK_BASES]))
      .filter((b) => !excludeSet.has(`piped:${b}`))
      .slice(0, 4);

    const tasks = [
      ...PLAYER_CLIENT_SPECS.filter(
        (s) =>
          s.name !== "WEB_EMBEDDED_PLAYER" &&
          s.name !== "TVHTML5_SIMPLY_EMBEDDED_PLAYER" &&
          !excludeSet.has(`client:${s.name}`)
      ).map((spec) => () => fetchFromPlayerClientSpec(spec, videoId, vd)),
      ...invPool.map((b) => () => fetchFromInvidious(b, videoId)),
      ...pipedPool.map((b) => () => fetchFromPiped(b, videoId)),
    ];

    const winner = await Promise.race([
      raceFirstNonNull(tasks),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 2100)),
    ]);

    if (!winner) return res.json({ manifest: null });
    res.json({ manifest: winner });
  });

  // 6. Media Stream Proxy (supports Range seeking & CORS-free Web Audio DSP)
  app.get("/api/stream-proxy", async (req, res) => {
    const rawUrl = String(req.query.url || "");
    const ua = String(req.query.ua || BROWSER_UA);
    if (!isAllowedRemoteUrl(rawUrl)) {
      return res.status(400).send("Invalid stream URL");
    }
    try {
      const headers: Record<string, string> = { "User-Agent": ua };
      if (req.headers.range) headers["Range"] = req.headers.range;
      const upstream = await fetchWithTimeout(rawUrl, { headers, timeoutMs: 15000 });
      res.status(upstream.status);
      const forwardHeaders = ["content-type", "content-length", "content-range", "accept-ranges", "cache-control"];
      for (const h of forwardHeaders) {
        const val = upstream.headers.get(h);
        if (val) res.setHeader(h, val);
      }
      res.setHeader("Access-Control-Allow-Origin", "*");
      if (!upstream.body) return res.end();
      const nodeStream = Readable.fromWeb(upstream.body as any);
      nodeStream.on("error", () => {
        if (!res.headersSent) res.status(502);
        res.end();
      });
      req.on("close", () => nodeStream.destroy());
      nodeStream.pipe(res);
    } catch {
      if (!res.headersSent) res.status(502).send("Stream proxy error");
    }
  });

  // 6b. HLS M3U8 Playlist Rewriting Proxy (routes IP-bound manifest.googlevideo.com segments through server)
  app.get("/api/hls-proxy", async (req, res) => {
    const rawUrl = String(req.query.url || "");
    const ua = String(req.query.ua || BROWSER_UA);
    if (!isAllowedRemoteUrl(rawUrl)) {
      return res.status(400).send("Invalid HLS URL");
    }
    try {
      const upstream = await fetchWithTimeout(rawUrl, {
        headers: { "User-Agent": ua },
        timeoutMs: 12000,
      });
      if (!upstream.ok) {
        return res.status(upstream.status).send("Upstream HLS error");
      }
      const text = await upstream.text();
      if (isChallengeOrBotPage(text) || !text.includes("#EXT")) {
        return res.status(502).send("Invalid HLS manifest");
      }

      const resolveRel = (ref: string) => {
        try {
          return new URL(ref, rawUrl).toString();
        } catch {
          return ref;
        }
      };
      const wrapUrl = (absUrl: string, forceHls: boolean) => {
        const lower = absUrl.toLowerCase();
        const isNestedPlaylist =
          forceHls || lower.includes(".m3u8") || lower.includes("manifest/hls") || lower.includes("/playlist/");
        const endpoint = isNestedPlaylist ? "/api/hls-proxy" : "/api/stream-proxy";
        return `${endpoint}?url=${encodeURIComponent(absUrl)}&ua=${encodeURIComponent(ua)}`;
      };

      const lines = text.split(/\r?\n/);
      let nextIsVariantPlaylist = false;
      const rewritten = lines
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return line;
          if (trimmed.startsWith("#")) {
            nextIsVariantPlaylist = trimmed.startsWith("#EXT-X-STREAM-INF");
            const forceHlsAttr =
              trimmed.startsWith("#EXT-X-MEDIA") || trimmed.startsWith("#EXT-X-I-FRAME-STREAM-INF");
            return line.replace(/URI=(["'])([^"']+)\1/g, (_m, q, uri) => {
              const abs = resolveRel(uri);
              return `URI=${q}${wrapUrl(abs, forceHlsAttr)}${q}`;
            });
          }
          const abs = resolveRel(trimmed);
          const outUrl = wrapUrl(abs, nextIsVariantPlaylist);
          nextIsVariantPlaylist = false;
          return outUrl;
        })
        .join("\n");

      res.setHeader("Content-Type", "application/vnd.apple.mpegurl; charset=utf-8");
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Cache-Control", "no-cache");
      res.send(rewritten);
    } catch {
      if (!res.headersSent) res.status(502).send("HLS proxy error");
    }
  });

  // 7. Next Details (Chapters + Related Videos)
  app.get("/api/youtube/next/:videoId", async (req, res) => {
    const videoId = String(req.params.videoId || "").trim();
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return res.json({ chapters: [], relatedVideos: [] });
    try {
      const postTask = async () => {
        const headers: Record<string, string> = {
          "Content-Type": "application/json; charset=utf-8",
          "User-Agent": BROWSER_UA,
          Origin: "https://www.youtube.com",
          Referer: `https://www.youtube.com/watch?v=${videoId}`,
        };
        if (cachedVisitorData) headers["X-Goog-Visitor-Id"] = cachedVisitorData;
        const resp = await fetchWithTimeout("https://www.youtube.com/youtubei/v1/next?prettyPrint=false", {
          method: "POST",
          timeoutMs: 3200,
          headers,
          body: JSON.stringify({ context: WEB_CLIENT_CONTEXT, videoId }),
        });
        if (!resp.ok) return null;
        const root = await resp.json();
        cacheVisitorDataFromRoot(root);
        const parsed = parseChaptersAndRelatedFromRoot(root, videoId);
        return parsed.relatedVideos.length > 0 || parsed.chapters.length > 0 ? parsed : null;
      };
      const htmlTask = async () => {
        const resp = await fetchWithTimeout(`https://www.youtube.com/watch?v=${videoId}`, {
          timeoutMs: 6500,
          headers: {
            "User-Agent": BROWSER_UA,
            "Accept-Language": "en-IN,en;q=0.9,hi;q=0.8",
          },
        });
        if (!resp.ok) return null;
        const html = await resp.text();
        const root = extractYtInitialDataFromHtml(html);
        if (!root) return null;
        cacheVisitorDataFromRoot(root);
        const parsed = parseChaptersAndRelatedFromRoot(root, videoId);
        return parsed.relatedVideos.length > 0 || parsed.chapters.length > 0 ? parsed : null;
      };
      const winner = (await raceFirstNonNull([postTask, htmlTask])) || { chapters: [], relatedVideos: [] };
      res.json(winner);
    } catch {
      res.json({ chapters: [], relatedVideos: [] });
    }
  });

  // 8. SponsorBlock Segments
  app.get("/api/youtube/sponsor/:videoId", async (req, res) => {
    const videoId = String(req.params.videoId || "").trim();
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return res.json({ segments: [] });
    try {
      const url = `https://sponsor.ajay.app/api/skipSegments?videoID=${videoId}&categories=%5B%22sponsor%22,%22intro%22,%22outro%22,%22selfpromo%22%5D`;
      const resp = await fetchWithTimeout(url, { timeoutMs: 4000 });
      if (!resp.ok) return res.json({ segments: [] });
      const arr: any[] = await resp.json();
      const segments = arr
        .map((entry) => {
          const seg = entry?.segment;
          if (!Array.isArray(seg) || seg.length < 2) return null;
          return {
            startSec: Number(seg[0]),
            endSec: Number(seg[1]),
            category: String(entry?.category || "sponsor"),
          };
        })
        .filter((s) => s && !Number.isNaN(s.startSec) && !Number.isNaN(s.endSec));
      res.json({ segments });
    } catch {
      res.json({ segments: [] });
    }
  });

  // 9. Synced Lyrics (LRCLIB)
  app.get("/api/youtube/lyrics", async (req, res) => {
    const rawTitle = String(req.query.title || "");
    const rawArtist = String(req.query.artist || "");
    const cleanTitle = rawTitle
      .replace(/\([^)]*(?:official|video|audio|4k|hd|lyrics|full|song|remix)[^)]*\)/gi, " ")
      .replace(/\[[^\]]*]/g, " ")
      .replace(/\|.*$/, "")
      .replace(/\s+-\s+Topic$/i, "")
      .replace(/\s+/g, " ")
      .trim();
    const cleanArtist = rawArtist
      .replace(/\s+-\s+Topic$/i, "")
      .replace(/\s+/g, " ")
      .trim();

    const lrcRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?](.*)/;
    const parseLrc = (rawLrc: string) => {
      const out: { timeMs: number; text: string }[] = [];
      for (const line of rawLrc.split(/\r?\n/)) {
        const m = line.trim().match(lrcRegex);
        if (!m) continue;
        const mins = Number(m[1]);
        const secs = Number(m[2]);
        const frac = Number((m[3] || "").padEnd(3, "0").slice(0, 3)) || 0;
        const text = m[4].trim();
        if (text) out.push({ timeMs: (mins * 60 + secs) * 1000 + frac, text });
      }
      return out.sort((a, b) => a.timeMs - b.timeMs);
    };

    const queryLrclib = async (q: string) => {
      if (!q.trim()) return { syncedLyrics: [], plainLyrics: "" };
      try {
        const resp = await fetchWithTimeout(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`, {
          timeoutMs: 5000,
          headers: { Accept: "application/json", "User-Agent": "AlphaPremiumPlusWeb/1.0" },
        });
        if (!resp.ok) return { syncedLyrics: [], plainLyrics: "" };
        const arr: any[] = await resp.json();
        const syncedRaw = arr.find((x) => typeof x?.syncedLyrics === "string" && x.syncedLyrics.trim())?.syncedLyrics;
        const plainLyrics = arr.find((x) => typeof x?.plainLyrics === "string" && x.plainLyrics.trim())?.plainLyrics || "";
        return {
          syncedLyrics: syncedRaw ? parseLrc(syncedRaw) : [],
          plainLyrics,
        };
      } catch {
        return { syncedLyrics: [], plainLyrics: "" };
      }
    };

    const first = await queryLrclib(`${cleanTitle} ${cleanArtist}`.trim());
    if (first.syncedLyrics.length || first.plainLyrics) return res.json(first);
    if (cleanTitle && cleanTitle !== `${cleanTitle} ${cleanArtist}`.trim()) {
      return res.json(await queryLrclib(cleanTitle));
    }
    res.json({ syncedLyrics: [], plainLyrics: "" });
  });

  // 10. Radio Browser + India M3U Stations
  app.get("/api/radio/stations", async (req, res) => {
    const category = String(req.query.category || "Hindi Music");
    const query = String(req.query.q || "").trim();
    const mirrors = [
      "https://de1.api.radio-browser.info/json/stations/search",
      "https://at1.api.radio-browser.info/json/stations/search",
    ];

    const buildParams = () => {
      const p = new URLSearchParams({
        limit: "65",
        order: "clickcount",
        reverse: "true",
        hidebroken: "true",
      });
      if (query) {
        p.set("name", query);
      } else {
        switch (category) {
          case "Hindi Music":
            p.set("countrycode", "IN");
            p.set("language", "hindi");
            break;
          case "All India Radio":
            p.set("countrycode", "IN");
            p.set("name", "AIR");
            break;
          case "Music FM":
            p.set("countrycode", "IN");
            p.set("tag", "bollywood");
            break;
          case "Remix":
            p.set("tag", "remix");
            break;
          case "Bhakti":
            p.set("name", "bhakti");
            break;
          case "Ghazal":
            p.set("name", "ghazal");
            break;
          case "Pakistani Music":
            p.set("countrycode", "PK");
            break;
          case "News & Sports":
            p.set("countrycode", "IN");
            p.set("tag", "news");
            break;
          case "Bhojpuri":
            p.set("name", "bhojpuri");
            break;
          case "Haryanvi":
            p.set("name", "haryanvi");
            break;
          case "Regional":
            p.set("countrycode", "IN");
            break;
          case "English":
            p.set("language", "english");
            p.set("tag", "pop");
            break;
          default:
            p.set("countrycode", "IN");
            break;
        }
      }
      return p.toString();
    };

    const qs = buildParams();
    let fromApi: any[] = [];
    for (const mirror of mirrors) {
      try {
        const resp = await fetchWithTimeout(`${mirror}?${qs}`, {
          timeoutMs: 7000,
          headers: { "User-Agent": "BananaPlayRadio/1.0 (RadioDroid-compatible)" },
        });
        if (!resp.ok) continue;
        const arr: any[] = await resp.json();
        fromApi = arr
          .map((obj, idx) => {
            const streamUrl = (obj?.url_resolved || obj?.url || "").trim();
            const name = (obj?.name || "").trim();
            if (!streamUrl || !name) return null;
            const bitrate = Number(obj?.bitrate) || 128;
            const tags = String(obj?.tags || "");
            const rawLang = String(obj?.language || "").trim();
            const language = rawLang ? rawLang.charAt(0).toUpperCase() + rawLang.slice(1) : "Hindi";
            const country = String(obj?.country || "").trim() || "India";
            const favicon = typeof obj?.favicon === "string" && obj.favicon.startsWith("http") ? obj.favicon : null;
            const [aFrom, aTo] = STATION_ACCENTS[idx % STATION_ACCENTS.length];
            const frequency = bitrate > 0 ? `${bitrate} kbps` : "LIVE FM";
            const tagline =
              tags
                .split(",")
                .map((t) => t.trim())
                .filter(Boolean)
                .slice(0, 3)
                .join(" · ") || `${language} · ${country} Live FM`;

            return {
              id: obj?.stationuuid || `rb-${idx}-${streamUrl.length}`,
              name,
              frequency,
              category: classifyRadioStation(name, tags, category),
              language,
              tagline,
              streamUrl,
              favicon,
              bitrate,
              country,
              accentFromHex: aFrom,
              accentToHex: aTo,
            };
          })
          .filter(Boolean);
        if (fromApi.length > 0) break;
      } catch {
        // try next mirror
      }
    }

    let fromM3u: any[] = [];
    if (!query && (category === "All" || category === "Hindi Music" || category === "All India Radio")) {
      try {
        const resp = await fetchWithTimeout(
          "https://raw.githubusercontent.com/junguler/m3u-radio-music-playlists/main/india.m3u",
          { timeoutMs: 6000 }
        );
        if (resp.ok) {
          const lines = (await resp.text()).split(/\r?\n/);
          let pendingName = "";
          for (const raw of lines) {
            const line = raw.trim();
            if (line.startsWith("#EXTINF:")) {
              const idx = line.lastIndexOf(",");
              pendingName = idx >= 0 ? line.slice(idx + 1).trim() : "";
            } else if (line.startsWith("http://") || line.startsWith("https://")) {
              if (pendingName) {
                const [aFrom, aTo] = STATION_ACCENTS[fromM3u.length % STATION_ACCENTS.length];
                fromM3u.push({
                  id: `m3u-${fromM3u.length}-${pendingName.replace(/[^a-z0-9]/gi, "").slice(0, 12)}`,
                  name: pendingName,
                  frequency: "LIVE FM",
                  category: classifyRadioStation(pendingName, "", "Hindi Music"),
                  language: "Hindi",
                  tagline: "All India Curated Live Stream",
                  streamUrl: line,
                  favicon: null,
                  bitrate: 128,
                  country: "India",
                  accentFromHex: aFrom,
                  accentToHex: aTo,
                });
              }
              pendingName = "";
            }
            if (fromM3u.length >= 40) break;
          }
        }
      } catch {
        // ignore
      }
    }

    const dedup = new Map<string, any>();
    for (const st of [...fromApi, ...fromM3u]) {
      const key = st.streamUrl.trim().toLowerCase();
      if ((key.startsWith("http://") || key.startsWith("https://")) && !dedup.has(key)) {
        dedup.set(key, st);
      }
    }
    res.json({ stations: Array.from(dedup.values()) });
  });

  // 11. Resolve .pls / .m3u radio playlist
  app.get("/api/radio/resolve", async (req, res) => {
    const clean = String(req.query.url || "").trim();
    if (!isAllowedRemoteUrl(clean)) return res.json({ url: clean });
    const pathPart = clean.split("?")[0].toLowerCase();
    if (!pathPart.endsWith(".pls") && !pathPart.endsWith(".m3u")) {
      return res.json({ url: clean });
    }
    try {
      const resp = await fetchWithTimeout(clean, {
        timeoutMs: 5000,
        headers: { "User-Agent": "BananaPlayRadio/1.0" },
      });
      if (!resp.ok) return res.json({ url: clean });
      const body = await resp.text();
      const lines = body.split(/\r?\n/).map((l) => l.trim());
      if (pathPart.endsWith(".pls")) {
        const fileLine = lines.find((l) => /^file\d*=/i.test(l));
        const cand = fileLine?.split("=").slice(1).join("=").trim();
        if (cand && (cand.startsWith("http://") || cand.startsWith("https://"))) {
          return res.json({ url: cand });
        }
      }
      if (pathPart.endsWith(".m3u")) {
        const cand = lines.find((l) => l && !l.startsWith("#") && (l.startsWith("http://") || l.startsWith("https://")));
        if (cand) return res.json({ url: cand });
      }
    } catch {
      // ignore
    }
    res.json({ url: clean });
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(3000, "0.0.0.0", () => {
    console.log("Alpha Premium Plus server listening on http://0.0.0.0:3000");
    discoverLiveInstancesIfStale().catch(() => {});
  });
}

startServer();
