import { mulberry32, hashString } from '../lib/random';
import { safeHttpUrl } from '../lib/url';
import { t as tr } from '../i18n';
import { formatDecimal, formatHour, formatInt, weekdaysShort } from './format';
import { animateNumber, h } from './dom';
import { MEASURE_MAX, type BigNumber, type Slide, type Visual } from './slides';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svg(tag: string, attrs: Record<string, string | number>, ...children: Node[]): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  el.append(...children);
  return el;
}

const setVars = <T extends HTMLElement | SVGElement>(el: T, vars: Record<string, string>): T => {
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
  return el;
};

export function formatBig(big: BigNumber): (n: number) => string {
  return (n) =>
    `${big.decimals ? formatDecimal(Number(n.toFixed(big.decimals))) : formatInt(n)}${big.suffix ?? ''}`;
}

/** Splits text into word spans so each word can slide up from behind a mask. */
export function revealWords(text: string, offset = 0): Node[] {
  const out: Node[] = [];
  text
    .split(/\s+/)
    .filter(Boolean)
    .forEach((word, i) => {
      if (i > 0) out.push(document.createTextNode(' '));
      const inner = setVars(h('span', { class: 'wi' }, word), { '--wd': String(offset + i) });
      out.push(h('span', { class: 'w' }, inner));
    });
  return out;
}

/** 24 spokes around a dial: the shape of your day. */
function renderClock(v: Extract<Visual, { type: 'clock' }>): SVGElement {
  const max = Math.max(...v.values, 1);
  const inner = 58;
  const reach = 92;
  const spokes = v.values.map((value, i) => {
    const len = Math.max(4, (value / max) * reach);
    const rect = svg('rect', {
      class: i === v.highlight ? 'spoke is-top' : 'spoke',
      x: -5,
      y: -(inner + len),
      width: 10,
      height: len,
      rx: 5,
    });
    setVars(rect, { '--i': String(i) });
    return svg('g', { transform: `rotate(${i * 15})` }, rect);
  });
  const ticks = [0, 6, 12, 18].map((hour) => {
    const angle = ((hour * 15 - 90) * Math.PI) / 180;
    const r = inner + reach + 22;
    const t = svg('text', {
      class: 'tick',
      x: (Math.cos(angle) * r).toFixed(1),
      y: (Math.sin(angle) * r).toFixed(1),
      'text-anchor': 'middle',
      'dominant-baseline': 'middle',
    });
    t.textContent = formatHour(hour);
    return t;
  });
  const center = svg('text', {
    class: 'dial-label',
    x: 0,
    y: -6,
    'text-anchor': 'middle',
    'dominant-baseline': 'middle',
  });
  center.textContent = v.label;
  const sub = svg('text', {
    class: 'dial-sub',
    x: 0,
    y: 20,
    'text-anchor': 'middle',
    'dominant-baseline': 'middle',
  });
  sub.textContent = v.sub;
  return svg(
    'svg',
    {
      class: 'viz-clock',
      viewBox: '-180 -180 360 360',
      role: 'img',
      'aria-label': tr('hour.aria', { hour: formatHour(v.highlight) }),
    },
    svg('circle', { class: 'dial', r: inner - 10 }),
    svg('circle', { class: 'dial-ring', r: inner + reach + 4 }),
    ...spokes,
    ...ticks,
    center,
    sub,
  );
}

interface Icon {
  w: number;
  h: number;
  /** Solid silhouette, filled in proportion. */
  shape: string;
  /** Detail lines drawn over the top. */
  lines?: string;
  /** Fill grows upward, or left to right for wide things. */
  across?: boolean;
}

export const ICONS: Record<'tower' | 'field' | 'medal', Icon> = {
  tower: {
    w: 40,
    h: 100,
    shape: 'M19 0h2l1 12h2v12h3v14h3v16h4v46H6V54h4V38h3V24h3V12h2Z',
    lines: 'M14 46v6M20 46v6M26 46v6M14 62v6M20 62v6M26 62v6M14 78v6M20 78v6M26 78v6',
  },
  field: {
    w: 100,
    h: 62,
    shape: 'M4 2h92a2 2 0 0 1 2 2v54a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z',
    lines: 'M50 2v58M50 21a10 10 0 1 1 0 20a10 10 0 1 1 0-20M2 19h14v24H2M98 19H84v24h14',
    across: true,
  },
  medal: {
    w: 60,
    h: 92,
    shape: 'M12 0h12l8 34h-8ZM48 0H36l-8 34h8ZM30 36a28 28 0 1 1 0 56a28 28 0 1 1 0-56Z',
    lines: 'M30 48a16 16 0 1 1 0 32a16 16 0 1 1 0-32',
  },
};

