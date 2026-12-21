import { t } from '../i18n';
import { h } from './dom';
import { ghostText } from './render';
import { drawScene } from './video';
import { CARD_HEIGHT, CARD_WIDTH, downloadBlob, type CardTheme } from './share';
import type { Slide } from './slides';

/** Quiet melodic loop synthesized locally, started only by a user gesture. */
export function music() {
  const ctx = new AudioContext();
  let i = 0;
  const motif = [220, 329.63, 440, 493.88, 392, 329.63, 293.66, 196];
  const note = () => {
    const now = ctx.currentTime;
    const voice = ctx.createOscillator();
    voice.frequency.value = motif[i++ % motif.length]!;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.042, now + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
    voice.connect(gain).connect(ctx.destination);
    voice.start(now);
    voice.stop(now + 1.7);
  };
  note();
  const timer = setInterval(note, 490);
  return () => {
    clearInterval(timer);
    void ctx.close();
  };
}

export function slideImage(slide: Slide, theme: CardTheme) {
  const canvas = h('canvas', { width: String(CARD_WIDTH), height: String(CARD_HEIGHT) });
  const ctx = canvas.getContext('2d')!;
  drawScene(ctx, slide, 2400, theme);
  const save = h('button', { class: 'btn btn-primary', type: 'button' }, t('summary.save'));
  const cancel = h('button', { class: 'btn btn-ghost', type: 'button' }, t('lab.cancel'));
  const dialog = h(
    'dialog',
    { class: 'slide-preview', 'aria-label': t('summary.save') },
    canvas,
    h('p', {}, t('est.preview')),
    h('div', {}, cancel, save),
  );
  canvas.setAttribute(
    'aria-label',
    [slide.eyebrow, ghostText(slide), slide.title, slide.quip].join(' '),
  );
  dialog.onkeydown = (e) => e.stopPropagation();
  dialog.onclose = () => dialog.remove();
  cancel.onclick = () => dialog.close();
  save.onclick = () => {
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, 'scrollback-' + slide.id + '.png');
    });
    dialog.close();
  };
  document.body.append(dialog);
  dialog.showModal();
}

export function picker(slides: Slide[], go: (n: number) => void) {
  const tray = h('div', { class: 'picker', hidden: '', 'aria-label': t('lab.slides') });
  slides.forEach((slide, i) => {
    const b = h(
      'button',
      { class: 'mini theme-' + slide.theme, type: 'button' },
      h('small', {}, String(i + 1) + ' · ' + slide.eyebrow),
      h('b', {}, ghostText(slide)),
    );
    b.onclick = () => go(i);
    tray.append(b);
  });
  return tray;
}
