import type { WrappedStats } from '../stats/compute';
import { SPONSOR_URL } from '../config';
import { t } from '../i18n';
import { h, prefersReducedMotion } from './dom';
import { music, picker, slideImage } from './player';
import { videoScenes } from './video';
import { percent } from './format';
import { renderSlide } from './render';
import {
  availableLists,
  CARD_THEMES,
  defaultShareOptions,
  statCatalog,
  summaryItems,
  summaryTop,
  type CardTheme,
  type ShareOptions,
  type TopList,
} from './share';
import { scopeLabel, type Slide } from './slides';

export interface StoryOptions {
  slides: Slide[];
  stats: WrappedStats;
  onExit: () => void;
  onSave: (o: ShareOptions) => void | Promise<void>;
  onShare: (o: ShareOptions) => void | Promise<void>;
  /** Copies the card; resolves false when it had to save instead. Omit where unsupported. */
  onCopy?: (o: ShareOptions) => Promise<boolean | null>;
  /** Records and saves the video. Omit where unsupported. */
  onVideo?: (o: ShareOptions, progress: (fraction: number) => void) => Promise<void | false>;
  /** Card options to start from; the story keeps them up to date so they survive a replay. */
  shareOptions?: ShareOptions;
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

function summaryCard(s: WrappedStats, o: ShareOptions): HTMLElement {
  const top = summaryTop(s, o.list, o.mask);
  return h(
    'div',
    { class: `summary-card card-${o.theme}${o.serif ? ' serif' : ''}${o.solid ? ' solid' : ''}` },
    h('span', { class: 'sheen' }),
    h('p', { class: 'eyebrow' }, t('intro.eyebrow', { scope: scopeLabel(s) })),
    h(
      'p',
      { class: 'summary-user' },
      o.showUsername && s.username ? `@${s.username}` : t('summary.anon'),
    ),
    h('p', { class: 'summary-kicker' }, t('summary.persona')),
    h('h2', { class: 'summary-persona' }, s.persona.title),
    h(
      'dl',
      { class: 'summary-grid' },
      ...summaryItems(s, o.stats).map((item) =>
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
  );
}

let studioIds = 0;

/** The customize panel: colors, which stats, which list, and the username. */
function renderStudio(
  s: WrappedStats,
  options: () => ShareOptions,
  update: (o: ShareOptions) => void,
): HTMLElement {
  const uid = ++studioIds;
  const radio = (name: string, value: string, checked: boolean, ...label: (Node | string)[]) => {
    const input = h('input', { type: 'radio', name: `${name}-${uid}`, value }) as HTMLInputElement;
    input.checked = checked;
    return { input, label: h('label', {}, input, ...label) };
  };

  const o = options();
  const themes = (Object.keys(CARD_THEMES) as CardTheme[]).map((id) =>
    radio(
      'theme',
      id,
      o.theme === id,
      h('span', { class: `swatch card-${id}`, 'aria-hidden': 'true' }),
      h('span', {}, t(`theme.${id}`)),
    ),
  );
  for (const t of themes) {
    t.input.addEventListener('change', () =>
      update({ ...options(), theme: t.input.value as CardTheme }),
    );
  }

  const stats = statCatalog(s).map((item) => {
    const input = h('input', { type: 'checkbox', value: item.id }) as HTMLInputElement;
    input.checked = o.stats.includes(item.id);
    return { input, label: h('label', {}, input, h('span', {}, item.label)) };
  });
  const limitStats = (): void => {
    const full = stats.filter((c) => c.input.checked).length >= 4;
    for (const c of stats) c.input.disabled = full && !c.input.checked;
  };
  for (const c of stats) {
    c.input.addEventListener('change', () => {
      limitStats();
      update({
        ...options(),
        stats: stats.filter((x) => x.input.checked).map((x) => x.input.value),
      });
    });
  }
  limitStats();

  const lists = [...availableLists(s), 'none' as const].map((id) =>
    radio('list', id, o.list === id, h('span', {}, t(`list.${id}`))),
  );
  for (const l of lists) {
    l.input.addEventListener('change', () =>
      update({ ...options(), list: l.input.value as TopList }),
    );
  }

  const formats = (['9:16', '1:1', '16:9'] as const).map((shape) => {
    const choice = radio('format', shape, (o.shape ?? '9:16') === shape, h('span', {}, shape));
    choice.input.onchange = () => update({ ...options(), shape });
    return choice.label;
  });
  const styles = (['solid', 'serif'] as const).map((key) => {
    const input = h('input', { type: 'checkbox' });
    input.checked = !!o[key];
    input.onchange = () => update({ ...options(), [key]: input.checked });
    return h('label', {}, input, h('span', {}, t(`out.${key}`)));
  });
  const mask = h('input', { type: 'checkbox' });
  mask.checked = !!o.mask;
  mask.onchange = () => update({ ...options(), mask: mask.checked });
  const user = h('input', { type: 'checkbox' }) as HTMLInputElement;
  user.checked = o.showUsername;
  user.addEventListener('change', () => update({ ...options(), showUsername: user.checked }));

  return h(
    'div',
    { class: 'studio', id: `studio-${uid}`, hidden: '' },
    h(
      'fieldset',
      { class: 'studio-themes' },
      h('legend', {}, t('studio.colors')),
      ...themes.map((t) => t.label),
    ),
    h(
      'fieldset',
      { class: 'studio-stats' },
      h('legend', {}, t('studio.stats')),
      ...stats.map((c) => c.label),
    ),
    h('fieldset', {}, h('legend', {}, t('studio.list')), ...lists.map((l) => l.label)),
    s.username
      ? h(
          'fieldset',
          {},
          h('legend', {}, t('studio.privacy')),
          h('label', {}, user, h('span', {}, t('studio.showUser', { user: s.username }))),
        )
      : null,
    s.topCreators.length > 0 &&
      h(
        'fieldset',
        {},
        h('legend', {}, t('lab.creators')),
        h('label', {}, mask, h('span', {}, t('lab.hide'))),
      ),
    h('fieldset', {}, h('legend', {}, t('out.format')), ...formats, ...styles),
  );
}

function renderSummary(
  slide: Slide,
  s: WrappedStats,
  opts: StoryOptions,
  story: () => StoryHandle,
): HTMLElement {
  let options = opts.shareOptions ?? defaultShareOptions(s);
  let card = summaryCard(s, options);
  const note = h('p', { class: 'summary-note', 'aria-live': 'polite' });
  const say = (text: string): void => {
    note.textContent = text;
  };
  const studio = renderStudio(
    s,
    () => options,
    (next) => {
      options = next;
      opts.shareOptions = next;
      const fresh = summaryCard(s, options);
      card.replaceWith(fresh);
      card = fresh;
    },
  );
  // Escape closes the panel before it closes the story.
  studio.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      toggleStudio(false);
      customize.focus();
    }
  });