/** One icon, outlined, with a solid share of it filled in. */
function measureIcon(icon: Icon, fraction: number, i: number): SVGElement {
  const { w, h: ht } = icon;
  const box = icon.across
    ? { x: 0, y: 0, width: w * fraction, height: ht }
    : { x: 0, y: ht * (1 - fraction), width: w, height: ht * fraction };
  const fill = svg(
    'svg',
    { ...box, viewBox: `${box.x} ${box.y} ${box.width} ${box.height}`, class: 'm-fill' },
    svg('path', { d: icon.shape }),
  );
  const grow = setVars(svg('g', { class: icon.across ? 'm-grow across' : 'm-grow' }, fill), {
    'transform-origin': icon.across ? `0px ${ht / 2}px` : `${w / 2}px ${ht}px`,
    '--i': String(i),
  });
  return setVars(
    svg(
      'svg',
      { class: 'm-icon', viewBox: `0 0 ${w} ${ht}`, 'aria-hidden': 'true' },
      svg('path', { class: 'm-ghost', d: icon.shape }),
      grow,
      ...(icon.lines ? [svg('path', { class: 'm-lines', d: icon.lines })] : []),
    ),
    { '--i': String(i) },
  );
}

function renderMeasure(v: Extract<Visual, { type: 'measure' }>): Element {
  const icon = ICONS[v.kind];
  const n = Math.min(Math.ceil(v.count), MEASURE_MAX[v.kind]);
  return h(
    'div',
    {
      class: `viz-measure kind-${v.kind}`,
      role: 'img',
      'aria-label': `${formatDecimal(v.count)} × ${v.caption}`,
    },
    h(
      'div',
      { class: 'm-row' },
      ...Array.from({ length: n }, (_, i) => measureIcon(icon, Math.min(1, v.count - i), i)),
    ),
    h('p', { class: 'm-caption' }, v.caption),
  );
}

/** Heat level 0–4, relative to the busiest cell. */
export const level = (count: number, max: number): number =>
  count <= 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((count / Math.max(max, 1)) * 4)));

/** A progress ring: one share of a whole, drawn as an arc. */
function renderRing(v: Extract<Visual, { type: 'ring' }>): Element {
  const arc = svg('circle', {
    class: 'ring-arc',
    r: 50,
    pathLength: 100,
    'stroke-dasharray': `${Math.max(1.5, v.share * 100).toFixed(2)} 100`,
    transform: 'rotate(-90)',
  });
  const label = svg('text', {
    class: 'ring-label',
    x: 0,
    y: 2,
    'text-anchor': 'middle',
    'dominant-baseline': 'middle',
  });
  label.textContent = v.label;
  return h(
    'div',
    { class: 'viz-ring' },
    svg(
      'svg',
      { viewBox: '-64 -64 128 128', role: 'img', 'aria-label': `${v.label} ${v.caption}` },
      svg('circle', { class: 'ring-track', r: 50 }),
      arc,
      label,
    ),
    h('p', { 'aria-hidden': 'true' }, v.caption),
  );
}

/** A month as a heat-map calendar with one day ringed. */
function renderCalendar(v: Extract<Visual, { type: 'calendar' }>): Element {
  const max = Math.max(...v.counts, 1);
  return h(
    'div',
    {
      class: 'viz-cal',
      role: 'img',
      'aria-label': tr('calendar.aria', { title: v.title, day: v.highlight + 1 }),
    },
    h('p', { class: 'cal-title' }, v.title),
    h(
      'div',
      { class: 'cal-grid' },
      ...weekdaysShort().map((d) => h('b', {}, d)),
      ...Array.from({ length: v.offset }, () => h('i', {})),
      ...v.counts.map((count, i) =>
        setVars(
          h(
            'span',
            { class: i === v.highlight ? 'is-top' : '', 'data-l': String(level(count, max)) },
            String(i + 1),
          ),
          { '--i': String(i + v.offset) },
        ),
      ),
    ),
  );
}

/** Every day of the year as a dot; the streak glows. */
function renderYear(v: Extract<Visual, { type: 'year' }>): Element {
  const max = Math.max(...v.months.flatMap((m) => m.counts), 1);
  return h(
    'div',
    {
      class: 'viz-year',
      role: 'img',
      'aria-label': tr('year.aria'),
    },
    ...v.months.map((m, row) =>
      setVars(
        h(
          'div',
          { class: 'yr-row' },
          h('small', {}, m.label),
          ...m.counts.map((count, i) =>
            h('i', { class: m.hot[i] ? 'hot' : '', 'data-l': String(level(count, max)) }),
          ),
        ),
        { '--r': String(row) },
      ),
    ),
  );
}

