import { chartImage } from './chart-image';
import { formatDecimal, formatInt, intlLocale, t } from '../i18n';
import { creatorRanks, startOfDay, watchSummary } from '../stats/compute';
import { emojis, topCounts } from '../lib/text';
import type { Dataset, Activity } from '../types';
import { formatDate, formatHour, months, percent, weekdays } from './format';
import { h } from './dom';
import { reviewDownload } from './preview';

export const iso = (date: Date) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
export function action(label: string, fn: () => void) {
  const b = h('button', { type: 'button' }, label);
  b.onclick = fn;
  return b;
}
function chart(
  title: string,
  items: [string, number][],
  type: string,
  select: (i: number) => void,
) {
  const read = h('output', { 'aria-live': 'polite' });
  const grid = h('div', { class: 'matrix ' + type });
  read.textContent =
    t('x.events') + ' · ' + formatInt(items.reduce((sum, item) => sum + item[1], 0));
  if (type === 'bars')
    read.textContent = formatDecimal(items.reduce((sum, item) => sum + item[1], 0)) + ' min';

  const max = Math.max(1, ...items.map((a) => a[1]));
  items.forEach(([name, n], i) => {
    const label = name + ' · ' + formatDecimal(n);
    const show = () => {
      read.textContent = label;
    };
    const button = action('', () => {
      show();
      select(i);
    });
    button.onfocus = button.onmouseenter = show;
    button.title = label;
    button.tabIndex = i === 0 ? 0 : -1;

    button.onkeydown = (e) => {
      const vertical = type === 'annual' ? 1 : 24;
      const horizontal = type === 'annual' ? 7 : 1;
      const step: Record<string, number> = {
        ArrowLeft: -horizontal,
        ArrowRight: horizontal,
        ArrowDown: vertical,
        ArrowUp: -vertical,
      };
      if (step[e.key]) {
        e.preventDefault();
        (grid.children[i + step[e.key]!] as HTMLElement)?.focus();
      }
    };

    button.setAttribute('aria-label', label);
    button.dataset.level = String(Math.ceil(Math.sqrt(n / max) * 5));
    button.style.setProperty('--height', String(n / max));
    if (type === 'bars') button.textContent = name.slice(0, 3);
    grid.append(button);
  });
  const box = h('article', { class: 'plot' }, h('h3', {}, title), read, grid);
  const tip = h('span', { class: 'plot-tip', 'aria-hidden': 'true' });
  box.append(tip);
  const tooltip = (e: Event) => {
    if (e.target instanceof HTMLButtonElement) {
      const item = e.target;
      tip.textContent = item.title;
      tip.hidden = false;
      const r = item.getBoundingClientRect();
      tip.style.left =
        Math.max(
          8,
          Math.min(window.innerWidth - tip.offsetWidth - 8, r.x + (r.width - tip.offsetWidth) / 2),
        ) + 'px';
      tip.style.top = Math.max(8, r.y - tip.offsetHeight - 8) + 'px';
    }
  };
  grid.onpointerover = tooltip;
  grid.addEventListener('focusin', tooltip);
  const hide = () => {
    tip.hidden = true;
  };
  grid.onpointerleave = hide;
  grid.addEventListener('focusout', hide);
  grid.onclick = hide;
  const expand = action(t('lab.expand'), () => {
    expand.textContent = box.classList.toggle('expanded') ? t('lab.collapse') : t('lab.expand');
  });
  box.onkeydown = (e) => {
    if (e.key === 'Escape' && box.classList.contains('expanded')) {
      expand.click();
      expand.focus();
    }
  };
  box.prepend(expand);
  return box;
}

