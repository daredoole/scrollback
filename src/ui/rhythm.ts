import { chartImage } from './chart-image';
import { t, formatDecimal, formatInt, intlLocale } from '../i18n';
import { startOfDay } from '../stats/compute';
import type { Activity, Platform } from '../types';
import type { prepareViewing, ViewingSession } from '../stats/viewing';
import { formatDate, formatDuration, formatHour, months, percent } from './format';
import { h } from './dom';

const clock = (ms: number) =>
  new Intl.DateTimeFormat(intlLocale(), { hour: 'numeric', minute: '2-digit' }).format(ms);
const fact = (name: string, value: string) => h('div', { class: 'fact' }, name, h('b', {}, value));
const app = (key: Platform) => t(key === 'tiktok' ? 'platform.tiktok' : 'platform.instagramShort');

// Calendar days, including DST transitions, are the unit of the rolling week.
function calendarDay(ms: number) {
  const d = new Date(ms);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
}
export function rhythm(watches: Activity[]) {
  const panel = h('section', { class: 'rhythm' }, h('h3', {}, t('flow.title')));
  if (!watches.length) {
    panel.append(h('p', {}, t('ready.noWatch')));
    return panel;
  }
  const bins = Array.from({ length: 24 }, () => ({ tiktok: 0, instagram: 0 }));
  const days = new Map<number, { first: number; last: number; count: number }>();
  for (const a of watches) {
    bins[new Date(a.at).getHours()]![a.platform]++;
    const d = startOfDay(a.at);
    const bucket = days.get(d) ?? { first: a.at, last: a.at, count: 0 };
    bucket.last = a.at;
    bucket.count++;
    days.set(d, bucket);
  }
  const peak = bins.reduce(
    (best, v, i) =>
      v.tiktok + v.instagram > bins[best]!.tiktok + bins[best]!.instagram ? i : best,
    0,
  );
  const max = Math.max(...bins.flatMap((b) => [b.tiktok, b.instagram]));
  const grid = h('div', { class: 'pulse' });
  const readout = h('output', { 'aria-live': 'polite' });
  const tt = t('platform.tiktok'),
    ig = t('platform.instagramShort');
  for (const [i, b] of bins.entries()) {
    const label =
      formatHour(i) +
      ' · ' +
      tt +
      ' ' +
      formatInt(b.tiktok) +
      ' · ' +
      ig +
      ' ' +
      formatInt(b.instagram);
    const button = h(
      'button',
      { type: 'button', title: label, 'aria-label': label },
      h('i'),
      h('i'),
    );
    const reveal = () => {
      readout.textContent = label;
      for (const el of grid.children) el.setAttribute('aria-pressed', String(el === button));
    };
    button.style.setProperty('--tt', String(b.tiktok / max));
    button.style.setProperty('--ig', String(b.instagram / max));
    button.style.setProperty('--i', String(i));
    button.onclick = button.onfocus = button.onmouseenter = reveal;
    button.onkeydown = (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        (grid.children[(i + (e.key === 'ArrowLeft' ? 23 : 1)) % 24] as HTMLElement).focus();
      }
    };
    grid.append(button);
  }
  (grid.children[peak] as HTMLElement).click();
  const axis = h(
    'div',
    { class: 'pulse-axis' },
    ...[0, 6, 12, 18].map((i) => h('span', {}, formatHour(i))),
  );
  const headline =
    watches.length >= 10 ? t('flow.peak', { hour: formatHour(peak) }) : t('lab.enough');
  panel.append(
    h(
      'div',
      { class: 'pulse-top' },
      h('b', {}, headline),
      h('div', {}, h('span', {}, tt), h('span', {}, ig)),
    ),
    grid,
    axis,
    readout,
  );
  const daily = [...days.values()];
  const median = (key: 'first' | 'last') => {
    const times = daily
      .map((day) => {
        const d = new Date(day[key]);
        return 60 * d.getHours() + d.getMinutes();
      })
      .sort((a, b) => a - b);
    return clock(
      +new Date(
        2024,
        0,
        1,
        0,
        Math.round(
          (times[Math.floor(times.length / 2)]! + times[Math.floor((times.length - 1) / 2)]!) / 2,
        ),
      ),
    );
  };
  if (days.size >= 7) {
    let left = 0,
      sum = 0,
      record = 0,
      at = 0;
    for (const d of daily) {
      sum += d.count;
      while (calendarDay(d.first) - calendarDay(daily[left]!.first) >= 7)
        sum -= daily[left++]!.count;
      if (sum > record) {
        record = sum;
        at = d.first;
      }
    }
    const since = new Date(at);
    since.setDate(since.getDate() - 6);
    panel.append(
      h(
        'div',
        { class: 'rhythm-facts' },
        fact(t('flow.days'), median('first') + ' – ' + median('last')),
        fact(
          t('flow.week'),
          formatInt(record) + ' · ' + formatDate(+since) + ' – ' + formatDate(at),
        ),
      ),
    );
  }
  return panel;
}

