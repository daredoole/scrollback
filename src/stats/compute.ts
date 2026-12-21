import { emojis, topCounts, words } from '../lib/text';
import { KINDS, type Activity, type Dataset, type Kind, type Platform } from '../types';
import { choosePersona, type Persona } from './persona';

export type Scope = number | 'all';

export interface Ranked {
  label: string;
  count: number;
}

export interface Session {
  start: number;
  end: number;
  videos: number;
  minutes: number;
}

export interface WrappedStats {
  scope: Scope;
  platforms: Platform[];
  /** Share of everything you did, per app. */
  platformSplit: Record<Platform, number>;
  /** First and last watch inside the scope: exports often hold only part of the year. */
  watchCoverage: { first: number; last: number; days: number } | null;
  username?: string;
  counts: Record<Kind, number>;
  total: number;
  watchMinutes: number;
  scrollMeters: number;
  sessions: number;
  longestSession: Session | null;
  activeDays: number;
  avgPerActiveDay: number;
  byHour: number[];
  /** Monday first. */
  byWeekday: number[];
  byMonth: number[];
  topHour: number;
  topWeekday: number;
  topMonth: number;
  peakDay: { date: number; count: number } | null;
  /** Activity per local day, oldest first. */
  daily: Array<{ date: number; count: number }>;
  longestStreak: { days: number; start: number; end: number };
  nightOwlShare: number;
  topCreators: Ranked[];
  topSearches: Ranked[];
  topWords: Ranked[];
  topEmojis: Ranked[];
  mostRewatched: { url: string; count: number } | null;
  persona: Persona;
}

/** Viewing breaks longer than this start a new session. */
export const SESSION_GAP_MS = 10 * 60_000;
/** A single video never counts for more than this, even if you paused. */
export const MAX_VIDEO_MS = 3 * 60_000;
/** Assumed time spent on the last video of a session. */
export const TAIL_MS = 20_000;
/** One swipe ≈ one phone screen height. */
export const SWIPE_METERS = 0.15;

const DAY_MS = 86_400_000;

export function availableYears(activities: readonly Activity[]): number[] {
  return [...new Set(activities.map((a) => new Date(a.at).getFullYear()))].sort((a, b) => b - a);
}