export function patterns(
  y: number,
  daily: Map<number, Activity[]>,
  intervals: Array<[number, number]>,
  pick: (d: Date) => void,
  openMonth: (m: number) => Date,
) {
  const days: Date[] = [];
  for (let d = 1; new Date(y, 0, d).getFullYear() === y; d++) days.push(new Date(y, 0, d));
  const annual = chart(
    t('lab.year'),
    days.map((d) => [formatDate(+d), daily.get(+d)?.length ?? 0]),
    'annual',
    (i) => pick(days[i]!),
  );
  const labels = weekdays();
  const hourNames = Array.from({ length: 24 }, (_, i) => formatHour(i));
  const cells = Array.from(
    { length: 168 },
    (_, i) => [labels[Math.floor(i / 24)] + ' ' + hourNames[i % 24], 0] as [string, number],
  );
  for (const rows of daily.values())
    for (const a of rows) {
      const d = new Date(a.at);
      cells[((d.getDay() + 6) % 7) * 24 + d.getHours()]![1]++;
    }
  const drill = h('div', { class: 'hour-days' });
  const hours = chart(t('lab.hour'), cells, 'hours', (i) => {
    const hits = [...daily]
      .map(([day, rows]) => ({
        day,
        count: rows.filter((a) => {
          const d = new Date(a.at);
          return ((d.getDay() + 6) % 7) * 24 + d.getHours() === i;
        }).length,
      }))
      .filter((d) => d.count)
      .sort((a, b) => b.count - a.count);
    drill.replaceChildren(
      ...hits.map((hit) =>
        action(formatDate(hit.day) + ' · ' + formatInt(hit.count), () => pick(new Date(hit.day))),
      ),
    );
  });

  const monthNames = months();
  const totals = monthNames.map(() => 0);
  for (const [start, end] of intervals) {
    const date = new Date(start);
    const next = +new Date(y, date.getMonth() + 1, 1);
    totals[date.getMonth()]! += (Math.min(end, next) - start) / 60000;
    if (end > next && date.getMonth() < 11) totals[date.getMonth() + 1]! += (end - next) / 60000;
  }
  const bars = chart(
    t('lab.monthly'),
    monthNames.map((m, i) => [m, totals[i]!]),
    'bars',
    (i) => pick(openMonth(i)),
  );
  const first = annual.querySelector('.matrix')!.firstElementChild as HTMLElement;
  first.style.gridRowStart = String(((days[0]!.getDay() + 6) % 7) + 1);
  hours.append(
    h(
      'div',
      { class: 'axis hours-axis' },
      ...[0, 6, 12, 18, 23].map((n) => h('span', {}, formatHour(n))),
    ),
    h('small', {}, labels[0] + ' ↓ ' + labels[6]),
    drill,
  );
  annual.append(
    h('div', { class: 'axis' }, ...monthNames.map((m) => h('span', {}, m.slice(0, 3)))),
  );
  annual.append(h('p', {}, t('x.legend')));

  bars.append(
    action(t('summary.save'), () =>
      chartImage(
        t('lab.monthly') + ' · ' + y,
        monthNames.map((name, i) => [name, totals[i]!]),
      ),
    ),
  );
  hours.append(
    action(t('summary.save'), () => chartImage(t('lab.hour') + ' · ' + y, cells, labels)),
  );
  return h('section', { class: 'plots' }, annual, hours, bars);
}

export function creators(rows: Activity[], data: Dataset) {
  const ranks = creatorRanks(rows, data.usernames);
  const search = h('input', {
    type: 'search',
    placeholder: t('lab.search'),
    'aria-label': t('lab.search'),
  });
  const order = h(
    'select',
    { 'aria-label': t('lab.rank') },
    h('option', {}, t('lab.rank')),
    h('option', {}, 'A–Z'),
  );
  const list = h('div', { class: 'ranks' });
  const draw = () => {
    const hits = ranks.filter((a) => a.label.includes(search.value.toLowerCase().trim()));
    if (order.selectedIndex) hits.sort((a, b) => a.label.localeCompare(b.label));
    list.replaceChildren();
    if (!hits.length) list.append(h('p', {}, t('lab.empty')));
    let i = 0;
    const more = action(t('lab.more'), () => page());
    const page = () => {
      more.remove();
      for (const r of hits.slice(i, i + 30)) {
        const meter = h('meter', {
          max: String(ranks[0]!.count),
          value: String(r.count),
          'aria-label': r.label,
        });
        list.append(
          h(
            'div',
            {},
            h('b', {}, String(++i)),
            h('span', {}, '@' + r.label),
            meter,
            formatInt(r.count),
          ),
        );
      }
      if (i < hits.length) list.append(more);
    };
    page();
  };
  search.oninput = order.onchange = draw;
  draw();
  return h(
    'section',
    {},
    h('h3', {}, t('lab.creators')),
    h('p', {}, t('creators.body')),
    search,
    order,
    list,
  );
}

