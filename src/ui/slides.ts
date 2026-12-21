import type { Ranked, WrappedStats } from '../stats/compute';
import { roastFor } from './roasts';
import { t } from '../i18n';
import {
  distance,
  distanceComparison,
  formatDate,
  formatDecimal,
  formatDuration,
  formatHour,
  formatInt,
  formatMonthYear,
  hostLabel,
  months,
  monthsShort,
  percent,
  watchComparison,
  weekdays,
  weekdaysShort,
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
  emblem?: string;
  variant?: 'reveal';
  /** Confetti! */
  celebrate?: boolean;
}

const platformLabel = (p: 'tiktok' | 'instagram'): string =>
  t(p === 'tiktok' ? 'platform.tiktok' : 'platform.instagram');

/** Apps often export only part of your watch history; say so instead of under-counting silently. */
export function coverageNote(s: WrappedStats): string {
  const c = s.watchCoverage;
  if (!c) return '';
  if (s.scope === 'all')
    return t('coverage.all', { from: formatDate(c.first, true), to: formatDate(c.last, true) });
  if (c.days >= 300) return '';
  return t('coverage.partial', { from: formatDate(c.first), to: formatDate(c.last) });
}

export function scopeLabel(s: WrappedStats): string {
  const label = s.scope === 'all' ? t('scope.all') : String(s.scope);
  return s.watchSignals.some((p) => p.days < 300) ? label + ' · ' + t('signal.partial') : label;
}

type Draft = Omit<Slide, 'theme'>;

/** Most icons a measure visual draws, per kind; beyond this the caption says so. */
export const MEASURE_MAX = { tower: 8, field: 9, medal: 12 } as const;

