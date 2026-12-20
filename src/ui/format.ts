const intFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

export const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
export const WEEKDAYS_SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const formatInt = (n: number): string => intFmt.format(Math.round(n));
export const formatDecimal = (n: number): string => oneDecimal.format(n);

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${formatInt(n)} ${Math.round(n) === 1 ? one : many}`;
}

export function formatHour(h: number): string {
  const suffix = h < 12 ? 'AM' : 'PM';
  return `${h % 12 === 0 ? 12 : h % 12} ${suffix}`;
}

export function formatDate(ms: number, withYear = false): string {
  const d = new Date(ms);
  const base = `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  return withYear ? `${base}, ${d.getFullYear()}` : base;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return plural(Math.max(1, Math.round(minutes)), 'minute');
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** Big-number representation of watch time: value plus unit. */
export function watchTime(minutes: number): { value: number; unit: string } {
  if (minutes >= 120) return { value: Math.round(minutes / 60), unit: 'hours' };
  return { value: Math.max(1, Math.round(minutes)), unit: 'minutes' };
}

export function watchComparison(minutes: number): string {
  const hours = minutes / 60;
  if (hours >= 48)
    return `That’s ${formatDecimal(hours / 24)} full days. Or ${formatInt(hours / 2)} movies back to back.`;
  if (hours >= 4) return `That’s ${formatInt(hours / 2)} feature films back to back.`;
  if (minutes >= 44) return `That’s ${formatInt(minutes / 22)} sitcom episodes’ worth.`;
  return 'Short, sweet, and suspiciously disciplined.';
}

export function distance(meters: number): { value: number; unit: string; decimals: number } {
  if (meters >= 1000) return { value: meters / 1000, unit: 'km', decimals: 1 };
  return { value: Math.round(meters), unit: 'meters', decimals: 0 };
}

export function distanceComparison(meters: number): string {
  if (meters >= 42_195)
    return `That’s ${formatDecimal(meters / 42_195)} marathons. Your thumb deserves a medal.`;
  if (meters >= 828)
    return `That’s ${formatDecimal(meters / 828)}× the height of the world’s tallest skyscraper.`;
  if (meters >= 100) return `That’s ${formatDecimal(meters / 100)} football fields of pure swipe.`;
  return 'A light warm-up for your thumb.';
}

export const percent = (x: number): string => `${Math.round(x * 100)}%`;

export function hostLabel(url: string): string {
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, '')}${u.pathname.length > 24 ? `${u.pathname.slice(0, 24)}…` : u.pathname}`;
  } catch {
    return url;
  }
}