  const choices = videoScenes(opts.slides).map((scene) => {
    const input = h('input', { type: 'checkbox', value: scene.id });
    input.checked = !options.omit?.includes(scene.id);
    input.onchange = () => {
      options = {
        ...options,
        omit: choices.filter((c) => !c.input.checked).map((c) => c.input.value),
      };
      opts.shareOptions = options;
    };
    return { input, label: h('label', {}, input, h('span', {}, scene.eyebrow)) };
  });
  const music = h('input', { type: 'checkbox' });
  music.checked = !!options.music;
  music.onchange = () => {
    options = { ...options, music: music.checked };
    opts.shareOptions = options;
  };
  if (opts.onVideo)
    studio.append(
      h(
        'fieldset',
        {},
        h('legend', {}, t('lab.scenes')),
        ...choices.map((c) => c.label),
        h('label', {}, music, h('span', {}, t('lab.sound'))),
      ),
    );
  const button = (action: string, label: string, primary = false): HTMLButtonElement =>
    h(
      'button',
      {
        class: primary ? 'btn btn-primary' : 'btn btn-ghost',
        type: 'button',
        'data-action': action,
      },
      label,
    ) as HTMLButtonElement;
  const save = button('save', t('summary.save'), true);
  const share = button('share', t('summary.share'));
  const customize = button('customize', t('summary.customize'));
  customize.setAttribute('aria-expanded', 'false');
  customize.setAttribute('aria-controls', studio.id);
  const copy = opts.onCopy ? button('copy', t('summary.copy')) : null;
  const video = opts.onVideo ? button('video', t('summary.video')) : null;
  const replay = button('replay', t('summary.replay'));
  const done = button('done', t('summary.done'));

