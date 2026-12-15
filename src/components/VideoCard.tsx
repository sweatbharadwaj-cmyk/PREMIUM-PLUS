import { memo, useMemo, useState } from 'react';
import {
  Ban,
  Bell,
  Check,
  EyeOff,
  Headphones,
  ListPlus,
  MoreVertical,
  Play,
  Radio,
} from 'lucide-react';
import type { VideoItem } from '../data/videos';
import {
  buildThumbCandidates,
  isThumbUrlLoaded,
  markThumbFailed,
  markThumbLoaded,
  needsYouTubeLetterboxCrop,
} from '../lib/thumbnailCache';

interface VideoCardProps {
  video: VideoItem;
  onSelect: (video: VideoItem) => void;
  onListenAudio?: (video: VideoItem) => void;
  onToggleQueue?: (video: VideoItem) => void;
  inQueue?: boolean;
  isSubscribed?: boolean;
  onToggleSubscribe?: (video: VideoItem) => void;
  onNotInterested?: (video: VideoItem) => void;
  onBlockChannel?: (channel: string) => void;
  compact?: boolean;
  resumePercent?: number;
  eager?: boolean;
}

/**
 * Lightweight native-YouTube channel avatar (zero heavy gradients/shadows per card).
 */
const NativeChannelAvatar = memo(function NativeChannelAvatar({
  channel,
  initials,
  avatarUrl,
  accent,
  isLive,
}: {
  channel: string;
  initials: string;
  avatarUrl?: string;
  accent: string;
  isLive?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (avatarUrl && !failed) {
    return (
      <img
        src={avatarUrl}
        alt={channel}
        width={36}
        height={36}
        loading="eager"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-9 h-9 rounded-full object-cover shrink-0 bg-zinc-800 ${
          isLive ? 'ring-2 ring-red-600 ring-offset-1 ring-offset-white dark:ring-offset-zinc-950' : ''
        }`}
      />
    );
  }

  return (
    <span
      className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-xs font-bold text-white select-none ${
        isLive ? 'ring-2 ring-red-600 ring-offset-1 ring-offset-white dark:ring-offset-zinc-950' : ''
      }`}
      style={{ backgroundColor: accent || '#334155' }}
      aria-hidden="true"
    >
      {initials || channel.slice(0, 2).toUpperCase()}
    </span>
  );
});

export const VideoCard = memo(function VideoCard({
  video,
  onSelect,
  onListenAudio,
  onToggleQueue,
  inQueue = false,
  isSubscribed = false,
  onToggleSubscribe,
  onNotInterested,
  onBlockChannel,
  compact = false,
  resumePercent = 0,
  eager = false,
}: VideoCardProps) {
  const candidates = useMemo(
    () => buildThumbCandidates(video),
    [video.id, video.thumbnail, video.fallbackThumbnail]
  );

  // Track candidate index keyed by video.id without useEffect reset flashes
  const [thumbState, setThumbState] = useState<{ id: string; idx: number; failed: boolean }>({
    id: video.id,
    idx: 0,
    failed: false,
  });
  const [menuOpen, setMenuOpen] = useState(false);

  const activeIdx = thumbState.id === video.id ? thumbState.idx : 0;
  const imgFailed = thumbState.id === video.id ? thumbState.failed : false;
  const imgSrc = candidates[activeIdx] ?? video.thumbnail;
  const alreadyCached = isThumbUrlLoaded(imgSrc);
  const needsLetterboxCrop = needsYouTubeLetterboxCrop(imgSrc);
  const isLive = Boolean(video.isLive || video.duration === 'LIVE');

  const advanceThumb = () => {
    if (imgSrc) {
      markThumbFailed(video.id, imgSrc);
    }
    const nextIdx = activeIdx + 1;
    if (nextIdx < candidates.length) {
      setThumbState({ id: video.id, idx: nextIdx, failed: false });
    } else {
      setThumbState({ id: video.id, idx: activeIdx, failed: true });
    }
  };

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    // YouTube returns a 120x90 gray placeholder when hq720/maxres does not exist
    if (e.currentTarget.naturalWidth <= 120 && activeIdx + 1 < candidates.length) {
      advanceThumb();
      return;
    }
    if (imgSrc) {
      markThumbLoaded(video.id, imgSrc);
    }
  };

  if (compact) {
    return (
      <div className="relative group flex gap-2.5 p-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 transition-colors">
        <button
          type="button"
          onClick={() => onSelect(video)}
          className="flex gap-2.5 flex-1 min-w-0 text-left"
        >
          <div className="relative w-40 aspect-video rounded-lg overflow-hidden shrink-0 bg-zinc-900">
            <img
              src={imgSrc}
              alt={video.title}
              loading="eager"
              decoding={alreadyCached ? 'sync' : 'async'}
              referrerPolicy="no-referrer"
              onLoad={handleImageLoad}
              onError={advanceThumb}
              className={`w-full h-full object-cover ${
                needsLetterboxCrop ? 'scale-[1.16]' : ''
              }`}
            />
            <span
              className={`absolute bottom-1 right-1 px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums font-semibold inline-flex items-center gap-1 ${
                isLive ? 'bg-red-600 text-white' : 'bg-black/80 text-white'
              }`}
            >
              {isLive && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
              <span>{video.duration}</span>
            </span>
            {resumePercent > 2 && !isLive && (
              <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/30">
                <div
                  className="h-full bg-red-600"
                  style={{ width: `${Math.min(100, resumePercent)}%` }}
                />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 py-0.5">
            <h4 className="text-[13.5px] font-semibold text-[#0F172A] dark:text-zinc-100 leading-snug line-clamp-2">
              {video.title}
            </h4>
            <div className="mt-1 text-xs text-slate-600 dark:text-zinc-400 truncate">
              {video.channel}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
              <span>{video.views}</span>
              {video.publishedAt && video.publishedAt !== 'LIVE' && (
                <>
                  <span className="mx-1" aria-hidden="true">•</span>
                  <span>{video.publishedAt}</span>
                </>
              )}
            </div>
          </div>
        </button>

        {(onListenAudio || onToggleQueue || onNotInterested || onBlockChannel) && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((v) => !v);
            }}
            className="self-start w-8 h-8 rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-slate-700 dark:text-zinc-300 flex items-center justify-center shrink-0"
            aria-label={`More options for ${video.title}`}
          >
            <MoreVertical className="w-4 h-4" />
          </button>
        )}

        {menuOpen && (
          <>
            <div
              className="fixed inset-0 z-20"
              onClick={() => setMenuOpen(false)}
              aria-hidden="true"
            />
            <div className="absolute right-2 top-9 z-30 w-52 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 rounded-xl shadow-xl p-1.5 space-y-0.5 text-xs">
              {onListenAudio && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onListenAudio(video);
                  }}
                  className="w-full px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-left font-medium text-[#0F172A] dark:text-zinc-100 flex items-center gap-2.5"
                >
                  <Headphones className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Play as Audio (YT Music)</span>
                </button>
              )}
              {onToggleQueue && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onToggleQueue(video);
                  }}
                  className="w-full px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-left font-medium text-[#0F172A] dark:text-zinc-100 flex items-center gap-2.5"
                >
                  {inQueue ? (
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <ListPlus className="w-4 h-4 text-sky-600 shrink-0" />
                  )}
                  <span>{inQueue ? 'Saved in Queue' : 'Save to Queue'}</span>
                </button>
              )}
              {onNotInterested && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onNotInterested(video);
                  }}
                  className="w-full px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-left font-medium text-[#0F172A] dark:text-zinc-100 flex items-center gap-2.5"
                >
                  <EyeOff className="w-4 h-4 text-slate-600 dark:text-zinc-400 shrink-0" />
                  <span>Not interested</span>
                </button>
              )}
              {onBlockChannel && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onBlockChannel(video.channel);
                  }}
                  className="w-full px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-left font-medium text-rose-600 dark:text-rose-400 flex items-center gap-2.5"
                >
                  <Ban className="w-4 h-4 shrink-0" />
                  <span className="truncate">Don&apos;t recommend channel</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  // AUTHENTIC NATIVE YOUTUBE FEED ITEM:
  // Mobile (<640px): True edge-to-edge full-bleed 16:9 thumbnail + 36px avatar + 2-line title + single metadata row + 3-dot icon
  // Desktop (>=640px): Crisp YouTube rounded-xl card, zero heavy box-shadows or per-card glass repaints
  return (
    <article
      className="relative group flex flex-col yt-native-card"
      data-video-id={video.id}
    >
      {/* Crisp 16:9 Video Thumbnail — Solid Dark Backing Prevents Any White Flash */}
      <div className="relative aspect-video sm:rounded-xl overflow-hidden bg-zinc-900">
        <button
          type="button"
          onClick={() => onSelect(video)}
          className="relative w-full h-full text-left block focus:outline-none"
          aria-label={`Play ${video.title}`}
        >
          {imgFailed ? (
            <div className="w-full h-full bg-zinc-900 flex flex-col items-center justify-center p-4 text-center">
              <Play className="w-8 h-8 text-white/75 mb-1.5" />
              <span className="text-xs font-medium text-white/90 line-clamp-2">
                {video.title}
              </span>
            </div>
          ) : (
            <img
              src={imgSrc}
              alt={video.title}
              loading="eager"
              decoding={alreadyCached || eager ? 'sync' : 'async'}
              referrerPolicy="no-referrer"
              onLoad={handleImageLoad}
              onError={advanceThumb}
              className={`w-full h-full object-cover ${
                needsLetterboxCrop ? 'scale-[1.16]' : ''
              }`}
            />
          )}

          {/* Crisp YouTube-Style Duration / LIVE Stamp */}
          <span
            className={`absolute bottom-2 right-2 px-1.5 py-0.5 rounded text-[11px] font-mono tabular-nums font-semibold inline-flex items-center gap-1 ${
              isLive ? 'bg-red-600 text-white' : 'bg-black/80 text-white'
            }`}
          >
            {isLive && <Radio className="w-2.5 h-2.5" />}
            <span>{video.duration}</span>
          </span>

          {/* Native Red YouTube Resume Progress Bar */}
          {resumePercent > 2 && !isLive && (
            <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/30">
              <div
                className="h-full bg-red-600"
                style={{ width: `${Math.min(100, resumePercent)}%` }}
              />
            </div>
          )}
        </button>

        {/* Desktop-only Quick Hover Actions (Background Audio / Queue) */}
        {(onListenAudio || onToggleQueue) && (
          <div className="hidden sm:flex absolute top-2 right-2 items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity z-10">
            {onListenAudio && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onListenAudio(video);
                }}
                className="w-8 h-8 rounded-full bg-black/75 hover:bg-black text-white flex items-center justify-center"
                title="Play as Background Audio (YT Music)"
                aria-label="Play as Audio"
              >
                <Headphones className="w-3.5 h-3.5" />
              </button>
            )}
            {onToggleQueue && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleQueue(video);
                }}
                className={`w-8 h-8 rounded-full flex items-center justify-center ${
                  inQueue
                    ? 'bg-emerald-600 text-white'
                    : 'bg-black/75 hover:bg-black text-white'
                }`}
                title={inQueue ? 'Saved in Queue' : 'Save to Queue'}
                aria-label={inQueue ? 'Saved in Queue' : 'Save to Queue'}
              >
                {inQueue ? <Check className="w-3.5 h-3.5" /> : <ListPlus className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Authentic YouTube Metadata Row: 36px Avatar + 2-Line Title + Channel/Views/Time + 3-Dot Menu */}
      <div className="flex items-start gap-3 px-3 sm:px-0.5 pt-2.5 pb-4 sm:pb-2">
        <button
          type="button"
          onClick={() => onSelect(video)}
          className="shrink-0 mt-0.5 focus:outline-none"
          aria-label={`Open ${video.channel}`}
        >
          <NativeChannelAvatar
            channel={video.channel}
            initials={video.channelInitials}
            avatarUrl={video.channelAvatar}
            accent={video.channelAccent}
            isLive={isLive}
          />
        </button>

        <button
          type="button"
          onClick={() => onSelect(video)}
          className="flex-1 min-w-0 text-left focus:outline-none"
        >
          <h3 className="text-[14px] sm:text-[14.5px] font-semibold text-[#0F172A] dark:text-zinc-100 leading-[1.32] line-clamp-2 break-words">
            {video.title}
          </h3>
          <p className="mt-1 text-[12px] sm:text-[12.5px] text-slate-600 dark:text-zinc-400 leading-snug line-clamp-1 tabular-nums">
            <span>{video.channel}</span>
            <span className="mx-1" aria-hidden="true">•</span>
            <span>{video.views}</span>
            {video.publishedAt && video.publishedAt !== 'LIVE' && (
              <>
                <span className="mx-1" aria-hidden="true">•</span>
                <span>{video.publishedAt}</span>
              </>
            )}
          </p>
        </button>

        {(onListenAudio || onToggleQueue || onNotInterested || onBlockChannel) && (
          <div className="relative shrink-0 -mr-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((v) => !v);
              }}
              className="w-8 h-8 rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-slate-700 dark:text-zinc-300 flex items-center justify-center"
              aria-label={`More options for ${video.title}`}
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setMenuOpen(false)}
                  aria-hidden="true"
                />
                <div className="absolute right-0 bottom-full mb-1 z-30 w-56 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 rounded-xl shadow-xl p-1.5 space-y-0.5 text-xs">
                  {onToggleSubscribe && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onToggleSubscribe(video);
                      }}
                      className="w-full px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-left font-medium text-[#0F172A] dark:text-zinc-100 flex items-center gap-2.5"
                    >
                      {isSubscribed ? (
                        <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <Bell className="w-4 h-4 text-red-600 shrink-0" />
                      )}
                      <span className="truncate">
                        {isSubscribed ? 'Subscribed (Tap to remove)' : `Subscribe · ${video.channel}`}
                      </span>
                    </button>
                  )}
                  {onListenAudio && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onListenAudio(video);
                      }}
                      className="w-full px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-left font-medium text-[#0F172A] dark:text-zinc-100 flex items-center gap-2.5"
                    >
                      <Headphones className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>Play as Audio (YT Music)</span>
                    </button>
                  )}
                  {onToggleQueue && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onToggleQueue(video);
                      }}
                      className="w-full px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-left font-medium text-[#0F172A] dark:text-zinc-100 flex items-center gap-2.5"
                    >
                      {inQueue ? (
                        <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <ListPlus className="w-4 h-4 text-sky-600 shrink-0" />
                      )}
                      <span>{inQueue ? 'Remove from Queue' : 'Save to Queue'}</span>
                    </button>
                  )}
                  {onNotInterested && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onNotInterested(video);
                      }}
                      className="w-full px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-left font-medium text-[#0F172A] dark:text-zinc-100 flex items-center gap-2.5"
                    >
                      <EyeOff className="w-4 h-4 text-slate-600 dark:text-zinc-400 shrink-0" />
                      <span>Not interested</span>
                    </button>
                  )}
                  {onBlockChannel && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onBlockChannel(video.channel);
                      }}
                      className="w-full px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-left font-medium text-rose-600 dark:text-rose-400 flex items-center gap-2.5"
                    >
                      <Ban className="w-4 h-4 shrink-0" />
                      <span className="truncate">Don&apos;t recommend channel</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </article>
  );
});
