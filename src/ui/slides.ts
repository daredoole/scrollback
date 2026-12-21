import type { Ranked, WrappedStats } from '../stats/compute';
import { roastFor } from './roasts';
import {
  MONTHS,
  WEEKDAYS,
  WEEKDAYS_SHORT,
  distance,
  distanceComparison,
  formatDate,
  formatDecimal,
  formatDuration,
  formatHour,
  formatInt,
  hostLabel,
  percent,
  plural,
  watchComparison,
  watchTime,
} from './format';

export type Theme =
  'violet' | 'sunset' | 'ocean' | 'lime' | 'rose' | 'midnight' | 'gold' | 'aurora';

export const THEMES: readonly Theme[] = [
  'violet',
  'sunset',
  'ocean',
  'lime',
  'rose',
  'midnight',
  'gold',
  'aurora',
];

export type Visual =
  | { type: 'bars'; values: number[]; labels: string[]; highlight: number }
  | { type: 'clock'; values: number[]; highlight: number; label: string; sub: string }
  | { type: 'ring'; share: number; label: string; caption: string }
  | { type: 'measure'; kind: 'tower' | 'field' | 'medal'; count: number; caption: string }
  | { type: 'calendar'; title: string; offset: number; counts: number[]; highlight: number }
  | { type: 'year'; months: Array<{ label: string; counts: number[]; hot: boolean[] }> }
  | { type: 'ranked'; items: Ranked[] }
  | { type: 'grid'; items: Array<{ label: string; value: number }> }
  | { type: 'emojis'; items: string[] }
  | { type: 'chips'; items: string[] }
  | { type: 'split'; items: Array<{ label: string; value: number; share: number }> }
  | { type: 'link'; url: string; label: string };

export interface BigNumber {
  value: number;
  decimals?: number;
  suffix?: string;
}

export interface Slide {
  id: string;
  theme: Theme;
  eyebrow: string;
  /** Huge animated number… */
  big?: BigNumber;
  /** …or huge text. */
  bigText?: string;
  title?: string;
  body?: string;
  visual?: Visual;
  /** A cheeky one-liner, or for the persona the plain-words reason it was picked. */
  quip?: string;
  /** Special layouts: a holographic card reveal for the big moment. */
  variant?: 'reveal';
  /** Confetti! */
  celebrate?: boolean;
}

const PLATFORM_LABEL = { tiktok: 'TikTok', instagram: 'Instagram Reels' } as const;

/** Apps often export only part of your watch history; say so instead of under-counting silently. */
export function coverageNote(s: WrappedStats): string {
  const c = s.watchCoverage;
  if (!c) return '';
  if (s.scope === 'all')
    return ` Counted from the watch history in your export: ${formatDate(c.first, true)} to ${formatDate(c.last, true)}.`;
  if (c.days >= 300) return '';
  return ` Your export’s watch history only covers ${formatDate(c.first)} to ${formatDate(c.last)}, so the real number is likely higher.`;
}

export const scopeLabel = (s: WrappedStats): string =>
  s.scope === 'all' ? 'All time' : String(s.scope);

type Draft = Omit<Slide, 'theme'>;

/** Most icons a measure visual draws, per kind; beyond this the caption says so. */
export const MEASURE_MAX = { tower: 8, field: 9, medal: 12 } as const;

/** Thumb distance drawn in the same unit the comparison sentence uses. */
export function distanceVisual(meters: number): Visual | undefined {
  const [kind, size, unit] =
    meters >= 42_195
      ? (['medal', 42_195, '1 medal = 1 marathon, 42.2 km'] as const)
      : meters >= 828
        ? (['tower', 828, '1 tower = the world’s tallest, 828 m'] as const)
        : meters >= 100
          ? (['field', 100, '1 field = 100 m'] as const)
          : [];
  if (!kind) return undefined;
  const count = meters / size;
  return {
    type: 'measure',
    kind,
    count,
    caption: count > MEASURE_MAX[kind] ? `${unit} · first ${MEASURE_MAX[kind]} shown` : unit,
  };
}

