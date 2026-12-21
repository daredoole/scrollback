import { it, expect } from 'vitest';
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
