import { prepareViewing } from './viewing';
export { buildSessions, watchSummary, MAX_VIDEO_MS, SESSION_GAP_MS, TAIL_MS } from './viewing';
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
  groupedViews: boolean;
  watchSignals: WatchSignal[];
  scrollMeters: number;
  sessions: number;
  longestSession: Session | null;
  /** The longest session that started on the peak day, if any. */
  peakDaySession: Session | null;
  /** Like-to-watch ratio on one app, counted only inside its watch-history window. */
  likeRatio: { platform: Platform; watches: number; likes: number } | null;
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
  topHashtags: Ranked[];
  /** People you traded the most videos with in DMs (opt-in data only). */
  besties: Ranked[];
  /** Who you follow vs who follows you, on the app with the biggest following list. */
  followBack: {
    platform: Platform;
    following: number;
    followers: number;
    mutual: number;
    notBack: number;
    /** A few accounts you follow that don't follow you back, most recent first. */
    examples: string[];
  } | null;
  /** Topics the app thinks you're into (Instagram). */
  topics: string[];
  persona: Persona;
  /** The number that decided the persona, in plain words. */
  personaReason: string;
}

/** Revisits of the same video closer together than this count as one watch. */
export const REWATCH_GAP_MS = 30 * 60_000;
/** Kinds that reflect time in the feed (follows and your own posts don't). */
export const ENGAGED: ReadonlySet<Kind> = new Set([
  'watch',
  'like',
  'save',
  'share',
  'comment',
  'search',
  'hashtag',
]);
/** Authors on these are friends or followers, not creators you watch. */
const NOT_CREATORS: ReadonlySet<Kind> = new Set(['follow', 'follower', 'dm']);

/** Follow lists are a snapshot of now, so they use the whole dataset, not the chosen year. */
export function followBackReport(activities: readonly Activity[]): WrappedStats['followBack'] {
  let best: WrappedStats['followBack'] = null;
  for (const platform of ['tiktok', 'instagram'] as const) {
    const following = new Map<string, number>();
    const followers = new Set<string>();
    for (const a of activities) {
      if (a.platform !== platform || !a.author) continue;
      const key = a.author.toLowerCase();
      if (a.kind === 'follow') following.set(key, Math.max(following.get(key) ?? 0, a.at));
      else if (a.kind === 'follower') followers.add(key);
    }
    if (following.size === 0 || followers.size === 0) continue;
    if (best && best.following >= following.size) continue;
    const notBack = [...following].filter(([name]) => !followers.has(name));
    best = {
      platform,
      following: following.size,
      followers: followers.size,
      mutual: following.size - notBack.length,
      notBack: notBack.length,
      examples: notBack
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([name]) => name),
    };
  }
  return best;
}
/** One swipe ≈ one phone screen height. */
export const SWIPE_METERS = 0.15;

const DAY_MS = 86_400_000;

export function availableYears(activities: readonly Activity[]): number[] {
  return [...new Set(activities.map((a) => new Date(a.at).getFullYear()))].sort((a, b) => b - a);
}

/** Prefer broad local-day coverage over a short burst at the end of an export.
 * Years are newest first, so equal coverage keeps the more recent year. */