export function evolution(rows: Activity[]) {
  const periods = months().map((name) => ({
    name,
    tiktok: 0,
    instagram: 0,
    days: new Set<number>(),
    like: 0,
    save: 0,
    search: 0,
    night: 0,
  }));
  for (const a of rows) {
    const d = new Date(a.at),
      m = periods[d.getMonth()]!;
    if (a.kind === 'watch') {
      m[a.platform]++;
      m.days.add(startOfDay(a.at));
      if (d.getHours() < 5) m.night++;
    } else if (a.kind === 'like' || a.kind === 'save' || a.kind === 'search') m[a.kind]++;
  }
  const panel = h(
    'section',
    { class: 'evolution' },
    h('h3', {}, t('flow.change')),
    h('p', {}, t('flow.rule')),
  );
  const chart = h('div', { class: 'mix-chart' });
  const rate = (m: (typeof periods)[number]) => (m.tiktok + m.instagram) / m.days.size;
  for (const [i, m] of periods.entries()) {
    const last = periods[i - 1];
    if (
      last &&
      Math.min(m.days.size, last.days.size) >= 7 &&
      Math.abs(rate(m) / rate(last) - 1) >= 0.25
    ) {
      panel.append(
        h(
          'p',
          { class: 'turn' },
          t('flow.shift', {
            from: last.name,
            to: m.name,
            a: formatDecimal(rate(last)),
            b: formatDecimal(rate(m)),
          }),
        ),
      );
    }
    const count = m.tiktok + m.instagram;
    if (!count && !m.like && !m.save && !m.search) continue;
    const split = h('span', { class: 'mix-track' }, h('i'));
    split.style.setProperty('--part', String(m.tiktok / Math.max(count, 1)));
    split.hidden = !count;
    chart.append(
      h(
        'details',
        {},
        h('summary', {}, h('span', {}, m.name), split, h('b', {}, formatInt(count))),
        fact(t('x.days'), formatInt(m.days.size)),
        ...(['tiktok', 'instagram'] as const).map((key) =>
          fact(app(key), formatInt(m[key]) + ' · ' + (count ? percent(m[key] / count) : '—')),
        ),
        fact(t('flow.night'), formatInt(m.night)),
        fact(t('stat.likes'), formatInt(m.like)),
        fact(t('engagement.saved'), formatInt(m.save)),
        fact(t('stat.searches'), formatInt(m.search)),
      ),
    );
  }
  panel.append(
    h(
      'div',
      { class: 'mix-label' },
      t('flow.mix'),
      h('span', {}, app('tiktok')),
      h('span', {}, app('instagram')),
    ),
    chart,
  );
  if (!chart.children.length) panel.append(h('p', {}, t('ready.noWatch')));
  return panel;
}

export function replay(watches: Activity[], session: ViewingSession | undefined) {
  const panel = h('div', { class: 'scrub' });
  if (!session || session.videos < 2) return panel;
  const rows = watches.filter(
    (a) => a.platform === session.platform && a.at >= session.start && a.at <= session.end,
  );
  const range = h('input', {
    type: 'range',
    min: '0',
    max: String(rows.length - 1),
    value: '0',
    'aria-label': t('flow.replay'),
  });
  const read = h('output');
  const show = () => {
    const i = range.valueAsNumber;
    const label = clock(rows[i]!.at) + ' · ' + formatInt(i + 1) + ' / ' + formatInt(rows.length);
    read.textContent = label;
    range.setAttribute('aria-valuetext', label);
  };
  range.oninput = show;
  show();
  const play = h('button', { type: 'button' }, t('story.play'));
  let timer: ReturnType<typeof setInterval> | undefined;
  const stop = () => {
    clearInterval(timer);
    timer = undefined;
    play.textContent = t('story.play');
  };
  play.onclick = () => {
    if (timer !== undefined) {
      stop();
      return;
    }
    if (range.value === range.max) range.value = '0';
    play.textContent = t('story.pause');
    show();
    timer = setInterval(() => {
      if (!panel.isConnected || panel.closest('[hidden]')) {
        stop();
        return;
      }
      range.valueAsNumber = Math.min(
        rows.length - 1,
        range.valueAsNumber + Math.ceil(rows.length / 100),
      );
      show();
      if (range.value === range.max) stop();
    }, 180);
  };
  panel.append(
    h('h3', {}, t('flow.replay')),
    h(
      'p',
      {},
      app(session.platform) +
        ' · ' +
        formatDate(session.start, true) +
        ' · ' +
        formatDuration(session.minutes),
    ),
    range,
    h('div', {}, play, read),
    h('p', {}, t('flow.replayHint')),
  );
  return panel;
}

