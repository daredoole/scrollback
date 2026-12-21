import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_DURATION_MS, LEAVE_MS, mountStory, type StoryOptions } from '../src/ui/story';
import { buildSlides, type Slide } from '../src/ui/slides';
import { bareStats, demoStats } from './stats-fixture';

const slides: Slide[] = [
  { id: 'one', theme: 'violet', eyebrow: 'One', bigText: 'First' },
  { id: 'two', theme: 'sunset', eyebrow: 'Two', bigText: 'Second' },
  { id: 'summary', theme: 'ocean', eyebrow: 'Summary' },
];

let root: HTMLElement;
let opts: StoryOptions;

const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
const slideId = () => $('.slide').getAttribute('data-slide');
const pointer = (type: string, target: Element, clientX = 100) =>
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX }));
const key = (k: string, target: EventTarget = document.body) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  root = document.body.appendChild(document.createElement('div'));
  opts = {
    slides,
    stats: demoStats(),
    onExit: vi.fn(),
    onSave: vi.fn(),
    onShare: vi.fn(),
    durationMs: 1000,
  };
});

afterEach(() => {
  root.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('story player', () => {
  it('renders the first slide with progress and a11y state', () => {
    const story = mountStory(root, opts);
    expect(slideId()).toBe('one');
    expect($('.story').getAttribute('role')).toBe('dialog');
    expect($('.story').dataset.theme).toBe('violet');
    expect($('.sr-only').textContent).toBe('Slide 1 of 3: One');
    expect($('.sr-only').getAttribute('aria-live')).toBe('polite');
    expect($('.stage').hasAttribute('aria-live')).toBe(false);
    expect([...root.querySelectorAll('.segment')].map((s) => s.className)).toEqual([
      'segment is-active',
      'segment',
      'segment',
    ]);
    expect($<HTMLButtonElement>('.tap-prev').disabled).toBe(true);
    expect(document.activeElement).toBe($('[data-action="close"]'));
    story.destroy();
  });

  it('auto-advances and stops at the summary', () => {
    const story = mountStory(root, opts);
    vi.advanceTimersByTime(1000);
    expect(story.index).toBe(1);
    expect(root.querySelectorAll('.segment')[0]!.className).toBe('segment is-done');
    vi.advanceTimersByTime(1000);
    expect(slideId()).toBe('summary');
    expect($<HTMLButtonElement>('.tap-next').disabled).toBe(true);
    vi.advanceTimersByTime(5000);
    expect(story.index).toBe(2);
    story.destroy();
  });

  it('navigates and clamps', () => {
    const story = mountStory(root, opts);
    story.prev();
    expect(story.index).toBe(0);
    story.go(99);
    expect(story.index).toBe(2);
    story.next();
    expect(story.index).toBe(2);
    story.go(-5);
    expect(story.index).toBe(0);
    story.destroy();
  });

  it('pauses, keeps the remaining time, and resumes', () => {
    const story = mountStory(root, opts);
    vi.advanceTimersByTime(400);
    $('[data-action="pause"]').click();
    expect(story.paused).toBe(true);
    expect($('.story').classList.contains('is-paused')).toBe(true);
    expect($('[data-action="pause"]').getAttribute('aria-label')).toBe('Play');
    vi.advanceTimersByTime(5000);
    expect(story.index).toBe(0);
    story.pause(); // no-op
    story.resume();
    expect($('[data-action="pause"]').textContent).toBe('❚❚');
    vi.advanceTimersByTime(599);
    expect(story.index).toBe(0);
    vi.advanceTimersByTime(1);
    expect(story.index).toBe(1);
    story.destroy();
  });

  it('supports the keyboard', () => {
    const story = mountStory(root, opts);
    key('ArrowRight');
    expect(story.index).toBe(1);
    key('ArrowLeft');
    expect(story.index).toBe(0);
    key(' ');
    expect(story.paused).toBe(true);
    key(' ', $('[data-action="pause"]')); // a focused button handles Space itself
    expect(story.paused).toBe(true);
    key('Enter');
    key('Escape');
    expect(opts.onExit).toHaveBeenCalledOnce();
    story.destroy();
    key('ArrowRight');
    expect(root.children).toHaveLength(0);
  });

  it('taps forward and back, but treats a long press as a pause', () => {
    const story = mountStory(root, opts);
    const next = $('.tap-next');
    pointer('pointerdown', next);
    expect(story.paused).toBe(true);
    pointer('pointerup', next);
    expect(story.paused).toBe(false);
    next.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(story.index).toBe(1);

    const prev = $('.tap-prev');
    pointer('pointerdown', prev);
    vi.advanceTimersByTime(600);
    expect(story.index).toBe(1);
    pointer('pointerup', prev);
    prev.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(story.index).toBe(1);

    prev.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    expect(story.index).toBe(0);
    next.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    expect(story.index).toBe(1);
    story.destroy();
  });

  it('never stays paused after a cancelled press, and captures the pointer', () => {
    const story = mountStory(root, opts);
    const next = $('.tap-next');
    const capture = vi.fn();
    (next as unknown as { setPointerCapture: typeof capture }).setPointerCapture = capture;
    pointer('pointerdown', next);
    expect(story.paused).toBe(true);
    expect(capture).toHaveBeenCalled();
    pointer('pointercancel', next);
    expect(story.paused).toBe(false);
    story.destroy();
  });

  it('keeps a manual pause and measures tap length at release', () => {
    const story = mountStory(root, opts);
    story.pause();
    const next = $('.tap-next');
    pointer('pointerdown', next);
    pointer('pointerup', next);
    vi.advanceTimersByTime(600);
    next.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(story.index).toBe(1);
    expect(story.paused).toBe(true);
    story.destroy();
  });

  it('clears pending exit animations on destroy', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('requestAnimationFrame', () => 0);
    const story = mountStory(root, opts);
    story.next();
    const leavingSlide = root.querySelector('.is-leaving')!;
    story.destroy();
    root.append(leavingSlide);
    vi.advanceTimersByTime(LEAVE_MS * 2);
    expect(leavingSlide.isConnected).toBe(true);
  });

  it('swipes and swallows the follow-up click', () => {
    const story = mountStory(root, opts);
    const frame = $('.story-frame');
    pointer('pointerdown', $('.stage'), 300);
    pointer('pointerup', $('.stage'), 150);
    expect(story.index).toBe(1);
    $('.tap-next').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(story.index).toBe(1);
    pointer('pointerdown', frame, 100);
    pointer('pointerup', frame, 260);
    expect(story.index).toBe(0);
    story.destroy();
  });

  it('wires the summary actions', () => {
    const story = mountStory(root, opts);
    story.go(2);
    expect($('.summary-user').textContent).toBe('My year in scroll');
    expect(root.querySelectorAll('.summary-grid dd')).toHaveLength(4);
    expect(root.querySelectorAll('.summary-top li')).toHaveLength(0);
    const sponsor = root.querySelector<HTMLAnchorElement>('.sponsor-link')!;
    expect(sponsor.href).toBe('https://github.com/sponsors/daredoole');
    expect(sponsor.rel).toBe('noopener noreferrer');
    $('[data-action="save"]').click();
    $('[data-action="share"]').click();
    expect(opts.onSave).toHaveBeenCalledOnce();
    expect(opts.onShare).toHaveBeenCalledOnce();
    $('[data-action="replay"]').click();
    expect(story.index).toBe(0);
    story.go(2);
    $('[data-action="done"]').click();
    $('[data-action="close"]').click();
    expect(opts.onExit).toHaveBeenCalledTimes(2);
    story.destroy();
  });

  it('customizes the card live, and keeps the choices across a replay', () => {
    const story = mountStory(root, opts);
    story.go(2);
    const customize = $('[data-action="customize"]');
    const studio = $('.studio');
    expect(studio.hidden).toBe(true);
    expect(customize.getAttribute('aria-controls')).toBe(studio.id);
    customize.click();
    expect(studio.hidden).toBe(false);
    expect(customize.getAttribute('aria-expanded')).toBe('true');
    expect(customize.textContent).toBe('Close');

    const inputs = (sel: string) => [...root.querySelectorAll<HTMLInputElement>(`${sel} input`)];
    const change = (input: HTMLInputElement, checked = true) => {
      input.checked = checked;
      input.dispatchEvent(new Event('change'));
    };
    change(inputs('.studio-themes').find((i) => i.value === 'ocean')!);
    expect($('.summary-card').className).toBe('summary-card card-ocean');

    const stats = inputs('.studio-stats');
    expect(stats.filter((i) => i.disabled).map((i) => i.value)).toEqual(
      stats.filter((i) => !i.checked).map((i) => i.value),
    );
    change(stats[0]!, false);
    expect(stats.some((i) => i.disabled)).toBe(false);
    expect(root.querySelectorAll('.summary-grid dd')).toHaveLength(3);
    change(stats.find((i) => i.value === 'likes')!);
    expect([...root.querySelectorAll('.summary-grid dt')].map((d) => d.textContent)).toContain(
      'Likes given',
    );

    const lists = [
      ...root.querySelectorAll<HTMLInputElement>('.studio fieldset:nth-of-type(3) input'),
    ];
    expect(lists.map((i) => i.value)).toEqual(['creators', 'searches', 'hashtags', 'none']);
    change(lists[1]!);
    expect($('.summary-top .summary-kicker').textContent).toBe('Top searches');
    change(lists[3]!);
    expect(root.querySelector('.summary-top')).toBeNull();

    const user = root.querySelector<HTMLInputElement>('.studio fieldset:nth-of-type(4) input')!;
    change(user, true);
    expect($('.summary-user').textContent).toBe('@demo.scroller');
    change(user, false);
    expect($('.summary-user').textContent).toBe('My year in scroll');

    // Form controls keep their own keys; Escape closes the panel, not the story.
    key('ArrowRight', user);
    key(' ', user);
    expect(story.index).toBe(2);
    expect(story.paused).toBe(false);
    key('Escape', user);
    expect(studio.hidden).toBe(true);
    expect(document.activeElement).toBe(customize);
    expect(opts.onExit).not.toHaveBeenCalled();
    key('Tab', studio);
    expect(studio.hidden).toBe(true);

    // A drag inside the panel is a scroll, not a swipe.
    customize.click();
    pointer('pointerdown', studio, 300);
    pointer('pointerup', studio, 100);
    expect(story.index).toBe(2);

    $('[data-action="save"]').click();
    expect(opts.onSave).toHaveBeenCalledWith({
      theme: 'ocean',
      stats: ['time', 'hour', 'streak', 'likes'],
      showUsername: false,
      list: 'none',
    });
    story.go(0);
    story.go(2);
    expect($('.summary-card').className).toBe('summary-card card-ocean');
    expect($('.summary-user').textContent).toBe('My year in scroll');
    story.destroy();
  });

  it('copies and records video when the browser can', async () => {
    let finish!: () => void;
    let fail!: (e: Error) => void;
    const onCopy = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const onVideo = vi.fn((_o, progress: (f: number) => void) => {
      progress(0.42);
      return new Promise<void>((resolve, reject) => {
        finish = resolve;
        fail = reject;
      });
    });
    const story = mountStory(root, { ...opts, onCopy, onVideo });
    story.go(2);
    const note = $('.summary-note');
    $('[data-action="copy"]').click();
    await vi.waitFor(() => expect(note.textContent).toBe('Copied. Paste it anywhere.'));
    $('[data-action="copy"]').click();
    await vi.waitFor(() =>
      expect(note.textContent).toBe('Your browser blocked copying, so it was saved instead.'),
    );

    const video = $<HTMLButtonElement>('[data-action="video"]');
    video.click();
    expect(video.disabled).toBe(true);
    expect(video.textContent).toBe('42%');
    expect(note.textContent).toBe('Recording your video. Keep this tab open…');
    finish();
    await vi.waitFor(() => expect(note.textContent).toBe('Video saved.'));
    expect(video.disabled).toBe(false);
    expect(video.textContent).toBe('Video');
    video.click();
    fail(new Error('Recording stopped.'));
    await vi.waitFor(() => expect(note.textContent).toBe('Recording stopped.'));
    story.destroy();
  });

  it('hides copy, video and the username option when unavailable', () => {
    const stats = bareStats();
    const story = mountStory(root, { ...opts, stats, slides: buildSlides(stats) });
    story.go(99);
    expect(root.querySelector('[data-action="copy"]')).toBeNull();
    expect(root.querySelector('[data-action="video"]')).toBeNull();
    expect(root.querySelectorAll('.studio fieldset')).toHaveLength(4);
    story.destroy();
  });

  it('cross-fades between slides in the direction of travel', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('requestAnimationFrame', () => 0);
    const story = mountStory(root, opts);
    story.next();
    const slidesNow = [...root.querySelectorAll<HTMLElement>('.slide')];
    expect(slidesNow.map((s) => s.dataset.slide)).toEqual(['two', 'one']);
    expect(slidesNow[0]!.className).toContain('is-entering');
    expect(slidesNow[0]!.dataset.dir).toBe('fwd');
    expect(slidesNow[1]!.className).toContain('is-leaving');
    expect(slidesNow[1]!.getAttribute('aria-hidden')).toBe('true');
    vi.advanceTimersByTime(LEAVE_MS);
    expect(root.querySelectorAll('.slide')).toHaveLength(1);

    story.prev();
    expect(root.querySelector<HTMLElement>('.slide')!.dataset.dir).toBe('back');
    expect(root.querySelector<HTMLElement>('.is-leaving')!.dataset.dir).toBe('back');
    story.go(2);
    expect(root.querySelector('.slide-summary .summary-card .sheen')).not.toBeNull();
    story.destroy();
  });

  it('renders a sparse summary and uses the default duration', () => {
    const stats = bareStats();
    const story = mountStory(root, {
      ...opts,
      stats,
      slides: buildSlides(stats),
      durationMs: undefined,
    });
    expect(root.querySelector<HTMLElement>('.segment')!.style.getPropertyValue('--dur')).toBe(
      `${DEFAULT_DURATION_MS}ms`,
    );
    story.go(99);
    expect($('.summary-user').textContent).toBe('My year in scroll');
    expect(root.querySelector('.summary-top')).toBeNull();
    story.destroy();
  });
});

