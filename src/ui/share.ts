import type { WrappedStats } from '../stats/compute';
import { t } from '../i18n';
import { formatDecimal, formatHour, formatInt, watchTime } from './format';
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
  id: string;
  label: string;
  value: string;
}

export type CardTheme = 'aurora' | 'sunset' | 'ocean' | 'mono';
export type TopList = 'creators' | 'searches' | 'hashtags' | 'none';

export interface ShareOptions {
  theme: CardTheme;
  /** Up to four stat ids from statCatalog, shown in catalog order. */
  stats: string[];
  showUsername: boolean;
  list: TopList;
  omit?: string[];
  mask?: boolean;
  shape?: '9:16' | '1:1' | '16:9';
  serif?: boolean;
  solid?: boolean;
  music?: boolean;
}

interface ThemeSpec {
  stops: [string, string, string];
  glows: [string, string, string];
  ink: string;
  muted: string;
  panel: string;
}

export const CARD_THEMES: Record<CardTheme, ThemeSpec> = {
  aurora: {
    stops: ['#1b0a3a', '#3a0b4f', '#07060b'],
    glows: ['rgba(255, 61, 139, 0.55)', 'rgba(123, 92, 255, 0.5)', 'rgba(33, 212, 253, 0.35)'],
    ink: '#ffffff',
    muted: 'rgba(255,255,255,0.72)',
    panel: 'rgba(255,255,255,0.1)',
  },
  sunset: {
    stops: ['#ff8a3d', '#e6246e', '#4a0a3a'],
    glows: ['rgba(255, 214, 102, 0.6)', 'rgba(255, 61, 139, 0.45)', 'rgba(123, 30, 160, 0.5)'],
    ink: '#ffffff',
    muted: 'rgba(255,255,255,0.8)',
    panel: 'rgba(255,255,255,0.16)',
  },
  ocean: {
    stops: ['#04163d', '#0a4b8f', '#03101f'],
    glows: ['rgba(33, 212, 253, 0.55)', 'rgba(64, 255, 196, 0.35)', 'rgba(123, 92, 255, 0.4)'],
    ink: '#ffffff',
    muted: 'rgba(255,255,255,0.74)',
    panel: 'rgba(255,255,255,0.11)',
  },
  mono: {
    stops: ['#f6f2ea', '#efe8dc', '#e4dccd'],
    glows: ['rgba(255, 61, 139, 0.18)', 'rgba(123, 92, 255, 0.16)', 'rgba(255, 178, 61, 0.2)'],
    ink: '#14101c',
    muted: 'rgba(20,16,28,0.66)',
    panel: 'rgba(20,16,28,0.06)',
  },
};

/** Every stat the card can show, for this person's data. */
export function statCatalog(s: WrappedStats): SummaryItem[] {
  const items: SummaryItem[] = [];
  if (s.counts.watch > 0) {
    const time = watchTime(s.watchMinutes);
    items.push({ id: 'watched', label: t('signal.recorded'), value: formatInt(s.counts.watch) });
    items.push({
      id: 'time',
      label: t(
        time.unit === 'seconds'
          ? 'unit.seconds'
          : time.unit === 'hours'
            ? 'stat.hours'
            : 'stat.minutes',
      ),
      value: '≈ ' + formatInt(time.value),
    });
  } else {
    items.push({ id: 'interactions', label: t('stat.interactions'), value: formatInt(s.total) });
  }
  if (s.activeDays) {
    items.push({ id: 'hour', label: t('stat.hour'), value: formatHour(s.topHour) });
    items.push({
      id: 'streak',
      label: t('stat.streak'),
      value: t('stat.streakValue', { n: s.longestStreak.days }),
    });
  }
  if (s.counts.like > 0)
    items.push({ id: 'likes', label: t('stat.likes'), value: formatInt(s.counts.like) });
  if (s.scrollMeters >= 1000) {
    items.push({
      id: 'distance',
      label: t('stat.distance'),
      value: `${formatDecimal(s.scrollMeters / 1000)} ${t('unit.km')}`,
    });
  }
  if (s.counts.search > 0) {
    items.push({ id: 'searches', label: t('stat.searches'), value: formatInt(s.counts.search) });
  }
  if (s.counts.comment > 0) {
    items.push({ id: 'comments', label: t('stat.comments'), value: formatInt(s.counts.comment) });
  }
  if (s.mostRewatched) {
    items.push({ id: 'rewatch', label: t('stat.rewatch'), value: `${s.mostRewatched.count}×` });
  }
  if (s.followBack && s.followBack.notBack > 0) {
    items.push({
      id: 'notback',
      label: t('stat.notBack'),
      value: formatInt(s.followBack.notBack),
    });
  }
  return items;
}

