import { describe, expect, it } from 'vitest';
import { roastFor } from '../src/ui/roasts';
import { bareStats } from './stats-fixture';

const counts = bareStats().counts;

describe('roastFor', () => {
  it.each<[string, Parameters<typeof bareStats>[0], string | undefined]>([
    ['watched', { counts: { ...counts, watch: 40_000 } }, 'Your thumb has a gym membership now.'],
    [
      'watched',
      { counts: { ...counts, watch: 12_000 } },
      'That’s not a habit. That’s a lifestyle.',
    ],
    [
      'watched',
      { counts: { ...counts, watch: 3_000 } },
      'Respectable. Dangerous, but respectable.',
    ],
    ['watched', {}, 'Practically a digital detox.'],
    ['time', { watchMinutes: 600 * 60 }, 'You could have learned a language. Maybe two.'],
    ['time', { watchMinutes: 200 * 60 }, 'A part-time job, minus the paycheck.'],
    ['time', { watchMinutes: 50 * 60 }, 'A few seasons of a show, but make it vertical.'],
    ['time', {}, 'Honestly? Healthy.'],
    ['distance', { scrollMeters: 12_000 }, 'Your thumb ran a 10K. Did you?'],
    ['distance', { scrollMeters: 3_000 }, 'Your thumb is in better shape than you are.'],
    ['distance', {}, 'A gentle stroll, thumb-wise.'],
    ['hour', { nightOwlShare: 0.3 }, 'Your sleep schedule has filed a complaint.'],
    ['hour', { topHour: 6 }, 'Scrolling before coffee? Bold.'],
    ['hour', { topHour: 4 }, 'Prime time, every time.'],
    ['hour', { topHour: 20 }, 'Prime time, every time.'],
    [
      'streak',
      { longestStreak: { days: 120, start: 0, end: 0 } },
      'Language apps wish they had this hold on you.',
    ],
    [
      'streak',
      { longestStreak: { days: 40, start: 0, end: 0 } },
      'Unbreakable. Possibly concerning.',
    ],
    ['streak', { longestStreak: { days: 5, start: 0, end: 0 } }, 'A solid little run.'],
    ['engagement', {}, undefined],
    ['engagement', { likeRatio: { platform: 'tiktok', watches: 10, likes: 0 } }, undefined],
    [
      'engagement',
      { likeRatio: { platform: 'tiktok', watches: 10, likes: 5 } },
      'You like almost everything. Generous or unhinged?',
    ],
    ['engagement', { likeRatio: { platform: 'tiktok', watches: 100, likes: 2 } }, 'Tough crowd.'],
    [
      'engagement',
      { likeRatio: { platform: 'tiktok', watches: 100, likes: 10 } },
      'Picky, but fair.',
    ],
    ['rewatched', { mostRewatched: { url: 'x', count: 25 } }, 'At this point, frame it.'],
    ['rewatched', { mostRewatched: { url: 'x', count: 3 } }, 'It hits different every time.'],
    ['rewatched', {}, 'It hits different every time.'],
    ['searches', { counts: { ...counts, search: 150 } }, 'Search engines are getting nervous.'],
    ['searches', {}, undefined],
    ['bestie', { besties: [{ label: 'a', count: 120 }] }, 'Your feeds are basically one feed.'],
    ['bestie', {}, 'Certified group-chat lore.'],
    ['split', { platformSplit: { tiktok: 95, instagram: 5 } }, 'Loyal to a fault.'],
    ['split', { platformSplit: { tiktok: 60, instagram: 40 } }, undefined],
    ['split', {}, undefined],
    ['follow-back', {}, undefined],
    [
      'follow-back',
      {
        followBack: {
          platform: 'instagram',
          following: 10,
          followers: 2,
          mutual: 4,
          notBack: 6,
          examples: [],
        },
      },
      'Half of them don’t know you exist. Bold.',
    ],
    [
      'follow-back',
      {
        followBack: {
          platform: 'instagram',
          following: 10,
          followers: 9,
          mutual: 9,
          notBack: 1,
          examples: [],
        },
      },
      'Selective. Mysterious. Iconic.',
    ],
    ['intro', {}, undefined],
  ])('%s %#', (id, overrides, expected) => {
    expect(roastFor(id, bareStats(overrides))).toBe(expected);
  });
});
