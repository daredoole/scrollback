import { afterEach, describe, expect, it, vi } from 'vitest';
import { animateNumber, h, prefersReducedMotion } from '../src/ui/dom';
import { MEASURE_MAX } from '../src/ui/slides';
import {
  CONFETTI_COUNT,
  ICONS,
  level,
  formatBig,
  ghostText,
  renderConfetti,
  renderSlide,
  revealWords,
  textSizeClass,
} from '../src/ui/render';
import type { Slide } from '../src/ui/slides';

const base: Slide = { id: 'x', theme: 'violet', eyebrow: 'Eyebrow' };

afterEach(() => vi.unstubAllGlobals());

describe('h', () => {
  it('builds elements safely', () => {
    const el = h(
      'div',
      { class: 'a', 'data-x': '1' },
      'text',
      null,
      undefined,
      false,
      h('span', {}, '<b>no</b>'),
    );
    expect(el.className).toBe('a');
    expect(el.dataset.x).toBe('1');
    expect(el.innerHTML).toBe('text<span>&lt;b&gt;no&lt;/b&gt;</span>');
  });
});

describe('prefersReducedMotion', () => {
  it('reads the media query and survives missing matchMedia', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(prefersReducedMotion()).toBe(true);
    vi.stubGlobal('matchMedia', undefined);
    expect(prefersReducedMotion()).toBe(false);
  });
});

describe('animateNumber', () => {
  it('counts up with requestAnimationFrame', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    const el = document.body.appendChild(document.createElement('p'));
    const start = performance.now();
    animateNumber(el, 100, (n) => String(Math.round(n)), 1000);
    expect(el.textContent).toBe('0');
    frames.shift()!(start + 500);
    expect(Number(el.textContent)).toBeGreaterThan(50);
    expect(frames).toHaveLength(1);
    frames.shift()!(start + 2000);
    expect(el.textContent).toBe('100');
    expect(frames).toHaveLength(0);
    el.remove();
  });

  it('finishes a stalled count and ignores late frames', () => {
    vi.useFakeTimers();
    const el = document.body.appendChild(document.createElement('p'));
    try {
      vi.stubGlobal('matchMedia', () => ({ matches: false }));
      const frames: FrameRequestCallback[] = [];
      vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
      const start = performance.now();
      animateNumber(el, 60, (n) => String(Math.round(n)), 1400);
      frames.shift()!(start + 420);
      expect(el.textContent).toBe('46');
      vi.advanceTimersByTime(1400);
      expect(el.textContent).toBe('60');
      frames.shift()!(start + 450);
      expect(el.textContent).toBe('60');
      expect(frames).toHaveLength(0);
    } finally {
      el.remove();
      vi.useRealTimers();
    }
  });

  it('stops when the element leaves the page', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    const el = document.createElement('p');
    animateNumber(el, 10, String);
    frames.shift()!(performance.now());
    expect(frames).toHaveLength(0);
  });

  it('jumps straight to the value with reduced motion or zero duration', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const el = document.createElement('p');
    animateNumber(el, 42, String);
    expect(el.textContent).toBe('42');
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    animateNumber(el, 7, String, 0);
    expect(el.textContent).toBe('7');
  });
});

