import { mulberry32, hashString } from '../lib/random';
import { safeHttpUrl } from '../lib/url';
import { formatDecimal, formatHour, formatInt } from './format';
import { animateNumber, h } from './dom';
import type { BigNumber, Slide, Visual } from './slides';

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
    y: 2,
    'text-anchor': 'middle',
    'dominant-baseline': 'middle',
  });
  center.textContent = v.label;
  return svg(
    'svg',
    {
      class: 'viz-clock',
      viewBox: '-180 -180 360 360',
      role: 'img',
      'aria-label': `Activity by hour of day, peaking at ${v.label}`,
    },
    svg('circle', { class: 'dial', r: inner - 10 }),
    svg('circle', { class: 'dial-ring', r: inner + reach + 4 }),
    ...spokes,
    ...ticks,
    center,
  );
}

function renderVisual(v: Visual): Element {
  switch (v.type) {
    case 'bars': {
      const max = Math.max(...v.values, 1);
      return h(
        'div',
        { class: 'viz-bars', role: 'img', 'aria-label': 'Activity chart' },
        ...v.values.map((value, i) => {
          const bar = setVars(h('span', { class: i === v.highlight ? 'bar is-top' : 'bar' }), {
            '--h': `${Math.max(4, (value / max) * 100)}%`,
            '--i': String(i),
          });
          return h('div', { class: 'bar-col' }, bar, h('small', {}, v.labels[i] ?? ''));
        }),
      );
    }
    case 'clock':
      return renderClock(v);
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
            `Watch it again: ${v.label}`,
          )
        : h('p', { class: 'viz-link' }, v.label);
    }
  }
}

/** Long words (handles, search terms) get smaller type so they never break mid-word. */
export function textSizeClass(text: string): string {
  const longestWord = Math.max(...text.split(/\s+/).map((w) => [...w].length));
  if (longestWord > 13 || text.length > 30) return ' is-xlong';
  if (longestWord > 9 || text.length > 16) return ' is-long';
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
      ? h('div', { class: 'reveal-card' }, h('span', { class: 'sheen' }), big, title)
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
    ),
    slide.celebrate ? renderConfetti(slide.id) : null,
  );
}
