import { describe, expect, it } from 'vitest';
import {
  REWATCH_GAP_MS,
  followBackReport,
  availableYears,
  buildSessions,
  computeStats,
  coverageByPlatform,
  span,
  longestStreak,
  SESSION_GAP_MS,
  startOfDay,
  TAIL_MS,
} from '../src/stats/compute';
import { act, at, dataset } from './helpers';

describe('availableYears', () => {
  it('lists years newest first', () => {
    expect(
      availableYears([
        act({ at: at(2023, 5, 1) }),
        act({ at: at(2025, 1, 1) }),
        act({ at: at(2023, 6, 1) }),
      ]),
    ).toEqual([2025, 2023]);
  });
});

describe('buildSessions', () => {
  it('splits on long gaps and caps paused videos', () => {
    const t0 = at(2025, 1, 1, 20);
    const times = [
      t0,
      t0 + 30_000,
      t0 + 30_000 + 8 * 60_000,
      t0 + 30_000 + 8 * 60_000 + SESSION_GAP_MS + 1,
    ];
    const sessions = buildSessions(times);
    expect(sessions).toHaveLength(2);
    expect(sessions[0]).toMatchObject({
      videos: 3,
      start: t0,
      minutes: (30_000 + 65_714 + TAIL_MS) / 60_000,
    });
    expect(sessions[1]).toMatchObject({ videos: 1, minutes: TAIL_MS / 60_000 });
    expect(buildSessions([])).toEqual([]);
  });
});

describe('longestStreak', () => {
  it('finds the longest run of consecutive days', () => {
    const d = (day: number) => startOfDay(at(2025, 3, day));
    expect(longestStreak([d(1), d(2), d(4), d(5), d(6), d(5), d(10)])).toEqual({
      days: 3,
      start: d(4),
      end: d(6),
    });
    expect(longestStreak([])).toEqual({ days: 0, start: 0, end: 0 });
  });
});