const dayKey = (y: number, m: number, d: number): number => new Date(y, m, d).getTime();
const daysIn = (y: number, m: number): number => new Date(y, m + 1, 0).getDate();

/** The month of your biggest day, as a heat-map calendar. */
export function monthCalendar(date: number, perDay: ReadonlyMap<number, number>): Visual {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = d.getMonth();
  return {
    type: 'calendar',
    title: `${MONTHS[m]} ${y}`,
    offset: (new Date(y, m, 1).getDay() + 6) % 7,
    counts: Array.from({ length: daysIn(y, m) }, (_, i) => perDay.get(dayKey(y, m, i + 1)) ?? 0),
    highlight: d.getDate() - 1,
  };
}

/** Twelve months of days as dots, with the longest streak lit up. */
export function yearInDots(s: WrappedStats, perDay: ReadonlyMap<number, number>): Visual {
  const end =
    typeof s.scope === 'number' ? new Date(s.scope, 11, 1) : new Date(s.longestStreak.end);
  const { start, end: last } = s.longestStreak;
  return {
    type: 'year',
    months: Array.from({ length: 12 }, (_, k) => {
      const first = new Date(end.getFullYear(), end.getMonth() - 11 + k, 1);
      const y = first.getFullYear();
      const m = first.getMonth();
      const keys = Array.from({ length: daysIn(y, m) }, (_, i) => dayKey(y, m, i + 1));
      return {
        label: (MONTHS[m] as string).charAt(0),
        counts: keys.map((t) => perDay.get(t) ?? 0),
        hot: keys.map((t) => t >= start && t <= last),
      };
    }),
  };
}