export function defaultShareOptions(s: WrappedStats): ShareOptions {
  return {
    theme: 'aurora',
    stats: statCatalog(s)
      .slice(0, 4)
      .map((i) => i.id),
    showUsername: false,
    list: 'none',
  };
}

export function summaryItems(s: WrappedStats, ids?: string[]): SummaryItem[] {
  const all = statCatalog(s);
  if (!ids) return all.slice(0, 4);
  return all.filter((i) => ids.includes(i.id)).slice(0, 4);
}

export function availableLists(s: WrappedStats): TopList[] {
  const lists: TopList[] = [];
  if (s.topCreators.length > 0) lists.push('creators');
  if (s.topSearches.length > 0) lists.push('searches');
  if (s.topHashtags.length > 0) lists.push('hashtags');
  return lists;
}

export function summaryTop(
  s: WrappedStats,
  list: TopList = availableLists(s)[0] ?? 'none',
  mask = false,
): { heading: string; items: string[] } | null {
  if (list === 'creators' && s.topCreators.length > 0) {
    return {
      heading: t('list.creators'),
      items: s.topCreators
        .slice(0, 3)
        .map((c, i) => (mask ? `#${i + 1} · ${formatInt(c.count)}` : `@${c.label}`)),
    };
  }
  if (list === 'searches' && s.topSearches.length > 0) {
    return { heading: t('list.searches'), items: s.topSearches.slice(0, 3).map((c) => c.label) };
  }
  if (list === 'hashtags' && s.topHashtags.length > 0) {
    return {
      heading: t('list.hashtags'),
      items: s.topHashtags.slice(0, 3).map((c) => `#${c.label}`),
    };
  }
  return null;
}

/** Paints the themed background: a diagonal gradient with three soft glows. */
export function drawBackdrop(ctx: Ctx, theme: CardTheme): void {
  const W = CARD_WIDTH;
  const H = CARD_HEIGHT;
  const th = CARD_THEMES[theme];
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, th.stops[0]);
  bg.addColorStop(0.55, th.stops[1]);
  bg.addColorStop(1, th.stops[2]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const spots: Array<[number, number, number]> = [
    [180, 260, 620],
    [960, 900, 700],
    [300, 1700, 640],
  ];
  spots.forEach(([x, y, r], i) => {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, th.glows[i] as string);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  });
}

/** Draws a 1080×1920 story-sized summary card. Pure canvas, no network, no DOM. */
export function drawSummary(
  ctx: Ctx,
  s: WrappedStats,
  o: ShareOptions = defaultShareOptions(s),
): void {
  const W = CARD_WIDTH;
  const H = CARD_HEIGHT;
  const th = CARD_THEMES[o.theme];
  const font = o.serif ? 'Georgia, serif' : FONT;
  if (o.solid) {
    ctx.fillStyle = th.stops[2];
    ctx.fillRect(0, 0, W, H);
  } else drawBackdrop(ctx, o.theme);

  const pad = 96;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = th.muted;
  ctx.font = `700 36px ${font}`;
  ctx.fillText(t('card.header', { scope: scopeLabel(s).toUpperCase() }), pad, 170, W - 2 * pad);

  ctx.fillStyle = th.ink;
  ctx.font = `800 64px ${font}`;
  ctx.fillText(
    fitText(ctx, o.showUsername && s.username ? `@${s.username}` : t('summary.anon'), W - pad * 2),
    pad,
    260,
  );

  ctx.fillStyle = th.muted;
  ctx.font = `600 34px ${font}`;
  ctx.fillText(t('card.persona'), pad, 420);
  ctx.fillStyle = th.ink;
  ctx.font = `900 96px ${font}`;
  ctx.fontStretch = 'semi-expanded';
  let y = 520;
  for (const line of wrapText(ctx, s.persona.title, W - pad * 2)) {
    ctx.fillText(line, pad, y);
    y += 104;
  }
  ctx.fontStretch = 'normal';
  ctx.fillStyle = th.muted;
  ctx.font = `500 40px ${font}`;
  ctx.fillText(fitText(ctx, s.persona.tagline, W - pad * 2), pad, y + 6);

  const items = summaryItems(s, o.stats);
  const gridTop = y + 110;
  const cellW = (W - pad * 2 - 32) / 2;
  const cellH = 230;
  items.forEach((item, i) => {
    const cx = pad + (i % 2) * (cellW + 32);
    const cy = gridTop + Math.floor(i / 2) * (cellH + 32);
    ctx.fillStyle = th.panel;
    ctx.beginPath();
    ctx.roundRect(cx, cy, cellW, cellH, 36);
    ctx.fill();
    ctx.fillStyle = th.ink;
    ctx.font = `900 84px ${font}`;
    ctx.fillText(fitText(ctx, item.value, cellW - 80), cx + 40, cy + 120);
    ctx.fillStyle = th.muted;
    ctx.font = `600 32px ${font}`;
    ctx.fillText(fitText(ctx, item.label, cellW - 80), cx + 40, cy + 180);
  });

  const top = summaryTop(s, o.list, o.mask);
  if (top) {
    let ty = gridTop + Math.ceil(items.length / 2) * (cellH + 32) + 70;
    ctx.fillStyle = th.muted;
    ctx.font = `600 34px ${font}`;
    ctx.fillText(top.heading.toLocaleUpperCase(), pad, ty);
    ctx.font = `800 52px ${font}`;
    ctx.fillStyle = th.ink;
    top.items.forEach((item, i) => {
      ty += 76;
      ctx.fillText(fitText(ctx, `${i + 1}  ${item}`, W - pad * 2), pad, ty);
    });
  }

  ctx.globalAlpha = 0.65;
  ctx.fillStyle = th.ink;
  ctx.font = `600 32px ${font}`;
  ctx.textAlign = 'center';
  ctx.fillText(t('card.footer'), W / 2, H - 90);
  ctx.globalAlpha = 1;
}

