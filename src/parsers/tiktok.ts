import { safeHttpUrl } from '../lib/url';
import type { Activity, Kind } from '../types';

/**
 * TikTok's "Download your data" export. Key names have changed over the years
 * ("Video Browsing History" → "Watch History", "Activity" → "Your Activity"),
 * so sections are matched by alias anywhere in the tree rather than by path.
 */

const SECTIONS: Array<[RegExp, Kind]> = [
  [/^(video browsing history|watch history|browsing history)$/i, 'watch'],
  [/^(like list|likes|liked videos)$/i, 'like'],
  [/^(favou?rite videos)$/i, 'save'],
  [/^(share history|shares)$/i, 'share'],
  [/^(search history|searches)$/i, 'search'],
  [/^comments?$/i, 'comment'],
  [/^(videos|posts)$/i, 'post'],
  [/^(following list|following)$/i, 'follow'],
  [/^(follower list|followers?|fans list)$/i, 'follower'],
  [/^(favou?rite hashtags)$/i, 'hashtag'],
];

function sectionKind(key: string): Kind | undefined {
  return SECTIONS.find(([re]) => re.test(key.trim()))?.[1];
}

type Json = unknown;
type Obj = Record<string, Json>;

const isObj = (v: Json): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** "2024-03-01 14:22:10" in UTC → epoch ms. */
export function parseTikTokDate(value: unknown): number | undefined {
  if (typeof value !== 'string') return undefined;
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(value.trim());
  if (!m) return undefined;
  const [, y, mo, d, h, mi, s] = m.map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const ms = Date.UTC(y, mo - 1, d, h, mi, s);
  // Date.UTC would silently turn February 30 into a March activity.
  const date = new Date(ms);
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== mo - 1 ||
    date.getUTCDate() !== d ||
    h > 23 ||
    mi > 59 ||
    s > 59
  )
    return undefined;
  return ms;
}

function pick(item: Obj, keys: string[]): string | undefined {
  for (const key of Object.keys(item)) {
    if (keys.includes(key.toLowerCase().replace(/[\s_]/g, ''))) {
      const v = item[key];
      if (typeof v === 'string' && v.trim() && v.trim().toUpperCase() !== 'N/A') return v.trim();
    }
  }
  return undefined;
}

