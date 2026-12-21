import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  detectLocale,
  formatInt,
  getLocale,
  intlLocale,
  isLocale,
  LOCALES,
  setLocale,
  t,
  translatePage,
  type Catalog,
  type Locale,
  type Msg,
} from '../src/i18n';
import { en, type Key } from '../src/i18n/en';
import { generateDemo } from '../src/demo';
import { computeStats } from '../src/stats/compute';
import { PERSONAS } from '../src/stats/persona';
import {
  formatDate,
  formatDuration,
  formatHour,
  months,
  weekdays,
  weekdaysShort,
} from '../src/ui/format';
import { roastFor } from '../src/ui/roasts';
import { statCatalog } from '../src/ui/share';
import { buildSlides } from '../src/ui/slides';
import { loadIndexHtml } from './dom-fixture';

const OTHERS: Exclude<Locale, 'en'>[] = ['es', 'pt', 'fr', 'de'];
const placeholders = (m: Msg): string[] =>
  [...(typeof m === 'string' ? m : `${m.one} ${m.other}`).matchAll(/\{(\w+)\}/g)]
    .map((x) => x[1] as string)
    .sort();
const load = async (l: Locale): Promise<Catalog> =>
  l === 'en' ? en : ((await import(`../src/i18n/${l}.ts`)) as { default: Catalog }).default;

afterEach(async () => {
  await setLocale('en');
});

describe('detectLocale', () => {
  it('prefers a saved choice, then the browser, then English', () => {
    expect(detectLocale('fr', ['de-DE'])).toBe('fr');
    expect(detectLocale('xx', ['ja-JP', 'pt-BR', 'es'])).toBe('pt');
    expect(detectLocale(null, ['DE-at'])).toBe('de');
    expect(detectLocale(null, ['ja'])).toBe('en');
    expect(detectLocale(null, [])).toBe('en');
    expect(isLocale('toString')).toBe(false);
  });
});

describe('t', () => {
  it('fills variables, formats numbers and leaves unknown ones alone', () => {
    expect(t('status.readingFile', { file: 'a.zip', n: 1, total: 1200 })).toBe(
      'Reading a.zip (1 of 1,200)…',
    );
    expect(t('intro.titleYear', { year: '2026' })).toBe('Ready to relive your 2026 in scroll?');
    expect(t('intro.hey')).toBe('Hey @{user}');
  });

  it('picks plural forms by count', () => {
    expect(t('unit.day', { count: 1 })).toBe('1 day');
    expect(t('unit.day', { count: 2500 })).toBe('2,500 days');
    expect(t('unit.day')).toBe('0 days');
    expect(t('watched.title', { count: 1 })).toBe('video');
  });

  it('falls back to "other" when a language has more forms than a message', async () => {
    await setLocale('fr');
    // French uses "many" for a million; the catalog only defines one/other.
    expect(t('unit.day', { count: 1_000_000 })).toBe('1\u202f000\u202f000 jours');
    expect(t('unit.day', { count: 1 })).toBe('1 jour');
  });

  it('switches number, date and hour formats with the language', async () => {
    await setLocale('de');
    expect(getLocale()).toBe('de');
    expect(intlLocale()).toBe('de');
    expect(formatInt(12345.6)).toBe('12.346');
    expect(formatHour(21)).toBe('21 Uhr');
    expect(formatDate(new Date(2026, 4, 16).getTime(), true)).toBe('16. Mai 2026');
    expect(weekdays()[0]).toBe('Montag');
    expect(weekdaysShort()[6]).toBe('S');
    expect(formatDuration(174)).toBe('2 Std. 54 Min.');
    await setLocale('es');
    expect(formatHour(21)).toMatch(/^21(:00)?/);
    expect(months()[0]).toBe('Enero');
  });
});

describe('catalogs', () => {
  it('every language translates every message with the same variables', async () => {
    for (const l of OTHERS) {
      const c = await load(l);
      expect(Object.keys(c).sort(), l).toEqual(Object.keys(en).sort());
      for (const key of Object.keys(en) as Key[]) {
        const m = c[key];
        expect(placeholders(m), `${l} ${key}`).toEqual(placeholders(en[key]));
        expect(typeof m, `${l} ${key}`).toBe(typeof en[key]);
        if (typeof m !== 'string') expect(m.one && m.other, `${l} ${key}`).toBeTruthy();
        else if (!key.endsWith('.note')) expect(m.length, `${l} ${key}`).toBeGreaterThan(0);
      }
    }
  });

  it('names its languages in their own words', () => {
    expect(Object.keys(LOCALES)).toEqual(['en', ...OTHERS]);
    expect(LOCALES.es.name).toBe('Español');
  });

  it('builds a complete story in every language, with nothing left untranslated', async () => {
    const data = generateDemo(2026);
    for (const l of ['en', ...OTHERS] as Locale[]) {
      await setLocale(l);
      const stats = computeStats(data, 2026);
      const slides = buildSlides(stats);
      const text = JSON.stringify([
        slides,
        statCatalog(stats),
        stats.personaReason,
        Object.values(PERSONAS).map((p) => [p.title, p.tagline, p.description]),
        ['watched', 'time', 'distance', 'hour', 'streak'].map((id) => roastFor(id, stats)),
      ]);
      expect(text, l).not.toMatch(/\{\w+\}|undefined|NaN/);
      if (l !== 'en')
        expect(slides.find((s) => s.id === 'watched')!.eyebrow).not.toBe('You watched');
    }
  });
});

describe('translatePage', () => {
  it('translates text, attributes and notes, and every key it uses exists', async () => {
    const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
    const used = [
      ...[...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]),
      ...[...html.matchAll(/data-i18n-attr="([^"]+)"/g)].flatMap((m) =>
        (m[1] as string).split(';').map((p) => p.split(':')[1]!.trim()),
      ),
    ];
    for (const key of used) expect(Object.hasOwn(en, key as string), key).toBe(true);

    loadIndexHtml();
    const meta = document.head.appendChild(document.createElement('meta'));
    meta.dataset.i18nAttr = 'content: doc.description';
    await setLocale('es');
    translatePage();
    expect(document.documentElement.lang).toBe('es');
    expect(document.title).toBe(t('doc.title'));
    expect(meta.getAttribute('content')).toMatch(/^Un Wrapped privado/);
    expect(document.querySelector('.dz-title')!.textContent).toBe(
      'Suelta tu exportación de TikTok o Instagram',
    );
    expect(document.querySelector('.brand')!.getAttribute('aria-label')).toBe(
      'Inicio de Scrollback',
    );
    const note = document.querySelector<HTMLElement>('[data-i18n="guides.note"]')!;
    expect(note.hidden).toBe(false);
    await setLocale('en');
    translatePage();
    expect(note.hidden).toBe(true);
    expect(document.documentElement.lang).toBe('en');
    meta.remove();
  });
});
