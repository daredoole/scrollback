import { recent, checkDays } from './quality';
import { rhythm, evolution, comparison, replay } from './rhythm';
import {
  action,
  fingerprint,
  patterns,
  creators,
  insights,
  privacy,
  csv,
  timeline,
  iso,
} from './lab';
import { intlLocale, t, formatInt, formatDecimal } from '../i18n';
import {
  analyzeWatches,
  calendarSpan,
  availableYears,
  yearCoverage,
  ENGAGED,
  span,
  startOfDay,
  type Scope,
} from '../stats/compute';
import type { Activity, Dataset, Platform } from '../types';
import { prepareViewing } from '../stats/viewing';
import { h } from './dom';
import { formatDuration, formatHour, formatDate, formatMonthYear, weekdaysShort } from './format';

const apps = ['tiktok', 'instagram'] as const;
const appName = (p: Platform) => t(p === 'tiktok' ? 'platform.tiktok' : 'platform.instagramShort');
const day = (a: Activity) => startOfDay(a.at);
const metrics = [
  ['watch', 'stat.watched'],
  ['like', 'engagement.liked'],
  ['save', 'engagement.saved'],
  ['share', 'engagement.shared'],
  ['comment', 'engagement.commented'],
  ['search', 'stat.searches'],
  ['hashtag', 'hashtags.eyebrow'],
] as const;
function counts(rows: Activity[]) {
  return metrics.map(
    ([kind, key]) => [t(key), formatInt(rows.filter((a) => a.kind === kind).length)] as const,
  );
}
function numbers(items: readonly (readonly [string, string])[]) {
  return h(
    'dl',
    {},
    ...items.map(([label, value]) => h('div', {}, h('dt', {}, label), h('dd', {}, value))),
  );
}
// Compare only years with similar coverage in each contributing app.
function comparable(a: Activity[], b: Activity[]) {
  const bounds = (rows: Activity[], p: Platform) => {
    const days = new Set(rows.filter((r) => r.platform === p).map(day));
    const dates = [...days]
      .map((ms) => {
        const d = new Date(ms);
        return Date.UTC(2000, d.getMonth(), d.getDate());
      })
      .sort((x, y) => x - y);
    return dates;
  };
  return apps.every((p) => {
    const x = bounds(a, p),
      y = bounds(b, p);
    if (!x.length && !y.length) return true;
    const week = 7 * 86400000;
    return (
      Math.min(x.length, y.length) >= 10 &&
      Math.abs(x[0]! - y[0]!) <= week &&
      Math.abs(x.at(-1)! - y.at(-1)!) <= week
    );
  });
}
const minutes = (n: number) =>
  n >= 60 || (n > 0 && n < 1) ? formatDuration(n) : formatDecimal(n) + ' min';
function select(label: string, options: string[]) {
  return h('select', { 'aria-label': label }, ...options.map((v) => h('option', {}, v)));
}

