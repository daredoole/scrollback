import { en, type Key } from './en';

export type { Key } from './en';
export type Locale = 'en' | 'es' | 'pt' | 'fr' | 'de';
export interface Plural {
  one: string;
  other: string;
  zero?: string;
  two?: string;
  few?: string;
  many?: string;
}
export type Msg = string | Plural;
export type Catalog = Record<Key, Msg>;

export const LOCALES: Record<Locale, { name: string; intl: string }> = {
  en: { name: 'English', intl: 'en-US' },
  es: { name: 'Español', intl: 'es' },
  pt: { name: 'Português', intl: 'pt-BR' },
  fr: { name: 'Français', intl: 'fr' },
  de: { name: 'Deutsch', intl: 'de' },
};

const loaders: Record<Exclude<Locale, 'en'>, () => Promise<{ default: Catalog }>> = {
  es: () => import('./es'),
  pt: () => import('./pt'),
  fr: () => import('./fr'),
  de: () => import('./de'),
};

let locale: Locale = 'en';
let catalog: Catalog = en;

export const getLocale = (): Locale => locale;
export const intlLocale = (): string => LOCALES[locale].intl;

export const isLocale = (x: unknown): x is Locale =>
  typeof x === 'string' && Object.hasOwn(LOCALES, x);

/** A saved choice wins; otherwise the first browser language we speak; otherwise English. */
export function detectLocale(saved: string | null, languages: readonly string[]): Locale {
  if (isLocale(saved)) return saved;
  for (const lang of languages) {
    const base = lang.toLowerCase().split('-')[0];
    if (isLocale(base)) return base;
  }
  return 'en';
}

/** Switches language, loading its catalog on first use. */
export async function setLocale(next: Locale): Promise<void> {
  catalog = next === 'en' ? en : (await loaders[next]()).default;
  locale = next;
}

const numberFormats = new Map<string, Intl.NumberFormat>();
function numberFormat(digits: number): Intl.NumberFormat {
  const key = `${intlLocale()}|${digits}`;
  let f = numberFormats.get(key);
  if (!f) {
    f = new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: digits });
    numberFormats.set(key, f);
  }
  return f;
}

export const formatInt = (n: number): string => numberFormat(0).format(Math.round(n));
export const formatDecimal = (n: number): string => numberFormat(1).format(n);

/** The message for key, with variables filled in. Numbers are formatted for the locale. */
export function t(key: Key, vars: Record<string, string | number> = {}): string {
  let msg: Msg = catalog[key];
  if (typeof msg !== 'string') {
    const count = Number(vars.count ?? 0);
    const form = new Intl.PluralRules(intlLocale()).select(count) as keyof Plural;
    msg = (msg[form] ?? msg.other).replace(/#/g, formatInt(count));
  }
  return msg.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const v = vars[name];
    if (v === undefined) return whole;
    return typeof v === 'number' ? formatInt(v) : v;
  });
}

/**
 * Translates the static page: text of [data-i18n] elements, and attributes named
 * in [data-i18n-attr] as "attr:key; attr:key".
 */
export function translatePage(root: Document = document): void {
  root.documentElement.lang = locale;
  root.title = t('doc.title');
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n]')) {
    el.textContent = t(el.dataset.i18n as Key);
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n-attr]')) {
    for (const pair of (el.dataset.i18nAttr as string).split(';')) {
      const [attr, key] = pair.split(':').map((x) => x.trim());
      el.setAttribute(attr as string, t(key as Key));
    }
  }
  for (const el of root.querySelectorAll<HTMLElement>('[data-i18n-hide-empty]')) {
    el.hidden = el.textContent === '';
  }
}