/** Thumb distance drawn in the same unit the comparison sentence uses. */
export function distanceVisual(meters: number): Visual | undefined {
  const [kind, size, unit] =
    meters >= 42_195
      ? (['medal', 42_195, t('measure.medal')] as const)
      : meters >= 828
        ? (['tower', 828, t('measure.tower')] as const)
        : meters >= 100
          ? (['field', 100, t('measure.field')] as const)
          : [];
  if (!kind) return undefined;
  const count = meters / size;
  return {
    type: 'measure',
    kind,
    count,
    caption:
      count > MEASURE_MAX[kind]
        ? t('measure.firstShown', { caption: unit, n: MEASURE_MAX[kind] })
        : unit,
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
    title: formatMonthYear(new Date(y, m, 1).getTime()),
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
  const initials = monthsShort();
  return {
    type: 'year',
    months: Array.from({ length: 12 }, (_, k) => {
      const first = new Date(end.getFullYear(), end.getMonth() - 11 + k, 1);
      const y = first.getFullYear();
      const m = first.getMonth();
      const keys = Array.from({ length: daysIn(y, m) }, (_, i) => dayKey(y, m, i + 1));
      return {
        label: initials[m] as string,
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
  const limited = s.watchSignals.some((p) => p.limited);
  const partial = s.watchSignals.some((p) => p.days < 300);
  const windowLabel =
    s.watchSignals.length === 1 && partial
      ? t('signal.window', { days: t('unit.day', { count: s.watchSignals[0]!.days }) })
      : t('signal.partial');

  slides.push({
    id: 'intro',
    eyebrow: t('intro.eyebrow', { scope: scopeLabel(s) }),
    bigText: s.username ? t('intro.hey', { user: s.username }) : t('intro.heyYou'),
    title:
      s.scope === 'all' ? t('intro.titleAll') : t('intro.titleYear', { year: String(s.scope) }),
    body: t('intro.body', {
      platforms: s.platforms.map(platformLabel).join(' + '),
      moments: t('ready.moments', { count: s.total }),
    }),
  });

  if (hasWatches) {
    slides.push({
      id: 'watched',
      eyebrow: partial ? windowLabel : t('watched.eyebrow'),
      big: { value: s.counts.watch },
      title: limited ? t('signal.recorded') : t('watched.title', { count: s.counts.watch }),
      body:
        partial && s.watchSignals.length > 1
          ? s.watchSignals
              .map(
                (p) =>
                  t(p.platform === 'tiktok' ? 'platform.tiktok' : 'platform.instagramShort') +
                  ' · ' +
                  formatDate(p.first, true) +
                  ' – ' +
                  formatDate(p.last, true),
              )
              .join(' / ')
          : t('watched.body', {
              avg: formatInt(s.avgPerActiveDay),
              days: t('unit.day', { count: s.activeDays }),
            }) + coverageNote(s),
    });
    const time = watchTime(s.watchMinutes);
    const timeSlide: Draft = {
      id: 'time',
      eyebrow: limited ? t('signal.timing') : partial ? windowLabel : t('time.eyebrow'),
      big: { value: time.value },
      title: t('time.title', {
        unit: t(
          time.unit === 'seconds'
            ? 'unit.seconds'
            : time.unit === 'hours'
              ? 'unit.hours'
              : 'unit.minutes',
        ),
      }),
      body: s.groupedViews
        ? t('est.batch')
        : limited
          ? t('signal.reason')
          : t('time.body', { comparison: watchComparison(s.watchMinutes) }),
    };
    slides.push(timeSlide);
    if (s.watchCoverage) {
      const c = s.watchCoverage;
      const share = Math.min(1, s.watchMinutes / (c.days * 1440));
      timeSlide.visual = {
        type: 'ring',
        share,
        label: share < 0.1 ? `${formatDecimal(share * 100)}%` : percent(share),
        caption: t('time.ring', { from: formatDate(c.first), to: formatDate(c.last) }),
      };
    }
    const d = distance(s.scrollMeters);
    slides.push({
      id: 'distance',
      eyebrow: t('distance.eyebrow'),
      big: { value: d.value, decimals: d.decimals },
      title: d.unit,
      body: distanceComparison(s.scrollMeters),
      visual: distanceVisual(s.scrollMeters),
    });
  }

  if (s.activeDays) {
    slides.push({
      id: 'hour',
      eyebrow: t('hour.eyebrow'),
      bigText: formatHour(s.topHour),
      title: t(hasWatches ? 'hour.titleWatch' : 'hour.titleActive'),
      body:
        s.nightOwlShare >= 0.1
          ? t(hasWatches ? 'hour.nightWatch' : 'hour.nightActive', {
              pct: percent(s.nightOwlShare),
            })
          : t(hasWatches ? 'hour.dayWatch' : 'hour.dayActive'),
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
        sub: t('hour.sub', { hour: formatHour(s.topHour) }),
      },
    });

    slides.push({
      id: 'weekday',
      eyebrow: t('weekday.eyebrow'),
      bigText: t('weekday.big', { day: weekdays()[s.topWeekday] as string }),
      title: t('weekday.title'),
      visual: {
        type: 'bars',
        values: s.byWeekday,
        labels: weekdaysShort(),
        highlight: s.topWeekday,
      },
    });
  }
  if (s.byMonth.filter((v) => v > 0).length > 1) {
    slides.push({
      id: 'month',
      eyebrow: t('month.eyebrow'),
      bigText: months()[s.topMonth] as string,
      title: t('month.title'),
      visual: {
        type: 'bars',
        values: s.byMonth,
        labels: monthsShort(),
        highlight: s.topMonth,
      },
    });
  }

  if (s.peakDay) {
    const session = s.peakDaySession;
    slides.push({
      id: 'peak-day',
      eyebrow: t('peak.eyebrow'),
      bigText: formatDate(s.peakDay.date),
      title: t(hasWatches ? 'peak.titleVideo' : 'peak.titleOther', { count: s.peakDay.count }),
      body:
        session && session.videos > 1
          ? t('peak.body', {
              duration: formatDuration(session.minutes),
              videos: t('unit.video', { count: session.videos }),
            })
          : t('peak.mystery'),
      visual: monthCalendar(s.peakDay.date, perDay),
    });
  }

  if (s.longestStreak.days >= 3) {
    slides.push({
      id: 'streak',
      eyebrow: t('streak.eyebrow'),
      big: { value: s.longestStreak.days },
      title: t('streak.title'),
      body: t('streak.body', {
        from: formatDate(s.longestStreak.start),
        to: formatDate(s.longestStreak.end),
      }),
      visual: yearInDots(s, perDay),
    });
  }

  const engagement = [
    { label: t('engagement.liked'), value: s.counts.like },
    { label: t('engagement.saved'), value: s.counts.save },
    { label: t('engagement.shared'), value: s.counts.share },
    { label: t('engagement.commented'), value: s.counts.comment },
  ];
  if (engagement.some((e) => e.value > 0)) {
    slides.push({
      id: 'engagement',
      eyebrow: t('engagement.eyebrow'),
      bigText: t('engagement.big'),
      body:
        s.likeRatio && s.likeRatio.likes > 0
          ? t(s.platforms.length > 1 ? 'engagement.ratioOn' : 'engagement.ratio', {
              platform: platformLabel(s.likeRatio.platform),
              n: Math.max(1, s.likeRatio.watches / s.likeRatio.likes),
            })
          : t('engagement.mark'),
      visual: { type: 'grid', items: engagement },
    });
  }

  if (s.topCreators.length > 0) {
    slides.push({
      id: 'creators',
      eyebrow: t('creators.eyebrow'),
      bigText: `@${(s.topCreators[0] as Ranked).label}`,
      title:
        s.scope === 'all'
          ? t('creators.titleAll')
          : t('creators.titleYear', { year: String(s.scope) }),
      body: t('creators.body'),
      visual: { type: 'ranked', items: s.topCreators },
    });
  }

  if (s.besties.length > 0) {
    const top = s.besties[0] as Ranked;
    slides.push({
      id: 'bestie',
      eyebrow: t('bestie.eyebrow'),
      bigText: top.label,
      title: t('bestie.title', { count: top.count }),
      body: t('bestie.body'),
      visual: { type: 'ranked', items: s.besties },
    });
  }

  if (s.mostRewatched) {
    slides.push({
      id: 'rewatched',
      eyebrow: t('rewatched.eyebrow'),
      big: { value: s.mostRewatched.count, suffix: '×' },
      title: t('signal.visits'),
      body: t('signal.visitRule'),
      visual: { type: 'link', url: s.mostRewatched.url, label: hostLabel(s.mostRewatched.url) },
    });
  }

  if (s.topSearches.length > 0) {
    slides.push({
      id: 'searches',
      eyebrow: t('searches.eyebrow'),
      bigText: t('searches.big', { query: (s.topSearches[0] as Ranked).label }),
      title: s.counts.search > 1 ? t('searches.more', { count: s.counts.search - 1 }) : undefined,
      visual: { type: 'ranked', items: s.topSearches },
    });
  }

  if (s.topHashtags.length > 0) {
    const top = s.topHashtags[0] as Ranked;
    slides.push({
      id: 'hashtags',
      eyebrow: t('hashtags.eyebrow'),
      bigText: `#${top.label}`,
      title: t('hashtags.title'),
      visual: {
        type: 'ranked',
        items: s.topHashtags.map((h) => ({ label: `#${h.label}`, count: h.count })),
      },
    });
  }

  if (s.topEmojis.length > 0) {
    slides.push({
      id: 'emojis',
      eyebrow: t('emojis.eyebrow'),
      bigText: (s.topEmojis[0] as Ranked).label,
      title: t('emojis.title', { count: (s.topEmojis[0] as Ranked).count }),
      visual: { type: 'emojis', items: s.topEmojis.map((e) => e.label) },
    });
  }

  if (s.platforms.length === 2 && s.platformSplit.tiktok + s.platformSplit.instagram > 0) {
    const total = s.platformSplit.tiktok + s.platformSplit.instagram;
    slides.push({
      id: 'split',
      eyebrow: t('split.eyebrow'),
      bigText: t(
        s.platformSplit.tiktok >= s.platformSplit.instagram ? 'split.tiktok' : 'split.reels',
      ),
      title: t('split.title'),
      body: t('split.body'),
      visual: {
        type: 'split',
        items: (['tiktok', 'instagram'] as const).map((p) => ({
          label: platformLabel(p),
          value: s.platformSplit[p],
          share: s.platformSplit[p] / total,
        })),
      },
    });
  }

  if (s.topics.length > 0) {
    slides.push({
      id: 'topics',
      eyebrow: t('topics.eyebrow'),
      bigText: s.topics[0] as string,
      title: s.topics.length > 1 ? t('topics.more', { count: s.topics.length - 1 }) : undefined,
      body: t('topics.body'),
      visual: { type: 'chips', items: s.topics.slice(1, 10) },
    });
  }

  if (s.followBack && s.followBack.notBack > 0) {
    const f = s.followBack;
    slides.push({
      id: 'follow-back',
      eyebrow: t('follow.eyebrow'),
      big: { value: f.notBack },
      title: t('follow.title', { count: f.notBack }),
      body: t('follow.body', {
        platform: t(f.platform === 'tiktok' ? 'platform.tiktok' : 'platform.instagramShort'),
        following: f.following,
        mutual: f.mutual,
        examples: f.examples.map((e) => `@${e}`).join(', '),
      }),
    });
  }

  slides.push({
    id: 'persona',
    eyebrow: t('persona.eyebrow'),
    bigText: s.persona.title,
    title: s.persona.tagline,
    body: s.persona.description,
    quip: t('persona.why', { reason: s.personaReason }),
    emblem: s.persona.id,
    variant: 'reveal',
    celebrate: true,
  });

  slides.push({ id: 'summary', eyebrow: t('intro.eyebrow', { scope: scopeLabel(s) }) });

  for (const slide of slides) {
    if (limited && ['time', 'watched', 'rewatched'].includes(slide.id)) continue;
    const roast = slide.quip ?? roastFor(slide.id, s);
    if (roast) slide.quip = roast;
  }

  return slides.map((slide, i) => ({ ...slide, theme: THEMES[i % THEMES.length] as Theme }));
}
