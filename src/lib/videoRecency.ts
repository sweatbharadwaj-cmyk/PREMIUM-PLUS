/**
 * Pure recency parser & sorter for YouTube video feeds.
 * Parses YouTube relative published strings ("45 minutes ago", "2 hours ago",
 * "Streamed 3 days ago", "2 weeks ago", "3 months ago", "6 years ago", "LIVE")
 * and sorts newest uploads strictly first while preserving relative order on ties.
 */

const UNIT_TO_MINUTES: Record<string, number> = {
  second: 1 / 60,
  seconds: 1 / 60,
  sec: 1 / 60,
  secs: 1 / 60,
  minute: 1,
  minutes: 1,
  min: 1,
  mins: 1,
  hour: 60,
  hours: 60,
  hr: 60,
  hrs: 60,
  day: 60 * 24,
  days: 60 * 24,
  week: 60 * 24 * 7,
  weeks: 60 * 24 * 7,
  wk: 60 * 24 * 7,
  wks: 60 * 24 * 7,
  month: 60 * 24 * 30,
  months: 60 * 24 * 30,
  mo: 60 * 24 * 30,
  mos: 60 * 24 * 30,
  year: 60 * 24 * 365,
  years: 60 * 24 * 365,
  yr: 60 * 24 * 365,
  yrs: 60 * 24 * 365,
};

export function parsePublishedAgeMinutes(publishedAt?: string, isLive?: boolean): number {
  if (isLive) return 0;
  const raw = (publishedAt || '').trim().toLowerCase();
  if (!raw) return Number.POSITIVE_INFINITY;
  if (raw === 'live' || raw.includes('watching') || raw.includes('live now')) return 0;
  if (raw.includes('just now') || raw.includes('moments ago')) return 0.1;

  const match = raw.match(
    /(\d+)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|wks?|months?|mos?|years?|yrs?)\b/
  );
  if (!match) return Number.POSITIVE_INFINITY;

  const qty = Number(match[1]);
  const unit = match[2];
  const factor = UNIT_TO_MINUTES[unit];
  if (!Number.isFinite(qty) || !factor) return Number.POSITIVE_INFINITY;
  return qty * factor;
}

export function sortVideosByRecency<T extends { publishedAt?: string; isLive?: boolean }>(
  items: T[]
): T[] {
  return items
    .map((item, index) => ({
      item,
      index,
      age: parsePublishedAgeMinutes(item.publishedAt, item.isLive),
    }))
    .sort((a, b) => {
      if (a.age !== b.age) return a.age - b.age;
      return a.index - b.index;
    })
    .map((entry) => entry.item);
}
