import type { WrappedStats } from '../stats/compute';
import { SPONSOR_URL } from '../config';
import { h, prefersReducedMotion } from './dom';
import { renderSlide } from './render';
import { summaryItems, summaryTop } from './share';
import { scopeLabel, type Slide } from './slides';

export interface StoryOptions {
  slides: Slide[];
  stats: WrappedStats;
  onExit: () => void;
  onSave: () => void | Promise<void>;
  onShare: () => void | Promise<void>;
  durationMs?: number;
}

export interface StoryHandle {
  readonly index: number;
  readonly paused: boolean;
  go(index: number): void;
  next(): void;
  prev(): void;
  pause(): void;
  resume(): void;
  destroy(): void;
}

export const DEFAULT_DURATION_MS = 6500;
const HOLD_MS = 250;
/** How long the outgoing slide lingers for its exit animation. */
export const LEAVE_MS = 520;
const SWIPE_PX = 50;

function renderSummary(
  slide: Slide,
  s: WrappedStats,
  opts: StoryOptions,
  story: () => StoryHandle,
): HTMLElement {
  const top = summaryTop(s);
  const save = h(
    'button',
    { class: 'btn btn-primary', type: 'button', 'data-action': 'save' },
    'Save image',
  );
  const share = h(
    'button',
    { class: 'btn btn-ghost', type: 'button', 'data-action': 'share' },
    'Share',
  );
  const replay = h(
    'button',
    { class: 'btn btn-ghost', type: 'button', 'data-action': 'replay' },
    'Replay',
  );
  const done = h(
    'button',
    { class: 'btn btn-ghost', type: 'button', 'data-action': 'done' },
    'Done',
  );
  save.addEventListener('click', () => void opts.onSave());
  share.addEventListener('click', () => void opts.onShare());
  replay.addEventListener('click', () => story().go(0));
  done.addEventListener('click', () => opts.onExit());

  return h(
    'article',
    { class: `slide slide-summary theme-${slide.theme}`, 'data-slide': 'summary' },
    h(
      'div',
      { class: 'slide-bg', 'aria-hidden': 'true' },
      h('i', { class: 'orb orb-a' }),
      h('i', { class: 'orb orb-b' }),
      h('i', { class: 'orb orb-c' }),
      h('span', { class: 'motif' }),
    ),
    h(
      'div',
      { class: 'summary-card' },
      h('span', { class: 'sheen' }),
      h('p', { class: 'eyebrow' }, `Scrollback · ${scopeLabel(s)}`),
      h('p', { class: 'summary-user' }, s.username ? `@${s.username}` : 'My year in scroll'),
      h('p', { class: 'summary-kicker' }, 'Scroll personality'),
      h('h2', { class: 'summary-persona' }, s.persona.title),
      h(
        'dl',
        { class: 'summary-grid' },
        ...summaryItems(s).map((item) =>
          h('div', {}, h('dt', {}, item.label), h('dd', {}, item.value)),
        ),
      ),
      top
        ? h(
            'div',
            { class: 'summary-top' },
            h('p', { class: 'summary-kicker' }, top.heading),
            h('ol', {}, ...top.items.map((item) => h('li', {}, item))),
          )
        : null,
    ),
    h('div', { class: 'summary-actions' }, save, share, replay, done),
    h(
      'a',
      { class: 'sponsor-link', href: SPONSOR_URL, target: '_blank', rel: 'noopener noreferrer' },
      '♥ Enjoyed this? Sponsor Scrollback',
    ),
  );
}