export function yearCoverage(activities: readonly Activity[], years: number[]) {
  const days = new Map(years.map((y) => [y, new Set<number>()]));
  const hasWatches = activities.some((a) => a.kind === 'watch');
  for (const a of activities) {
    if (hasWatches ? a.kind !== 'watch' : !ENGAGED.has(a.kind)) continue;
    const d = new Date(a.at);
    days.get(d.getFullYear())!.add(d.setHours(0, 0, 0, 0));
  }
  const preferred = years.reduce((best, y) =>
    days.get(y)!.size > days.get(best)!.size ? y : best,
  );
  return { preferred, days, hasWatches };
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

export interface WatchSignal {
  platform: Platform;
  first: number;
  last: number;
  days: number;
  records: number;
  linked: number;
  distinct: number;
  rapid: number;
  nearby: number;
  later: number;
  tied: number;
  limited: boolean;
  top: { url: string; count: number } | null;
}

export function calendarSpan(first: number, last: number) {
  return Math.round((startOfDay(last) - startOfDay(first)) / DAY_MS) + 1;
}

// Records within five seconds are ambiguous, not grounds for deleting a view.
// Keep one index per video. Allocate visit counters only for actual repeats.
export function analyzeWatches(watches: readonly Activity[]): WatchSignal[] {
  const signals: WatchSignal[] = [];
  for (const platform of ['tiktok', 'instagram'] as const) {
    const rows = watches.filter((a) => a.platform === platform).sort((a, b) => a.at - b.at);
    if (!rows.length) continue;
    const lastSeen = new Map<string, number>();
    const visits = new Map<string, { start: number; url: string; count: number }>();
    let linked = 0,
      rapid = 0,
      nearby = 0,
      later = 0,
      tied = 0;
    let top: WatchSignal['top'] = null;
    for (let i = 0; i < rows.length; i++) {
      const current = rows[i]!;
      if (rows[i - 1]?.at === current.at) tied++;
      if (!current.url) continue;
      linked++;
      const key = videoKey(current.url);
      const prev = lastSeen.get(key);
      lastSeen.set(key, i);
      if (prev === undefined) continue;
      const previous = rows[prev]!;
      const gap = current.at - previous.at;
      if (gap <= 5000) rapid++;
      else if (gap < REWATCH_GAP_MS) nearby++;
      else later++;
      // The existing ranking groups visits from the start of each 30-minute window.
      let visit = visits.get(key);
      if (!visit) {
        visit = { start: previous.at, url: previous.url!, count: 1 };
        visits.set(key, visit);
      }
      if (current.at - visit.start >= REWATCH_GAP_MS) {
        visit.start = current.at;
        visit.count++;
        if (!top || visit.count > top.count) top = { url: visit.url, count: visit.count };
      }
    }
    const first = rows[0]!.at,
      last = rows.at(-1)!.at;
    const limited =
      (rows.length >= 20 && 5 * tied >= rows.length) || (linked >= 20 && 10 * rapid >= linked);
    signals.push({
      platform,
      first,
      last,
      days: calendarSpan(first, last),
      records: rows.length,
      linked,
      distinct: lastSeen.size,
      rapid,
      nearby,
      later,
      tied,
      limited,
      top,
    });
  }
  return signals;
}

export function creatorRanks(rows: readonly Activity[], users: Dataset['usernames']) {
  const names: string[] = [];
  const mixed = new Set(rows.map((a) => a.platform)).size > 1;
  for (const a of rows) {
    if (!a.author || NOT_CREATORS.has(a.kind) || a.kind === 'post') continue;
    const name = a.author.toLowerCase();
    if (users[a.platform]?.toLowerCase() === name) continue;
    names.push(mixed ? name + ' · ' + (a.platform === 'instagram' ? 'IG' : 'TT') : name);
  }
  return topCounts(names, Infinity).map(({ value, count }) => ({ label: value, count }));
}

export function computeStats(dataset: Dataset, scope: Scope): WrappedStats {
  const acts =
    scope === 'all'
      ? dataset.activities
      : dataset.activities.filter((a) => new Date(a.at).getFullYear() === scope);

  const counts = Object.fromEntries(KINDS.map((k) => [k, 0])) as Record<Kind, number>;
  for (const a of acts) counts[a.kind]++;

  const watches = acts.filter((a) => a.kind === 'watch');
  const timeline = watches.length > 0 ? watches : acts.filter((a) => ENGAGED.has(a.kind));

  const platformSplit: Record<Platform, number> = { tiktok: 0, instagram: 0 };
  for (const a of acts) if (ENGAGED.has(a.kind)) platformSplit[a.platform]++;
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

  const view = prepareViewing(dataset.activities);
  const {
    sessions,
    minutes: watchMinutes,
    profiles,
  } = scope === 'all' ? view() : view(+new Date(scope, 0, 1), +new Date(scope + 1, 0, 1));
  let longestSession: Session | null = null;
  let peakDaySession: Session | null = null;

  for (const s of sessions) {
    if (!longestSession || s.minutes > longestSession.minutes) longestSession = s;
    if (
      peakDay &&
      startOfDay(s.start) === peakDay.date &&
      (!peakDaySession || s.minutes > peakDaySession.minutes)
    )
      peakDaySession = s;
  }

  let likeRatio: WrappedStats['likeRatio'] = null;
  for (const p of ['tiktok', 'instagram'] as const) {
    const mine = watches.filter((w) => w.platform === p);
    const window = span(mine);
    if (!window || (likeRatio && likeRatio.watches >= mine.length)) continue;
    const likes = acts.filter(
      (a) => a.platform === p && a.kind === 'like' && a.at >= window.first && a.at <= window.last,
    ).length;
    likeRatio = { platform: p, watches: mine.length, likes };
  }

  const n = timeline.length;
  const nightOwlShare = share(byHour, 0, 5, n);
  const weekendShare = n === 0 ? 0 : ((byWeekday[5] as number) + (byWeekday[6] as number)) / n;

  const topCreators = creatorRanks(acts, dataset.usernames).slice(0, 5);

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

  const watchSignals = analyzeWatches(watches);
  let mostRewatched: WrappedStats['mostRewatched'] = null;
  for (const signal of watchSignals) {
    if (signal.top && (!mostRewatched || signal.top.count > mostRewatched.count))
      mostRewatched = signal.top;
  }

  const streak = longestStreak([...perDay.keys()]);
  const { persona, reason: personaReason } = choosePersona({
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
    likes: counts.like,
    posts: counts.post,
    hashtags: counts.hashtag,
    commuteShare: share(byHour, 7, 9, n) + share(byHour, 17, 19, n),
    secondsPerVideo: counts.watch === 0 ? 0 : (watchMinutes * 60) / counts.watch,
    streakDays: streak.days,
  });

  const username = platforms.map((p) => dataset.usernames[p]).find(Boolean);

  const watchSpan = span(watches);
  const watchCoverage = watchSpan && {
    ...watchSpan,
    days: calendarSpan(watchSpan.first, watchSpan.last),
  };

  const stats: WrappedStats = {
    scope,
    platforms,
    platformSplit,
    watchCoverage,
    counts,
    total: acts.length,
    watchMinutes,
    watchSignals,
    groupedViews: profiles.some((p) => p.batched),
    scrollMeters: counts.watch * SWIPE_METERS,
    sessions: sessions.length,
    longestSession,
    peakDaySession,
    likeRatio,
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
    longestStreak: streak,
    nightOwlShare,
    topCreators,
    topSearches,
    topWords,
    topEmojis,
    mostRewatched,
    topHashtags: topCounts(
      acts.flatMap((a) =>
        a.kind === 'hashtag' && a.text
          ? [a.text.toLowerCase()]
          : a.kind === 'search' && a.text?.startsWith('#')
            ? [a.text.slice(1).toLowerCase()]
            : [],
      ),
      5,
    ).map(({ value, count }) => ({ label: value, count })),
    besties: topCounts(
      acts.filter((a) => a.kind === 'dm' && a.author).map((a) => a.author as string),
      3,
    ).map(({ value, count }) => ({ label: value, count })),
    followBack: dataset.skippedFiles ? null : followBackReport(dataset.activities),
    topics: (dataset.topics ?? []).slice(0, 12),
    persona,
    personaReason,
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
