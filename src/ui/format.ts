import { formatDecimal, formatInt, intlLocale, t } from '../i18n';

export { formatDecimal, formatInt } from '../i18n';

const dtf = (o: Intl.DateTimeFormatOptions): Intl.DateTimeFormat =>
  new Intl.DateTimeFormat(intlLocale(), o);
/** A Monday in January, used to name days and months. */
const day = (i: number): Date => new Date(2024, 0, 1 + i, 12);
const month = (i: number): Date => new Date(2024, i, 1, 12);
const capitalize = (x: string): string => x.charAt(0).toLocaleUpperCase(intlLocale()) + x.slice(1);

/** Monday-first weekday names in the current language, capitalized for headings. */
export const weekdays = (): string[] =>
  Array.from({ length: 7 }, (_, i) => capitalize(dtf({ weekday: 'long' }).format(day(i))));
export const weekdaysShort = (): string[] =>
  Array.from({ length: 7 }, (_, i) =>
    dtf({ weekday: 'narrow' }).format(day(i)).toLocaleUpperCase(intlLocale()),
  );
export const months = (): string[] =>
  Array.from({ length: 12 }, (_, i) => capitalize(dtf({ month: 'long' }).format(month(i))));
export const monthsShort = (): string[] =>
  Array.from({ length: 12 }, (_, i) =>
    dtf({ month: 'narrow' }).format(month(i)).toLocaleUpperCase(intlLocale()),
  );

/** "9 PM" in English, "21 Uhr" in German, "21 h" in French. */
export function formatHour(h: number): string {
  const text = dtf({ hour: 'numeric' }).format(new Date(2024, 0, 1, h));
  // Some locales print a bare "21"; make it read as a time.
  return /^\d+$/.test(text) ? `${text}:00` : text;
}

export function formatDate(ms: number, withYear = false): string {
  return dtf({ month: 'long', day: 'numeric', ...(withYear && { year: 'numeric' }) }).format(
    new Date(ms),
  );
}

export function formatMonthYear(ms: number): string {
  return capitalize(dtf({ month: 'long', year: 'numeric' }).format(new Date(ms)));
}

export function formatDuration(minutes: number): string {
  if (minutes < 1) return formatInt(Math.round(minutes * 60)) + ' s';
  minutes = Math.round(minutes);
  if (minutes < 60) return t('unit.minute', { count: Math.max(1, Math.round(minutes)) });
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m === 0 ? t('duration.h', { h }) : t('duration.hm', { h, m });
}

/** Big-number representation of watch time: value plus unit. */
export function watchTime(minutes: number): {
  value: number;
  unit: 'hours' | 'minutes' | 'seconds';
} {
  if (minutes < 1) return { value: Math.round(minutes * 60), unit: 'seconds' };
  if (minutes >= 120) return { value: Math.round(minutes / 60), unit: 'hours' };
  return { value: Math.max(1, Math.round(minutes)), unit: 'minutes' };
}

export function watchComparison(minutes: number): string {
  const hours = minutes / 60;
  if (hours >= 48)
    return t('cmp.days', { days: formatDecimal(hours / 24), movies: formatInt(hours / 2) });
  if (hours >= 4) return t('cmp.films', { movies: formatInt(hours / 2) });
  if (minutes >= 44) return t('cmp.sitcoms', { episodes: formatInt(minutes / 22) });
  return t('cmp.short');
}

export function distance(meters: number): { value: number; unit: string; decimals: number } {
  if (meters >= 1000) return { value: meters / 1000, unit: t('unit.km'), decimals: 1 };
  return { value: Math.round(meters), unit: t('unit.meters'), decimals: 0 };
}

export function distanceComparison(meters: number): string {
  if (meters >= 42_195) return t('dist.marathon', { n: formatDecimal(meters / 42_195) });
  if (meters >= 828) return t('dist.tower', { n: formatDecimal(meters / 828) });
  if (meters >= 100) return t('dist.field', { n: formatDecimal(meters / 100) });
  return t('dist.warmup');
}

export const percent = (x: number): string =>
  new Intl.NumberFormat(intlLocale(), { style: 'percent', maximumFractionDigits: 0 }).format(x);

export function hostLabel(url: string): string {
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, '')}${u.pathname.length > 24 ? `${u.pathname.slice(0, 24)}…` : u.pathname}`;
  } catch {
    return url;
  }
}
