import { it, expect, vi } from 'vitest';
import { analyzeWatches, computeStats } from '../src/stats/compute';
import { act, at, dataset } from './helpers';
import { buildSlides, scopeLabel } from '../src/ui/slides';
import { explore } from '../src/ui/explore';
import { drawSummary, defaultShareOptions } from '../src/ui/share';
import { mockCtx } from './canvas';

const base = at(2026, 12, 13);
const record = (offset: number, id: string) =>
  act({ platform: 'instagram', at: base + offset, url: 'https://instagram.com/reel/' + id + '/' });
it('reconciles rapid, nearby and later views at exact boundaries, isolated by app', () => {
  const rows = [
    record(0, '1'),
    record(5000, '1'),
    record(10001, '1'),
    record(1810001, '1'),
    record(3610001, '1'),
    record(0, '2'),
    record(10000, '2'),
    record(1810000, '2'),
    act({ at: base }),
    act({ at: base, url: 'https://www.tiktok.com/video/1' }),
  ];
  const [tt, ig] = analyzeWatches(rows.reverse());
  expect(tt).toMatchObject({ records: 2, linked: 1, tied: 1, rapid: 0, limited: false });
  expect(ig).toMatchObject({
    records: 8,
    linked: 8,
    distinct: 2,
    tied: 1,
    rapid: 1,
    nearby: 2,
    later: 3,
    limited: false,
    top: { count: 3 },
  });
  const s = computeStats(dataset(rows), 2026);
  const watched = buildSlides(s).find((x) => x.id === 'watched')!;
  expect(watched.body).toMatch(/TikTok.*Instagram/);
  expect(s.mostRewatched?.count).toBe(3);
});
it('flags repeated logging without subtracting views or extrapolating watch time', () => {
  const rows = Array.from({ length: 20 }, (_, i) => record(i * 3000, String(Math.max(2, i))));
  const s = computeStats(dataset(rows), 2026);
  expect(s.watchSignals[0]).toMatchObject({
    limited: true,
    rapid: 2,
    nearby: 0,
    distinct: 18,
    tied: 0,
  });
  expect(analyzeWatches(rows.slice(0, 19))[0]!.limited).toBe(false);
  expect(s.counts.watch).toBe(20);
  expect(s.watchMinutes * 60).toBeCloseTo(77);
  expect(scopeLabel(s)).toContain('Partial watch history');
  const slides = buildSlides(s);
  expect(slides.find((x) => x.id === 'time')!.body).toContain('less reliable');
  expect(slides.find((x) => x.id === 'watched')!.eyebrow).toContain('1 day');
  const card = mockCtx();
  drawSummary(card.ctx, s, defaultShareOptions(s));
  expect(card.texts.join(' ')).toContain('PARTIAL');
  const panel = explore(dataset(rows), 2026, vi.fn());
  expect(panel.querySelector('.time-flag')!.textContent).toContain('Partial history');
  expect(panel.querySelector('.watch-signals')!.textContent).toContain('Distinct linked videos');
});
it('flags shared times even without matching links and chooses the larger visit count', () => {
  const tie = Array.from({ length: 20 }, (_, i) => act({ at: base + Math.max(i, 4) * 10000 }));
  expect(analyzeWatches(tie)[0]).toMatchObject({ tied: 4, limited: true });
  const rows = [
    ...Array.from({ length: 3 }, (_, i) =>
      act({ at: base + i * 1800000, url: 'https://www.tiktok.com/video/7' }),
    ),
    record(0, 'a'),
    record(1800000, 'a'),
  ];
  expect(computeStats(dataset(rows), 'all').mostRewatched?.count).toBe(3);
});
