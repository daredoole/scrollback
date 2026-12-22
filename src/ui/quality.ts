import { formatInt, formatDecimal, t, intlLocale, type Key } from '../i18n';
import { KINDS, type Kind, type Platform, type Activity, type Dataset } from '../types';
import { startOfDay } from '../stats/compute';
import { h } from './dom';
import { percent, formatDuration } from './format';
import { iso } from './lab';

const names: Record<Kind, Key> = {
  watch: 'stat.watched',
  like: 'stat.likes',
  save: 'engagement.saved',
  share: 'engagement.shared',
  comment: 'stat.comments',
  search: 'stat.searches',
  hashtag: 'hashtags.eyebrow',
  post: 'qa.post',
  follow: 'qa.follow',
  follower: 'qa.follower',
  dm: 'qa.dm',
};
const row = (name: string, value: string) => h('div', {}, h('dt', {}, name), h('dd', {}, value));

export function importReport(activities: Activity[], report: NonNullable<Dataset['report']>) {
  const stats = h(
    'dl',
    {},
    row(t('qa.files'), formatInt(report.files)),
    row(t('qa.read'), formatInt(report.bytes) + ' B'),
    row(t('qa.kept'), formatInt(activities.length)),
    row(t('qa.rejected'), formatInt(report.rejected)),
    row(t('lab.duplicates'), formatInt(report.duplicates)),
  );
  for (const issue of ['size', 'json', 'readError', 'format'] as const) {
    const n = report.problems[issue];
    if (n) stats.append(row(t(`qa.${issue}`), formatInt(n)));
  }
  const table = h(
    'table',
    {},
    h(
      'thead',
      {},
      h(
        'tr',
        {},
        h('th', { scope: 'col' }, t('x.events')),
        h('th', { scope: 'col' }, t('platform.tiktok')),
        h('th', { scope: 'col' }, t('platform.instagramShort')),
      ),
    ),
  );
  const counts = { tiktok: new Map<Kind, number>(), instagram: new Map<Kind, number>() };
  for (const a of activities) {
    const m = counts[a.platform];
    m.set(a.kind, (m.get(a.kind) ?? 0) + 1);
  }
  const body = h('tbody');
  for (const kind of KINDS) {
    if (kind === 'dm' && !report.includeDms) continue;
    body.append(
      h(
        'tr',
        {},
        h('th', { scope: 'row' }, t(names[kind])),
        ...[counts.tiktok, counts.instagram].map((m) =>
          h('td', {}, m.has(kind) ? formatInt(m.get(kind)!) : '—'),
        ),
      ),
    );
  }
  table.append(body);
  return h(
    'details',
    { class: 'import-report' },
    h('summary', {}, t('lab.report')),
    stats,
    table,
    h('p', {}, t('qa.none')),
  );
}

// Use local midnights so both windows contain four of every weekday across DST.
function offset(ms: number, n: number) {
  const d = new Date(ms);
  return +new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}
export function recent(watches: Activity[], from: number, incomplete: boolean) {
  const box = h('section', { class: 'recent' }, h('h3', {}, t('qa.recent')));
  const finish = offset(watches.at(-1)!.at, 1);
  const middle = offset(finish, -28);
  const start = offset(finish, -56);
  const periods = [start, middle].map((first) => ({
    first,
    days: new Map<number, number>(),
    apps: { tiktok: new Set<number>(), instagram: new Set<number>() },
    total: 0,
    night: 0,
  }));
  for (let i = watches.length - 1; i >= 0; i--) {
    const a = watches[i]!;
    if (a.at < start) break;
    const p = periods[Number(a.at >= middle)]!;
    const day = startOfDay(a.at);
    p.days.set(day, (p.days.get(day) ?? 0) + 1);
    p.apps[a.platform].add(day);
    p.total++;
    if (new Date(a.at).getHours() < 5) p.night++;
  }
  const a = periods[0]!,
    b = periods[1]!;
  const weak = (app: Platform) =>
    Math.max(a.apps[app].size, b.apps[app].size) > 0 &&
    Math.min(a.apps[app].size, b.apps[app].size) < 7;
  if (
    incomplete ||
    from > start ||
    Math.min(a.days.size, b.days.size) < 14 ||
    weak('tiktok') ||
    weak('instagram')
  ) {
    box.append(h('p', {}, t('qa.limited')), h('small', {}, t('qa.rule')));
    return box;
  }
  const rate = (p: typeof a) => p.total / p.days.size;
  const delta = (x: number, y: number) => {
    const change = 100 * (y / x - 1);
    return (change >= 0.05 ? '+' : '') + formatDecimal(Math.abs(change) < 0.05 ? 0 : change);
  };
  const dates = new Intl.DateTimeFormat(intlLocale(), { day: 'numeric', month: 'short' });
  const context = h(
    'p',
    {},
    t('qa.context', {
      total: delta(a.total, b.total),
      a: formatInt(a.days.size),
      b: formatInt(b.days.size),
    }),
  );

  const title = h(
    'p',
    { class: 'pace' },
    t('qa.pace', {
      delta: delta(rate(a), rate(b)),
    }),
  );
  const cards = h('div', { class: 'recent-grid' });
  for (const p of periods) {
    const daily = [...p.days.values()].sort((x, y) => x - y);
    const mid = (daily.length - 1) / 2;
    const median = (daily[Math.floor(mid)]! + daily[Math.ceil(mid)]!) / 2;
    cards.append(
      h(
        'article',
        {},
        h('b', {}, dates.format(p.first) + ' – ' + dates.format(offset(p.first, 27))),
        h('meter', {
          min: '0',
          max: String(Math.max(rate(a), rate(b))),
          value: String(rate(p)),
          'aria-label': t('flow.rate'),
        }),
        h(
          'dl',
          {},
          row(t('stat.watched'), formatInt(p.total)),
          row(t('flow.rate'), formatDecimal(rate(p))),
          row(t('qa.typical'), formatDecimal(median)),
          row(t('x.days'), formatInt(p.days.size)),
          row(t('flow.night'), percent(p.night / p.total)),
        ),
      ),
    );
  }
  box.append(title, context, cards, h('small', {}, t('qa.rule')));
  return box;
}