describe('computeStats', () => {
  const rows = [
    act({ at: at(2025, 3, 1, 1, 0), url: 'https://www.tiktokv.com/share/video/1/' }),
    act({ at: at(2025, 3, 1, 1, 0, 30), url: 'https://www.tiktokv.com/share/video/1/' }),
    act({ at: at(2025, 3, 1, 1, 1), url: 'https://www.tiktokv.com/share/video/2/' }),
    act({
      at: at(2025, 3, 2, 23, 0),
      platform: 'instagram',
      author: 'reel.maker',
      url: 'https://www.instagram.com/reel/Ab1/',
    }),
    act({ at: at(2025, 3, 3, 9, 0), platform: 'instagram', author: 'reel.maker' }),
    act({ at: at(2025, 3, 3, 9, 1), kind: 'like', author: 'reel.maker' }),
    act({ at: at(2025, 3, 3, 9, 2), kind: 'like', author: 'other' }),
    act({ at: at(2025, 3, 3, 9, 3), kind: 'search', text: 'Pasta recipes' }),
    act({ at: at(2025, 3, 3, 9, 4), kind: 'search', text: 'pasta RECIPES' }),
    act({ at: at(2025, 3, 3, 9, 5), kind: 'comment', text: 'so good 😂😂 pasta' }),
    act({ at: at(2025, 3, 3, 9, 6), kind: 'follow', author: 'followed.only' }),
    act({ at: at(2024, 6, 1, 12, 0) }),
  ];
  const data = dataset(rows, { instagram: 'insta.me', tiktok: 'tok.me' });

  it('computes a full year', () => {
    const s = computeStats(data, 2025);
    expect(s.scope).toBe(2025);
    expect(s.total).toBe(11);
    expect(s.counts).toMatchObject({
      watch: 5,
      like: 2,
      search: 2,
      comment: 1,
      follow: 1,
      save: 0,
    });
    expect(s.platforms).toEqual(['tiktok', 'instagram']);
    // The follow is not time in the feed, so it stays out of the split.
    expect(s.platformSplit).toEqual({ tiktok: 8, instagram: 2 });
    expect(s.watchCoverage).toEqual({ first: at(2025, 3, 1, 1), last: at(2025, 3, 3, 9), days: 3 });
    expect(s.username).toBe('tok.me');
    expect(s.sessions).toBe(3);
    expect(s.longestSession).toMatchObject({ videos: 3 });
    expect(s.watchMinutes).toBeCloseTo((60_000 + 3 * TAIL_MS) / 60_000);
    expect(s.scrollMeters).toBeCloseTo(0.75);
    expect(s.activeDays).toBe(3);
    expect(s.avgPerActiveDay).toBeCloseTo(5 / 3);
    expect(s.topHour).toBe(1);
    expect(s.byHour[23]).toBe(1);
    expect(s.topWeekday).toBe(5); // 1 March 2025 is a Saturday
    expect(s.topMonth).toBe(2);
    expect(s.peakDay).toEqual({ date: startOfDay(at(2025, 3, 1)), count: 3 });
    expect(s.longestStreak.days).toBe(3);
    expect(s.daily.map((d) => d.date)).toEqual([1, 2, 3].map((d) => startOfDay(at(2025, 3, d))));
    expect(s.daily.reduce((a, d) => a + d.count, 0)).toBe(5);
    expect(s.nightOwlShare).toBeCloseTo(3 / 5);
    expect(s.topCreators).toEqual([
      { label: 'reel.maker · IG', count: 2 },
      { label: 'reel.maker · TT', count: 1 },
      { label: 'other · TT', count: 1 },
    ]);
    expect(s.topSearches).toEqual([{ label: 'pasta recipes', count: 2 }]);
    expect(s.topWords[0]).toEqual({ label: 'pasta', count: 3 });
    expect(s.topEmojis).toEqual([{ label: '😂', count: 2 }]);
    // Scrolling back to a video 30 seconds later is the same watch, not a rewatch.
    expect(s.mostRewatched).toBeNull();
    expect(s.peakDaySession).toMatchObject({ videos: 3 });
    expect(s.likeRatio).toEqual({ platform: 'tiktok', watches: 3, likes: 0 });
    expect(s.persona.id).toBe('nightOwl');
  });

  it('supports all-time scope', () => {
    expect(computeStats(data, 'all').total).toBe(12);
  });

  it('falls back to all activity when there are no watches', () => {
    const s = computeStats(
      dataset([act({ at: at(2025, 1, 6, 8), kind: 'like', platform: 'instagram' })]),
      2025,
    );
    expect(s.counts.watch).toBe(0);
    expect(s.byHour[8]).toBe(1);
    expect(s.platformSplit.instagram).toBe(1);
    expect(s.watchMinutes).toBe(0);
    expect(s.watchCoverage).toBeNull();
    expect(s.longestSession).toBeNull();
    expect(s.mostRewatched).toBeNull();
    expect(s.username).toBeUndefined();
    expect(s.persona.id).toBe('earlyBird');
  });

  it('survives an empty scope', () => {
    const s = computeStats(data, 1999);
    expect(s).toMatchObject({
      total: 0,
      peakDay: null,
      activeDays: 0,
      avgPerActiveDay: 0,
      nightOwlShare: 0,
      topHour: 0,
    });
    expect(s.persona.id).toBe('connoisseur');
  });

  it('keys Instagram and unknown URLs for rewatches', () => {
    const s = computeStats(
      dataset([
        act({ at: 1, url: 'https://www.instagram.com/reel/Q1/?x=1' }),
        act({ at: 2, url: 'https://instagram.com/reel/Q1/' }),
        act({ at: REWATCH_GAP_MS + 1, url: 'https://instagram.com/reel/Q1/' }),
        act({ at: 3, url: 'opaque' }),
      ]),
      'all',
    );
    expect(s.mostRewatched).toEqual({ url: 'https://www.instagram.com/reel/Q1/?x=1', count: 2 });
  });
});

describe('accuracy guards', () => {
  it('keeps sessions per app and finds the longest run on the peak day', () => {
    const t = at(2025, 5, 10, 20, 0);
    const s = computeStats(
      dataset([
        act({ at: t }),
        act({ at: t + 9 * 60_000, platform: 'instagram' }),
        act({ at: t + 18 * 60_000 }),
        act({ at: t + 19 * 60_000 }),
        act({ at: at(2025, 5, 11, 20, 0) }),
      ]),
      2025,
    );
    // Without per-app sessions the Instagram view would bridge the 18-minute TikTok gap.
    expect(s.sessions).toBe(4);
    expect(s.peakDay!.count).toBe(4);
    expect(s.peakDaySession).toMatchObject({ start: t + 18 * 60_000, videos: 2 });
  });

  it('has no peak-day session when nothing was watched', () => {
    const s = computeStats(dataset([act({ at: at(2025, 1, 2, 3), kind: 'like' })]), 2025);
    expect(s.peakDaySession).toBeNull();
    expect(s.likeRatio).toBeNull();
  });

  it('counts likes only inside the busiest app’s watch window', () => {
    const s = computeStats(
      dataset([
        act({ at: at(2025, 2, 1) }),
        act({ at: at(2025, 2, 2) }),
        act({ at: at(2025, 2, 3) }),
        act({ at: at(2025, 2, 2), kind: 'like' }),
        act({ at: at(2025, 1, 1), kind: 'like' }),
        act({ at: at(2025, 2, 1), platform: 'instagram' }),
        act({ at: at(2025, 2, 1), platform: 'instagram', kind: 'like' }),
      ]),
      2025,
    );
    expect(s.likeRatio).toEqual({ platform: 'tiktok', watches: 3, likes: 1 });
  });

  it('never ranks you as your own top creator', () => {
    const s = computeStats(
      {
        activities: [
          act({ at: 1, kind: 'comment', platform: 'instagram', author: 'Me.Myself' }),
          act({ at: 2, kind: 'like', platform: 'instagram', author: 'friend' }),
        ],
        usernames: { instagram: 'me.myself' },
      },
      'all',
    );
    expect(s.topCreators).toEqual([{ label: 'friend', count: 1 }]);
  });

  it('leaves follows and your own posts out of the activity timeline', () => {
    const s = computeStats(
      dataset([
        act({ at: at(2025, 1, 6, 8), kind: 'like' }),
        act({ at: at(2025, 1, 6, 3), kind: 'follow' }),
        act({ at: at(2025, 1, 6, 4), kind: 'post' }),
      ]),
      2025,
    );
    expect(s.byHour.reduce((a, b) => a + b, 0)).toBe(1);
    expect(s.topHour).toBe(8);
  });
});