export function comparison(
  data: Activity[],
  view: ReturnType<typeof prepareViewing>,
  filter: Platform | undefined,
  first: string,
  last: string,
) {
  const panel = h('section', { class: 'periods' }, h('h3', {}, t('flow.compare')));
  const result = h('div', { 'aria-live': 'polite', class: 'period-result' });
  const previous = (s: string) => {
    const date = new Date(s + 'T00:00:00');
    return String(date.getFullYear() - 1) + (s.endsWith('-02-29') ? '-02-28' : s.slice(4));
  };
  const fields = [previous(first), previous(last), first, last].map((value) =>
    h('input', { type: 'date', value, required: '' }),
  );
  const device = h('input', { type: 'number', min: '0', step: 'any', placeholder: 'min' });
  const scenario = h('output', { 'aria-live': 'polite' });
  const dates = h('div', { class: 'period-inputs' });
  const label = (i: number) => t('flow.period', { n: i + 1 });
  for (const i of [0, 1])
    dates.append(
      h(
        'fieldset',
        {},
        h('legend', {}, label(i)),
        h('label', {}, t('lab.start'), fields[2 * i]!),
        h('label', {}, t('lab.end'), fields[2 * i + 1]!),
      ),
    );
  const form = h('form', {}, dates, h('button', { type: 'submit' }, t('flow.compare')));
  const calibration = h(
    'details',
    {},
    h('summary', {}, t('flow.cal')),
    h('p', {}, t('flow.calHelp')),
    h('label', {}, t('est.device'), device),
    scenario,
  );
  const friend = h('input', { type: 'number', min: '0', max: '999999999', required: '' });
  const pair = h(
    'form',
    { class: 'friend-card' },
    h('label', {}, t('out.friend'), friend),
    h('button', { type: 'submit' }, t('out.pair')),
  );
  const draw = () => {
    friend.value = '';
    pair.hidden = true;
    result.replaceChildren();
    scenario.textContent = '';
    device.value = '';
    calibration.hidden = true;
    const values = fields.map((f) => new Date(f.value + 'T00:00:00'));
    if (
      values.some((d) => !Number.isFinite(+d)) ||
      values[0]! > values[1]! ||
      values[2]! > values[3]!
    ) {
      result.textContent = t('flow.invalid');
      return;
    }
    const totals = [0, 1].map((i) => {
      const start = +values[i * 2]!,
        end = values[i * 2 + 1]!;
      end.setDate(end.getDate() + 1);
      const rows = data.filter(
        (a) =>
          a.at >= start && a.at < +end && a.kind === 'watch' && (!filter || filter === a.platform),
      );
      const days = new Set(rows.map((a) => startOfDay(a.at))).size;
      const minutes = view(start, +end, filter).minutes;
      result.append(
        h(
          'article',
          {},
          h('h3', {}, label(i)),
          fact(t('stat.watched'), formatInt(rows.length)),
          fact(t('x.days'), formatInt(days)),
          fact(t('flow.rate'), days ? formatDecimal(rows.length / days) : '—'),
          fact(t('x.time'), formatDuration(minutes)),
          fact(t('platform.tiktok'), formatInt(rows.filter((a) => a.platform === 'tiktok').length)),
          fact(
            t('platform.instagramShort'),
            formatInt(rows.filter((a) => a.platform === 'instagram').length),
          ),
        ),
      );
      return { count: rows.length, minutes, limit: (+end - start) / 60000 };
    });
    const [a, b] = totals as [(typeof totals)[number], (typeof totals)[number]];
    pair.hidden = false;
    pair.onsubmit = (e) => {
      e.preventDefault();
      chartImage(t('stat.watched') + ' · ' + t('out.pair'), [
        ['A', b.count],
        ['B', friend.valueAsNumber],
      ]);
    };
    calibration.hidden = !a.minutes || !b.minutes;
    device.max = String(a.limit);
    device.oninput = () => {
      const adjusted = (device.valueAsNumber / a.minutes) * b.minutes;
      scenario.textContent =
        adjusted > 0 && adjusted <= b.limit && device.checkValidity()
          ? t('flow.adjusted') + ' · ' + formatDuration(adjusted)
          : '—';
    };
  };
  for (const input of fields) input.onchange = draw;
  form.onsubmit = (e) => {
    e.preventDefault();
    draw();
  };
  panel.append(form, result, calibration, pair);
  draw();
  return panel;
}