export function startOfDay(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Min/max without spreading (exports can hold hundreds of thousands of rows). */
export function span(items: readonly Activity[]): { first: number; last: number } | null {
  if (items.length === 0) return null;
  let first = Infinity;
  let last = -Infinity;
  for (const { at } of items) {
    if (at < first) first = at;
    if (at > last) last = at;
  }
  return { first, last };
}

const argmax = (values: number[]): number =>
  values.reduce((best, v, i, arr) => (v > (arr[best] as number) ? i : best), 0);

export function buildSessions(times: readonly number[]): Session[] {
  const sessions: Session[] = [];
  let current: Session | null = null;
  let ms = 0;
  for (const t of times) {
    if (current && t - current.end <= SESSION_GAP_MS) {
      ms += Math.min(t - current.end, MAX_VIDEO_MS);
      current.end = t;
      current.videos++;
    } else {
      if (current) current.minutes = (ms + TAIL_MS) / 60_000;
      current = { start: t, end: t, videos: 1, minutes: 0 };
      ms = 0;
      sessions.push(current);
    }
  }
  if (current) current.minutes = (ms + TAIL_MS) / 60_000;
  return sessions;
}

export function longestStreak(dayStarts: readonly number[]): {
  days: number;
  start: number;
  end: number;
} {
  const days = [...new Set(dayStarts)].sort((a, b) => a - b);
  let best = { days: 0, start: 0, end: 0 };
  let runStart = 0;
  let run = 0;
  days.forEach((day, i) => {
    const prev = days[i - 1];
    if (prev !== undefined && Math.round((day - prev) / DAY_MS) === 1) run++;
    else {
      run = 1;
      runStart = day;
    }
    if (run > best.days) best = { days: run, start: runStart, end: day };
  });
  return best;
}

function share(hours: number[], from: number, to: number, total: number): number {
  if (total === 0) return 0;
  let sum = 0;
  for (let h = from; h < to; h++) sum += hours[h] as number;
  return sum / total;
}

function videoKey(url: string): string {
  return /\/video\/(\d+)/.exec(url)?.[1] ?? /\/(?:reel|p)\/([\w-]+)/.exec(url)?.[1] ?? url;
}

export function computeStats(dataset: Dataset, scope: Scope): WrappedStats {
  const acts =
    scope === 'all'
      ? dataset.activities
      : dataset.activities.filter((a) => new Date(a.at).getFullYear() === scope);

  const counts = Object.fromEntries(KINDS.map((k) => [k, 0])) as Record<Kind, number>;
  for (const a of acts) counts[a.kind]++;

  const watches = acts.filter((a) => a.kind === 'watch');
  const timeline = watches.length > 0 ? watches : acts;

  const platformSplit: Record<Platform, number> = { tiktok: 0, instagram: 0 };
  for (const a of acts) platformSplit[a.platform]++;
  const platforms = (['tiktok', 'instagram'] as const).filter((p) =>
    acts.some((a) => a.platform === p),
  );

  const byHour = new Array<number>(24).fill(0);
  const byWeekday = new Array<number>(7).fill(0);
  const byMonth = new Array<number>(12).fill(0);
  const perDay = new Map<number, number>();
  for (const a of timeline) {
    const d = new Date(a.at);
    byHour[d.getHours()]!++;
    byWeekday[(d.getDay() + 6) % 7]!++;
    byMonth[d.getMonth()]!++;
    const day = startOfDay(a.at);
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
  }

  let peakDay: WrappedStats['peakDay'] = null;
  for (const [date, count] of perDay) {
    if (!peakDay || count > peakDay.count) peakDay = { date, count };
  }

  const sessions = buildSessions(watches.map((w) => w.at).sort((a, b) => a - b));
  let longestSession: Session | null = null;
  let watchMinutes = 0;
  for (const s of sessions) {
    watchMinutes += s.minutes;
    if (!longestSession || s.minutes > longestSession.minutes) longestSession = s;
  }

  const n = timeline.length;
  const nightOwlShare = share(byHour, 0, 5, n);
  const weekendShare = n === 0 ? 0 : ((byWeekday[5] as number) + (byWeekday[6] as number)) / n;

  const creatorSource = acts.filter((a) => a.author && a.kind !== 'follow');
  const topCreators = topCounts(
    creatorSource.map((a) => a.author as string),
    5,
  ).map(({ value, count }) => ({ label: value, count }));

  const searches = acts.filter((a) => a.kind === 'search' && a.text);
  const topSearches = topCounts(
    searches.map((a) => (a.text as string).toLowerCase()),
    5,
  ).map(({ value, count }) => ({ label: value, count }));

  const textBlob = acts
    .filter((a) => (a.kind === 'search' || a.kind === 'comment') && a.text)
    .map((a) => a.text as string);
  const topWords = topCounts(textBlob.flatMap(words), 8).map(({ value, count }) => ({
    label: value,
    count,
  }));
  const topEmojis = topCounts(
    acts.filter((a) => a.kind === 'comment' && a.text).flatMap((a) => emojis(a.text as string)),
    5,
  ).map(({ value, count }) => ({ label: value, count }));

  const urls = new Map<string, string>();
  const rewatch = topCounts(
    watches
      .filter((w) => w.url)
      .map((w) => {
        const key = videoKey(w.url as string);
        if (!urls.has(key)) urls.set(key, w.url as string);
        return key;
      }),
    1,
  )[0];
  const mostRewatched =
    rewatch && rewatch.count > 1
      ? { url: urls.get(rewatch.value) as string, count: rewatch.count }
      : null;

  const persona = choosePersona({
    nightOwlShare,
    earlyBirdShare: share(byHour, 5, 9, n),
    lunchShare: share(byHour, 11, 14, n),
    weekendShare,
    longestSessionMinutes: longestSession?.minutes ?? 0,
    watches: counts.watch,
    saves: counts.save,
    social: counts.share + counts.comment,
    searches: counts.search,
    total: acts.length,
  });

  const username = platforms.map((p) => dataset.usernames[p]).find(Boolean);

  const watchSpan = span(watches);
  const watchCoverage = watchSpan && {
    ...watchSpan,
    days: Math.round((startOfDay(watchSpan.last) - startOfDay(watchSpan.first)) / DAY_MS) + 1,
  };

  const stats: WrappedStats = {
    scope,
    platforms,
    platformSplit,
    watchCoverage,
    counts,
    total: acts.length,
    watchMinutes,
    scrollMeters: counts.watch * SWIPE_METERS,
    sessions: sessions.length,
    longestSession,
    activeDays: perDay.size,
    avgPerActiveDay: perDay.size === 0 ? 0 : n / perDay.size,
    byHour,
    byWeekday,
    byMonth,
    topHour: argmax(byHour),
    topWeekday: argmax(byWeekday),
    topMonth: argmax(byMonth),
    peakDay,
    daily: [...perDay].map(([date, count]) => ({ date, count })).sort((a, b) => a.date - b.date),
    longestStreak: longestStreak([...perDay.keys()]),
    nightOwlShare,
    topCreators,
    topSearches,
    topWords,
    topEmojis,
    mostRewatched,
    persona,
  };
  if (username) stats.username = username;
  return stats;
}

export interface PlatformCoverage {
  platform: Platform;
  total: number;
  first: number;
  last: number;
  watchFirst?: number;
  watchLast?: number;
}

/** What each export actually contains, so the UI can be honest about gaps. */
export function coverageByPlatform(activities: readonly Activity[]): PlatformCoverage[] {
  const out: PlatformCoverage[] = [];
  for (const platform of ['tiktok', 'instagram'] as const) {
    const mine = activities.filter((a) => a.platform === platform);
    if (mine.length === 0) continue;
    const all = span(mine) as { first: number; last: number };
    const watched = span(mine.filter((a) => a.kind === 'watch'));
    const entry: PlatformCoverage = { platform, total: mine.length, ...all };
    if (watched) {
      entry.watchFirst = watched.first;
      entry.watchLast = watched.last;
    }
    out.push(entry);
  }
  return out;
}
