import type { Ranked, WrappedStats } from '../stats/compute';
import {
  MONTHS,
  WEEKDAYS,
  WEEKDAYS_SHORT,
  distance,
  distanceComparison,
  formatDate,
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
  | { type: 'clock'; values: number[]; highlight: number; label: string }
  | { type: 'ranked'; items: Ranked[] }
  | { type: 'grid'; items: Array<{ label: string; value: number }> }
  | { type: 'emojis'; items: string[] }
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
  /** Special layouts: a holographic card reveal for the big moment. */
  variant?: 'reveal';
  /** Confetti! */
  celebrate?: boolean;
}

const PLATFORM_LABEL = { tiktok: 'TikTok', instagram: 'Instagram Reels' } as const;

/** Apps often export only part of your watch history; say so instead of under-counting silently. */
export function coverageNote(s: WrappedStats): string {
  const c = s.watchCoverage;
  if (!c || s.scope === 'all' || c.days >= 300) return '';
  return ` Your export’s watch history only covers ${formatDate(c.first)} to ${formatDate(c.last)}, so the real number is likely higher.`;
}

export const scopeLabel = (s: WrappedStats): string =>
  s.scope === 'all' ? 'All time' : String(s.scope);

export function buildSlides(s: WrappedStats): Slide[] {
  const slides: Omit<Slide, 'theme'>[] = [];
  const hasWatches = s.counts.watch > 0;
  const noun = hasWatches ? 'video' : 'interaction';

  slides.push({
    id: 'intro',
    eyebrow: `Scrollback · ${scopeLabel(s)}`,
    bigText: s.username ? `Hey @${s.username}` : 'Hey you.',
    title: 'Ready to relive your year in scroll?',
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
    slides.push({
      id: 'time',
      eyebrow: 'Time in the feed',
      big: { value: t.value },
      title: `${t.unit} of scrolling`,
      body: `${watchComparison(s.watchMinutes)} (Estimated from the gaps between videos.)`,
    });
    const d = distance(s.scrollMeters);
    slides.push({
      id: 'distance',
      eyebrow: 'Your thumb traveled',
      big: { value: d.value, decimals: d.decimals },
      title: d.unit,
      body: distanceComparison(s.scrollMeters),
    });
  }

  slides.push({
    id: 'hour',
    eyebrow: 'Your golden hour',
    bigText: formatHour(s.topHour),
    title: 'is when you scrolled the most',
    body:
      s.nightOwlShare >= 0.1
        ? `${percent(s.nightOwlShare)} of your scrolling happened between midnight and 5 AM. We see you.`
        : 'You mostly kept your scrolling to waking hours. Respect.',
    visual: { type: 'clock', values: s.byHour, highlight: s.topHour, label: formatHour(s.topHour) },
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
    const session = s.longestSession;
    slides.push({
      id: 'peak-day',
      eyebrow: 'Your biggest day',
      bigText: formatDate(s.peakDay.date),
      title: `${plural(s.peakDay.count, noun)} in a single day`,
      body:
        session && session.videos > 1
          ? `Your longest session lasted ${formatDuration(session.minutes)}: ${plural(session.videos, 'video')} without looking up.`
          : 'What happened that day? Only you know.',
    });
  }

  if (s.longestStreak.days >= 3) {
    slides.push({
      id: 'streak',
      eyebrow: 'Showing up',
      big: { value: s.longestStreak.days },
      title: 'day streak',
      body: `From ${formatDate(s.longestStreak.start)} to ${formatDate(s.longestStreak.end)}, you never missed a day.`,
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
        hasWatches && s.counts.like > 0
          ? `You liked 1 in every ${formatInt(Math.max(1, s.counts.watch / s.counts.like))} videos you saw.`
          : 'You made your mark.',
      visual: { type: 'grid', items: engagement },
    });
  }

  if (s.topCreators.length > 0) {
    slides.push({
      id: 'creators',
      eyebrow: 'Your top creators',
      bigText: `@${(s.topCreators[0] as Ranked).label}`,
      title: 'had your heart this year',
      visual: { type: 'ranked', items: s.topCreators },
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

  slides.push({
    id: 'persona',
    eyebrow: 'Your scroll personality',
    bigText: s.persona.title,
    title: s.persona.tagline,
    body: s.persona.description,
    variant: 'reveal',
    celebrate: true,
  });

  slides.push({ id: 'summary', eyebrow: `Scrollback · ${scopeLabel(s)}` });

  return slides.map((slide, i) => ({ ...slide, theme: THEMES[i % THEMES.length] as Theme }));
}
