import { intlLocale, t, formatInt, formatDecimal } from '../i18n';
import {
  availableYears,
  buildSessions,
  ENGAGED,
  span,
  startOfDay,
  type Scope,
} from '../stats/compute';
import type { Activity, Dataset, Platform } from '../types';
import { h } from './dom';
import { formatDate, formatMonthYear, weekdaysShort } from './format';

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
function summarize(rows: Activity[]) {
  const watches = rows.filter((a) => a.kind === 'watch');
  const sessions = apps
    .flatMap((p) =>
      buildSessions(
        watches
          .filter((a) => a.platform === p)
          .map((a) => a.at)
          .sort((a, b) => a - b),
      ).map((s) => ({ ...s, p })),
    )
    .sort((a, b) => b.minutes - a.minutes);
  return {
    watches,
    sessions,
    minutes: sessions.reduce((n, s) => n + s.minutes, 0),
    days: new Set(watches.map(day)).size,
  };
}
const minutes = (n: number) => formatDecimal(n) + ' min';
function select(label: string, options: string[]) {
  return h('select', { 'aria-label': label }, ...options.map((v) => h('option', {}, v)));
}

export function explore(data: Dataset, scope: Scope, back: () => void) {
  const years = availableYears(data.activities);
  const year = select(t('ready.pickLabel'), years.map(String));
  if (scope !== 'all') year.value = String(scope);
  const platform = select(t('x.platform'), [t('x.both'), ...apps.map(appName)]);
  const close = h('button', { class: 'btn btn-ghost', type: 'button' }, '← ' + t('x.back'));
  close.onclick = back;
  const body = h('div', { class: 'x-body' });
  const root = h(
    'section',
    { class: 'explore' },
    h('div', { class: 'x-controls' }, close, h('h2', {}, t('x.title')), year, platform),
    body,
  );
  let chosen: Date | undefined;
  const render = () => {
    const y = Number(year.value);
    const filter = apps[platform.selectedIndex - 1];
    const rows = data.activities.filter((a) => new Date(a.at).getFullYear() === y);
    const selected = rows.filter((a) => !filter || a.platform === filter);
    const { watches, sessions, minutes: total } = summarize(selected);
    const daily = new Map<number, Activity[]>();
    for (const a of selected) {
      if (!ENGAGED.has(a.kind)) continue;
      const date = day(a);
      if (!daily.has(date)) daily.set(date, []);
      daily.get(date)!.push(a);
    }
    const peak = [...daily].sort((a, b) => b[1].length - a[1].length)[0];
    const month = select(
      t('x.month'),
      Array.from({ length: 12 }, (_, i) => formatMonthYear(new Date(y, i, 1).getTime())),
    );
    const grid = h('div', { class: 'x-grid' });
    const detail = h('aside', { 'aria-live': 'polite' });
    const draw = (date: Date) => {
      month.selectedIndex = date.getMonth();
      const first = new Date(y, date.getMonth(), 1);
      const offset = (first.getDay() + 6) % 7;
      const max = peak?.[1].length ?? 1;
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
        btn.onclick = () => {
          chosen = d;
          grid.querySelector('[aria-pressed=true]')!.setAttribute('aria-pressed', 'false');
          btn.setAttribute('aria-pressed', 'true');
          const list = daily.get(n) ?? [];
          detail.replaceChildren(
            h('h3', {}, formatDate(n, true)),
            h('strong', {}, formatInt(list.length)),
            h('p', {}, t('x.events')),
            numbers(counts(list)),
          );
        };
        grid.append(btn);
        if (n === date.getTime()) btn.click();
      }
    };
    month.onchange = () => draw(new Date(y, month.selectedIndex, 1));
    draw(chosen?.getFullYear() === y ? chosen : new Date(peak?.[0] ?? new Date(y, 0, 1).getTime()));
    const range = (list: Activity[]) => {
      const bounds = span(list);
      return bounds
        ? formatDate(bounds.first) + ' – ' + formatDate(bounds.last)
        : t('ready.noWatch');
    };
    const comparison = apps.map((p) => {
      const list = rows.filter((a) => a.platform === p);
      const summary = summarize(list);
      return h(
        'article',
        {},
        h('h3', {}, appName(p)),
        h('p', {}, range(summary.watches)),
        numbers([
          [t('x.days'), formatInt(summary.days)],
          [t('x.time'), minutes(summary.minutes)],
          ...counts(list),
        ]),
      );
    });
    const trend = h('div', { class: 'x-trend' });
    const history = new Map<number, Activity[]>();
    for (const a of data.activities) {
      if (filter && a.platform !== filter) continue;
      const key = new Date(a.at).getFullYear();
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
        prev?.watches.length && a.watches.length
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
    body.replaceChildren(
      h(
        'section',
        { class: 'x-calendar' },
        h(
          'div',
          {},
          h('header', {}, h('h3', {}, t('x.activity')), month),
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
                    h('span', {}, appName(s.p) + ' · ' + times.format(s.start)),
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
        h('div', { class: 'x-compare' }, ...comparison),
      ),
      h('details', {}, h('summary', {}, t('x.method')), h('p', {}, t('x.math'))),
    );
  };
  year.onchange = platform.onchange = render;
  render();
  return root;
}