describe('renderSlide', () => {
  it('renders big numbers with suffixes and decimals', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(formatBig({ value: 0, suffix: '×' })(3.4)).toBe('3×');
    expect(formatBig({ value: 0, decimals: 1 })(1.86)).toBe('1.9');
    const el = renderSlide({ ...base, big: { value: 1234 }, title: 'videos', body: 'Body' });
    expect(el.dataset.slide).toBe('x');
    expect(el.classList.contains('theme-violet')).toBe(true);
    expect(el.querySelector('.big')!.textContent).toBe('1,234');
    expect(el.querySelector('.big')!.getAttribute('aria-label')).toBe('1,234');
    expect(el.querySelector('h2')!.textContent).toBe('videos');
    expect(el.querySelector('.body')!.textContent).toBe('Body');
  });

  it('sizes big text by length', () => {
    expect(textSizeClass('9 PM')).toBe('');
    expect(textSizeClass('Wednesdays')).toBe(' is-long');
    expect(textSizeClass('@plantdad.pete')).toBe(' is-xlong');
    expect(textSizeClass('“retro game restoration”')).toBe(' is-long');
    expect(textSizeClass('@averyveryverylonghandle')).toBe(' is-xlong');
    expect(textSizeClass('The Lunch Break Legend of all time')).toBe(' is-xlong');
    expect(renderSlide({ ...base, bigText: 'Hi' }).querySelector('.big')!.className).toBe(
      'big big-text',
    );
  });

  it('renders a slide with only an eyebrow', () => {
    const el = renderSlide(base);
    expect(el.querySelector('.slide-content')!.children).toHaveLength(1);
    expect(el.querySelector('.slide-bg')!.getAttribute('aria-hidden')).toBe('true');
    expect(el.querySelector('.ghost')!.textContent).toBe('Eyebrow');
    expect(el.querySelector('.confetti')).toBeNull();
  });

  it('reveals text word by word without changing what it says', () => {
    const p = document.createElement('p');
    p.append(...revealWords('  Ready to   relive ', 2));
    expect(p.textContent).toBe('Ready to relive');
    const inner = [...p.querySelectorAll<HTMLElement>('.w > .wi')];
    expect(inner.map((w) => w.style.getPropertyValue('--wd'))).toEqual(['2', '3', '4']);
    expect(revealWords('')).toEqual([]);
  });

  it('sizes big numbers by their final width', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const el = renderSlide({ ...base, big: { value: 22183 } });
    expect(el.querySelector<HTMLElement>('.big')!.style.getPropertyValue('--chars')).toBe('6');
    expect(el.querySelector('.ghost')!.textContent).toBe('22,183');
  });

  it('builds the persona reveal card with confetti', () => {
    const el = renderSlide({
      ...base,
      id: 'persona',
      bigText: 'The Curator',
      title: 'Saved for later.',
      variant: 'reveal',
      celebrate: true,
    });
    expect(el.classList.contains('slide-reveal')).toBe(true);
    const card = el.querySelector('.reveal-card')!;
    expect(card.querySelector('.sheen')).not.toBeNull();
    expect(card.querySelector('.big')!.textContent).toBe('The Curator');
    expect(card.querySelector('h2')!.textContent).toBe('Saved for later.');
    expect(el.querySelectorAll('.confetti i')).toHaveLength(CONFETTI_COUNT);
  });

  it('throws the same confetti for the same seed', () => {
    const a = renderConfetti('x').innerHTML;
    expect(renderConfetti('x').innerHTML).toBe(a);
    expect(renderConfetti('y').innerHTML).not.toBe(a);
    const piece = renderConfetti('x').querySelector<HTMLElement>('i')!;
    for (const v of ['--x', '--d', '--t', '--r', '--drift', '--c'])
      expect(piece.style.getPropertyValue(v)).not.toBe('');
  });

  it('picks ghost text from the slide', () => {
    expect(ghostText({ ...base, big: { value: 3, suffix: '×' } })).toBe('3×');
    expect(ghostText({ ...base, bigText: 'Mondays' })).toBe('Mondays');
    expect(ghostText(base)).toBe('Eyebrow');
  });

  it('draws the hour clock', () => {
    const values = Array.from({ length: 24 }, (_, h) => (h === 21 ? 50 : h % 3));
    const el = renderSlide({
      ...base,
      visual: { type: 'clock', values, highlight: 21, label: '13%', sub: 'at 9 PM' },
    });
    const svg = el.querySelector('svg.viz-clock')!;
    expect(svg.getAttribute('aria-label')).toBe('Activity by hour of day, peaking at 9 PM');
    const spokes = svg.querySelectorAll('rect.spoke');
    expect(spokes).toHaveLength(24);
    expect(svg.querySelectorAll('rect.is-top')).toHaveLength(1);
    expect(spokes[21]!.getAttribute('height')).toBe('92');
    expect(spokes[0]!.getAttribute('height')).toBe('4');
    expect(spokes[21]!.parentElement!.getAttribute('transform')).toBe('rotate(315)');
    expect([...svg.querySelectorAll('.tick')].map((t) => t.textContent)).toEqual([
      '12 AM',
      '6 AM',
      '12 PM',
      '6 PM',
    ]);
    expect(svg.querySelector('.dial-label')!.textContent).toBe('13%');
    expect(svg.querySelector('.dial-sub')!.textContent).toBe('at 9 PM');
    const flat = renderSlide({
      ...base,
      visual: { type: 'clock', values: new Array(24).fill(0), highlight: 0, label: '0%', sub: '' },
    });
    expect(flat.querySelectorAll('rect[height="4"]')).toHaveLength(24);
  });

  it('grades heat levels relative to the busiest cell', () => {
    expect([0, 1, 25, 26, 50, 100].map((c) => level(c, 100))).toEqual([0, 1, 1, 2, 2, 4]);
    expect(level(3, 0)).toBe(4);
  });

  it('measures distance in partly filled icons', () => {
    const el = renderSlide({
      ...base,
      visual: { type: 'measure', kind: 'tower', count: 2.5, caption: '1 tower = 828 m' },
    });
    const viz = el.querySelector('.viz-measure')!;
    expect(viz.className).toBe('viz-measure kind-tower');
    expect(viz.getAttribute('aria-label')).toBe('2.5 × 1 tower = 828 m');
    expect(viz.querySelector('.m-caption')!.textContent).toBe('1 tower = 828 m');
    const fills = [...viz.querySelectorAll('svg.m-fill')];
    expect(fills).toHaveLength(3);
    expect(fills[0]!.getAttribute('viewBox')).toBe('0 0 40 100');
    expect(fills[2]!.getAttribute('viewBox')).toBe('0 50 40 50');
    const grow = viz.querySelectorAll<SVGElement>('.m-grow');
    expect(grow[0]!.style.getPropertyValue('transform-origin')).toBe('20px 100px');
    expect(grow[1]!.style.getPropertyValue('--i')).toBe('1');
    expect(viz.querySelectorAll('.m-lines')).toHaveLength(3);

    const field = renderSlide({
      ...base,
      visual: { type: 'measure', kind: 'field', count: 0.25, caption: '' },
    });
    expect(field.querySelector('svg.m-fill')!.getAttribute('viewBox')).toBe('0 0 25 62');
    expect(field.querySelector('.m-grow')!.getAttribute('class')).toBe('m-grow across');
    expect(
      field.querySelector<SVGElement>('.m-grow')!.style.getPropertyValue('transform-origin'),
    ).toBe('0px 31px');

    const many = renderSlide({
      ...base,
      visual: { type: 'measure', kind: 'medal', count: 40, caption: '' },
    });
    expect(many.querySelectorAll('svg.m-icon')).toHaveLength(MEASURE_MAX.medal);
  });

  it('draws icons with and without detail lines', () => {
    const saved = ICONS.medal.lines;
    delete (ICONS.medal as { lines?: string }).lines;
    const el = renderSlide({
      ...base,
      visual: { type: 'measure', kind: 'medal', count: 1, caption: '' },
    });
    expect(el.querySelector('.m-lines')).toBeNull();
    ICONS.medal.lines = saved;
  });

  it('adds the roast sticker last', () => {
    const el = renderSlide({ ...base, body: 'b', quip: 'Tough crowd.' });
    const content = el.querySelector('.slide-content')!;
    expect(content.lastElementChild!.className).toBe('quip');
    expect(content.lastElementChild!.textContent).toBe('Tough crowd.');
  });

  it('renders topic chips', () => {
    const el = renderSlide({ ...base, visual: { type: 'chips', items: ['Cats', '<b>'] } });
    const chips = [...el.querySelectorAll<HTMLElement>('.viz-chips li')];
    expect(chips.map((c) => c.textContent)).toEqual(['Cats', '<b>']);
    expect(chips[1]!.style.getPropertyValue('--i')).toBe('1');
  });

  it('draws a progress ring', () => {
    const el = renderSlide({
      ...base,
      visual: { type: 'ring', share: 0.25, label: '25%', caption: 'of every minute' },
    });
    const svg = el.querySelector('.viz-ring svg')!;
    expect(svg.getAttribute('aria-label')).toBe('25% of every minute');
    expect(svg.querySelector('.ring-arc')!.getAttribute('stroke-dasharray')).toBe('25.00 100');
    expect(svg.querySelector('.ring-label')!.textContent).toBe('25%');
    expect(el.querySelector('.viz-ring p')!.textContent).toBe('of every minute');
    const tiny = renderSlide({
      ...base,
      visual: { type: 'ring', share: 0, label: '0%', caption: '' },
    });
    expect(tiny.querySelector('.ring-arc')!.getAttribute('stroke-dasharray')).toBe('1.50 100');
  });

  it('draws a month calendar with the big day ringed', () => {
    const el = renderSlide({
      ...base,
      visual: {
        type: 'calendar',
        title: 'May 2026',
        offset: 4,
        counts: [0, 4, 1, 2],
        highlight: 1,
      },
    });
    const cal = el.querySelector('.viz-cal')!;
    expect(cal.getAttribute('aria-label')).toBe('May 2026: activity per day, busiest on day 2');
    expect(cal.querySelector('.cal-title')!.textContent).toBe('May 2026');
    expect(cal.querySelectorAll('.cal-grid b')).toHaveLength(7);
    expect(cal.querySelectorAll('.cal-grid i')).toHaveLength(4);
    const days = [...cal.querySelectorAll<HTMLElement>('.cal-grid span')];
    expect(days.map((d) => d.textContent)).toEqual(['1', '2', '3', '4']);
    expect(days.map((d) => d.dataset.l)).toEqual(['0', '4', '1', '2']);
    expect(days[1]!.className).toBe('is-top');
    expect(days[0]!.style.getPropertyValue('--i')).toBe('4');
  });

  it('draws a year of dots with the streak lit', () => {
    const el = renderSlide({
      ...base,
      visual: {
        type: 'year',
        months: [
          { label: 'J', counts: [0, 2], hot: [false, true] },
          { label: 'F', counts: [1], hot: [false] },
        ],
      },
    });
    const rows = el.querySelectorAll<HTMLElement>('.viz-year .yr-row');
    expect(rows).toHaveLength(2);
    expect(rows[1]!.style.getPropertyValue('--r')).toBe('1');
    expect(rows[0]!.querySelector('small')!.textContent).toBe('J');
    const dots = [...el.querySelectorAll<HTMLElement>('.yr-row i')];
    expect(dots.map((d) => [d.className, d.dataset.l])).toEqual([
      ['', '0'],
      ['hot', '4'],
      ['', '2'],
    ]);
  });

  it('renders every visual type', () => {
    const render = (visual: Slide['visual']) => renderSlide({ ...base, visual });
    const bars = render({ type: 'bars', values: [0, 5, 10], labels: ['a', 'b'], highlight: 2 });
    const barEls = bars.querySelectorAll<HTMLElement>('.bar');
    expect(barEls).toHaveLength(3);
    expect(barEls[2]!.classList.contains('is-top')).toBe(true);
    expect(barEls[0]!.style.getPropertyValue('--h')).toBe('4%');
    expect(barEls[1]!.style.getPropertyValue('--h')).toBe('50%');
    expect(bars.querySelectorAll('small')[2]!.textContent).toBe('');
    expect(
      render({ type: 'bars', values: [0, 0], labels: [], highlight: 0 }).querySelectorAll('.bar'),
    ).toHaveLength(2);

    const ranked = render({
      type: 'ranked',
      items: [
        { label: '<img src=x>', count: 1200 },
        { label: 'b', count: 600 },
      ],
    });
    expect(ranked.querySelectorAll<HTMLElement>('li')[1]!.style.getPropertyValue('--share')).toBe(
      '50%',
    );
    expect(render({ type: 'ranked', items: [] }).querySelectorAll('li')).toHaveLength(0);
    expect(ranked.querySelector('.label')!.textContent).toBe('<img src=x>');
    expect(ranked.querySelector('img')).toBeNull();
    expect(ranked.querySelector('.count')!.textContent).toBe('1,200');

    const grid = render({ type: 'grid', items: [{ label: 'Liked', value: 3 }] });
    expect(grid.querySelector('.tile strong')!.textContent).toBe('3');

    const emojis = render({ type: 'emojis', items: ['😂', '🔥'] });
    expect(emojis.querySelectorAll('.viz-emojis span')).toHaveLength(2);

    const split = render({ type: 'split', items: [{ label: 'TikTok', value: 3, share: 0.75 }] });
    expect(split.querySelector<HTMLElement>('.fill')!.style.getPropertyValue('--w')).toBe('75%');
    expect(split.querySelector('.split-label strong')!.textContent).toBe('75%');

    const unsafe = render({ type: 'link', url: 'javascript:alert(1)', label: 'nope' });
    expect(unsafe.querySelector('a')).toBeNull();
    expect(unsafe.querySelector('.viz-link')!.textContent).toBe('nope');

    const link = render({ type: 'link', url: 'https://example.com/v', label: 'example.com/v' });
    const a = link.querySelector('a')!;
    expect(a.href).toBe('https://example.com/v');
    expect(a.rel).toBe('noopener noreferrer');
  });
});

it('renders a distinct emblem on each persona', async () => {
  const { PERSONA_IDS } = await import('../src/stats/persona');
  const paths = PERSONA_IDS.map((emblem) =>
    renderSlide({ ...base, variant: 'reveal', emblem })
      .querySelector('.emblem path')!
      .getAttribute('d'),
  );
  expect(new Set(paths).size).toBe(16);
});
