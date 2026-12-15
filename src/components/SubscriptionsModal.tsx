import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  ExternalLink,
  FileUp,
  Loader2,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  isChannelSubscribed,
  parseSubscriptionImportText,
  type SubscribedChannel,
} from '../lib/subscriptionsStore';

interface ChannelSearchResult {
  channelId: string;
  title: string;
  handle?: string;
  avatarUrl?: string;
  subscriberCount?: string;
}

interface SubscriptionsModalProps {
  open: boolean;
  onClose: () => void;
  accountLabel: string;
  subscribedChannels: SubscribedChannel[];
  onSubscribeChannel: (channel: Omit<SubscribedChannel, 'addedAt'>) => void;
  onUnsubscribeChannel: (channelIdOrTitle: string) => void;
  onImportChannels: (channels: SubscribedChannel[]) => void;
  onSelectChannel?: (channel: SubscribedChannel) => void;
  initialTab?: 'search' | 'import' | 'manage';
}

const QUICK_CHANNEL_SUGGESTIONS = [
  'Bhajan Marg',
  'T-Series',
  'CarryMinati',
  'Dhruv Rathee',
  'CodeWithHarry',
  'Technical Guruji',
  'Aaj Tak',
  'MKBHD',
];

export function SubscriptionsModal({
  open,
  onClose,
  accountLabel,
  subscribedChannels,
  onSubscribeChannel,
  onUnsubscribeChannel,
  onImportChannels,
  onSelectChannel,
  initialTab = 'search',
}: SubscriptionsModalProps) {
  const [tab, setTab] = useState<'search' | 'import' | 'manage'>(initialTab);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<ChannelSearchResult[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setImportFeedback(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const runChannelSearch = async (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setQuery(clean);
    setSearching(true);
    setHasSearched(true);
    try {
      const res = await fetch(`/api/youtube/channels/search?q=${encodeURIComponent(clean)}`);
      const data = (await res.json()) as { channels?: ChannelSearchResult[] };
      setResults(Array.isArray(data.channels) ? data.channels : []);
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleImportRawText = (text: string) => {
    const parsed = parseSubscriptionImportText(text);
    if (parsed.length === 0) {
      setImportFeedback(
        'No YouTube channels detected. Upload Google Takeout subscriptions.csv or paste @handles / YouTube channel links.'
      );
      return;
    }
    onImportChannels(parsed);
    setPasteText('');
    setImportFeedback(`Imported ${parsed.length} YouTube channel${parsed.length === 1 ? '' : 's'} into ${accountLabel}.`);
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      handleImportRawText(text);
    } catch {
      setImportFeedback('Could not read that file. Please select your YouTube subscriptions.csv or JSON export.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-5 bg-slate-950/60"
      role="dialog"
      aria-modal="true"
      aria-label="YouTube Subscriptions"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-zinc-800">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[#0F172A] dark:text-white truncate">
              YouTube Subscriptions
            </h2>
            <p className="text-xs text-slate-600 dark:text-zinc-400 truncate">
              Active profile: {accountLabel} · {subscribedChannels.length} channel
              {subscribedChannels.length === 1 ? '' : 's'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close subscriptions"
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 flex items-center justify-center text-slate-700 dark:text-zinc-200 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 px-4 sm:px-5 py-2.5 border-b border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/50">
          <button
            type="button"
            onClick={() => setTab('search')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              tab === 'search'
                ? 'bg-[#0F172A] dark:bg-white text-white dark:text-zinc-950'
                : 'text-slate-700 dark:text-zinc-300 hover:bg-slate-200/70 dark:hover:bg-zinc-800'
            }`}
          >
            Search Channels
          </button>
          <button
            type="button"
            onClick={() => setTab('import')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              tab === 'import'
                ? 'bg-[#0F172A] dark:bg-white text-white dark:text-zinc-950'
                : 'text-slate-700 dark:text-zinc-300 hover:bg-slate-200/70 dark:hover:bg-zinc-800'
            }`}
          >
            Import YouTube CSV
          </button>
          <button
            type="button"
            onClick={() => setTab('manage')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              tab === 'manage'
                ? 'bg-[#0F172A] dark:bg-white text-white dark:text-zinc-950'
                : 'text-slate-700 dark:text-zinc-300 hover:bg-slate-200/70 dark:hover:bg-zinc-800'
            }`}
          >
            Subscribed ({subscribedChannels.length})
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {tab === 'search' && (
            <div className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runChannelSearch(query);
                }}
                className="flex items-center gap-2"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search any YouTube channel or @handle..."
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-full border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-red-500/40"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searching || !query.trim()}
                  className="px-4 py-2.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
                >
                  {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                  <span>Find</span>
                </button>
              </form>

              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_CHANNEL_SUGGESTIONS.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => void runChannelSearch(name)}
                    className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 hover:bg-slate-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-300 transition-colors"
                  >
                    {name}
                  </button>
                ))}
              </div>

              {searching ? (
                <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-600 dark:text-zinc-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Searching live YouTube channels...</span>
                </div>
              ) : results.length > 0 ? (
                <div className="space-y-2">
                  {results.map((ch) => {
                    const subscribed = isChannelSubscribed(
                      subscribedChannels,
                      ch.channelId,
                      ch.title
                    );
                    return (
                      <div
                        key={ch.channelId}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-900/60"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {ch.avatarUrl ? (
                            <img
                              src={ch.avatarUrl}
                              alt={ch.title}
                              width={40}
                              height={40}
                              referrerPolicy="no-referrer"
                              className="w-10 h-10 rounded-full object-cover bg-zinc-800 shrink-0"
                            />
                          ) : (
                            <span className="w-10 h-10 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                              {ch.title.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[#0F172A] dark:text-white truncate">
                              {ch.title}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-zinc-400 truncate">
                              {[ch.handle, ch.subscriberCount].filter(Boolean).join(' · ') ||
                                'YouTube Channel'}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            subscribed
                              ? onUnsubscribeChannel(ch.channelId)
                              : onSubscribeChannel(ch)
                          }
                          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                            subscribed
                              ? 'bg-slate-200 dark:bg-zinc-800 text-slate-900 dark:text-white'
                              : 'bg-red-600 hover:bg-red-700 text-white'
                          }`}
                        >
                          {subscribed ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Subscribed</span>
                            </>
                          ) : (
                            <>
                              <Bell className="w-3.5 h-3.5" />
                              <span>Subscribe</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : hasSearched ? (
                <div className="py-8 text-center text-sm text-slate-600 dark:text-zinc-400">
                  No matching YouTube channels found for &ldquo;{query}&rdquo;. Try another channel name.
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/50 p-4 text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                  Search any YouTube creator above or tap a quick suggestion to subscribe immediately.
                  Every subscribed channel streams its real latest YouTube uploads directly with any Gmail account.
                </div>
              )}
            </div>
          )}

          {tab === 'import' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/70 p-4 space-y-2.5">
                <div className="text-sm font-bold text-[#0F172A] dark:text-white">
                  Import ALL your YouTube Subscriptions (Any Gmail, Zero 403 Error)
                </div>
                <ol className="text-xs text-slate-600 dark:text-zinc-400 space-y-1 list-decimal list-inside leading-relaxed">
                  <li>
                    Open Google Takeout for YouTube, keep only <strong>subscriptions</strong> selected, and download your <code>subscriptions.csv</code> file.
                  </li>
                  <li>
                    Tap <strong>Upload subscriptions.csv</strong> below (also supports NewPipe JSON exports).
                  </li>
                </ol>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <FileUp className="w-3.5 h-3.5" />
                    <span>Upload subscriptions.csv / JSON</span>
                  </button>
                  <a
                    href="https://takeout.google.com/takeout/custom/youtube"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-full bg-slate-200 hover:bg-slate-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <span>Open Google Takeout</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.json,.txt,text/csv,application/json"
                    onChange={(e) => void handleCsvFileChange(e)}
                    className="hidden"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300">
                  Or paste YouTube channel URLs, @handles, or CSV rows (one per line)
                </label>
                <textarea
                  rows={4}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={'https://www.youtube.com/@BhajanMarg\nhttps://www.youtube.com/channel/UCq-Fj5jknLsUf-MWSy4_brA\n@CodeWithHarry'}
                  className="w-full p-3 rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-red-500/40"
                />
                <button
                  type="button"
                  onClick={() => handleImportRawText(pasteText)}
                  disabled={!pasteText.trim()}
                  className="px-4 py-2 rounded-full bg-[#0F172A] dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Import Channels</span>
                </button>
              </div>

              {importFeedback && (
                <div className="rounded-xl px-3.5 py-2.5 text-xs font-medium bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200">
                  {importFeedback}
                </div>
              )}
            </div>
          )}

          {tab === 'manage' && (
            <div className="space-y-2">
              {subscribedChannels.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <div className="text-sm font-semibold text-[#0F172A] dark:text-white">
                    No subscribed channels yet
                  </div>
                  <p className="text-xs text-slate-600 dark:text-zinc-400">
                    Search any YouTube channel or import your YouTube subscriptions.csv to fill this feed.
                  </p>
                </div>
              ) : (
                subscribedChannels.map((ch) => (
                  <div
                    key={ch.channelId}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-900/60"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectChannel?.(ch);
                        onClose();
                      }}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left"
                    >
                      {ch.avatarUrl ? (
                        <img
                          src={ch.avatarUrl}
                          alt={ch.title}
                          width={38}
                          height={38}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-full object-cover bg-zinc-800 shrink-0"
                        />
                      ) : (
                        <span className="w-9 h-9 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                          {ch.title.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#0F172A] dark:text-white truncate">
                          {ch.title}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-zinc-400 truncate">
                          {[ch.handle, ch.subscriberCount].filter(Boolean).join(' · ') || 'Subscribed channel'}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onUnsubscribeChannel(ch.channelId)}
                      aria-label={`Unsubscribe from ${ch.title}`}
                      className="px-3 py-1.5 rounded-full text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 inline-flex items-center gap-1 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