export function mountStory(root: HTMLElement, opts: StoryOptions): StoryHandle {
  const duration = opts.durationMs ?? DEFAULT_DURATION_MS;
  const last = opts.slides.length - 1;
  let index = 0;
  let direction: 'fwd' | 'back' = 'fwd';
  let paused = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let startedAt = 0;
  let remaining = duration;
  let downAt = 0;
  let downX = 0;

  const segments = opts.slides.map(() => h('span', { class: 'segment' }, h('i', {})));
  const progress = h('div', { class: 'progress', 'aria-hidden': 'true' }, ...segments);
  const pauseBtn = h(
    'button',
    { class: 'icon-btn', type: 'button', 'aria-label': 'Pause', 'data-action': 'pause' },
    '❚❚',
  );
  const closeBtn = h(
    'button',
    { class: 'icon-btn', type: 'button', 'aria-label': 'Close', 'data-action': 'close' },
    '✕',
  );
  const prevBtn = h('button', {
    class: 'tap tap-prev',
    type: 'button',
    'aria-label': 'Previous slide',
  });
  const nextBtn = h('button', {
    class: 'tap tap-next',
    type: 'button',
    'aria-label': 'Next slide',
  });
  const stage = h('div', { class: 'stage' });
  // Announce a short line per slide, not the whole slide and its counting numbers.
  const counter = h('p', { class: 'sr-only', 'aria-live': 'polite' });
  const leaving = new Set<ReturnType<typeof setTimeout>>();
  const frame = h(
    'div',
    { class: 'story-frame' },
    progress,
    h('div', { class: 'story-controls' }, pauseBtn, closeBtn),
    stage,
    prevBtn,
    nextBtn,
    counter,
  );
  const shell = h(
    'section',
    { class: 'story', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Your Scrollback story' },
    frame,
  );
  root.replaceChildren(shell);

  const clear = (): void => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };

  const schedule = (): void => {
    clear();
    if (paused || index >= last) return;
    startedAt = Date.now();
    timer = setTimeout(() => handle.next(), remaining);
  };

  const render = (): void => {
    const slide = opts.slides[index] as Slide;
    const next =
      slide.id === 'summary'
        ? renderSummary(slide, opts.stats, opts, () => handle)
        : renderSlide(slide);
    const current = stage.querySelector<HTMLElement>('.slide:not(.is-leaving)');
    if (current && !prefersReducedMotion()) {
      // Cross-fade: the old slide plays its exit on top while the new one enters beneath.
      current.classList.add('is-leaving');
      current.setAttribute('aria-hidden', 'true');
      current.dataset.dir = direction;
      next.dataset.dir = direction;
      next.classList.add('is-entering');
      stage.prepend(next);
      const t = setTimeout(() => {
        current.remove();
        leaving.delete(t);
      }, LEAVE_MS);
      leaving.add(t);
    } else {
      stage.replaceChildren(next);
    }
    shell.dataset.theme = slide.theme;
    counter.textContent = `Slide ${index + 1} of ${opts.slides.length}: ${slide.eyebrow}`;
    segments.forEach((seg, i) => {
      seg.className = i < index ? 'segment is-done' : i === index ? 'segment is-active' : 'segment';
      seg.style.setProperty('--dur', `${duration}ms`);
    });
    prevBtn.disabled = index === 0;
    nextBtn.disabled = index === last;
    remaining = duration;
    schedule();
  };

  const setPaused = (value: boolean): void => {
    if (paused === value) return;
    paused = value;
    shell.classList.toggle('is-paused', paused);
    pauseBtn.setAttribute('aria-label', paused ? 'Play' : 'Pause');
    pauseBtn.textContent = paused ? '▶' : '❚❚';
    if (paused) {
      clear();
      remaining = Math.max(0, remaining - (Date.now() - startedAt));
    } else schedule();
  };

  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'ArrowRight') handle.next();
    else if (e.key === 'ArrowLeft') handle.prev();
    else if (e.key === 'Escape') opts.onExit();
    else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      setPaused(!paused);
    }
  };

  const onDown = (e: PointerEvent): void => {
    downAt = Date.now();
    downX = e.clientX;
    if (e.target === prevBtn || e.target === nextBtn) {
      setPaused(true);
      // Keep receiving the release even if the finger slides off the button.
      try {
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // The pointer is already gone (or synthetic): nothing to capture.
      }
    }
  };
  const onUp = (e: PointerEvent): void => {
    if (e.target === prevBtn || e.target === nextBtn) setPaused(false);
    const dx = e.clientX - downX;
    if (Math.abs(dx) > SWIPE_PX) {
      downAt = 0; // swallow the click that follows
      if (dx < 0) handle.next();
      else handle.prev();
    }
  };
  const wasTap = (): boolean => (downAt === 0 ? false : Date.now() - downAt < HOLD_MS);

  prevBtn.addEventListener('click', (e) => {
    if (e.detail === 0 || wasTap()) handle.prev();
  });
  nextBtn.addEventListener('click', (e) => {
    if (e.detail === 0 || wasTap()) handle.next();
  });
  pauseBtn.addEventListener('click', () => setPaused(!paused));
  closeBtn.addEventListener('click', () => opts.onExit());
  frame.addEventListener('pointerdown', onDown);
  frame.addEventListener('pointerup', onUp);
  // A system gesture or scroll cancels the press: never leave the story stuck on pause.
  frame.addEventListener('pointercancel', () => setPaused(false));
  document.addEventListener('keydown', onKey);

  const handle: StoryHandle = {
    get index() {
      return index;
    },
    get paused() {
      return paused;
    },
    go(i) {
      const target = Math.min(Math.max(i, 0), last);
      direction = target >= index ? 'fwd' : 'back';
      index = target;
      render();
    },
    next() {
      if (index < last) handle.go(index + 1);
    },
    prev() {
      handle.go(index - 1);
    },
    pause: () => setPaused(true),
    resume: () => setPaused(false),
    destroy() {
      clear();
      for (const t of leaving) clearTimeout(t);
      leaving.clear();
      document.removeEventListener('keydown', onKey);
      root.replaceChildren();
    },
  };

  render();
  closeBtn.focus();
  return handle;
}
