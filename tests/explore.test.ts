import { mockCtx } from './canvas';
import { vi, it, expect, afterEach } from 'vitest';
import { explore } from '../src/ui/explore';
import { act, at, dataset } from './helpers';
import { computeStats } from '../src/stats/compute';
import { buildSlides } from '../src/ui/slides';
import { statCatalog } from '../src/ui/share';

it('switches years, apps and days without mixing timelines', () => {
  const data = dataset([
    act({ at: at(2023, 1, 1) }),
    act({ at: at(2024, 2, 29) }),
    act({ at: at(2024, 2, 29, 12, 1), platform: 'instagram' }),
    act({ at: at(2024, 2, 29), kind: 'like' }),
  ]);
  const panel = explore(data, 'all', () => {});
  const [year, filter] = panel.querySelectorAll('select');
  const change = (el: HTMLSelectElement, index: number) => {
    el.selectedIndex = index;
    el.dispatchEvent(new Event('change'));
  };
  expect(panel.querySelector('strong')!.textContent).toBe('3');
  expect(panel.querySelector('.x-trend')!.textContent).toContain('100%');
  expect(panel.querySelectorAll('.x-grid button')).toHaveLength(29);
  change(panel.querySelector('header select')!, 0);
  expect(panel.querySelector('strong')!.textContent).toBe('0');
  change(panel.querySelector('header select')!, 1);
  panel.querySelectorAll<HTMLButtonElement>('.x-grid button')[28]!.click();
  change(filter!, 2);
  expect(panel.querySelector('strong')!.textContent).toBe('1');
  change(year!, 1);
  expect(panel.querySelector('strong')!.textContent).toBe('0');
  expect(panel.querySelector('ol')).toBeNull();
});
it('omits fabricated peaks and splits for social-only exports', () => {
  const data = dataset([
    act({ at: at(2024, 1, 1), kind: 'follow' }),
    act({ at: at(2024, 1, 1), kind: 'follower', platform: 'instagram' }),
  ]);
  const stats = computeStats(data, 'all');
  expect(buildSlides(stats).map((s) => s.id)).toEqual(['intro', 'persona', 'summary']);
  expect(statCatalog(stats).map((s) => s.id)).toEqual(['interactions']);
});
it('does not infer watch percentages from likes without watches', () => {
  expect(
    computeStats(
      dataset(
        Array.from({ length: 50 }, (_, i) => act({ at: at(2024, 1, 1, 10, i), kind: 'like' })),
      ),
      'all',
    ).persona.id,
  ).not.toBe('hypeMachine');
});

import { privacy } from '../src/ui/lab';
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it('drills into charts, creators and session details, exports dates only and saves totals by opt-in', () => {
  vi.stubGlobal('URL', { createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn() });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  HTMLElement.prototype.scrollIntoView = vi.fn();
  const data = dataset([
    ...Array.from({ length: 40 }, (_, i) => act({ at: at(2024, 1, i + 1), author: 'person' + i })),
    act({ at: at(2024, 1, 31, 23, 59, 55) }),
    act({ at: at(2024, 12, 31, 23, 59, 59) }),
    act({ at: at(2024, 2, 1), kind: 'comment', text: '😋' }),
    act({ at: at(2024, 2, 1), kind: 'dm', author: 'pal' }),
    act({ at: at(2024, 2, 1), kind: 'search', text: 'pasta' }),
  ]);
  const clear = vi.fn();
  const panel = explore(data, 2024, clear);
  const click = (sel: string) => panel.querySelector<HTMLButtonElement>(sel)!.click();
  click('.lab-nav button:nth-child(2)');
  click('.plot>button');
  click('.plot>button');
  for (const key of ['ArrowLeft', 'ArrowRight', 'Escape']) {
    panel.querySelector('.annual button')!.dispatchEvent(new KeyboardEvent('keydown', { key }));
    panel.querySelector('.hours button')!.dispatchEvent(new KeyboardEvent('keydown', { key }));
  }
  click('.annual button');
  click('.bars button');
  click('.hours button');
  expect(panel.querySelector('.hours')!.children).toHaveLength(168);
  click('.ranks button');
  expect(panel.querySelectorAll('.ranks div')).toHaveLength(40);
  const order = panel.querySelectorAll('select')[3]!;
  order.selectedIndex = 1;
  order.dispatchEvent(new Event('change'));
  click('.x-body>section:nth-child(6) button');
  click('.tools button');
  expect(URL.createObjectURL).toHaveBeenCalled();
  const dates = panel.querySelectorAll<HTMLInputElement>('input[type=date]');
  for (const value of ['2024-03-01', '2025-03-01', '', '2024-11-01']) {
    dates[0]!.value = value;
    dates[0]!.dispatchEvent(new Event('change'));
  }
  dates[1]!.value = '2024-03-01';
  dates[1]!.dispatchEvent(new Event('change'));
  const controls = panel.querySelectorAll<HTMLButtonElement>('section:nth-child(9) button');
  controls[0]!.click();
  expect(localStorage.getItem('scrollback.totals')).toContain('2024');
  controls[1]!.click();
  expect(clear).toHaveBeenCalled();
});
it('survives blocked local storage', () => {
  for (const k of ['getItem', 'removeItem', 'setItem'] as const)
    vi.spyOn(Storage.prototype, k).mockImplementation(() => {
      throw Error();
    });
  const panel = privacy('a', 3, vi.fn());
  panel.querySelectorAll('button').forEach((b) => b.click());
  expect(panel.querySelector('pre')!.textContent).toBeTruthy();
});

it('exports a calendar image without author or search strings', () => {
  const { ctx, texts } = mockCtx();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => {
    cb(new Blob());
    cb(null);
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  vi.stubGlobal('URL', { createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn() });
  const panel = explore(
    dataset([act({ at: at(2024, 1, 1), kind: 'search', text: 'secret', author: 'private' })]),
    2024,
    vi.fn(),
  );
  panel.querySelector<HTMLButtonElement>('.plot>button:last-child')!.click();
  expect(texts.join(' ')).not.toMatch(/secret|private/);
  expect(ctx.roundRect).toHaveBeenCalledTimes(366);
  const plot = panel.querySelector<HTMLElement>('.plot')!;
  const toggle = plot.querySelector('button')!;
  toggle.click();
  plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  expect(plot.classList.contains('expanded')).toBe(false);
  plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  plot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
});