export function explore(data: Dataset, scope: Scope, back: () => void, clear = back) {
  const view = prepareViewing(data.activities);
  const years = availableYears(data.activities);
  const year = select(t('ready.pickLabel'), years.map(String));
  const coverage = yearCoverage(data.activities, years);
  Array.from(year.options).forEach((option, i) => {
    const y = years[i]!;
    option.value = String(y);
    option.textContent = y + ' · ' + t('unit.day', { count: coverage.days.get(y)!.size });
  });
  year.value = String(scope === 'all' ? coverage.preferred : scope);
  const platform = select(t('x.platform'), [t('x.both'), ...apps.map(appName)]);
  const single = apps.findIndex((p) => data.activities.every((a) => a.platform === p));
  if (single >= 0) platform.selectedIndex = single + 1;
  const close = h('button', { class: 'btn btn-ghost', type: 'button' }, '← ' + t('x.back'));
  close.onclick = back;
  const body = h('div', { class: 'x-body' });
  const root = h(
    'section',
    { class: 'explore' },
    h('div', { class: 'x-controls' }, close, h('h2', {}, t('x.title')), year, platform),
    body,
  );
  const from = h('input', { type: 'date', 'aria-label': t('lab.start') });
  const to = h('input', { type: 'date', 'aria-label': t('lab.end') });
  const resetDates = () => {
    const y = Number(year.value);
    from.min = to.min = from.value = iso(new Date(y, 0, 1));
    from.max = to.max = to.value = iso(new Date(y, 11, 31));
  };
  resetDates();
  const tools = h(
    'div',
    { class: 'tools' },
    h('label', {}, t('lab.start'), from),
    h('label', {}, t('lab.end'), to),
  );
  const tabs = h('nav', { class: 'lab-nav' });
  root.insertBefore(tools, body);
  root.insertBefore(tabs, body);
  let active = 0;
  const pages = [
    'lab.overview',
    'x.activity',
    'x.sessions',
    'lab.creators',
    'lab.insights',
    'lab.privacy',
    'flow.compare',
  ] as const;
  const sections = [
    'calendar',
    'summary',
    'annual',
    'comparison',
    'charts',
    'timeline',
    'ranking',
    'insights',
    'privacy',
    'rhythm',
    'evolution',
    'periods',
    'model',
    'recent',
  ];
  const views = [
    ['calendar', 'summary', 'annual', 'comparison', 'rhythm'],
    ['charts', 'calendar'],
    ['summary', 'timeline'],
    ['ranking'],
    ['insights', 'evolution', 'recent'],
    ['privacy'],
    ['periods'],
  ];
  let loadComparison: () => void;
  const choose = (index: number) => {
    active = index;
    body.classList.toggle('session-layout', index === 2);
    if (index === 6) loadComparison();
    tools.hidden = year.hidden = index === 6;
    Array.from(tabs.children).forEach((b, i) =>
      b.setAttribute('aria-pressed', String(i === index)),
    );
    Array.from(body.children).forEach((el, i) => {
      const name = sections[i];
      (el as HTMLElement).hidden = !!name && name !== 'model' && !views[index]!.includes(name);
    });
  };
  pages.forEach((key, i) => tabs.append(action(t(key), () => choose(i))));
  const render = () => {
    const y = Number(year.value);
    const filter = apps[platform.selectedIndex - 1];
    const start = Number(from.value.slice(5).replace('-', ''));
    const end = Number(to.value.slice(5).replace('-', ''));
    const inRange = (a: Activity, k: number) => {
      const d = new Date(a.at);
      const md = (d.getMonth() + 1) * 100 + d.getDate();
      return d.getFullYear() === k && md >= start && md <= end;
    };
    const rows = data.activities.filter((a) => inRange(a, y));

    const selected = rows.filter((a) => !filter || a.platform === filter);
    const firstDate = new Date(from.value + 'T00:00:00');
    const lastDate = new Date(to.value + 'T00:00:00');
    const until = +new Date(y, lastDate.getMonth(), lastDate.getDate() + 1);
    const summary = view(+firstDate, until, filter);
    const { sessions, intervals, minutes: total } = summary;
    sessions.sort((a, b) => b.minutes - a.minutes);
    const watches = selected.filter((a) => a.kind === 'watch');
    const daily = new Map<number, Activity[]>();
    for (const a of selected) {
      if (!ENGAGED.has(a.kind)) continue;
      const date = day(a);
      if (!daily.has(date)) daily.set(date, []);
      daily.get(date)!.push(a);
    }
    const monthTotals = Array<number>(12).fill(0);
    const monthPeaks = new Map<number, number>();
    for (const [date, list] of daily) {
      const m = new Date(date).getMonth();
      monthTotals[m]! += list.length;
      const best = monthPeaks.get(m);
      if (best === undefined || list.length > daily.get(best)!.length) monthPeaks.set(m, date);
    }
    const peak = [...monthPeaks.values()].sort(
      (a, b) => daily.get(b)!.length - daily.get(a)!.length,
    )[0];
    const hourNames = Array.from({ length: 24 }, (_, h) => formatHour(h));
    const month = select(
      t('x.month'),
      Array.from({ length: 12 }, (_, i) => formatMonthYear(new Date(y, i, 1).getTime())),
    );
    const grid = h('div', { class: 'x-grid' });
    const detail = h('aside', { 'aria-live': 'polite' });
    const draw = (target: Date) => {
      const date = new Date(Math.max(+firstDate, Math.min(+lastDate, +target)));
      month.selectedIndex = date.getMonth();
      const first = new Date(y, date.getMonth(), 1);
      const offset = (first.getDay() + 6) % 7;
      const max = peak === undefined ? 1 : daily.get(peak)!.length;
      grid.replaceChildren(...weekdaysShort().map((s) => h('span', {}, s)));
      for (let i = 0; i < offset; i++) grid.append(h('span'));
      for (let i = 1; i <= new Date(y, date.getMonth() + 1, 0).getDate(); i++) {
        const d = new Date(y, date.getMonth(), i);
        const n = d.getTime();
        const value = daily.get(n)?.length ?? 0;
        const label = formatDate(n, true) + ' · ' + t('x.events') + ' ' + formatInt(value);
        const btn = h(
          'button',
          {
            type: 'button',
            'aria-label': label,
            title: label,
            'aria-pressed': String(n === date.getTime()),
            'data-level': String(Math.ceil(5 * Math.sqrt(value / max))),
          },
          String(i),
        );
        btn.disabled = d < firstDate || d > lastDate;
        btn.onclick = () => {
          grid.querySelector('[aria-pressed=true]')!.setAttribute('aria-pressed', 'false');
          btn.setAttribute('aria-pressed', 'true');
          const list = daily.get(n) ?? [];
          const nextDay = +new Date(y, d.getMonth(), d.getDate() + 1);
          detail.replaceChildren(
            h('h3', {}, formatDate(n, true)),
            h('strong', {}, formatInt(list.length)),
            h('p', {}, t('x.events')),
            h(
              'p',
              { class: 'day-time' },
              t('x.time') +
                ' · ' +
                minutes(
                  intervals.reduce(
                    (sum, [a, b]) => sum + Math.max(0, Math.min(b, nextDay) - Math.max(a, n)),
                    0,
                  ) / 60000,
                ),
            ),
            numbers(counts(list)),
            h(
              'details',
              { class: 'day-hours' },
              h('summary', {}, t('lab.hour')),
              ...Array.from({ length: 24 }, (_, hour) => {
                const n = list.filter((a) => new Date(a.at).getHours() === hour).length;
                return h(
                  'div',
                  {},
                  hourNames[hour]!,
                  h('meter', {
                    value: String(n),
                    max: String(Math.max(1, list.length)),
                    'aria-label': hourNames[hour]!,
                  }),
                  formatInt(n),
                );
              }),
            ),
          );
        };
        grid.append(btn);
        if (n === date.getTime()) btn.click();
      }
    };
    const openMonth = (m: number) => new Date(monthPeaks.get(m) ?? +new Date(y, m, 1));
    month.onchange = () => draw(openMonth(month.selectedIndex));
    draw(new Date(peak ?? +firstDate));
    const range = (list: Activity[]) => {
      const bounds = span(list);
      return bounds
        ? formatDate(bounds.first) + ' – ' + formatDate(bounds.last)
        : t('ready.noWatch');
    };
    const appCards = apps.map((p) => {
      const list = rows.filter((a) => a.platform === p);
      const appWatches = list.filter((a) => a.kind === 'watch');
      const appTotal = p === filter ? total : view(+firstDate, until, p).minutes;
      return h(
        'article',
        {},
        h('h3', {}, appName(p)),
        h('p', {}, range(appWatches)),
        numbers([
          [t('x.days'), formatInt(new Set(appWatches.map(day)).size)],
          [t('x.time'), minutes(appTotal)],
          ...counts(list),
        ]),
      );
    });
    const trend = h('div', { class: 'x-trend' });
    tools.querySelector('button')?.remove();
    tools.append(action('↓ CSV', () => csv(daily)));

    const history = new Map<number, Activity[]>();
    for (const a of data.activities) {
      if (filter && a.platform !== filter) continue;
      const key = new Date(a.at).getFullYear();
      if (!inRange(a, key)) continue;
      if (!history.has(key)) history.set(key, []);
      history.get(key)!.push(a);
    }
    const annual = years.map((k) => {
      const watches = (history.get(k) ?? []).filter((a) => a.kind === 'watch');
      return { watches, days: new Set(watches.map(day)).size };
    });
    const maxViews = Math.max(1, ...annual.map((a) => a.watches.length));
    annual.forEach((a, i) => {
      const prev = years[i + 1] === years[i]! - 1 ? annual[i + 1] : undefined;
      const change =
        prev?.watches.length &&
        a.watches.length &&
        !data.skippedFiles &&
        comparable(a.watches, prev.watches)
          ? formatDecimal(100 * (a.watches.length / prev.watches.length - 1)) + '%'
          : '—';
      const bar = h('meter', {
        min: '0',
        max: String(maxViews),
        value: String(a.watches.length),
        'aria-label': t('stat.watched'),
      });
      trend.append(
        h(
          'div',
          {},
          h('b', {}, String(years[i])),
          bar,
          h('b', {}, formatInt(a.watches.length)),
          h('span', {}, change),
          h('small', {}, range(a.watches) + ' · ' + t('x.days') + ' ' + formatInt(a.days)),
        ),
      );
    });
    const times = new Intl.DateTimeFormat(intlLocale(), {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
    const plots = patterns(
      y,
      daily,
      intervals,
      (d) => {
        plots.querySelector<HTMLButtonElement>('.expanded > button')?.click();
        draw(d);
        detail.scrollIntoView({ block: 'nearest' });
      },
      openMonth,
    );
    const description = from.value + ' – ' + to.value + ' · ' + platform.value;
    plots.querySelector('.plot')!.append(action('↓ PNG', () => fingerprint(y, description, daily)));
    plots.querySelectorAll<HTMLButtonElement>('.annual button').forEach((b, i) => {
      const d = new Date(y, 0, i + 1);
      b.disabled = d < firstDate || d > lastDate;
    });
    Array.from(month.options).forEach((op, i) => {
      op.textContent += ' · ' + formatInt(monthTotals[i]!);
      op.disabled = i < firstDate.getMonth() || i > lastDate.getMonth();
    });
    plots.querySelectorAll<HTMLButtonElement>('.bars button').forEach((b, i) => {
      b.disabled = month.options[i]!.disabled;
    });
    for (const grid of plots.querySelectorAll('.matrix')) {
      grid.querySelector<HTMLButtonElement>('button:enabled')!.tabIndex = 0;
    }
    const signals = analyzeWatches(watches);
    const limited = signals.some((s) => s.limited);
    const details = h(
      'details',
      { class: 'watch-signals' },
      h('summary', {}, t('signal.details')),
      ...signals.map((s) =>
        h(
          'article',
          {},
          h('b', {}, appName(s.platform), s.limited && ' · ' + t('signal.timing')),
          h('p', {}, formatDate(s.first, true) + ' – ' + formatDate(s.last, true)),
          numbers([
            [t('signal.recorded'), formatInt(s.records)],
            [t('signal.linked'), formatInt(s.linked)],
            [t('signal.unique'), formatInt(s.distinct)],
            [t('signal.fast'), formatInt(s.rapid)],
            [t('signal.soon'), formatInt(s.nearby)],
            [t('signal.later'), formatInt(s.later)],
            [t('signal.ties'), formatInt(s.tied)],
          ]),
        ),
      ),
      h('p', {}, t('signal.rule')),
      h('p', {}, t('signal.limit')),
    );
    const grouped = summary.profiles.some((p) => p.batched);
    const model = h(
      'details',
      { class: 'model' },
      h('summary', {}, t('x.method')),
      h('p', {}, t('x.math')),
      h('p', {}, t('est.rangeInfo')),
      h('p', {}, t('est.actionRule')),
      grouped && h('p', {}, t('est.batchRule')),
      ...summary.profiles.map((p) =>
        h(
          'p',
          {},
          appName(p.platform) +
            ' · ' +
            t(p.batched ? 'est.batch' : p.adaptive ? 'est.learned' : 'est.default') +
            ' · ' +
            t('est.params', {
              n: formatInt(p.samples),
              tail: formatDecimal(p.tail / 1000),
              cap: formatDecimal(p.cap / 1000),
              gap: formatDecimal(p.split / 60000),
            }),
        ),
      ),
      h(
        'p',
        {},
        t('est.signals', { ties: formatInt(summary.tied), tails: formatInt(summary.isolated) }),
      ),
    );
    const reference = h('input', {
      type: 'number',
      min: '0',
      max: String((until - +firstDate) / 60000),
      step: 'any',
      inputmode: 'decimal',
      placeholder: 'min',
    });
    const difference = h('output', { 'aria-live': 'polite' });
    reference.oninput = () => {
      const n = reference.valueAsNumber;
      difference.textContent =
        reference.checkValidity() && Number.isFinite(n)
          ? t('est.diff') + ' ' + formatDecimal(total - n) + ' min'
          : '';
    };
    const calibration = h(
      'details',
      { class: 'reference' },
      h('summary', {}, t('est.check')),
      h('p', {}, t('est.reference')),
      h('label', {}, t('est.device'), reference),
      difference,
    );
    const custom = h('div');
    loadComparison = () => {
      if (!custom.firstChild)
        custom.append(comparison(data.activities, view, filter, from.value, to.value));
    };
    const sessionHistory = timeline(sessions);
    sessionHistory.prepend(replay(watches, sessions[0]));
    body.replaceChildren(
      h(
        'section',
        { class: 'x-calendar' },
        h(
          'div',
          {},
          h('header', {}, h('h3', {}, t('x.activity')), month),
          h(
            'p',
            { class: 'year-summary' },
            t('x.events') +
              ' · ' +
              formatInt(monthTotals.reduce((sum, n) => sum + n, 0)) +
              '  ·  ' +
              t('x.days') +
              ' · ' +
              formatInt(new Set(watches.map(day)).size),
          ),
          grid,
          h('p', {}, t('x.legend')),
        ),
        detail,
      ),
      h(
        'section',
        {},
        h('h3', {}, t('x.sessions') + ' · ' + year.value),
        numbers([
          [t('stat.watched'), formatInt(watches.length)],
          [t('x.time'), minutes(total)],
          [t('x.sessions'), formatInt(sessions.length)],
          [t('x.binges'), formatInt(sessions.filter((s) => s.minutes >= 60).length)],
        ]),
        summary.profiles.length > 0
          ? h(
              'div',
              { class: 'estimate' },
              ...signals
                .filter((s) => s.days < calendarSpan(+firstDate, +lastDate) && s.days < 300)
                .map((s) =>
                  h(
                    'p',
                    { class: 'time-flag' },
                    appName(s.platform) +
                      ' · ' +
                      t('signal.window', { days: t('unit.day', { count: s.days }) }),
                  ),
                ),
              limited &&
                h(
                  'div',
                  { class: 'time-flag' },
                  h('b', {}, t('signal.timing')),
                  h('p', {}, t('signal.reason')),
                ),
              h('b', {}, t('est.evidence')),
              ...summary.profiles.map((p) =>
                h(
                  'p',
                  { class: 'timing-evidence' },
                  appName(p.platform) +
                    ' · ' +
                    (p.learned
                      ? t('est.fitted', { seconds: formatInt(p.split / 1000) })
                      : t(p.batched ? 'signal.timing' : p.adaptive ? 'est.pace' : 'est.default')),
                ),
              ),
              h(
                'p',
                {},
                t('est.matches', {
                  matched: formatInt(summary.matched),
                  extended: formatInt(summary.extended),
                }),
              ),
              h('b', {}, t('est.range')),
              h('span', {}, minutes(summary.low) + ' – ' + minutes(summary.high)),
              h(
                'p',
                {},
                t(
                  grouped
                    ? 'est.batch'
                    : summary.profiles.some((p) => !p.adaptive)
                      ? 'est.sparse'
                      : 'est.basis',
                ),
              ),
              details,
              calibration,
              checkDays(from.value, to.value, intervals),
            )
          : null,
        sessions.length
          ? h(
              'ol',
              {},
              ...sessions
                .slice(0, 5)
                .map((s) =>
                  h(
                    'li',
                    {},
                    h('span', {}, appName(s.platform) + ' · ' + times.format(s.start)),
                    h('b', {}, formatInt(s.videos) + ' ▶'),
                    h('b', {}, minutes(s.minutes)),
                  ),
                ),
            )
          : h('p', {}, t('ready.noWatch')),
      ),
      h(
        'section',
        {},
        h('h3', {}, t('x.trend')),
        h('p', {}, t('x.delta')),
        trend,
        years.length === 1 && h('p', {}, t('x.single')),
      ),
      h(
        'section',
        {},
        h('h3', {}, t('x.compare') + ' · ' + year.value),
        h('p', {}, t('x.coverage')),
        data.skippedFiles
          ? h('p', { class: 'ready-note' }, t('x.skipped', { n: data.skippedFiles }))
          : null,
        h('div', { class: 'x-compare' }, ...appCards),
      ),
      plots,
      sessionHistory,
      creators(selected, data),
      insights(selected, data, sessions, total, summary.switches),
      privacy(description, watches.length, clear),
      rhythm(watches),
      evolution(selected),
      custom,
      model,
      watches.length
        ? recent(watches, +firstDate, !!data.skippedFiles)
        : h('section', { class: 'recent' }, t('ready.noWatch')),
    );
    choose(active);
  };
  year.onchange = () => {
    resetDates();
    render();
  };
  platform.onchange = render;
  from.onchange = to.onchange = () => {
    if (
      !from.checkValidity() ||
      !to.checkValidity() ||
      !from.value ||
      !to.value ||
      from.value > to.value
    )
      resetDates();
    render();
  };

  render();
  return root;
}
