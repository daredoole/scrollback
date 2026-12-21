import { describe, expect, it } from 'vitest';
import {
  buildSlides,
  coverageNote,
  distanceVisual,
  monthCalendar,
  scopeLabel,
  THEMES,
  yearInDots,
} from '../src/ui/slides';
import { bareStats, demoStats } from './stats-fixture';

const ids = (s: ReturnType<typeof buildSlides>) => s.map((x) => x.id);

describe('buildSlides', () => {
  it('builds the full story for a rich dataset', () => {
    const slides = buildSlides(demoStats());
    expect(ids(slides)).toEqual([
      'intro',
      'watched',
      'time',
      'distance',
      'hour',
      'weekday',
      'month',
      'peak-day',
      'streak',
      'engagement',
      'creators',
      'bestie',
      'rewatched',
      'searches',
      'hashtags',
      'emojis',
      'split',
      'topics',
      'follow-back',
      'persona',
      'summary',
    ]);
    slides.forEach((s, i) => expect(s.theme).toBe(THEMES[i % THEMES.length]));
    expect(slides[0]!.bigText).toBe('Hey @demo.scroller');
    expect(slides[0]!.body).toMatch(/TikTok \+ Instagram Reels/);
  });

  it('builds a minimal story when data is sparse', () => {
    const slides = buildSlides(bareStats());
    expect(ids(slides)).toEqual(['intro', 'hour', 'weekday', 'persona', 'summary']);
    expect(slides[0]!.bigText).toBe('Hey you.');
    expect(slides[1]!.body).toMatch(/waking hours/);
  });

  it('adapts copy to the data', () => {
    const slides = buildSlides(
      bareStats({
        counts: { ...bareStats().counts, watch: 1, search: 1 },
        nightOwlShare: 0.5,
        peakDay: { date: 0, count: 1 },
        longestSession: { start: 0, end: 0, videos: 1, minutes: 1 },
        topSearches: [{ label: 'cats', count: 1 }],
        scope: 'all',
      }),
    );
    const byId = Object.fromEntries(slides.map((s) => [s.id, s]));
    expect(byId.watched!.title).toBe('video');
    expect(byId.hour!.body).toMatch(/50% of your scrolling/);
    expect(byId['peak-day']!.body).toMatch(/Only you know/);
    expect(byId.searches!.title).toBeUndefined();
    expect(slides[0]!.eyebrow).toBe('Scrollback · All time');
  });

  it('describes engagement without watches and multi-search titles', () => {
    const slides = buildSlides(
      bareStats({
        counts: { ...bareStats().counts, like: 3, search: 3 },
        peakDay: { date: 0, count: 2 },
        topSearches: [{ label: 'cats', count: 3 }],
        platforms: ['tiktok', 'instagram'],
        platformSplit: { tiktok: 1, instagram: 3 },
      }),
    );
    const byId = Object.fromEntries(slides.map((s) => [s.id, s]));
    expect(byId.engagement!.body).toBe('You made your mark.');
    expect(byId['peak-day']!.title).toBe('2 interactions in a single day');
    expect(byId.searches!.title).toBe('and 2 other searches');
    expect(byId.split!.bigText).toBe('Team Reels');
  });

  it('warns when the watch history covers only part of the year', () => {
    const partial = {
      first: new Date(2025, 5, 3).getTime(),
      last: new Date(2025, 11, 18).getTime(),
      days: 199,
    };
    expect(coverageNote(bareStats({ watchCoverage: partial }))).toMatch(
      /only covers June 3 to December 18/,
    );
    expect(coverageNote(bareStats({ watchCoverage: { ...partial, days: 340 } }))).toBe('');
    expect(coverageNote(bareStats({ watchCoverage: partial, scope: 'all' }))).toBe(
      ' Counted from the watch history in your export: June 3, 2025 to December 18, 2025.',
    );
    expect(coverageNote(bareStats())).toBe('');
    const slides = buildSlides(
      bareStats({ watchCoverage: partial, counts: { ...bareStats().counts, watch: 5 } }),
    );
    expect(slides.find((x) => x.id === 'watched')!.body).toMatch(/likely higher/);
  });

  it('attaches the right visual to each slide', () => {
    const slides = buildSlides(demoStats());
    const byId = Object.fromEntries(slides.map((s) => [s.id, s]));
    expect(byId.time!.visual).toMatchObject({ type: 'ring' });
    expect(byId.hour!.visual).toMatchObject({ type: 'clock', sub: expect.stringMatching(/^at /) });
    expect(byId['peak-day']!.visual).toMatchObject({ type: 'calendar' });
    expect(byId.streak!.visual).toMatchObject({ type: 'year' });
    expect(byId.distance!.visual).toMatchObject({ type: 'measure', kind: 'tower' });
  });

  it('shows the share of time spent, with a decimal when small', () => {
    const day = 24 * 60;
    const time = (watchMinutes: number) =>
      buildSlides(
        bareStats({
          counts: { ...bareStats().counts, watch: 10 },
          watchMinutes,
          watchCoverage: {
            first: new Date(2025, 0, 1).getTime(),
            last: new Date(2025, 0, 10).getTime(),
            days: 10,
          },
        }),
      ).find((s) => s.id === 'time')!.visual;
    expect(time(day)).toEqual({
      type: 'ring',
      share: 0.1,
      label: '10%',
      caption: 'of every minute, day and night, from January 1 to January 10',
    });
    expect(time(day / 2)).toMatchObject({ label: '5%' });
    expect(time(day * 40)).toMatchObject({ share: 1 });
    expect(
      buildSlides(bareStats({ counts: { ...bareStats().counts, watch: 1 } })).find(
        (s) => s.id === 'time',
      )!.visual,
    ).toBeUndefined();
  });

  it('labels the clock with the peak hour share', () => {
    const byHour = new Array(24).fill(0);
    byHour[21] = 3;
    byHour[2] = 1;
    const hour = buildSlides(bareStats({ byHour, topHour: 21 })).find((s) => s.id === 'hour')!;
    expect(hour.visual).toMatchObject({ label: '75%', sub: 'at 9 PM' });
    expect(buildSlides(bareStats()).find((s) => s.id === 'hour')!.visual).toMatchObject({
      label: '0%',
    });
  });

  it('builds the calendar for the month of the biggest day', () => {
    const peak = new Date(2026, 4, 16).getTime();
    const perDay = new Map([
      [peak, 9],
      [new Date(2026, 4, 1).getTime(), 2],
      [new Date(2026, 5, 1).getTime(), 5],
    ]);
    expect(monthCalendar(peak, perDay)).toEqual({
      type: 'calendar',
      title: 'May 2026',
      offset: 4, // 1 May 2026 is a Friday
      counts: Array.from({ length: 31 }, (_, i) => (i === 0 ? 2 : i === 15 ? 9 : 0)),
      highlight: 15,
    });
    expect(
      (monthCalendar(new Date(2024, 1, 3).getTime(), perDay) as { counts: number[] }).counts,
    ).toHaveLength(29);
  });

  it('lays out a year of dots and lights the streak', () => {
    const d = (m: number, day: number) => new Date(2025, m, day).getTime();
    const perDay = new Map([[d(6, 8), 4]]);
    const streak = { days: 3, start: d(6, 7), end: d(6, 9) };
    const year = yearInDots(bareStats({ scope: 2025, longestStreak: streak }), perDay) as {
      months: Array<{ label: string; counts: number[]; hot: boolean[] }>;
    };
    expect(year.months.map((m) => m.label).join('')).toBe('JFMAMJJASOND');
    expect(year.months.map((m) => m.counts.length)).toEqual([
      31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31,
    ]);
    expect(year.months[6]!.counts[7]).toBe(4);
    expect(year.months[6]!.hot.map((h, i) => (h ? i + 1 : 0)).filter(Boolean)).toEqual([7, 8, 9]);

    const allTime = yearInDots(
      bareStats({ scope: 'all', longestStreak: { days: 3, start: d(1, 2), end: d(1, 4) } }),
      perDay,
    ) as typeof year;
    expect(allTime.months.map((m) => m.label).join('')).toBe('MAMJJASONDJF');
    expect(allTime.months[11]!.hot.filter(Boolean)).toHaveLength(3);
  });

  it('measures thumb distance in the same unit as the sentence', () => {
    expect(distanceVisual(50)).toBeUndefined();
    expect(distanceVisual(250)).toEqual({
      type: 'measure',
      kind: 'field',
      count: 2.5,
      caption: '1 field = 100 m',
    });
    expect(distanceVisual(1656)).toMatchObject({
      kind: 'tower',
      count: 2,
      caption: '1 tower = the world’s tallest, 828 m',
    });
    expect(distanceVisual(84_390)).toMatchObject({ kind: 'medal', count: 2 });
    expect(distanceVisual(828 * 9)).toMatchObject({
      caption: '1 tower = the world’s tallest, 828 m · first 8 shown',
    });
    expect(distanceVisual(42_195 * 12)!).toMatchObject({
      caption: '1 medal = 1 marathon, 42.2 km',
    });
  });

  it('keeps the copy honest about scope, apps and sessions', () => {
    const counts = { ...bareStats().counts, watch: 10, like: 2 };
    const session = { start: 0, end: 0, videos: 12, minutes: 25 };
    const two = buildSlides(
      bareStats({
        counts,
        platforms: ['tiktok', 'instagram'],
        platformSplit: { tiktok: 9, instagram: 3 },
        likeRatio: { platform: 'instagram', watches: 10, likes: 2 },
        peakDay: { date: 0, count: 12 },
        peakDaySession: session,
        longestSession: { ...session, minutes: 300 },
        topCreators: [{ label: 'a', count: 1 }],
        scope: 'all',
      }),
    );
    const byId = Object.fromEntries(two.map((s) => [s.id, s]));
    expect(byId.intro!.title).toBe('Ready to relive it all?');
    expect(byId.engagement!.body).toBe(
      'On Instagram Reels, you liked 1 in every 5 videos you watched.',
    );
    expect(byId['peak-day']!.body).toBe(
      'Your longest run that day lasted 25 minutes: 12 videos with no break longer than 10 minutes.',
    );
    expect(byId.creators!.title).toBe('had your heart, all time');
    expect(byId.creators!.body).toMatch(/Ranked by/);

    const one = buildSlides(
      bareStats({
        counts,
        likeRatio: { platform: 'tiktok', watches: 10, likes: 2 },
        topCreators: [{ label: 'a', count: 1 }],
      }),
    );
    const oneById = Object.fromEntries(one.map((s) => [s.id, s]));
    expect(oneById.intro!.title).toBe('Ready to relive your 2025 in scroll?');
    expect(oneById.engagement!.body).toBe('You liked 1 in every 5 videos you watched.');
    expect(oneById.creators!.title).toBe('had your heart in 2025');
    expect(oneById.hour!.title).toBe('is when you scrolled the most');
  });

  it('talks about activity, not scrolling, when there is no watch history', () => {
    const hour = buildSlides(bareStats({ nightOwlShare: 0.4 })).find((s) => s.id === 'hour')!;
    expect(hour.title).toBe('is when you were most active');
    expect(hour.body).toMatch(/40% of your activity/);
    expect(buildSlides(bareStats()).find((s) => s.id === 'hour')!.body).toMatch(
      /your activity to waking/,
    );
  });

  it('builds the social slides with honest copy', () => {
    const slides = buildSlides(
      bareStats({
        besties: [{ label: 'Maya', count: 1 }],
        topHashtags: [{ label: 'booktok', count: 3 }],
        topics: ['Cats'],
        followBack: {
          platform: 'instagram',
          following: 10,
          followers: 9,
          mutual: 9,
          notBack: 1,
          examples: ['x.y'],
        },
      }),
    );
    const byId = Object.fromEntries(slides.map((s) => [s.id, s]));
    expect(byId.bestie!.title).toBe('1 video traded in DMs');
    expect(byId.hashtags!.bigText).toBe('#booktok');
    expect(byId.hashtags!.visual).toEqual({
      type: 'ranked',
      items: [{ label: '#booktok', count: 3 }],
    });
    expect(byId.topics!.title).toBeUndefined();
    expect(byId.topics!.visual).toEqual({ type: 'chips', items: [] });
    expect(byId['follow-back']!.title).toBe('account you follow doesn’t follow you back');
    expect(byId['follow-back']!.body).toBe(
      'On Instagram you follow 10 and 9 follow you back. Most recent: @x.y.',
    );
    const many = buildSlides(
      bareStats({
        topics: ['A', 'B', 'C'],
        followBack: {
          platform: 'tiktok',
          following: 3,
          followers: 1,
          mutual: 1,
          notBack: 2,
          examples: ['a', 'b'],
        },
      }),
    );
    const m = Object.fromEntries(many.map((s) => [s.id, s]));
    expect(m.topics!.title).toBe('and 2 other topics');
    expect(m['follow-back']!.title).toBe('accounts you follow don’t follow you back');
    expect(m['follow-back']!.body).toMatch(/^On TikTok you follow 3/);
    const none = buildSlides(
      bareStats({
        followBack: {
          platform: 'tiktok',
          following: 1,
          followers: 1,
          mutual: 1,
          notBack: 0,
          examples: [],
        },
      }),
    );
    expect(none.some((s) => s.id === 'follow-back')).toBe(false);
  });

  it('roasts each slide and explains the persona', () => {
    const slides = buildSlides(demoStats());
    const byId = Object.fromEntries(slides.map((s) => [s.id, s]));
    expect(byId.persona!.quip).toMatch(/^Why: \d+% of your activity was between midnight/);
    expect(byId.watched!.quip).toBe('That’s not a habit. That’s a lifestyle.');
    expect(byId.intro!.quip).toBeUndefined();
  });

  it('labels scopes', () => {
    expect(scopeLabel(bareStats({ scope: 'all' }))).toBe('All time');
    expect(scopeLabel(bareStats({ scope: 2024 }))).toBe('2024');
  });
});
