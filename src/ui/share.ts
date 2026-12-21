import type { WrappedStats } from '../stats/compute';
import { formatHour, formatInt, watchTime } from './format';
import { scopeLabel } from './slides';

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1920;

export type Ctx = Pick<
  CanvasRenderingContext2D,
  | 'fillStyle'
  | 'font'
  | 'textAlign'
  | 'textBaseline'
  | 'globalAlpha'
  | 'fillRect'
  | 'fillText'
  | 'measureText'
  | 'createLinearGradient'
  | 'createRadialGradient'
  | 'beginPath'
  | 'roundRect'
  | 'fill'
  | 'fontStretch'
>;

const FONT = 'Archivo, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

export function wrapText(ctx: Ctx, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else line = candidate;
  }
  if (line) lines.push(line);
  return lines;
}

/** Shortens text with an ellipsis until it fits in maxWidth. */
export function fitText(ctx: Ctx, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const chars = [...text];
  while (chars.length > 1 && ctx.measureText(`${chars.join('')}…`).width > maxWidth) chars.pop();
  return `${chars.join('')}…`;
}

export interface SummaryItem {
  label: string;
  value: string;
}

export function summaryItems(s: WrappedStats): SummaryItem[] {
  const items: SummaryItem[] = [];
  if (s.counts.watch > 0) {
    const t = watchTime(s.watchMinutes);
    items.push({ label: 'Videos watched', value: formatInt(s.counts.watch) });
    items.push({
      label: `${t.unit === 'hours' ? 'Hours' : 'Minutes'} scrolled`,
      value: formatInt(t.value),
    });
  } else {
    items.push({ label: 'Interactions', value: formatInt(s.total) });
  }
  items.push({ label: 'Golden hour', value: formatHour(s.topHour) });
  items.push({ label: 'Longest streak', value: `${s.longestStreak.days}d` });
  if (s.counts.like > 0) items.push({ label: 'Likes given', value: formatInt(s.counts.like) });
  return items.slice(0, 4);
}

export function summaryTop(s: WrappedStats): { heading: string; items: string[] } | null {
  if (s.topCreators.length > 0) {
    return { heading: 'Top creators', items: s.topCreators.slice(0, 3).map((c) => `@${c.label}`) };
  }
  if (s.topSearches.length > 0) {
    return { heading: 'Top searches', items: s.topSearches.slice(0, 3).map((c) => c.label) };
  }
  return null;
}

/** Draws a 1080×1920 story-sized summary card. Pure canvas, no network, no DOM. */
export function drawSummary(ctx: Ctx, s: WrappedStats): void {
  const W = CARD_WIDTH;
  const H = CARD_HEIGHT;
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#1b0a3a');
  bg.addColorStop(0.55, '#3a0b4f');
  bg.addColorStop(1, '#07060b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  for (const [x, y, r, color] of [
    [180, 260, 620, 'rgba(255, 61, 139, 0.55)'],
    [960, 900, 700, 'rgba(123, 92, 255, 0.5)'],
    [300, 1700, 640, 'rgba(33, 212, 253, 0.35)'],
  ] as const) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  }

  const pad = 96;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = `700 36px ${FONT}`;
  ctx.fillText(`SCROLLBACK · ${scopeLabel(s).toUpperCase()}`, pad, 170);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 64px ${FONT}`;
  ctx.fillText(
    fitText(ctx, s.username ? `@${s.username}` : 'My year in scroll', W - pad * 2),
    pad,
    260,
  );

  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = `600 34px ${FONT}`;
  ctx.fillText('MY SCROLL PERSONALITY', pad, 420);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 96px ${FONT}`;
  ctx.fontStretch = 'semi-expanded';
  let y = 520;
  for (const line of wrapText(ctx, s.persona.title, W - pad * 2)) {
    ctx.fillText(line, pad, y);
    y += 104;
  }
  ctx.fontStretch = 'normal';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = `500 40px ${FONT}`;
  ctx.fillText(fitText(ctx, s.persona.tagline, W - pad * 2), pad, y + 6);

  const items = summaryItems(s);
  const gridTop = y + 110;
  const cellW = (W - pad * 2 - 32) / 2;
  const cellH = 230;
  items.forEach((item, i) => {
    const cx = pad + (i % 2) * (cellW + 32);
    const cy = gridTop + Math.floor(i / 2) * (cellH + 32);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.beginPath();
    ctx.roundRect(cx, cy, cellW, cellH, 36);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 84px ${FONT}`;
    ctx.fillText(fitText(ctx, item.value, cellW - 80), cx + 40, cy + 120);
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = `600 32px ${FONT}`;
    ctx.fillText(item.label, cx + 40, cy + 180);
  });

  const top = summaryTop(s);
  if (top) {
    let ty = gridTop + Math.ceil(items.length / 2) * (cellH + 32) + 70;
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = `600 34px ${FONT}`;
    ctx.fillText(top.heading.toUpperCase(), pad, ty);
    ctx.font = `800 52px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    top.items.forEach((item, i) => {
      ty += 76;
      ctx.fillText(fitText(ctx, `${i + 1}  ${item}`, W - pad * 2), pad, ty);
    });
  }

  ctx.globalAlpha = 0.65;
  ctx.fillStyle = '#ffffff';
  ctx.font = `600 32px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('Made privately in my browser with Scrollback', W / 2, H - 90);
  ctx.globalAlpha = 1;
}

export async function renderSummaryPng(s: WrappedStats): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser.');
  // Canvas only uses fonts that are already loaded.
  await document.fonts?.load(`900 96px Archivo`).catch(() => []);
  drawSummary(ctx, s);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Could not create image.'))),
      'image/png',
    ),
  );
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Uses the native share sheet when it can share files; returns false otherwise. */
export async function shareBlob(blob: Blob, filename: string): Promise<boolean> {
  const file = new File([blob], filename, { type: blob.type });
  const data = { files: [file], title: 'My Scrollback' };
  if (!navigator.canShare?.(data)) return false;
  try {
    await navigator.share(data);
  } catch (err) {
    if ((err as Error).name !== 'AbortError') throw err;
  }
  return true;
}