  const toggleStudio = (open = studio.hidden): void => {
    studio.hidden = !open;
    customize.setAttribute('aria-expanded', String(open));
    customize.textContent = t(open ? 'summary.closeStudio' : 'summary.customize');
  };

  save.addEventListener('click', () => void opts.onSave(options));
  share.addEventListener('click', () => void opts.onShare(options));
  customize.addEventListener('click', () => toggleStudio());
  copy?.addEventListener('click', () => {
    void (opts.onCopy as NonNullable<StoryOptions['onCopy']>)(options).then((ok) =>
      say(ok === null ? '' : t(ok ? 'summary.copied' : 'summary.copyFallback')),
    );
  });
  video?.addEventListener('click', () => {
    video.disabled = true;
    say(t('summary.recording'));
    void (opts.onVideo as NonNullable<StoryOptions['onVideo']>)(options, (f) => {
      video.textContent = percent(Math.round(f * 100) / 100);
    })
      .then(
        (ok) => say(ok === false ? '' : t('summary.videoSaved')),
        (err: unknown) => say((err as Error).message),
      )
      .finally(() => {
        video.disabled = false;
        video.textContent = t('summary.video');
      });
  });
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
    card,
    h(
      'div',
      { class: 'summary-actions' },
      save,
      share,
      h('div', { class: 'summary-more' }, customize, copy, video, replay, done),
    ),
    studio,
    note,
    h(
      'a',
      { class: 'sponsor-link', href: SPONSOR_URL, target: '_blank', rel: 'noopener noreferrer' },
      t('summary.sponsor'),
    ),
  );
}

