/**
 * Export files are untrusted input. Only plain web links survive, so a crafted
 * export can never smuggle a `javascript:` or `data:` URL into a clickable link.
 */
export function safeHttpUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}
