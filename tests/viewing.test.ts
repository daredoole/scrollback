import { it, expect } from 'vitest';
import { learnGaps } from '../src/stats/gap-model';
import { prepareViewing, watchSummary } from '../src/stats/viewing';
import { computeStats } from '../src/stats/compute';
import { act, dataset } from './helpers';

function series(short: number, long: number) {
  const times = [0];
  for (let i = 1; i <= 250; i++) times.push(times.at(-1)! + (i % 10 === 0 ? long : short) * 1000);
  return times;
}

it('learns distinct app breakpoints and keeps them fixed across filters', () => {
  const make = (pause: number) => series(12, pause).map((at) => act({ at }));
  const rows = [...make(600), ...make(1200).map((a) => ({ ...a, platform: 'instagram' as const }))];
  const view = prepareViewing(rows);
  const full = view();
  const [tt, ig] = full.profiles;
  expect(tt?.learned).toBe(true);
  expect(ig!.split).toBeGreaterThan(tt!.split);
  expect(view(0, 60000, 'tiktok').profiles).toEqual([tt]);
  expect(view(0, 60000).minutes + view(60000).minutes).toBeCloseTo(full.minutes);
  expect(full.low).toBeLessThanOrEqual(full.minutes);
  expect(full.high).toBeGreaterThanOrEqual(full.minutes);
  expect(full.sessions).toHaveLength(52);
});

it('rejects sparse, indistinguishable and implausible clusters', () => {
  for (const pair of [
    [0, 180],
    [10, 10],
    [140, 180],
    [1, 300],
    [10, 40000],
  ] as const)
    expect(learnGaps(series(pair[0], pair[1]))).toBeUndefined();
  expect(learnGaps(series(10, 600).slice(0, 200))).toBeUndefined();
});

const url = 'https://www.tiktokv.com/share/video/123/';
it('matches only the last eligible action and never adds overlapping minutes twice', () => {
  const rows = [
    act({ at: 0, url }),
    act({ at: 120000, kind: 'share', url: 'https://www.tiktok.com/@creator/video/123?x=1' }),
    act({ at: 60000, kind: 'like', url }),
    act({ at: 150000, kind: 'save', url: 'https://example.org/video/123' }),
    act({ at: 160000, kind: 'save', url: 'https://www.tiktok.com/@a/video/1234' }),
    act({ at: 180001, kind: 'save', url }),
    act({ at: 130000, kind: 'comment', url }),
    act({ at: 90000, platform: 'instagram', url: 'https://instagram.com/reel/ab/' }),
    act({
      at: 150000,
      platform: 'instagram',
      url: 'https://www.instagram.com/reel/ab/?src=1',
      kind: 'save',
    }),
  ];
  const view = prepareViewing(rows);
  expect(view()).toMatchObject({ matched: 2, extended: 2, minutes: 2.5 });
  expect(view(0, 60000)).toMatchObject({ matched: 0, minutes: 1 });
  expect(view(60000)).toMatchObject({ minutes: 1.5 });
  expect(view(0, Infinity, 'tiktok').minutes).toBe(2);
  expect(computeStats(dataset(rows), 'all').watchMinutes).toBe(2.5);
});

it('ignores tied starts, another app, same-second swipes and actions after the next video', () => {
  const watch = act({ at: 0, url }),
    like = act({ at: 45000, kind: 'like', url });
  for (const extra of [0, 30000, 45000]) {
    const rows = [watch, like, act({ at: extra, url: 'https://www.tiktok.com/video/456/' })];
    expect(watchSummary(rows).matched).toBe(0);
    expect(watchSummary(rows.reverse()).matched).toBe(0);
  }
  expect(watchSummary([watch, { ...like, platform: 'instagram' }]).matched).toBe(0);
  expect(watchSummary([watch, like, act({ at: 50000 })])).toMatchObject({
    matched: 1,
    extended: 0,
  });
});
