import { formatDecimal } from '../i18n';
import { h } from './dom';
import { reviewDownload } from './preview';
import { fitText } from './share';

/** Only accepts chart labels and aggregate counts. */
export function chartImage(title: string, items: [string, number][], days?: string[]) {
  const canvas = h('canvas', { width: '1080', height: '1080' });
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#141024';
  ctx.fillRect(0, 0, 1080, 1080);
  const text = (label: string, x: number, y: number, size: number, width: number) => {
    ctx.fillStyle = '#faf7ff';
    ctx.font = '700 ' + size + 'px system-ui';
    ctx.fillText(fitText(ctx, label, width), x, y);
  };
  text('scrollback', 72, 108, 38, 936);
  text(title, 72, 222, 58, 936);
  const max = Math.max(1, ...items.map(([, n]) => n));
  const step = 696 / items.length;
  if (days) {
    days.forEach((name, i) => text(name, 50, 413 + i * 85, 29, 138));
    for (let h = 0; h < 24; h += 3) text(h + ':00', 201 + h * 34, 328, 26, 96);
    items.forEach(([, n], i) => {
      ctx.fillStyle = '#85e8ff';
      ctx.globalAlpha = 0.09 + 0.91 * Math.sqrt(n / max);
      ctx.fillRect(200 + (i % 24) * 34, 361 + Math.floor(i / 24) * 85, 29, 74);
    });
    ctx.globalAlpha = 1;
    text('0 → ' + formatDecimal(max), 200, 1020, 30, 700);
  } else
    items.forEach(([label, n], i) => {
      const y = 310 + step * i;
      text(label, 72, y + step * 0.6, Math.min(step * 0.54, 58), 180);
      ctx.fillStyle = i % 2 ? '#ff8db6' : '#85e8ff';
      ctx.fillRect(274, y + step * 0.23, (n / max) * 506, step * 0.48);
      text(formatDecimal(n), 810, y + step * 0.6, Math.min(step * 0.54, 50), 210);
    });
  canvas.toBlob((blob) => {
    if (blob) void reviewDownload(blob, 'scrollback-chart.png');
  });
}