type Sessions = ReturnType<typeof watchSummary>['sessions'];
export function insights(
  rows: Activity[],
  data: Dataset,
  sessions: Sessions,
  minutes: number,
  switches: number,
) {
  const watches = rows.filter((a) => a.kind === 'watch').sort((a, b) => a.at - b.at);

  const panel = h('section', {}, h('h3', {}, t('lab.insights')), h('p', {}, t('lab.enough')));
  const add = (label: string, value: string) =>
    panel.append(h('div', { class: 'fact' }, label, h('b', {}, value)));
  if (watches.length >= 10) {
    const weekends = watches.filter((a) => [0, 6].includes(new Date(a.at).getDay())).length;
    let gap = 0;
    for (let i = 1; i < watches.length; i++)
      gap = Math.max(gap, watches[i]!.at - watches[i - 1]!.at);
    // A half-open rolling window handles sessions that straddle a clock hour.
    let left = 0,
      peak = 0,
      peakAt = 0;
    for (let i = 0; i < watches.length; i++) {
      while (watches[i]!.at - watches[left]!.at >= 3600000) left++;
      if (i - left + 1 > peak) {
        peak = i - left + 1;
        peakAt = watches[left]!.at;
      }
    }
    const stamp = new Intl.DateTimeFormat(intlLocale(), {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    add(t('est.record'), formatInt(peak) + ' · ' + stamp.format(peakAt));
    if (new Set(watches.map((w) => w.platform)).size > 1)
      add(t('est.switches'), formatInt(switches));
    add(t('est.rapid'), formatInt(sessions.reduce((n, s) => n + s.rapid, 0)));
    add(t('lab.weekend'), percent(weekends / watches.length));
    add(t('lab.pace'), formatDecimal((minutes * 60) / watches.length));
    add(
      t('lab.late'),
      formatInt(sessions.filter((s) => startOfDay(s.start) !== startOfDay(s.end)).length),
    );
    add(t('lab.gap'), formatDecimal(gap / 3600000));
  }
  const authors = creatorRanks(rows, data.usernames);
  const interactions = authors.reduce((n, r) => n + r.count, 0);
  if (interactions >= 10)
    add(t('lab.repeat'), percent((interactions - authors.length) / interactions));
  const emoji = topCounts(
    rows.flatMap((a) => (a.kind === 'comment' && a.text ? emojis(a.text) : [])),
    6,
  );
  if (emoji.length)
    add(t('emojis.eyebrow'), emoji.map((e) => e.value + ' × ' + e.count).join('  '));
  const friends = topCounts(
    rows.flatMap((a) => (a.kind === 'dm' && a.author ? [a.platform + ' · ' + a.author] : [])),
    5,
  );
  const searches = rows.filter((a) => a.kind === 'search' && a.text);
  const changes = h('details', {}, h('summary', {}, t('lab.creators')));
  const privateList = h(
    'details',
    {},
    h('summary', {}, t('stat.searches') + ' / ' + t('bestie.eyebrow')),
  );
  for (const f of friends) privateList.append(h('p', {}, f.value + ' × ' + f.count));
  months().forEach((name, i) => {
    const makers = creatorRanks(
      rows.filter((a) => new Date(a.at).getMonth() === i),
      data.usernames,
    ).slice(0, 3);
    if (makers.length)
      changes.append(
        h('p', {}, name + ' · ' + makers.map((m) => m.label + ' × ' + m.count).join(', ')),
      );
    const ranked = topCounts(
      searches.filter((a) => new Date(a.at).getMonth() === i).map((a) => a.text!.toLowerCase()),
      3,
    );
    if (ranked.length)
      privateList.append(
        h('p', {}, name + ' · ' + ranked.map((r) => r.value + ' × ' + r.count).join(', ')),
      );
  });
  if (authors.length) panel.append(changes);
  if (friends.length + searches.length) panel.append(privateList);
  return panel;
}

const historyKey = 'scrollback.totals';
export function privacy(label: string, n: number, clear: () => void) {
  const history = h('pre');
  const previous = h('output', { 'aria-live': 'polite' });
  const read = () => {
    try {
      history.textContent = localStorage.getItem(historyKey) ?? '';
      const saved = localStorage.getItem('scrollback.compare');
      if (saved) {
        const record = JSON.parse(saved);
        if (record.label === label && Number.isSafeInteger(record.n))
          previous.textContent = t('flow.saved') + ' · ' + formatInt(n - record.n);
      }
    } catch {
      history.textContent = t('status.failed');
    }
  };
  read();
  const save = action(t('lab.save'), () => {
    try {
      localStorage.setItem(
        historyKey,
        (label + ' · ' + formatInt(n) + '\n' + history.textContent).slice(0, 4000),
      );
      read();
      localStorage.setItem('scrollback.compare', JSON.stringify({ label, n }));
    } catch {
      history.textContent = t('status.failed');
    }
  });
  const erase = action(t('lab.clear'), () => {
    try {
      localStorage.removeItem(historyKey);
      localStorage.removeItem('scrollback.compare');
    } catch {
      history.textContent = t('status.failed');
      return;
    }
    clear();
  });
  return h(
    'section',
    {},
    h('h3', {}, t('lab.privacy')),
    h('p', {}, t('lab.local')),
    save,
    erase,
    previous,
    history,
  );
}

export function csv(daily: Map<number, Activity[]>) {
  const rows = ['date,tiktok,instagram'];
  for (const [day, events] of [...daily].sort((a, b) => a[0] - b[0])) {
    const tt = events.filter((a) => a.platform === 'tiktok').length;
    rows.push([iso(new Date(day)), tt, events.length - tt].join(','));
  }
  const csv = rows.join('\r\n');
  void reviewDownload(new Blob([csv], { type: 'text/csv' }), 'scrollback.csv', csv);
}

export function timeline(ranked: Sessions) {
  const time = new Intl.DateTimeFormat(intlLocale(), { dateStyle: 'medium', timeStyle: 'short' });
  const sessions = [...ranked].sort((a, b) => b.start - a.start);
  const panel = h('section', {}, h('h3', {}, t('x.sessions')));
  if (!sessions.length) panel.append(h('p', {}, t('ready.noWatch')));
  let i = 0;
  const more = action(t('lab.more'), () => show());
  const show = () => {
    more.remove();
    for (const s of sessions.slice(i, i + 25)) {
      panel.append(
        h(
          'details',
          {},
          h(
            'summary',
            {},
            time.format(s.start) + ' · ' + s.platform + ' · ' + formatDecimal(s.minutes) + ' min',
          ),
          h(
            'p',
            {},
            time.format(s.start) +
              ' → ' +
              time.format(s.end) +
              ' · ' +
              t('stat.watched') +
              ' ' +
              formatInt(s.videos) +
              ' · ' +
              t('est.rapid') +
              ' ' +
              formatInt(s.rapid),
          ),
        ),
      );
      i++;
    }
    if (i < sessions.length) panel.append(more);
  };
  show();
  return panel;
}

/** Export only daily counts and filter labels. No account, query, or DM text. */
export function fingerprint(y: number, description: string, daily: Map<number, Activity[]>) {
  const canvas = h('canvas', { width: '1200', height: '630' });
  const ctx = canvas.getContext('2d')!;
  const background = ctx.createLinearGradient(0, 0, 1200, 630);
  background.addColorStop(0, '#331943');
  background.addColorStop(1, '#0d0a20');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 1200, 630);
  ctx.fillStyle = '#fff';
  ctx.font = '800 34px Archivo, sans-serif';
  ctx.fillText('Scrollback', 64, 80);
  ctx.font = '500 25px Archivo, sans-serif';
  ctx.fillText(description, 64, 132);
  const counts = [...daily.values()].map((rows) => rows.length);
  ctx.font = '900 64px Archivo, sans-serif';
  ctx.fillStyle = '#c6ff3d';
  ctx.fillText(formatInt(counts.reduce((a, b) => a + b, 0)) + ' ' + t('x.events'), 64, 236, 1070);
  const max = Math.max(1, ...counts);
  const offset = (new Date(y, 0, 1).getDay() + 6) % 7;
  const palette = ['#38324a', '#593997', '#8256dd', '#b38dff', '#ff85cf', '#c6ff3d'];
  for (let i = 0; new Date(y, 0, i + 1).getFullYear() === y; i++) {
    const n = daily.get(+new Date(y, 0, i + 1))?.length ?? 0;
    const cell = offset + i;
    ctx.fillStyle = palette[Math.ceil(5 * Math.sqrt(n / max))]!;
    ctx.beginPath();
    ctx.roundRect(64 + 20 * Math.floor(cell / 7), 300 + 28 * (cell % 7), 17, 24, 4);
    ctx.fill();
  }
  ctx.font = '600 21px Archivo, sans-serif';
  ctx.fillStyle = '#ddd5ff';
  months().forEach((name, i) => ctx.fillText(name.slice(0, 3), 64 + i * 89, 552));
  canvas.toBlob((blob) => {
    if (blob) void reviewDownload(blob, 'scrollback-' + y + '.png');
  });
}
