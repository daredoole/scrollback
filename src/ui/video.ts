import { music } from './music';
import { t } from '../i18n';
import type { WrappedStats } from '../stats/compute';
import { formatBig } from './render';
import {
  CARD_HEIGHT,
  CARD_THEMES,
  CARD_WIDTH,
  drawBackdrop,
  drawSummary,
  fitText,
  wrapText,
  type CardTheme,
  type Ctx,
  type ShareOptions,
} from './share';
import type { Slide } from './slides';

export const SCENE_MS = 2600;
export const SUMMARY_MS = 4000;
export const FPS = 30;
/** Highlights, in story order. The video stays short enough to post. */
const HIGHLIGHTS = ['watched', 'time', 'hour', 'streak', 'rewatched', 'persona'];
const FONT = 'Archivo, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const THEME_ORDER: CardTheme[] = ['aurora', 'sunset', 'ocean', 'mono'];

type VideoCtx = Ctx & Pick<CanvasRenderingContext2D, 'scale'>;

/** The best recording format this browser offers, preferring MP4 for posting. */
export function videoMimeType(audio = false): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  if (typeof HTMLCanvasElement.prototype.captureStream !== 'function') return null;
  return (
    (audio
      ? [
          'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
          'video/webm;codecs=vp8,opus',
          'video/webm',
          'video/mp4',
        ]
      : ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
    ).find((t) => MediaRecorder.isTypeSupported(t)) ?? null
  );
}

export function videoScenes(slides: Slide[]): Slide[] {
  return HIGHLIGHTS.map((id) => slides.find((s) => s.id === id)).filter(
    (s): s is Slide => s !== undefined,
  );
}

export function videoLength(scenes: number): number {
  return scenes * SCENE_MS + SUMMARY_MS;
}

const easeOut = (x: number): number => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;

/** The largest font size (down to min) at which text fits in width. */
function fitSize(ctx: Ctx, text: string, weight: number, size: number, width: number): number {
  let px = size;
  ctx.font = `${weight} ${px}px ${FONT}`;
  while (px > 72 && ctx.measureText(text).width > width) {
    px -= 8;
    ctx.font = `${weight} ${px}px ${FONT}`;
  }
  return px;
}