function toActivity(kind: Kind, item: Obj): Activity | undefined {
  const at = parseTikTokDate(item.Date ?? item.date);
  if (at === undefined) return undefined;
  const activity: Activity = { platform: 'tiktok', kind, at };
  const url = safeHttpUrl(pick(item, ['link', 'videolink', 'url']));
  if (url) activity.url = url;
  if (kind === 'share') {
    const method = pick(item, ['method']);
    if (method) activity.shareMethod = method;
  }
  const text = pick(item, ['searchterm', 'comment', 'text']);
  if (text) activity.text = text;
  const author = pick(item, ['username', 'user']);
  if (author) activity.author = author;
  if (kind === 'hashtag') {
    const tag =
      pick(item, ['hashtagname', 'name']) ?? (url ? /\/tag\/([^/?#]+)/.exec(url)?.[1] : undefined);
    if (!tag) return undefined;
    activity.text = safeDecode(tag).replace(/^#+/, '');
  }
  return activity;
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

const VIDEO_LINK = /tiktok(v)?\.com\/|vm\.tiktok/i;

/** "Chat History with alice:" → one "dm" per video link traded with alice. Text is never kept. */
export function parseTikTokChats(node: Json): Activity[] {
  const out: Activity[] = [];
  const visit = (n: Json): void => {
    if (!isObj(n)) return;
    for (const [key, value] of Object.entries(n)) {
      const who = /^chat history with (.+?):?$/i.exec(key.trim())?.[1];
      if (who && Array.isArray(value)) {
        for (const msg of value) {
          if (!isObj(msg) || typeof msg.Content !== 'string' || !VIDEO_LINK.test(msg.Content))
            continue;
          const at = parseTikTokDate(msg.Date);
          if (at !== undefined)
            out.push({ platform: 'tiktok', kind: 'dm', at, author: who.trim() });
        }
      } else visit(value);
    }
  };
  visit(node);
  return out;
}

function hasRecords(node: Json): boolean {
  if (Array.isArray(node)) return node.some(isObj);
  return isObj(node) && Object.values(node).some(hasRecords);
}

function collectItems(node: Json, out: Obj[]): void {
  if (Array.isArray(node)) {
    for (const v of node) {
      if (isObj(v) && ('Date' in v || 'date' in v)) out.push(v);
      else collectItems(v, out);
    }
  } else if (isObj(node)) {
    for (const v of Object.values(node)) collectItems(v, out);
  }
}

export function findUsername(root: Json): string | undefined {
  if (Array.isArray(root)) {
    for (const v of root) {
      const found = findUsername(v);
      if (found) return found;
    }
  } else if (isObj(root)) {
    for (const [key, v] of Object.entries(root)) {
      if (/^user_?name$/i.test(key) && typeof v === 'string' && v.trim()) return v.trim();
    }
    for (const v of Object.values(root)) {
      const found = findUsername(v);
      if (found) return found;
    }
  }
  return undefined;
}

const PROFILE_KEY = /^profile( and settings)?$/i;
const ROOT_KEYS =
  /^(activity|your activity|video|profile( and settings)?|likes and favou?rites|comments?)$/i;

export function looksLikeTikTok(root: Json): boolean {
  return isObj(root) && Object.keys(root).some((k) => ROOT_KEYS.test(k.trim()));
}

/** Your own handle: inside the profile map, never from follower or block lists beside it. */
export function profileUsername(root: Json): string | undefined {
  if (!isObj(root)) return undefined;
  const key = Object.keys(root).find((k) => PROFILE_KEY.test(k.trim()));
  if (!key) return undefined;
  const findMap = (node: Json): Json => {
    if (!isObj(node)) return undefined;
    for (const [k, v] of Object.entries(node)) {
      if (/^profile ?map$/i.test(k)) return v;
      if (/follow|block|friend/i.test(k)) continue;
      const found = findMap(v);
      if (found) return found;
    }
    return undefined;
  };
  const profile = root[key];
  const map = findMap(profile);
  if (map) return findUsername(map);
  if (!isObj(profile)) return undefined;
  const own = Object.fromEntries(
    Object.entries(profile).filter(([k]) => !/follow|block|friend/i.test(k)),
  );
  return findUsername(own);
}

export function parseTikTokJson(
  root: Json,
  opts: { includeDms?: boolean } = {},
  reject?: () => void,
): { activities: Activity[]; username?: string; incomplete?: boolean } {
  let incomplete = false;
  const activities: Activity[] = [];
  const walk = (node: Json): void => {
    if (!isObj(node)) return;
    for (const [key, value] of Object.entries(node)) {
      // LIVE chat has its own schema (including sentinel CommentTime values).
      // Its nested Comments lists are not video comments or missing export files.
      if (/^tiktok live$/i.test(key.trim())) continue;
      if (/^direct messages?$/i.test(key.trim())) {
        // Private conversations: only ever read with explicit consent, and only video links.
        if (opts.includeDms) for (const row of parseTikTokChats(value)) activities.push(row);
        continue;
      }
      const kind = sectionKind(key);
      if (kind) {
        const before = activities.length;
        const items: Obj[] = [];
        collectItems(value, items);
        for (const item of items) {
          const a = toActivity(kind, item);
          if (a) activities.push(a);
          else reject?.();
        }
        // A populated section with no usable dates can indicate a schema change.
        if (activities.length === before && hasRecords(value)) incomplete = true;
      } else {
        walk(value);
      }
    }
  };
  walk(root);
  const username = profileUsername(root);
  return { activities, ...(username && { username }), ...(incomplete ? { incomplete } : {}) };
}

const TXT_FILES: Array<[RegExp, Kind]> = [
  [/(browsing|watch) history/i, 'watch'],
  [/^(like list|likes)/i, 'like'],
  [/favou?rite videos/i, 'save'],
  [/share history/i, 'share'],
  [/search(es| history)/i, 'search'],
  [/^comments?/i, 'comment'],
  [/^(videos|posts)/i, 'post'],
  [/^following/i, 'follow'],
];

export function tiktokTxtKind(fileName: string): Kind | undefined {
  const base = fileName.split('/').pop() as string;
  if (!/\.txt$/i.test(base)) return undefined;
  return TXT_FILES.find(([re]) => re.test(base))?.[1];
}

/** Legacy TXT export: blank-line-separated blocks of "Key: value" lines. */
export function parseTikTokTxt(kind: Kind, text: string, reject?: () => void): Activity[] {
  const out: Activity[] = [];
  for (const block of text.split(/\r?\n\s*\r?\n/)) {
    // Null prototype: keys come from the file, so "__proto__" must stay an ordinary key.
    const item: Obj = Object.create(null) as Obj;
    for (const line of block.split(/\r?\n/)) {
      const idx = line.indexOf(':');
      if (idx > 0) item[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
    }
    const a = toActivity(kind, item);
    if (a) out.push(a);
    else if (block.trim()) reject?.();
  }
  return out;
}
