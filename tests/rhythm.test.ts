import { expect, it, vi } from 'vitest';
import { act, at, dataset } from './helpers';
import { explore } from '../src/ui/explore';
import { rhythm, comparison, evolution, replay } from '../src/ui/rhythm';
import { privacy } from '../src/ui/lab';
import { prepareViewing } from '../src/stats/viewing';

const watches = [1, 2]
  .flatMap((m) =>
    Array.from({ length: 10 }, (_, i) =>
      Array.from({ length: m }, (_, j) =>
        act({ at: at(2024, m, i + 1, 11, j), platform: m === 1 ? 'tiktok' : 'instagram' }),
      ),
    ),
  )
  .flat();
const view = prepareViewing(watches);
it('charts hours, rolling weeks, engagement and supported monthly shifts', () => {
  const r = rhythm(watches);
  document.body.append(r);
  const btn = r.querySelector('button')!;
  for (const key of ['ArrowLeft', 'ArrowRight', 'Enter'])
    btn.dispatchEvent(new KeyboardEvent('keydown', { key }));
  expect(r.querySelector('output')!.textContent).toContain('1 AM');
  expect(r.textContent).toContain('14 ·');
  r.remove();
  const e = evolution([
    ...watches,
    act({ at: at(2024, 4, 1), kind: 'save' }),
    act({ at: at(2024, 1, 1, 1) }),
  ]);
  expect(e.querySelector('.turn')!.textContent).toContain('February');
  expect(e.querySelectorAll('details')).toHaveLength(3);
  expect(evolution([]).querySelectorAll('details')).toHaveLength(0);
});
it('compares arbitrary periods, handles invalid boundaries and isolates calibration', () => {
  const panel = explore(dataset(watches), 2024, vi.fn());
  const open = panel.querySelector<HTMLButtonElement>('.lab-nav button:last-child')!;
  open.click();
  open.click();
  const dates = panel.querySelectorAll<HTMLInputElement>('.periods input[type=date]');
  const set = (i: number, v: string) => {
    dates[i]!.value = v;
    dates[i]!.dispatchEvent(new Event('change'));
  };
  set(0, '');
  set(0, '2025-01-01');
  set(0, '2023-12-01');
  set(1, '2024-01-31');
  set(3, '2023-01-01');
  set(3, '2024-02-29');
  set(2, '2024-02-01');
  const device = panel.querySelector<HTMLInputElement>('.periods input[type=number]')!;
  for (const v of ['10', '0', '999999']) {
    device.value = v;
    device.dispatchEvent(new Event('input'));
    expect(panel.querySelector('.periods output')!.textContent).toContain(
      v === '10' ? 'Adjusted' : '—',
    );
  }
  panel.querySelector('.periods form')!.dispatchEvent(new Event('submit', { cancelable: true }));
  expect(device.value).toBe('');
  expect(
    comparison(watches, view, 'tiktok', '2024-02-29', '2024-02-29').querySelector('input')!.value,
  ).toBe('2023-02-28');
  const matrix = panel.querySelector('.annual')!;
  matrix.dispatchEvent(new Event('pointerover'));
  const cell = matrix.querySelector('button')!;
  cell.dispatchEvent(new Event('pointerover', { bubbles: true }));
  expect(panel.querySelector('.plot-tip')!.textContent).toBeTruthy();
  matrix.dispatchEvent(new Event('pointerleave'));
});
it('scrubs, pauses and stops the longest replay after leaving the panel', () => {
  vi.useFakeTimers();
  const panel = replay(
    watches,
    view().sessions.find((s) => s.videos === 2),
  );
  document.body.append(panel);
  try {
    const btn = panel.querySelector('button')!;
    const slider = panel.querySelector('input')!;
    btn.click();
    btn.click();
    btn.click();
    vi.advanceTimersByTime(220);
    expect(slider.value).toBe('1');
    btn.click();
    expect(slider.value).toBe('0');
    panel.remove();
    vi.advanceTimersByTime(220);
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});
it('compares local snapshots only for the same selection', () => {
  localStorage.clear();
  privacy('a', 5, vi.fn()).querySelector('button')!.click();
  expect(privacy('b', 9, vi.fn()).querySelector('output')!.textContent).toBe('');
  expect(privacy('a', 9, vi.fn()).querySelector('output')!.textContent).toContain('4');
  localStorage.clear();
});

it('keeps dates independent of the single-year filter and advances a long replay', () => {
  const list = Array.from({ length: 102 }, (_, i) => act({ at: at(2024, 2, 10) + i * 10000 }));
  const prepare = prepareViewing(list);
  const c = comparison(list, prepare, 'tiktok', '2024-01-01', '2024-12-31');
  expect(c.textContent).toContain('102');
  vi.useFakeTimers();
  const replayBox = replay(list, prepare().sessions[0]);
  document.body.append(replayBox);
  try {
    replayBox.querySelector('button')!.click();
    vi.advanceTimersByTime(12000);
    expect(replayBox.querySelector('input')!.value).toBe('101');
  } finally {
    replayBox.remove();
    vi.useRealTimers();
  }
});
