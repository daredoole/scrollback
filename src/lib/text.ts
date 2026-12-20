const strictUtf8 = new TextDecoder('utf-8', { fatal: true });

/**
 * Instagram exports encode UTF-8 bytes as individual Latin-1 code points
 * ("Ã°Å¸Ëœâ€š" instead of "😂"). Re-decode those strings when possible.
 */
export function fixMojibake(value: string): string {
  let suspicious = false;
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code > 0xff) return value;
    if (code >= 0x80) suspicious = true;
  }
  if (!suspicious) return value;
  const bytes = Uint8Array.from(value, (c) => c.charCodeAt(0));
  try {
    return strictUtf8.decode(bytes);
  } catch {
    return value;
  }
}

const STOPWORDS = new Set(
  (
    'the and for you your are was were with this that what how why who when where from ' +
    'have has had not but all can her his him she they them their our out get got just ' +
    'like lol omg its it’s i’m im dont don’t can’t cant one too very really much more ' +
    'into about there here then than some any been being also will would could should ' +
    'yes yeah nah okay ok wow see now lmao haha hahaha'
  ).split(' '),
);

const WORD = /[\p{L}\p{N}][\p{L}\p{N}'’]*/gu;

export function words(text: string): string[] {
  const out: string[] = [];
  for (const match of text.toLowerCase().matchAll(WORD)) {
    const w = match[0];
    if (w.length >= 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w)) out.push(w);
  }
  return out;
}

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const PICTO = /\p{Extended_Pictographic}/u;

export function emojis(text: string): string[] {
  const out: string[] = [];
  for (const { segment } of segmenter.segment(text)) {
    if (PICTO.test(segment)) out.push(segment);
  }
  return out;
}

export function topCounts<T>(
  items: Iterable<T>,
  limit: number,
): Array<{ value: T; count: number }> {
  const counts = new Map<T, number>();
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
  return [...counts.entries()]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}