function renderVisual(v: Visual): Element {
  switch (v.type) {
    case 'bars': {
      const max = Math.max(...v.values, 1);
      return h(
        'div',
        { class: 'viz-bars', role: 'img', 'aria-label': tr('bars.aria') },
        ...v.values.map((value, i) => {
          const top = i === v.highlight;
          const bar = setVars(
            h(
              'span',
              { class: top ? 'bar is-top' : 'bar' },
              top ? h('em', {}, formatInt(value)) : null,
            ),
            { '--h': `${Math.max(4, (value / max) * 100)}%`, '--i': String(i) },
          );
          return h('div', { class: 'bar-col' }, bar, h('small', {}, v.labels[i] ?? ''));
        }),
      );
    }
    case 'clock':
      return renderClock(v);
    case 'ring':
      return renderRing(v);
    case 'measure':
      return renderMeasure(v);
    case 'calendar':
      return renderCalendar(v);
    case 'year':
      return renderYear(v);
    case 'ranked': {
      const max = Math.max(...v.items.map((i) => i.count), 1);
      return h(
        'ol',
        { class: 'viz-ranked' },
        ...v.items.map((item, i) =>
          setVars(
            h(
              'li',
              {},
              h('span', { class: 'rank' }, String(i + 1)),
              h('span', { class: 'label' }, item.label),
              h('span', { class: 'count' }, formatInt(item.count)),
            ),
            { '--i': String(i), '--share': `${(item.count / max) * 100}%` },
          ),
        ),
      );
    }
    case 'grid':
      return h(
        'div',
        { class: 'viz-grid' },
        ...v.items.map((item, i) =>
          setVars(
            h(
              'div',
              { class: 'tile' },
              h('strong', {}, formatInt(item.value)),
              h('span', {}, item.label),
            ),
            { '--i': String(i) },
          ),
        ),
      );
    case 'emojis':
      return h(
        'div',
        { class: 'viz-emojis', 'aria-label': v.items.join(' ') },
        ...v.items.map((e, i) => setVars(h('span', {}, e), { '--i': String(i) })),
      );
    case 'chips':
      return h(
        'ul',
        { class: 'viz-chips' },
        ...v.items.map((item, i) => setVars(h('li', {}, item), { '--i': String(i) })),
      );
    case 'split':
      return h(
        'div',
        { class: 'viz-split' },
        ...v.items.map((item) => {
          const fill = setVars(h('span', { class: 'fill' }), {
            '--w': `${Math.round(item.share * 100)}%`,
          });
          return h(
            'div',
            { class: 'split-row' },
            h(
              'div',
              { class: 'split-label' },
              h('span', {}, item.label),
              h('strong', {}, `${Math.round(item.share * 100)}%`),
            ),
            h('div', { class: 'track' }, fill),
          );
        }),
      );
    case 'link': {
      const href = safeHttpUrl(v.url);
      return href
        ? h(
            'a',
            { class: 'viz-link', href, target: '_blank', rel: 'noopener noreferrer' },
            tr('rewatched.link', { label: v.label }),
          )
        : h('p', { class: 'viz-link' }, v.label);
    }
  }
}

/** Long words (handles, search terms) get smaller type so they never break mid-word. */
export function textSizeClass(text: string): string {
  const longestWord = Math.max(...text.split(/\s+/).map((w) => [...w].length));
  if (longestWord > 13 || text.length > 30) return ' is-xlong';
  if (longestWord > 7 || text.length > 16) return ' is-long';
  return '';
}

export const CONFETTI_COUNT = 42;

/** Deterministic confetti: the same slide always throws the same party. */
export function renderConfetti(seed: string): HTMLElement {
  const rand = mulberry32(hashString(seed));
  return h(
    'div',
    { class: 'confetti', 'aria-hidden': 'true' },
    ...Array.from({ length: CONFETTI_COUNT }, () =>
      setVars(h('i', {}), {
        '--x': `${(rand() * 100).toFixed(1)}%`,
        '--d': `${(rand() * 0.9).toFixed(2)}s`,
        '--t': `${(2.4 + rand() * 1.8).toFixed(2)}s`,
        '--r': `${Math.round(rand() * 720 - 360)}deg`,
        '--drift': `${Math.round(rand() * 120 - 60)}px`,
        '--c': String(Math.floor(rand() * 5)),
      }),
    ),
  );
}

/** Huge outlined type drifting behind the content. */
export function ghostText(slide: Slide): string {
  if (slide.big) return formatBig(slide.big)(slide.big.value);
  return slide.bigText ?? slide.eyebrow;
}

