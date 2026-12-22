import { mockCtx } from './canvas';
HTMLDialogElement.prototype.showModal = vi.fn();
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
  expect(panel.querySelector('.x-trend')!.textContent).not.toContain('100%');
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

it('reveals hourly dates, compares matching years and checks device time without saving it', () => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  const rows = [2024, 2025].flatMap((y) =>
    Array.from({ length: 12 }, (_, i) => act({ at: at(y, 1, i + 1) })),
  );
  const panel = explore(dataset(rows), 2025, vi.fn());
  expect(panel.querySelector('.x-trend')!.textContent).toContain('0%');
  const input = panel.querySelector<HTMLInputElement>('.reference input')!;
  for (const value of ['3', '-1', '']) {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    expect(panel.querySelector('.reference output')!.textContent).toBe(
      value === '3' ? 'Estimate minus device 1 min' : '',
    );
  }
  panel.querySelector<HTMLButtonElement>('.hours button[data-level="5"]')!.click();
  panel.querySelector<HTMLButtonElement>('.hour-days button')!.click();
  expect(panel.querySelector('.day-time')!.textContent).toContain('20 s');
  const longer = computeStats(dataset(rows), 'all');
  expect(buildSlides(longer).find((s) => s.id === 'time')!.title).toBe(
    'minutes of scrolling (estimated)',
  );
  const short = computeStats(dataset(rows.slice(0, 1)), 'all');
  expect(statCatalog(short)[1]).toMatchObject({ label: 'seconds', value: '≈ 20' });
  expect(buildSlides(short).find((s) => s.id === 'time')!.title).toContain('seconds');
});

it('uses rolling hours and reports switches only in the combined view', () => {
  const rows = Array.from({ length: 61 }, (_, i) =>
    act({ at: at(2025, 4, 3, 11, 45 + i), platform: i % 2 ? 'tiktok' : 'instagram' }),
  );
  const panel = explore(dataset(rows), 2025, vi.fn());
  const facts = () => Array.from(panel.querySelectorAll('.fact'), (el) => el.textContent);
  expect(facts()).toContainEqual(expect.stringMatching(/Most views in 60 min · start60 .*11:45/));
  expect(facts()).toContain('App changes within 10 min60');
  expect(panel.querySelector('.estimate')!.textContent).toContain('Based on your viewing pace');
  const app = panel.querySelectorAll('select')[1]!;
  app.selectedIndex = 1;
  app.dispatchEvent(new Event('change'));
  expect(facts().join(' ')).not.toContain('App changes');
});

it('explains grouped measurements in the story and dashboard', () => {
  const data = dataset(
    Array.from({ length: 42 }, (_, i) => act({ at: at(2025, 1, 1) + Math.floor(i / 2) * 10000 })),
  );
  const panel = explore(data, 2025, vi.fn());
  expect(panel.querySelector('.model')!.textContent).toContain('5 min');
  expect(panel.querySelector('.estimate')!.textContent).toContain('share timestamps');
  expect(buildSlides(computeStats(data, 2025)).find((s) => s.id === 'time')!.body).toContain(
    'share timestamps',
  );
});
it('reviews chart exports and dismisses local previews before saving', async () => {
  const { confirmExport } = await import('../src/ui/preview');
  HTMLDialogElement.prototype.close = function () {
    this.dispatchEvent(new Event('close'));
  };
  vi.stubGlobal('URL', { createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn() });
  const { ctx, texts } = mockCtx();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => {
    cb(new Blob());
    cb(null);
  });
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const panel = explore(dataset([act({ at: at(2024, 1, 1) })]), 2024, vi.fn());
  const last = () => Array.from(document.querySelectorAll('dialog')).at(-1)!;
  for (const sel of ['.hours', '.bars']) {
    panel
      .querySelector(sel)!
      .parentElement!.querySelector<HTMLButtonElement>('button:last-of-type:not(.matrix button)')!
      .click();
    last().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    last().querySelector<HTMLButtonElement>('.btn-ghost')!.click();
  }
  expect(click).not.toHaveBeenCalled();
  panel.querySelector<HTMLButtonElement>('.lab-nav button:last-child')!.click();
  panel.querySelector('.friend-card')!.dispatchEvent(new Event('submit', { cancelable: true }));
  last().querySelector<HTMLButtonElement>('.btn-primary')!.click();
  await vi.waitFor(() => expect(click).toHaveBeenCalledOnce());
  expect(texts).toContain('A');
  const movie = confirmExport(new Blob([], { type: 'video/webm' }));
  expect(last().querySelector('video')).toBeTruthy();
  last().close();
  expect(await movie).toBe(false);
});

it('opens active days for month selections, preserving exact day drilldowns', () => {
  const panel = explore(
    dataset([
      act({ at: at(2024, 7, 15) }),
      act({ at: at(2024, 10, 17) }),
      act({ at: at(2025, 1, 1) }),
    ]),
    'all',
    vi.fn(),
  );
  expect(panel.querySelector('select')!.value).toBe('2024');
  const month = panel.querySelector('.x-calendar select') as HTMLSelectElement;
  month.selectedIndex = 9;
  month.dispatchEvent(new Event('change'));
  const chosen = () => panel.querySelector('.x-grid [aria-pressed=true]')!.textContent;
  expect(chosen()).toBe('17');
  HTMLElement.prototype.scrollIntoView = vi.fn();
  panel.querySelectorAll<HTMLButtonElement>('.bars button')[6]!.click();
  expect(chosen()).toBe('15');
  panel.querySelector<HTMLButtonElement>('.annual button')!.click();
  expect(chosen()).toBe('1');
  expect(panel.querySelector('.x-calendar strong')!.textContent).toBe('0');
});
