import { afterEach, describe, expect, it, vi } from 'vitest';
import { animateNumber, h, prefersReducedMotion } from '../src/ui/dom';
import { formatBig, renderSlide, textSizeClass } from '../src/ui/render';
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
    expect(el.children).toHaveLength(1);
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

    const ranked = render({ type: 'ranked', items: [{ label: '<img src=x>', count: 1200 }] });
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
