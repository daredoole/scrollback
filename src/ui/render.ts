import { safeHttpUrl } from '../lib/url';
import { formatDecimal, formatInt } from './format';
import { animateNumber, h } from './dom';
import type { BigNumber, Slide, Visual } from './slides';

export function formatBig(big: BigNumber): (n: number) => string {
  return (n) =>
    `${big.decimals ? formatDecimal(Number(n.toFixed(big.decimals))) : formatInt(n)}${big.suffix ?? ''}`;
}

function renderVisual(v: Visual): HTMLElement {
  switch (v.type) {
    case 'bars': {
      const max = Math.max(...v.values, 1);
      return h(
        'div',
        { class: 'viz-bars', role: 'img', 'aria-label': 'Activity chart' },
        ...v.values.map((value, i) => {
          const bar = h('span', { class: i === v.highlight ? 'bar is-top' : 'bar' });
          bar.style.setProperty('--h', `${Math.max(4, (value / max) * 100)}%`);
          bar.style.setProperty('--i', String(i));
          return h('div', { class: 'bar-col' }, bar, h('small', {}, v.labels[i] ?? ''));
        }),
      );
    }
    case 'ranked':
      return h(
        'ol',
        { class: 'viz-ranked' },
        ...v.items.map((item, i) =>
          h(
            'li',
            {},
            h('span', { class: 'rank' }, String(i + 1)),
            h('span', { class: 'label' }, item.label),
            h('span', { class: 'count' }, formatInt(item.count)),
          ),
        ),
      );
    case 'grid':
      return h(
        'div',
        { class: 'viz-grid' },
        ...v.items.map((item) =>
          h(
            'div',
            { class: 'tile' },
            h('strong', {}, formatInt(item.value)),
            h('span', {}, item.label),
          ),
        ),
      );
    case 'emojis':
      return h(
        'div',
        { class: 'viz-emojis', 'aria-label': v.items.join(' ') },
        ...v.items.map((e) => h('span', {}, e)),
      );
    case 'split':
      return h(
        'div',
        { class: 'viz-split' },
        ...v.items.map((item) => {
          const fill = h('span', { class: 'fill' });
          fill.style.setProperty('--w', `${Math.round(item.share * 100)}%`);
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

export function renderSlide(slide: Slide): HTMLElement {
  const big = slide.big
    ? h('p', { class: 'big', 'aria-label': formatBig(slide.big)(slide.big.value) })
    : slide.bigText
      ? h('p', { class: `big big-text${textSizeClass(slide.bigText)}` }, slide.bigText)
      : null;
  if (slide.big && big) animateNumber(big, slide.big.value, formatBig(slide.big));

  return h(
    'article',
    { class: `slide theme-${slide.theme}`, 'data-slide': slide.id },
    h('p', { class: 'eyebrow' }, slide.eyebrow),
    big,
    slide.title ? h('h2', { class: 'title' }, slide.title) : null,
    slide.visual ? renderVisual(slide.visual) : null,
    slide.body ? h('p', { class: 'body' }, slide.body) : null,
  );
}