function compact(ctx: CanvasRenderingContext2D, s: WrappedStats, o: ShareOptions, w: number) {
  const th = CARD_THEMES[o.theme];
  const font = o.serif ? 'Georgia, serif' : FONT;
  ctx.fillStyle = th.stops[2];
  ctx.fillRect(0, 0, w, 1080);
  if (!o.solid) {
    ctx.save();
    ctx.scale(w / 1080, 1080 / 1920);
    drawBackdrop(ctx, o.theme);
    ctx.restore();
  }
  const line = (
    value: string,
    x: number,
    y: number,
    width: number,
    size: number,
    color = th.ink,
  ) => {
    ctx.fillStyle = color;
    ctx.font = '800 ' + size + 'px ' + font;
    ctx.fillText(fitText(ctx, value, width), x, y);
  };
  const top = summaryTop(s, o.list, o.mask);
  const wide = w > 1080;
  const large = wide && !top;
  ctx.fillStyle = th.muted;
  ctx.font = '800 ' + (wide ? 46 : 36) + 'px ' + font;
  ctx.fillText(t('card.header', { scope: scopeLabel(s).toUpperCase() }), 72, 100, w - 144);
  line(
    o.showUsername && s.username ? '@' + s.username : t('summary.anon'),
    72,
    184,
    w - 144,
    wide ? 54 : 42,
  );
  line(s.persona.title, 72, top ? 310 : 352, w - 144, large ? 126 : 76);
  const col = (w - 144) / 2;
  summaryItems(s, o.stats).forEach((item, i) => {
    const x = 72 + (i % 2) * col,
      y = top ? 456 + Math.floor(i / 2) * 178 : 584 + Math.floor(i / 2) * 278;
    ctx.fillStyle = th.panel;
    ctx.beginPath();
    ctx.roundRect(x, y - (top ? 100 : 150), col - 24, top ? 168 : 246, 28);
    ctx.fill();
    line(item.value, x + 28, y - 12, col - 80, large ? 108 : 70);
    line(item.label, x + 28, y + (large ? 56 : 40), col - 80, wide ? 42 : 32, th.muted);
  });
  if (top) {
    line(top.heading, 72, 795, w - 144, 32, th.muted);
    top.items.forEach((item, i) => line(i + 1 + '  ' + item, 72, 858 + i * 62, w - 144, 42));
  }
}
export async function renderSummaryPng(
  s: WrappedStats,
  o: ShareOptions = defaultShareOptions(s),
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = o.shape === '16:9' ? 1920 : CARD_WIDTH;
  canvas.height = o.shape && o.shape !== '9:16' ? 1080 : CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(t('error.canvas'));
  // Canvas only uses fonts that are already loaded.
  await document.fonts?.load(`900 96px Archivo`).catch(() => []);
  if (canvas.height === 1080) compact(ctx, s, o, canvas.width);
  else drawSummary(ctx, s, o);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error(t('error.image')))),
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
  const data = { files: [file], title: t('card.shareTitle') };
  if (!navigator.canShare?.(data)) return false;
  try {
    await navigator.share(data);
  } catch (err) {
    if ((err as Error).name !== 'AbortError') throw err;
  }
  return true;
}

/** Copies a PNG to the clipboard where the browser allows images there. */
export async function copyBlob(blob: Blob): Promise<boolean> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false;
  await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
  return true;
}