const icons: Record<string, string> = {
  nightOwl: 'M43 42A22 22 0 0 1 22 9a23 23 0 1 0 21 33ZM41 10v16m-8-8h16',
  earlyBird: 'M6 42h52M17 42a15 15 0 0 1 30 0M32 8v9M10 18l6 7m38-7-6 7M23 51h18',
  bingeLegend: 'M8 16h48v33H8ZM25 25l14 8-14 8ZM19 8h26',
  curator: 'M15 8h34v49L32 44 15 57ZM24 23h16m-8-8v16',
  connector:
    'M19 29l23-13M19 35l23 13M20 32a7 7 0 1 0 0 .1M55 13a7 7 0 1 0 0 .1M55 51a7 7 0 1 0 0 .1',
  explorer: 'M56 32a24 24 0 1 1-48 0 24 24 0 1 1 48 0ZM42 20l-6 16-16 8 7-18Z',
  lunchBreak:
    'M8 24h39v10a17 17 0 0 1-17 17h-5A17 17 0 0 1 8 34ZM47 26h4a7 7 0 0 1 0 14h-5M20 16V9m12 7V9',
  weekendWarrior: 'M8 22l4 18h16l4-16 4 16h16l4-18ZM10 22l5-9m39 9-5-9M21 49q11 9 22 0',
  mainCharacter: 'M32 5l8 19 19 1-15 13 5 20-17-11-17 11 5-20L5 25l19-1Z',
  speedSwiper: 'M38 5 12 35h18l-5 24 27-32H34Z',
  hypeMachine: 'M32 54 11 33C-3 17 19 1 32 19 45 1 67 17 53 33Z',
  trendHunter: 'M5 46l19-19 10 10 22-22m-17 0h17v17',
  dailyRitual: 'M9 14h46v40H9ZM9 26h46M20 8v12M44 8v12M22 39l7 6 13-12',
  commuter: 'M16 44V15q0-7 16-7t16 7v29ZM17 29h30M25 44l-9 12m23-12 9 12M22 36h2m16 0h2',
  silentObserver: 'M5 32q27-37 54 0-27 37-54 0ZM42 32a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  connoisseur: 'M5 23l14-12h26l14 12-27 33ZM5 23h54M19 11l13 45 13-45',
};
function emblem(id: string) {
  const k = Object.keys(icons).indexOf(id);
  const color = ['#ffcf63', '#fc93bf', '#77efff', '#caff78'][k % 4]!;
  const stamp = Array.from({ length: 12 }, (_, i) =>
    svg('circle', {
      cx: 32,
      cy: -6,
      r: 1 + ((i + k) % 3),
      fill: color,
      transform: 'rotate(' + i * 30 + ' 32 32)',
    }),
  );
  return svg(
    'svg',
    { class: 'emblem', viewBox: '-12 -12 88 88', 'aria-hidden': 'true' },
    svg('circle', { cx: 32, cy: 32, r: 34, fill: '#241739', stroke: color, 'stroke-width': 2 }),
    ...stamp,
    svg('path', {
      d: icons[id]!,
      fill: 'none',
      stroke: color,
      transform: 'translate(1 3)',
      'stroke-width': 5,
      opacity: 0.55,
    }),
    svg('path', {
      d: icons[id]!,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 4,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    }),
  );
}

export function renderSlide(slide: Slide): HTMLElement {
  let big: HTMLElement | null = null;
  if (slide.big) {
    const final = formatBig(slide.big)(slide.big.value);
    // Size by the final width so the count-up never wraps mid-number.
    big = setVars(h('p', { class: 'big', 'aria-label': final }), {
      '--chars': String([...final].length),
    });
    animateNumber(big, slide.big.value, formatBig(slide.big));
  } else if (slide.bigText) {
    big = h(
      'p',
      { class: `big big-text${textSizeClass(slide.bigText)}` },
      ...revealWords(slide.bigText),
    );
  }
  const title = slide.title ? h('h2', { class: 'title' }, ...revealWords(slide.title, 3)) : null;
  const hero =
    slide.variant === 'reveal'
      ? h(
          'div',
          { class: 'reveal-card' },
          h('span', { class: 'sheen' }),
          slide.emblem ? emblem(slide.emblem) : null,
          big,
          title,
        )
      : null;

  return h(
    'article',
    {
      class: `slide theme-${slide.theme}${slide.variant ? ` slide-${slide.variant}` : ''}`,
      'data-slide': slide.id,
    },
    h(
      'div',
      { class: 'slide-bg', 'aria-hidden': 'true' },
      h('i', { class: 'orb orb-a' }),
      h('i', { class: 'orb orb-b' }),
      h('i', { class: 'orb orb-c' }),
      h('span', { class: 'motif' }),
      h('span', { class: 'ghost' }, ghostText(slide)),
    ),
    h(
      'div',
      { class: 'slide-content' },
      h('p', { class: 'eyebrow' }, slide.eyebrow),
      hero ?? big,
      hero ? null : title,
      slide.visual ? renderVisual(slide.visual) : null,
      slide.body ? h('p', { class: 'body' }, slide.body) : null,
      slide.quip ? h('p', { class: 'quip' }, slide.quip) : null,
    ),
    slide.celebrate ? renderConfetti(slide.id) : null,
  );
}
