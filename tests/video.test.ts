import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildSlides, type Slide } from '../src/ui/slides';
import {
  drawScene,
  drawVideoFrame,
  recordVideo,
  SCENE_MS,
  SUMMARY_MS,
  videoExtension,
  videoLength,
  videoMimeType,
  videoScenes,
} from '../src/ui/video';
import { defaultShareOptions } from '../src/ui/share';
import { mockCtx } from './canvas';
import { bareStats, demoStats } from './stats-fixture';

/** A context whose text width grows with the font size, like a real one. */
function sizedCtx() {
  const m = mockCtx();
  m.ctx.measureText = vi.fn((t: string) => ({
    width: t.length * Number(/(\d+)px/.exec(m.ctx.font)?.[1] ?? 10) * 0.6,
  })) as never;
  return m;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('videoMimeType', () => {
  it('needs MediaRecorder and canvas capture', () => {
    vi.stubGlobal('MediaRecorder', undefined);
    expect(videoMimeType()).toBeNull();
    vi.stubGlobal('MediaRecorder', { isTypeSupported: () => true });
    expect(videoMimeType()).toBeNull();
  });

  it('prefers MP4, then WebM', () => {
    Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', {
      configurable: true,
      value: () => ({}),
    });
    vi.stubGlobal('MediaRecorder', { isTypeSupported: (t: string) => t.startsWith('video/webm') });
    expect(videoMimeType()).toBe('video/webm;codecs=vp9');
    vi.stubGlobal('MediaRecorder', { isTypeSupported: () => true });
    expect(videoMimeType()).toBe('video/mp4;codecs=avc1');
    vi.stubGlobal('MediaRecorder', { isTypeSupported: () => false });
    expect(videoMimeType()).toBeNull();
    delete (HTMLCanvasElement.prototype as { captureStream?: unknown }).captureStream;
  });
});

describe('scenes', () => {
  it('picks highlights in story order', () => {
    const scenes = videoScenes(buildSlides(demoStats()));
    expect(scenes.map((s) => s.id)).toEqual([
      'watched',
      'time',
      'hour',
      'streak',
      'rewatched',
      'persona',
    ]);
    expect(videoLength(scenes.length)).toBe(6 * SCENE_MS + SUMMARY_MS);
    expect(videoExtension(new Blob([], { type: 'video/mp4' }))).toBe('mp4');
    expect(videoExtension(new Blob([], { type: 'video/webm' }))).toBe('webm');
  });

  it('counts numbers up, then lands the roast', () => {
    const slide: Slide = {
      id: 'watched',
      theme: 'violet',
      eyebrow: 'You watched',
      big: { value: 1000 },
      title: 'videos',
      quip: 'Respectable.',
    };
    const early = sizedCtx();
    drawScene(early.ctx, slide, 0, 'aurora');
    expect(early.texts).toContain('YOU WATCHED');
    expect(early.texts).toContain('0');
    expect(early.texts).not.toContain('Respectable.');
    const late = sizedCtx();
    drawScene(late.ctx, slide, 2000, 'sunset');
    expect(late.texts).toContain('1,000');
    expect(late.texts).toContain('Respectable.');
    expect(late.texts).toContain('scrollback');
  });

  it('shrinks long numbers and words to fit, with or without a title', () => {
    const big = sizedCtx();
    drawScene(
      big.ctx,
      {
        id: 'd',
        theme: 'violet',
        eyebrow: 'E',
        big: { value: 12345678.5, decimals: 1, suffix: ' km' },
      },
      5000,
      'ocean',
    );
    expect(big.texts).toContain('12,345,678.5 km');
    expect(big.ctx.font).toMatch(/^700 34px/);
    const words = sizedCtx();
    drawScene(
      words.ctx,
      {
        id: 'p',
        theme: 'violet',
        eyebrow: 'E',
        bigText: 'The Extraordinarily Long Persona Name Here',
      },
      5000,
      'mono',
    );
    expect(words.texts.length).toBeGreaterThan(3);
  });

  it('plays scenes in rotating colors, then the card', () => {
    const s = demoStats();
    const scenes = videoScenes(buildSlides(s));
    const o = { ...defaultShareOptions(s), theme: 'mono' as const };
    const first = sizedCtx();
    drawVideoFrame(first.ctx, scenes, s, o, 10);
    const stops = (c: ReturnType<typeof sizedCtx>) =>
      (
        c.ctx.createLinearGradient.mock.results[0]!.value as {
          addColorStop: ReturnType<typeof vi.fn>;
        }
      ).addColorStop.mock.calls;
    expect(stops(first)[0]).toEqual([0, '#f6f2ea']);
    const second = sizedCtx();
    drawVideoFrame(second.ctx, scenes, s, o, SCENE_MS + 10);
    expect(second.texts).toContain('TIME IN THE FEED');
    expect(second.ctx.roundRect).toHaveBeenCalled();
    const end = sizedCtx();
    drawVideoFrame(end.ctx, scenes, s, o, videoLength(scenes.length));
    expect(end.texts).toContain('MY SCROLL PERSONALITY');
    const none = sizedCtx();
    drawVideoFrame(none.ctx, [], bareStats(), defaultShareOptions(bareStats()), 0);
    expect(none.texts).toContain('My year in scroll');
  });
});