export function mountStory(root: HTMLElement, opts: StoryOptions): StoryHandle {
  const baseDuration = opts.durationMs ?? DEFAULT_DURATION_MS;
  let duration = baseDuration;
  const last = opts.slides.length - 1;
  let index = 0;
  let direction: 'fwd' | 'back' = 'fwd';
  let paused = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let startedAt = 0;
  let remaining = duration;
  let downAt = 0;
  let resumeOnRelease = false;
  let wasTap = false;
  const release = () => {
    if (resumeOnRelease) setPaused(false);
    resumeOnRelease = false;
  };
  let downX = 0;

  const segments = opts.slides.map(() => h('span', { class: 'segment' }, h('i', {})));
  const progress = h('div', { class: 'progress', 'aria-hidden': 'true' }, ...segments);
  const pauseBtn = h(
    'button',
    { class: 'icon-btn', type: 'button', 'aria-label': t('story.pause'), 'data-action': 'pause' },
    '❚❚',
  );
  const closeBtn = h(
    'button',
    { class: 'icon-btn', type: 'button', 'aria-label': t('story.close'), 'data-action': 'close' },
    '✕',
  );
  const prevBtn = h('button', {
    class: 'tap tap-prev',
    type: 'button',
    'aria-label': t('story.prev'),
  });
  const nextBtn = h('button', {
    class: 'tap tap-next',
    type: 'button',
    'aria-label': t('story.next'),
  });
  const stage = h('div', { class: 'stage' });
  // Announce a short line per slide, not the whole slide and its counting numbers.
  const counter = h('p', { class: 'sr-only', 'aria-live': 'polite' });
  const leaving = new Set<ReturnType<typeof setTimeout>>();
  const tool = (name: string, icon: string) =>
    h('button', { type: 'button', class: 'icon-btn', 'aria-label': name, title: name }, icon);
  const jump = tool(t('lab.slides'), '▦');
  const speed = tool(t('lab.speed'), '1×');
  const sound = tool(t('lab.sound'), '♫');
  const image = tool(t('summary.save') + ' · PNG', '↓');
  let stopMusic: (() => void) | undefined;
  sound.setAttribute('aria-pressed', 'false');
  sound.onclick = () => {
    if (stopMusic) {
      stopMusic();
      stopMusic = undefined;
    } else stopMusic = music();
    sound.setAttribute('aria-pressed', String(!!stopMusic));
  };
  let rate = 1;
  speed.onclick = () => {
    rate = rate === 1 ? 1.5 : rate === 1.5 ? 2 : rate === 2 ? 0.5 : 1;
    duration = baseDuration / rate;
    speed.textContent = rate + '×';
    handle.go(index);
  };
  const tray = picker(opts.slides, (i) => {
    tray.hidden = true;
    jump.focus();
    handle.go(i);
  });
  jump.onclick = () => {
    tray.hidden = !tray.hidden;
    if (!tray.hidden) {
      setPaused(true);
      (tray.children[index] as HTMLElement).focus();
    }
  };
  image.onclick = () => {
    setPaused(true);
    slideImage(opts.slides[index]!, opts.shareOptions?.theme ?? 'aurora');
  };
  const palettes = h('div', { class: 'palettes' });
  for (const theme of ['aurora', 'ocean', 'sunset', 'mono'] as const) {
    const swatch = h('button', {
      type: 'button',
      'aria-label': t(`theme.${theme}`),
      class: 'swatch card-' + theme,
    });
    swatch.onclick = () => {
      shell.dataset.palette = theme;
      opts.shareOptions = { ...(opts.shareOptions ?? defaultShareOptions(opts.stats)), theme };
      if (index === last) handle.go(index);
    };
    palettes.append(swatch);
  }
  tray.append(palettes);
  const frame = h(
    'div',
    { class: 'story-frame' },
    progress,
    h('div', { class: 'story-controls' }, jump, speed, sound, image, pauseBtn, closeBtn),
    tray,
    stage,
    prevBtn,
    nextBtn,
    counter,
  );
  const shell = h(
    'section',
    { class: 'story', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('story.label') },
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
    counter.textContent = t('story.counter', {
      n: index + 1,
      total: opts.slides.length,
      eyebrow: slide.eyebrow,
    });
    segments.forEach((seg, i) => {
      seg.className = i < index ? 'segment is-done' : i === index ? 'segment is-active' : 'segment';
      seg.style.setProperty('--dur', `${duration}ms`);
    });
    image.hidden = speed.hidden = index === last;
    prevBtn.disabled = index === 0;
    nextBtn.disabled = index === last;
    remaining = duration;
    schedule();
  };

  const setPaused = (value: boolean): void => {
    if (paused === value) return;
    paused = value;
    shell.classList.toggle('is-paused', paused);
    pauseBtn.setAttribute('aria-label', t(paused ? 'story.play' : 'story.pause'));
    pauseBtn.textContent = paused ? '▶' : '❚❚';
    if (paused) {
      clear();
      remaining = Math.max(0, remaining - (Date.now() - startedAt));
    } else schedule();
  };

  const onKey = (e: KeyboardEvent): void => {
    // Form controls in the card studio use arrows and space themselves.
    if (e.target instanceof HTMLInputElement && e.key !== 'Escape') return;
    if (!tray.hidden) {
      if (e.key === 'Escape') {
        tray.hidden = true;
        jump.focus();
      }
      return;
    }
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
    wasTap = false;
    downX = e.clientX;
    if (e.target === prevBtn || e.target === nextBtn) {
      resumeOnRelease = !paused;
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
    release();
    // Click delivery can lag behind release on a busy device.
    wasTap = Date.now() - downAt < HOLD_MS;
    const dx = e.clientX - downX;
    if (Math.abs(dx) > SWIPE_PX && !(e.target as Element).closest?.('.studio')) {
      wasTap = false; // swallow the click that follows
      if (dx < 0) handle.next();
      else handle.prev();
    }
  };

  prevBtn.addEventListener('click', (e) => {
    if (e.detail === 0 || wasTap) handle.prev();
  });
  nextBtn.addEventListener('click', (e) => {
    if (e.detail === 0 || wasTap) handle.next();
  });
  pauseBtn.addEventListener('click', () => setPaused(!paused));
  closeBtn.addEventListener('click', () => opts.onExit());
  frame.addEventListener('pointerdown', onDown);
  frame.addEventListener('pointerup', onUp);
  // A system gesture or scroll cancels the press: never leave the story stuck on pause.
  frame.addEventListener('pointercancel', release);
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
      stopMusic?.();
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