describe('social extras', () => {
  it('reports who doesn’t follow back, newest first, on the bigger list', () => {
    const report = followBackReport([
      act({ at: 1, kind: 'follow', platform: 'instagram', author: 'Mutual' }),
      act({ at: 2, kind: 'follow', platform: 'instagram', author: 'old.crush' }),
      act({ at: 9, kind: 'follow', platform: 'instagram', author: 'new.crush' }),
      act({ at: 9, kind: 'follow', platform: 'instagram', author: 'new.crush' }),
      act({ at: 3, kind: 'follower', platform: 'instagram', author: 'mutual' }),
      act({ at: 3, kind: 'follower', platform: 'instagram', author: 'fan' }),
      act({ at: 3, kind: 'follow', platform: 'tiktok', author: 'x' }),
      act({ at: 3, kind: 'follower', platform: 'tiktok', author: 'x' }),
      act({ at: 3, kind: 'follow', platform: 'tiktok' }),
      act({ at: 3, kind: 'like', platform: 'instagram', author: 'z' }),
    ]);
    expect(report).toEqual({
      platform: 'instagram',
      following: 3,
      followers: 2,
      mutual: 1,
      notBack: 2,
      examples: ['new.crush', 'old.crush'],
    });
    expect(followBackReport([act({ at: 1, kind: 'follow', author: 'a' })])).toBeNull();
    // The app where you follow more accounts wins.
    const tiktokBigger = followBackReport([
      act({ at: 1, kind: 'follow', author: 'a' }),
      act({ at: 1, kind: 'follow', author: 'b' }),
      act({ at: 1, kind: 'follower', author: 'a' }),
      act({ at: 1, kind: 'follow', platform: 'instagram', author: 'c' }),
      act({ at: 1, kind: 'follower', platform: 'instagram', author: 'c' }),
    ]);
    expect(tiktokBigger!.platform).toBe('tiktok');
  });

  it('ranks hashtags, besties and topics without treating friends as creators', () => {
    const s = computeStats(
      {
        activities: [
          act({ at: 1, kind: 'hashtag', text: 'BookTok' }),
          act({ at: 2, kind: 'hashtag', text: 'booktok' }),
          act({ at: 3, kind: 'search', text: '#plants' }),
          act({ at: 4, kind: 'search', text: 'plants' }),
          act({ at: 5, kind: 'hashtag' }),
          act({ at: 6, kind: 'dm', author: 'Maya' }),
          act({ at: 7, kind: 'dm', author: 'Maya' }),
          act({ at: 8, kind: 'dm', author: 'Sam' }),
          act({ at: 9, kind: 'dm' }),
          act({ at: 10, kind: 'follower', author: 'fan' }),
        ],
        usernames: {},
        topics: Array.from({ length: 15 }, (_, i) => `t${i}`),
      },
      'all',
    );
    expect(s.topHashtags).toEqual([
      { label: 'booktok', count: 2 },
      { label: 'plants', count: 1 },
    ]);
    expect(s.besties).toEqual([
      { label: 'Maya', count: 2 },
      { label: 'Sam', count: 1 },
    ]);
    expect(s.topCreators).toEqual([]);
    expect(s.topics).toHaveLength(12);
    expect(computeStats({ activities: [act({ at: 1 })], usernames: {} }, 'all').topics).toEqual([]);
  });
});

describe('span', () => {
  it('finds bounds without spreading huge arrays', () => {
    const many = Array.from({ length: 300_000 }, (_, i) => act({ at: (i * 7919) % 300_000 }));
    expect(span(many)).toEqual({ first: 0, last: 299_999 });
    expect(span([])).toBeNull();
  });
});