describe('recordVideo', () => {
  it('fails clearly where recording isn’t possible', async () => {
    vi.stubGlobal('MediaRecorder', undefined);
    await expect(recordVideo([], bareStats(), defaultShareOptions(bareStats()))).rejects.toThrow(
      'This browser can’t record video. Try Chrome, Edge or Safari.',
    );
    Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', {
      configurable: true,
      value: () => ({}),
    });
    vi.stubGlobal('MediaRecorder', { isTypeSupported: () => true });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await expect(recordVideo([], bareStats(), defaultShareOptions(bareStats()))).rejects.toThrow(
      'Canvas is not available in this browser.',
    );
    delete (HTMLCanvasElement.prototype as { captureStream?: unknown }).captureStream;
  });

  it('records every frame in real time and returns the file', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'performance'] });
    const stop = vi.fn();
    const addTrack = vi.fn();
    vi.stubGlobal(
      'AudioContext',
      class {
        createMediaStreamDestination() {
          return { stream: { getAudioTracks: () => ['song'] } };
        }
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
        close = vi.fn();
      },
    );
    Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', {
      configurable: true,
      value: () => ({ addTrack, getTracks: () => [{ stop }] }),
    });
    const recorders: Recorder[] = [];
    class Recorder {
      static isTypeSupported = (t: string) => t === 'video/webm';
      ondataavailable: (e: { data: Blob }) => void = () => {};
      onstop: () => void = () => {};
      options: unknown;
      constructor(_stream: unknown, options: unknown) {
        this.options = options;
        recorders.push(this);
      }
      start() {
        this.ondataavailable({ data: new Blob(['a']) });
        this.ondataavailable({ data: new Blob([]) });
      }
      stop() {
        this.ondataavailable({ data: new Blob(['b']) });
        this.onstop();
      }
    }
    vi.stubGlobal('MediaRecorder', Recorder);
    const m = sizedCtx();
    const scale = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      ...m.ctx,
      scale,
    } as never);
    const s = demoStats();
    const progress = vi.fn();
    const done = recordVideo(buildSlides(s), s, defaultShareOptions(s), progress);
    await vi.advanceTimersByTimeAsync(videoLength(8) + 100);
    const blob = await done;
    expect(blob.type).toBe('video/webm');
    expect(blob.size).toBe(2);
    expect(scale).toHaveBeenCalledWith(2 / 3, 2 / 3);
    expect(recorders[0]!.options).toEqual({
      mimeType: 'video/webm',
      videoBitsPerSecond: 5_000_000,
    });
    expect(progress).toHaveBeenLastCalledWith(1);
    expect(stop).toHaveBeenCalled();
    // The default progress callback is optional, and a font that won't load doesn't stop it.
    const load = vi.fn().mockRejectedValue(new Error('offline'));
    Object.defineProperty(document, 'fonts', { configurable: true, value: { load } });
    expect(addTrack).not.toHaveBeenCalled();
    const song = recordVideo([], s, { ...defaultShareOptions(s), music: true });
    await vi.advanceTimersByTimeAsync(SUMMARY_MS + 100);
    await song;
    expect(addTrack).toHaveBeenCalledWith('song');
    const quiet = recordVideo([], s, defaultShareOptions(s));
    await vi.advanceTimersByTimeAsync(SUMMARY_MS + 100);
    await expect(quiet).resolves.toBeInstanceOf(Blob);
    expect(load).toHaveBeenCalled();
    delete (document as { fonts?: unknown }).fonts;
    delete (HTMLCanvasElement.prototype as { captureStream?: unknown }).captureStream;
  });
});

it('exports a slide as a standalone image', async () => {
  const { slideImage } = await import('../src/ui/player');
  const ctx = sizedCtx().ctx;
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => {
    cb(new Blob());
    cb(null);
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  vi.stubGlobal('URL', { createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn() });
  const proto = HTMLDialogElement.prototype;
  const show = Object.getOwnPropertyDescriptor(proto, 'showModal');
  const close = Object.getOwnPropertyDescriptor(proto, 'close');
  proto.showModal = () => {};
  proto.close = function () {
    this.dispatchEvent(new Event('close'));
  };
  try {
    for (const selector of ['.btn-ghost', '.btn-primary']) {
      slideImage(buildSlides(demoStats())[1]!, 'aurora');
      const dialog = document.querySelector('dialog.slide-preview')!;
      dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      expect(URL.createObjectURL).not.toHaveBeenCalled();
      dialog.querySelector<HTMLButtonElement>(selector)!.click();
      expect(dialog.isConnected).toBe(false);
    }
  } finally {
    if (show) Object.defineProperty(proto, 'showModal', show);
    else Reflect.deleteProperty(proto, 'showModal');
    if (close) Object.defineProperty(proto, 'close', close);
    else Reflect.deleteProperty(proto, 'close');
  }
  expect(URL.createObjectURL).toHaveBeenCalledOnce();
});