export function buildSlides(s: WrappedStats): Slide[] {
  const slides: Draft[] = [];
  const perDay = new Map(s.daily.map((d) => [d.date, d.count]));
  const hasWatches = s.counts.watch > 0;
  const noun = hasWatches ? 'video' : 'interaction';

  slides.push({
    id: 'intro',
    eyebrow: `Scrollback · ${scopeLabel(s)}`,
    bigText: s.username ? `Hey @${s.username}` : 'Hey you.',
    title:
      s.scope === 'all' ? 'Ready to relive it all?' : `Ready to relive your ${s.scope} in scroll?`,
    body: `${s.platforms.map((p) => PLATFORM_LABEL[p]).join(' + ')} · ${plural(s.total, 'moment')} analyzed`,
  });

  if (hasWatches) {
    slides.push({
      id: 'watched',
      eyebrow: 'You watched',
      big: { value: s.counts.watch },
      title: s.counts.watch === 1 ? 'video' : 'videos',
      body: `About ${formatInt(s.avgPerActiveDay)} a day on the ${plural(s.activeDays, 'day')} you showed up.${coverageNote(s)}`,
    });
    const t = watchTime(s.watchMinutes);
    const timeSlide: Draft = {
      id: 'time',
      eyebrow: 'Time in the feed',
      big: { value: t.value },
      title: `${t.unit} of scrolling`,
      body: `${watchComparison(s.watchMinutes)} (Estimated from the gaps between videos.)`,
    };
    slides.push(timeSlide);
    if (s.watchCoverage) {
      const c = s.watchCoverage;
      const share = Math.min(1, s.watchMinutes / (c.days * 1440));
      timeSlide.visual = {
        type: 'ring',
        share,
        label: share < 0.1 ? `${formatDecimal(share * 100)}%` : percent(share),
        caption: `of every minute, day and night, from ${formatDate(c.first)} to ${formatDate(c.last)}`,
      };
    }
    const d = distance(s.scrollMeters);
    slides.push({
      id: 'distance',
      eyebrow: 'Your thumb traveled',
      big: { value: d.value, decimals: d.decimals },
      title: d.unit,
      body: distanceComparison(s.scrollMeters),
      visual: distanceVisual(s.scrollMeters),
    });
  }

  slides.push({
    id: 'hour',
    eyebrow: 'Your golden hour',
    bigText: formatHour(s.topHour),
    title: hasWatches ? 'is when you scrolled the most' : 'is when you were most active',
    body:
      s.nightOwlShare >= 0.1
        ? `${percent(s.nightOwlShare)} of your ${hasWatches ? 'scrolling' : 'activity'} happened between midnight and 5 AM. We see you.`
        : `You mostly kept your ${hasWatches ? 'scrolling' : 'activity'} to waking hours. Respect.`,
    visual: {
      type: 'clock',
      values: s.byHour,
      highlight: s.topHour,
      label: percent(
        (s.byHour[s.topHour] as number) /
          Math.max(
            1,
            s.byHour.reduce((a, b) => a + b, 0),
          ),
      ),
      sub: `at ${formatHour(s.topHour)}`,
    },
  });

  slides.push({
    id: 'weekday',
    eyebrow: 'Favorite day',
    bigText: `${WEEKDAYS[s.topWeekday]}s`,
    title: 'just hit different',
    visual: { type: 'bars', values: s.byWeekday, labels: WEEKDAYS_SHORT, highlight: s.topWeekday },
  });

  if (s.byMonth.filter((v) => v > 0).length > 1) {
    slides.push({
      id: 'month',
      eyebrow: 'Peak season',
      bigText: MONTHS[s.topMonth] as string,
      title: 'was your biggest month',
      visual: {
        type: 'bars',
        values: s.byMonth,
        labels: MONTHS.map((m) => m.charAt(0)),
        highlight: s.topMonth,
      },
    });
  }

  if (s.peakDay) {
    const session = s.peakDaySession;
    slides.push({
      id: 'peak-day',
      eyebrow: 'Your biggest day',
      bigText: formatDate(s.peakDay.date),
      title: `${plural(s.peakDay.count, noun)} in a single day`,
      body:
        session && session.videos > 1
          ? `Your longest run that day lasted ${formatDuration(session.minutes)}: ${plural(session.videos, 'video')} with no break longer than 10 minutes.`
          : 'What happened that day? Only you know.',
      visual: monthCalendar(s.peakDay.date, perDay),
    });
  }

  if (s.longestStreak.days >= 3) {
    slides.push({
      id: 'streak',
      eyebrow: 'Showing up',
      big: { value: s.longestStreak.days },
      title: 'day streak',
      body: `From ${formatDate(s.longestStreak.start)} to ${formatDate(s.longestStreak.end)}, you never missed a day.`,
      visual: yearInDots(s, perDay),
    });
  }

  const engagement = [
    { label: 'Liked', value: s.counts.like },
    { label: 'Saved', value: s.counts.save },
    { label: 'Shared', value: s.counts.share },
    { label: 'Commented', value: s.counts.comment },
  ];
  if (engagement.some((e) => e.value > 0)) {
    slides.push({
      id: 'engagement',
      eyebrow: 'Beyond the scroll',
      bigText: 'You didn’t just watch.',
      body:
        s.likeRatio && s.likeRatio.likes > 0
          ? `${s.platforms.length > 1 ? `On ${PLATFORM_LABEL[s.likeRatio.platform]}, you` : 'You'} liked 1 in every ${formatInt(Math.max(1, s.likeRatio.watches / s.likeRatio.likes))} videos you watched.`
          : 'You made your mark.',
      visual: { type: 'grid', items: engagement },
    });
  }

  if (s.topCreators.length > 0) {
    slides.push({
      id: 'creators',
      eyebrow: 'Your top creators',
      bigText: `@${(s.topCreators[0] as Ranked).label}`,
      title: s.scope === 'all' ? 'had your heart, all time' : `had your heart in ${s.scope}`,
      body: 'Ranked by how often you liked, saved, commented on or watched their posts.',
      visual: { type: 'ranked', items: s.topCreators },
    });
  }

  if (s.besties.length > 0) {
    const top = s.besties[0] as Ranked;
    slides.push({
      id: 'bestie',
      eyebrow: 'Your video bestie',
      bigText: top.label,
      title: `${plural(top.count, 'video')} traded in DMs`,
      body: 'Counted from the video links in your one-to-one chats. Message text was never read into the story.',
      visual: { type: 'ranked', items: s.besties },
    });
  }

  if (s.mostRewatched) {
    slides.push({
      id: 'rewatched',
      eyebrow: 'On repeat',
      big: { value: s.mostRewatched.count, suffix: '×' },
      title: 'you watched the very same video',
      body: 'Some things are just that good.',
      visual: { type: 'link', url: s.mostRewatched.url, label: hostLabel(s.mostRewatched.url) },
    });
  }

  if (s.topSearches.length > 0) {
    slides.push({
      id: 'searches',
      eyebrow: 'You went looking for',
      bigText: `“${(s.topSearches[0] as Ranked).label}”`,
      title:
        s.counts.search > 1
          ? `and ${plural(s.counts.search - 1, 'other search', 'other searches')}`
          : undefined,
      visual: { type: 'ranked', items: s.topSearches },
    });
  }

  if (s.topHashtags.length > 0) {
    const top = s.topHashtags[0] as Ranked;
    slides.push({
      id: 'hashtags',
      eyebrow: 'Your hashtags',
      bigText: `#${top.label}`,
      title: 'was the tag you kept coming back to',
      visual: {
        type: 'ranked',
        items: s.topHashtags.map((h) => ({ label: `#${h.label}`, count: h.count })),
      },
    });
  }

  if (s.topEmojis.length > 0) {
    slides.push({
      id: 'emojis',
      eyebrow: 'Your comment vibe',
      bigText: (s.topEmojis[0] as Ranked).label,
      title: `used ${plural((s.topEmojis[0] as Ranked).count, 'time')} in your comments`,
      visual: { type: 'emojis', items: s.topEmojis.map((e) => e.label) },
    });
  }

  if (s.platforms.length === 2) {
    const total = s.platformSplit.tiktok + s.platformSplit.instagram;
    slides.push({
      id: 'split',
      eyebrow: 'Platform split',
      bigText: s.platformSplit.tiktok >= s.platformSplit.instagram ? 'Team TikTok' : 'Team Reels',
      title: 'but you kept a foot in both worlds',
      body: 'Share of everything you watched, liked, saved, shared, searched and commented.',
      visual: {
        type: 'split',
        items: (['tiktok', 'instagram'] as const).map((p) => ({
          label: PLATFORM_LABEL[p],
          value: s.platformSplit[p],
          share: s.platformSplit[p] / total,
        })),
      },
    });
  }

  if (s.topics.length > 0) {
    slides.push({
      id: 'topics',
      eyebrow: 'The algorithm thinks you’re into',
      bigText: s.topics[0] as string,
      title: s.topics.length > 1 ? `and ${plural(s.topics.length - 1, 'other topic')}` : undefined,
      body: 'Straight from the interest topics in your Instagram export. Agree?',
      visual: { type: 'chips', items: s.topics.slice(1, 10) },
    });
  }

  if (s.followBack && s.followBack.notBack > 0) {
    const f = s.followBack;
    slides.push({
      id: 'follow-back',
      eyebrow: 'The follow-back report',
      big: { value: f.notBack },
      title:
        f.notBack === 1
          ? 'account you follow doesn’t follow you back'
          : 'accounts you follow don’t follow you back',
      body: `On ${PLATFORM_LABEL[f.platform].replace(' Reels', '')} you follow ${formatInt(f.following)} and ${formatInt(f.mutual)} follow you back. Most recent: ${f.examples.map((e) => `@${e}`).join(', ')}.`,
    });
  }

  slides.push({
    id: 'persona',
    eyebrow: 'Your scroll personality',
    bigText: s.persona.title,
    title: s.persona.tagline,
    body: s.persona.description,
    quip: `Why: ${s.personaReason}`,
    variant: 'reveal',
    celebrate: true,
  });

  slides.push({ id: 'summary', eyebrow: `Scrollback · ${scopeLabel(s)}` });

  for (const slide of slides) {
    const roast = slide.quip ?? roastFor(slide.id, s);
    if (roast) slide.quip = roast;
  }

  return slides.map((slide, i) => ({ ...slide, theme: THEMES[i % THEMES.length] as Theme }));
}