it('picks slides, changes speed and toggles local music', () => {
  const close = vi.fn();
  vi.stubGlobal(
    'AudioContext',
    class {
      createOscillator() {
        return { frequency: {}, connect: (g: object) => g, start: vi.fn(), stop: vi.fn() };
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: vi.fn(),
            linearRampToValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
        };
      }
      close = close;
    },
  );
  const story = mountStory(root, opts);
  const jump = $('[aria-label="Slides"]');
  jump.click();
  key('ArrowRight');
  key('Escape');
  jump.click();
  jump.click();
  jump.click();
  $('.palettes button').click();
  $('.mini:nth-child(2)').click();
  expect(story.index).toBe(1);
  const speed = $('[aria-label="Playback speed"]');
  for (let i = 0; i < 4; i++) speed.click();
  const sound = $('[aria-label="Music"]');
  sound.click();
  sound.click();
  expect(close).toHaveBeenCalled();
  story.go(2);
  $('.palettes button').click();
  expect($('.story').dataset.palette).toBe('aurora');
  story.destroy();
});

it('edits video scenes and masks names', () => {
  const story = mountStory(root, { ...opts, slides: buildSlides(opts.stats), onVideo: vi.fn() });
  story.go(100);
  $('.studio fieldset:nth-of-type(3) input').click();
  $('.studio fieldset:nth-of-type(5) input').click();
  expect($('.summary-top').textContent).not.toContain('@');
  $('.studio fieldset:last-child input').click();
  $('.studio fieldset:last-child label:last-child input').click();
  $('.studio input[value="1:1"]').click();
  $('.studio fieldset:nth-last-child(2) input[type=checkbox]').click();
  $('.studio fieldset:nth-last-child(2) label:last-child input').click();
  expect($('.summary-card').classList.contains('serif')).toBe(true);
  expect($('.summary-card').classList.contains('solid')).toBe(true);
  story.destroy();
});

it('exports a chosen slide in the selected palette', async () => {
  const player = await import('../src/ui/player');
  const save = vi.spyOn(player, 'slideImage').mockImplementation(() => {});
  const story = mountStory(root, opts);
  $('[aria-label$=PNG]').click();
  expect(save).toHaveBeenCalledWith(slides[0], 'aurora');
  opts.shareOptions = { list: 'none', showUsername: false, stats: [], theme: 'mono' };
  $('[aria-label$=PNG]').click();
  expect(save).toHaveBeenCalledWith(slides[0], 'mono');
  story.destroy();
});