describe('coverageByPlatform', () => {
  it('reports what each export contains', () => {
    expect(
      coverageByPlatform([
        act({ at: 5, platform: 'instagram', kind: 'like' }),
        act({ at: 1 }),
        act({ at: 9, kind: 'like' }),
        act({ at: 3 }),
      ]),
    ).toEqual([
      { platform: 'tiktok', total: 3, first: 1, last: 9, watchFirst: 1, watchLast: 3 },
      { platform: 'instagram', total: 1, first: 5, last: 5 },
    ]);
  });
});

it('merges overlapping viewing intervals without filling idle gaps', () => {
  const data = dataset([
    act({ at: 0 }),
    act({ at: 600000 }),
    act({ at: 30000, platform: 'instagram' }),
    act({ at: 300000, platform: 'instagram' }),
  ]);
  expect(computeStats(data, 'all').watchMinutes).toBeCloseTo((3 * 20_000 + 145_714) / 60000);
});

import { prepareViewing, watchSummary } from '../src/stats/viewing';
it('allocates intervals across midnight before filtering and preserves the full estimate', () => {
  const d = dataset([
    act({ at: at(2025, 12, 31, 23, 59, 50) }),
    act({ at: at(2026, 1, 1, 0, 1, 50) }),
  ]);
  const seconds = (y: number | 'all') => computeStats(d, y).watchMinutes * 60;
  expect(seconds(2025)).toBeCloseTo(10);
  expect(seconds(2026)).toBeCloseTo(130);
  expect(seconds('all')).toBeCloseTo(seconds(2025) + seconds(2026));
});
it('adapts to each app, bounds idle time, handles ties and keeps sensitivity estimates ordered', () => {
  const data = dataset([
    ...Array.from({ length: 30 }, (_, i) => act({ at: i * 2000 })),
    act({ at: 4000 }),
    act({ at: 11000, platform: 'instagram' }),
    act({ at: 120000 }),
    act({ at: 500000 }),
    act({ at: 820000 }),
  ]);
  const view = prepareViewing(data.activities);
  const full = view();
  expect(full.profiles[0]).toMatchObject({ adaptive: true, tail: 2000, cap: 30000, split: 180000 });
  expect(full.profiles[1]).toMatchObject({ adaptive: false, tail: 20000 });
  expect(full.tied).toBe(1);
  expect(full.switches).toBe(2);
  expect(full.sessions[0]!.rapid).toBe(29);
  expect(full.low).toBeLessThan(full.minutes);
  expect(full.minutes).toBeLessThan(full.high);
  expect(view(259000, 360000).minutes).toBe(0);
  expect(view(501000, 502000).minutes * 60).toBeCloseTo(1);
  for (const k of ['minutes', 'low', 'high'] as const)
    expect(view(0, 60000)[k] + view(60000)[k]).toBeCloseTo(full[k]);
});
it('removes the ten-minute cliff without double counting apps', () => {
  for (const gap of [599999, 600000, 600001]) {
    const items = [act({ at: 0 }), act({ at: gap })];
    const both = watchSummary([
      ...items,
      ...items.map((a) => ({ ...a, platform: 'instagram' as const })),
    ]);
    expect(both.minutes * 60).toBeCloseTo(40, 2);
    expect(both.minutes).toBe(watchSummary(items).minutes);
  }
});
it('withholds follow-back conclusions on a partial import', () => {
  const d = dataset([
    act({ at: 0, kind: 'follow', author: 'one' }),
    act({ at: 1, kind: 'follower', author: 'two' }),
  ]);
  expect(computeStats(d, 'all').followBack?.notBack).toBe(1);
  expect(computeStats({ ...d, skippedFiles: 1 }, 'all').followBack).toBeNull();
});

it('allocates one interval to repeated timestamps only with enough evidence in that app', () => {
  const group = (at: number) => [act({ at }), act({ at })];
  const rows = Array.from({ length: 21 }, (_, i) => group(i * 10000)).flat();
  expect(watchSummary(rows.slice(0, 40)).profiles[0]!.batched).toBe(false);
  expect(watchSummary(rows).profiles[0]!.batched).toBe(true);
  const start = 200000;
  const view = prepareViewing([
    ...rows,
    ...group(start + 300000),
    act({ at: 0, platform: 'instagram' }),
  ]);
  const full = view();
  expect(full.profiles.map((p) => p.batched)).toEqual([true, false]);
  expect(full.minutes * 60).toBeCloseTo(510);
  expect(full.low).toBeLessThan(full.minutes);
  expect(full.high).toBeGreaterThan(full.minutes);
  expect(view(start + 240000, start + 300000).minutes).toBe(1);
  expect(view(start, start + 300000, 'tiktok').minutes).toBe(5);
  expect(view(start, start + 300000, 'instagram').minutes).toBe(0);
  expect(watchSummary(group(0)).minutes * 60).toBeCloseTo(20);
});
