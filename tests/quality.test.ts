import { it, expect } from 'vitest';
import { checkDays, recent, importReport } from '../src/ui/quality';
import { act, at, file, makeZip } from './helpers';
import { ingestFiles } from '../src/parsers';
import { prepareViewing } from '../src/stats/viewing';

it('accounts for failed sources and retained events without exposing private fields', async () => {
  const good = file(
    'user_data.json',
    JSON.stringify({
      Activity: { Searches: [{ Date: '2025-01-01 00:00:00', SearchTerm: 'private-term' }] },
    }),
  );
  const zip = makeZip({ 'videos_watched.json': '{}' });
  zip[0] = 0;
  const data = await ingestFiles(
    [
      good,
      good,
      file('a.zip', zip),
      file('b.json', '{'),
      file('c.json', '[{"x":1}]'),
      file('d.json', 'x'.repeat(1024)),
    ],
    undefined,
    { maxEntryBytes: 512, maxTotalBytes: 4096 },
    { includeDms: true },
  );
  expect(data.report).toMatchObject({
    duplicates: 1,
    files: 6,
    problems: { size: 1, json: 1, readError: 1, format: 1 },
  });
  const panel = importReport(data.activities, data.report!);
  expect(panel.textContent).not.toContain('private-term');
  expect(panel.textContent).toContain('Videos in messages');
  expect(panel.querySelectorAll('tbody tr')).toHaveLength(11);
  expect(panel.querySelectorAll('dl div')).toHaveLength(9);
});
it('compares equal weekday windows with adequate recorded days and app coverage', () => {
  const build = (factor: number) =>
    Array.from({ length: 57 }, (_, i) =>
      Array.from({ length: i <= 28 ? 2 : factor }, (_, j) => act({ at: at(2025, 1, i, j) })),
    ).flat();
  const first = at(2025, 1, 1, 0);
  const rows = build(3);
  expect(recent(rows, first, false).querySelector('.pace')!.textContent).toContain('+50%');
  expect(recent(build(2), first, false).querySelector('.pace')!.textContent).toContain('0%');
  expect(recent(build(1), first, false).querySelector('.pace')!.textContent).toContain('-50%');
  expect(recent(rows, first, true).querySelector('.pace')).toBeNull();
  expect(recent(rows, first + 86400000, false).querySelector('.pace')).toBeNull();
  rows.at(-1)!.platform = 'instagram';
  expect(recent(rows, first, false).querySelector('.pace')).toBeNull();
});
it('counts overlapping app minutes once, splits at midnight and treats zero as a real reference', () => {
  const midnight = at(2025, 1, 2, 0);
  const data = [
    act({ at: midnight - 30000 }),
    act({ at: midnight - 20000, platform: 'instagram' }),
    act({ at: midnight + 10000 }),
    act({ at: midnight + 60000 }),
  ];
  const view = prepareViewing(data);
  const { intervals, minutes } = view();
  expect(minutes).toBeCloseTo(110 / 60);
  expect(view(-Infinity, midnight).minutes + view(midnight).minutes).toBeCloseTo(minutes);
  const panel = checkDays('2025-01-01', '2025-01-02', intervals);
  const input = panel.querySelector<HTMLInputElement>('input[type=number]')!;
  const enter = (v: string) => {
    input.value = v;
    panel.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
  };
  enter('0');
  expect(panel.querySelector('output')!.textContent).toContain('1.3 min');
  enter('1');
  expect(panel.querySelector('output')!.textContent).toContain('0.9 min');
  enter('2');
  expect(panel.querySelectorAll('article')).toHaveLength(2);
  expect(panel.querySelector('output')!.textContent).toContain('1.4 min');
  for (const button of panel.querySelectorAll<HTMLButtonElement>('article button')) button.click();
  expect(panel.querySelector('output')!.textContent).toBe('');
});

it('rejects impossible dates and distinguishes invalid records from bad files', async () => {
  const dates = [
    '2024-02-29 04:00:00',
    '2025-02-29 04:00:00',
    '2025-13-01 00:00:00',
    '2025-09-01 12:60:00',
    '2025-09-01 24:00:00',
    '2025-09-01 00:00:60',
  ];
  const data = await ingestFiles([
    file(
      'user_data.json',
      JSON.stringify({ Activity: { Likes: dates.map((Date) => ({ Date })) } }),
    ),
    file('videos_watched.json', '[{"timestamp":1740000000},{"timestamp":1740000000000}]'),
    file('Watch History.txt', 'Date: impossible\n\nDate: 2025-08-12 16:00:00\n\n'),
  ]);
  expect(data.activities).toHaveLength(3);
  expect(data.report!.rejected).toBe(7);
  expect(data.skippedFiles).toBeUndefined();
});

it('calibrates a separate scenario from overlapping days only and resets on removal', () => {
  const intervals: [number, number][] = [1, 2, 3, 4].map((d) => {
    const t = at(2025, 1, d);
    return [t, t + (d === 4 ? 60 : 10) * 60000];
  });
  const panel = checkDays('2025-01-01', '2025-01-05', intervals);
  const scenario = () => panel.querySelector('.device-scenario')!.textContent;
  function enter(day: number, value: number) {
    panel.querySelector<HTMLInputElement>('input[type=date]')!.value = '2025-01-0' + day;
    panel.querySelector<HTMLInputElement>('input[type=number]')!.value = String(value);
    panel.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
  }
  enter(5, 90);
  enter(1, 0);
  enter(2, 15);
  expect(scenario()).toContain('at least 3');
  enter(3, 45);
  expect(scenario()).toContain('3h');
  enter(1, 1440);
  enter(2, 1440);
  expect(scenario()).toContain('exceeds');
  panel.querySelectorAll<HTMLButtonElement>('article button')[1]!.click();
  expect(scenario()).toContain('at least 3');
});