// Compare the already merged intervals, including time carried over from yesterday.
export function checkDays(first: string, last: string, intervals: [number, number][]) {
  const date = h('input', { type: 'date', min: first, max: last, value: last, required: '' });
  const device = h('input', {
    type: 'number',
    min: '0',
    step: 'any',
    inputmode: 'decimal',
    required: '',
    autocomplete: 'off',
  });
  const limit = () => {
    const d = +new Date(date.value + 'T00:00:00');
    device.max = String((offset(d, 1) - d) / 60000);
  };
  date.oninput = limit;
  limit();
  const form = h(
    'form',
    {},
    h('label', {}, t('qa.day'), date),
    h('label', {}, t('est.device'), device),
    h('button', { type: 'submit' }, t('qa.add')),
  );
  const readings = new Map<string, { actual: number; estimate: number }>();
  const list = h('div', { class: 'readings' });
  const summary = h('output', { 'aria-live': 'polite' });
  const scenario = h('p', { class: 'device-scenario', 'aria-live': 'polite' });
  const total = intervals.reduce((sum, [a, b]) => sum + b - a, 0) / 60000;
  const maxMinutes =
    (offset(+new Date(last + 'T00:00:00'), 1) - +new Date(first + 'T00:00:00')) / 60000;
  const draw = () => {
    let measured = 0,
      modeled = 0,
      days = 0;
    let diff = 0,
      absolute = 0;
    list.replaceChildren();
    for (const [key, { actual, estimate }] of readings) {
      // Missing history is not a measured zero. Scale only from overlapping days.
      if (estimate > 0) {
        measured += actual;
        modeled += estimate;
        days++;
      }
      diff += estimate - actual;
      absolute += Math.abs(estimate - actual);
      const remove = h('button', { type: 'button', 'aria-label': t('qa.remove') + ' ' + key }, '×');
      remove.onclick = () => {
        readings.delete(key);
        draw();
        date.focus();
      };
      list.append(
        h(
          'article',
          {},
          h('b', {}, key),
          remove,
          h(
            'dl',
            {},
            row(t('qa.total'), formatDecimal(estimate)),
            row(t('est.device'), formatDecimal(actual)),
          ),
        ),
      );
    }
    const adjusted = days >= 3 ? total * (measured / modeled) : 0;
    scenario.textContent =
      days < 3
        ? t('est.calHint')
        : adjusted <= maxMinutes
          ? t('est.calResult', { days: formatInt(days), time: formatDuration(adjusted) })
          : t('est.calInvalid');
    summary.textContent = readings.size
      ? t('est.diff') +
        ' ' +
        formatDecimal(diff) +
        ' min · ' +
        t('qa.mean') +
        ' ' +
        formatDecimal(absolute / readings.size) +
        ' min'
      : '';
  };
  draw();
  form.onsubmit = (e) => {
    e.preventDefault();
    const start = +new Date(date.value + 'T00:00:00'),
      end = offset(start, 1);
    let ms = 0;
    for (const [l, r] of intervals) {
      if (l >= end) break;
      ms += Math.max(0, Math.min(end, r) - Math.max(start, l));
    }
    readings.set(date.value, { estimate: ms / 60000, actual: device.valueAsNumber });
    draw();
    device.value = '';
    if (date.value > first) date.value = iso(new Date(offset(start, -1)));
    limit();
    device.focus();
  };
  return h(
    'details',
    { class: 'days-check' },
    h('summary', {}, t('qa.check')),
    h('p', {}, t('qa.help')),
    form,
    list,
    summary,
    scenario,
  );
}