function drawProgress(ctx: Ctx, ink: string, at: number, count: number, frac: number): void {
  const pad = 48;
  const gap = 10;
  const w = (CARD_WIDTH - pad * 2 - gap * (count - 1)) / count;
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.roundRect(pad + i * (w + gap), 56, w, 8, 4);
    ctx.fill();
    const fill = i < at ? 1 : i === at ? frac : 0;
    if (fill > 0) {
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.roundRect(pad + i * (w + gap), 56, w * fill, 8, 4);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

/** One frame of one highlight scene. Pure canvas: the same inputs draw the same frame. */
export function drawScene(ctx: Ctx, slide: Slide, ms: number, theme: CardTheme): void {
  const th = CARD_THEMES[theme];
  const pad = 96;
  const width = CARD_WIDTH - pad * 2;
  drawBackdrop(ctx, theme);
  const enter = easeOut(ms / 500);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Measure first, so the whole block can sit in the middle of the frame.
  let bigSize: number;
  let bigLines: string[];
  if (slide.big) {
    bigSize = fitSize(ctx, formatBig(slide.big)(slide.big.value), 900, 260, width);
    bigLines = [''];
  } else {
    const text = slide.bigText as string;
    const longest = text.split(/\s+/).sort((a, b) => b.length - a.length)[0] as string;
    bigSize = fitSize(ctx, longest, 900, 170, width);
    bigLines = wrapText(ctx, text, width).slice(0, 3);
  }
  ctx.font = `800 64px ${FONT}`;
  const titleLines = slide.title ? wrapText(ctx, slide.title, width).slice(0, 3) : [];
  ctx.font = `800 42px ${FONT}`;
  const quipLines = slide.quip ? wrapText(ctx, slide.quip, width - 64).slice(0, 3) : [];
  const quipH = quipLines.length * 54 + 44;
  const blockH =
    50 +
    bigLines.length * bigSize * 1.02 +
    (titleLines.length ? 40 + titleLines.length * 76 : 0) +
    (quipLines.length ? 60 + quipH : 0);

  let y = (CARD_HEIGHT - blockH) / 2 + 30 + (1 - enter) * 50;
  ctx.globalAlpha = enter;
  ctx.fillStyle = th.muted;
  ctx.font = `700 42px ${FONT}`;
  ctx.fillText(fitText(ctx, slide.eyebrow.toLocaleUpperCase(), width), pad, y);

  ctx.fillStyle = th.ink;
  ctx.font = `900 ${bigSize}px ${FONT}`;
  if (slide.big) {
    const value = slide.big.value * easeOut(ms / 1100);
    y += bigSize * 1.02;
    ctx.fillText(formatBig(slide.big)(slide.big.decimals ? value : Math.round(value)), pad, y);
  } else {
    for (const line of bigLines) {
      y += bigSize * 1.02;
      ctx.fillText(line, pad, y);
    }
  }

  if (titleLines.length) {
    ctx.font = `800 64px ${FONT}`;
    y += 40;
    for (const line of titleLines) {
      y += 76;
      ctx.fillText(line, pad, y);
    }
  }

  if (quipLines.length && ms > 1300) {
    const pop = easeOut((ms - 1300) / 400);
    ctx.globalAlpha = pop;
    ctx.font = `800 42px ${FONT}`;
    const top = y + 60 + (1 - pop) * 24;
    ctx.fillStyle = th.ink;
    ctx.beginPath();
    ctx.roundRect(pad, top, width, quipH, 30);
    ctx.fill();
    ctx.fillStyle = th.stops[2];
    quipLines.forEach((line, i) => ctx.fillText(line, pad + 32, top + 68 + i * 54));
  }

  ctx.globalAlpha = 0.7;
  ctx.fillStyle = th.ink;
  ctx.font = `700 34px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('scrollback', CARD_WIDTH / 2, CARD_HEIGHT - 90);
  ctx.globalAlpha = 1;
}

/** The frame at time ms: highlight scenes in turn, then the share card. */
export function drawVideoFrame(
  ctx: Ctx,
  scenes: Slide[],
  s: WrappedStats,
  o: ShareOptions,
  ms: number,
): void {
  const i = Math.floor(ms / SCENE_MS);
  const count = scenes.length + 1;
  const scene = scenes[i];
  if (scene) {
    const start = THEME_ORDER.indexOf(o.theme);
    const theme = THEME_ORDER[(start + i) % THEME_ORDER.length] as CardTheme;
    const local = ms - i * SCENE_MS;
    drawScene(ctx, scene, local, theme);
    drawProgress(ctx, CARD_THEMES[theme].ink, i, count, local / SCENE_MS);
  } else {
    drawSummary(ctx, s, o);
    const local = ms - scenes.length * SCENE_MS;
    drawProgress(
      ctx,
      CARD_THEMES[o.theme].ink,
      scenes.length,
      count,
      Math.min(1, local / SUMMARY_MS),
    );
  }
}

/**
 * Records the story as a short video, in real time, entirely on this device.
 * Resolves with the finished file.
 */
export async function recordVideo(
  slides: Slide[],
  s: WrappedStats,
  o: ShareOptions,
  onProgress: (fraction: number) => void = () => {},
): Promise<Blob> {
  const mime = videoMimeType(o.music);
  if (!mime) throw new Error(t('error.video'));
  const scale = 2 / 3; // 720×1280: sharp on phones, light enough to encode live.
  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH * scale;
  canvas.height = CARD_HEIGHT * scale;
  const ctx = canvas.getContext('2d') as VideoCtx | null;
  if (!ctx) throw new Error(t('error.canvas'));
  ctx.scale(scale, scale);
  await document.fonts?.load(`900 96px Archivo`).catch(() => []);

  const scenes = videoScenes(slides).filter((s) => !o.omit?.includes(s.id));
  const total = videoLength(scenes.length);
  const stream = canvas.captureStream(FPS);
  const stopMusic = o.music ? music(stream) : undefined;
  try {
    const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 5_000_000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    const stopped = new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mime.split(';')[0] }));
    });

    drawVideoFrame(ctx, scenes, s, o, 0);
    recorder.start(500);
    const started = performance.now();
    await new Promise<void>((resolve) => {
      const tick = (): void => {
        const ms = performance.now() - started;
        drawVideoFrame(ctx, scenes, s, o, Math.min(ms, total));
        onProgress(Math.min(1, ms / total));
        if (ms >= total) resolve();
        else setTimeout(tick, 1000 / FPS);
      };
      tick();
    });
    recorder.stop();
    return await stopped;
  } finally {
    stopMusic?.();
    for (const track of stream.getTracks()) track.stop();
  }
}

export function videoExtension(blob: Blob): string {
  return blob.type.includes('mp4') ? 'mp4' : 'webm';
}
