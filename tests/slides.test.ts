import { describe, expect, it } from 'vitest';
import { buildSlides, coverageNote, scopeLabel, THEMES } from '../src/ui/slides';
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
      'rewatched',
      'searches',
      'emojis',
      'split',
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
        counts: { watch: 1, like: 0, save: 0, share: 0, comment: 0, search: 1, post: 0, follow: 0 },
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
        counts: { watch: 0, like: 3, save: 0, share: 0, comment: 0, search: 3, post: 0, follow: 0 },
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
    expect(coverageNote(bareStats({ watchCoverage: partial, scope: 'all' }))).toBe('');
    expect(coverageNote(bareStats())).toBe('');
    const slides = buildSlides(
      bareStats({ watchCoverage: partial, counts: { ...bareStats().counts, watch: 5 } }),
    );
    expect(slides.find((x) => x.id === 'watched')!.body).toMatch(/likely higher/);
  });

  it('labels scopes', () => {
    expect(scopeLabel(bareStats({ scope: 'all' }))).toBe('All time');
    expect(scopeLabel(bareStats({ scope: 2024 }))).toBe('2024');
  });
});
