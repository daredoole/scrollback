import { fixMojibake } from '../lib/text';
import { safeHttpUrl } from '../lib/url';
import type { Activity, Kind } from '../types';

/**
 * Instagram "Export your information" (formerly "Download your information"; JSON format). Each file is classified
 * by name; records are extracted generically so both the classic
 * `string_map_data` shape and the newer `label_values` shape work.
 */

const FILES: Array<[RegExp, Kind]> = [
  [/(videos_watched|reels_watched|reels_viewed)\.json$/, 'watch'],
  [/(liked_posts|liked_reels)\.json$/, 'like'],
  [/(saved_posts|saved_reels)\.json$/, 'save'],
  [/(post_comments(_\d+)?|reels_comments)\.json$/, 'comment'],
  [/tag_searches\.json$/, 'hashtag'],
  [/(word_or_phrase_searches|account_searches|profile_searches)\.json$/, 'search'],
  [/story_likes\.json$/, 'like'],
  [/followers_and_following\/followers(_\d+)?\.json$/, 'follower'],
  [/(content|media)\/(reels|posts_\d+)\.json$/, 'post'],
  [/followers_and_following\/following\.json$/, 'follow'],
];

export function instagramKind(path: string): Kind | undefined {
  const p = path.toLowerCase();
  return FILES.find(([re]) => re.test(p))?.[1];
}

/** Interest topics Instagram inferred about you; they carry no dates. */
export function isInstagramTopics(path: string): boolean {
  return /(your_topics|recommended_topics|reels_topics)\.json$/i.test(path);
}

/** One-to-one and group DM threads (read only when the person opts in). */
export function isInstagramThread(path: string): boolean {
  return /messages\/inbox\/[^/]+\/message_\d+\.json$/i.test(path);
}

export function isInstagramProfile(path: string): boolean {
  return /personal_information\/personal_information\.json$/i.test(path);
}

type Json = unknown;
type Obj = Record<string, Json>;
const isObj = (v: Json): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

const str = (v: Json): string | undefined =>
  typeof v === 'string' && v.trim() ? fixMojibake(v.trim()) : undefined;

const isRecord = (o: Obj): boolean =>
  'string_map_data' in o ||
  'string_list_data' in o ||
  'label_values' in o ||
  typeof o.timestamp === 'number' ||
  typeof o.creation_timestamp === 'number';

function collectRecords(node: Json, out: Obj[]): void {
  if (Array.isArray(node)) {
    for (const v of node) collectRecords(v, out);
  } else if (isObj(node)) {
    if (isRecord(node)) out.push(node);
    else for (const v of Object.values(node)) collectRecords(v, out);
  }
}

/** Depth-first search for `{label: <label>, value}` inside label_values trees. */
function labelValue(node: Json, labels: string[]): { value?: string; href?: string } | undefined {
  if (Array.isArray(node)) {
    for (const v of node) {
      const found = labelValue(v, labels);
      if (found) return found;
    }
  } else if (isObj(node)) {
    if (typeof node.label === 'string' && labels.includes(normalizeLabel(node.label))) {
      const value = str(node.value);
      const href = str(node.href);
      if (value || href) return { value, href };
    }
    for (const v of Object.values(node)) {
      const found = labelValue(v, labels);
      if (found) return found;
    }
  }
  return undefined;
}

function mapEntry(map: Json, keys: string[]): Obj | undefined {
  if (!isObj(map)) return undefined;
  for (const [k, v] of Object.entries(map)) {
    if (keys.includes(normalizeLabel(k)) && isObj(v)) return v;
  }
  return undefined;
}

/** Repair, lowercase and strip accents so "BÃºsqueda" and "Búsqueda" both match "busqueda". */
export const normalizeLabel = (label: string): string =>
  fixMojibake(label) // labels are mis-encoded just like values
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim();

/*
 * Newer exports write labels in the account's language. These cover the most
 * common ones; anything else still parses thanks to the language-independent
 * fallbacks below (numeric timestamps, hrefs, record titles).
 */
const AUTHOR_KEYS = [
  'author',
  'media owner',
  'owner',
  'username',
  'autor',
  'auteur',
  'autore',
  'propietario',
  'proprietario',
  'proprietaire',
  'eigentumer',
  'nombre de usuario',
  'nome utente',
  'nome de usuario',
  "nom d'utilisateur",
  'benutzername',
  'kullanici adi',
].map(normalizeLabel);
const TEXT_KEYS = [
  'comment',
  'search',
  'comentario',
  'commentaire',
  'kommentar',
  'commento',
  'yorum',
  'busqueda',
  'busca',
  'pesquisa',
  'recherche',
  'suche',
  'ricerca',
  'arama',
].map(normalizeLabel);
const USERNAME_KEYS = [
  'username',
  'nombre de usuario',
  'nome utente',
  'nome de usuario',
  "nom d'utilisateur",
  'benutzername',
].map(normalizeLabel);
const URL_KEYS = ['url', 'link', 'enlace', 'lien'];

/** Depth-first search for the first value under `key` that passes `accept`. */
function deepFind<T>(node: Json, key: string, accept: (v: Json) => T | undefined): T | undefined {
  if (Array.isArray(node)) {
    for (const v of node) {
      const found = deepFind(v, key, accept);
      if (found !== undefined) return found;
    }
  } else if (isObj(node)) {
    if (key in node) {
      const found = accept(node[key]);
      if (found !== undefined) return found;
    }
    for (const v of Object.values(node)) {
      const found = deepFind(v, key, accept);
      if (found !== undefined) return found;
    }
  }
  return undefined;
}

const positive = (v: Json): number | undefined => (typeof v === 'number' && v > 0 ? v : undefined);

function firstTimestamp(rec: Obj): number | undefined {
  return (
    positive(rec.timestamp) ??
    positive(rec.creation_timestamp) ??
    deepFind(rec, 'timestamp', positive)
  );
}

export function parseInstagramRecord(kind: Kind, rec: Obj): Activity | undefined {
  const ts = firstTimestamp(rec);
  if (ts === undefined || ts >= 253402300800) return undefined;
  const activity: Activity = { platform: 'instagram', kind, at: ts * 1000 };
  const map = rec.string_map_data;
  const list = Array.isArray(rec.string_list_data) ? rec.string_list_data : [];
  const firstListItem = list.find(isObj);

  const author =
    str(mapEntry(map, AUTHOR_KEYS)?.value) ??
    labelValue(rec.label_values, AUTHOR_KEYS)?.value ??
    (kind === 'post' ? undefined : str(rec.title)) ??
    (kind === 'follow' || kind === 'follower' ? str(firstListItem?.value) : undefined);
  if (author) activity.author = author;

  const text =
    str(mapEntry(map, TEXT_KEYS)?.value) ??
    labelValue(rec.label_values, TEXT_KEYS)?.value ??
    (kind === 'post' ? str(rec.title) : undefined);
  if (text) activity.text = kind === 'hashtag' ? text.replace(/^#+/, '') : text;

  const labelUrl = labelValue(rec.label_values, URL_KEYS);
  const url =
    safeHttpUrl(labelUrl?.href) ??
    safeHttpUrl(labelUrl?.value) ??
    deepFind(rec, 'href', safeHttpUrl);
  if (url) activity.url = url;

  return activity;
}

export function parseInstagramFile(kind: Kind, root: Json, reject?: () => void): Activity[] {
  const records: Obj[] = [];
  collectRecords(root, records);
  const out: Activity[] = [];
  for (const rec of records) {
    const a = parseInstagramRecord(kind, rec);
    if (a) out.push(a);
    else reject?.();
  }
  return out;
}

export function parseInstagramProfile(root: Json): string | undefined {
  const records: Obj[] = [];
  collectRecords(root, records);
  for (const rec of records) {
    const name =
      str(mapEntry(rec.string_map_data, USERNAME_KEYS)?.value) ??
      labelValue(rec.label_values, USERNAME_KEYS)?.value;
    if (name) return name;
  }
  return undefined;
}

const NAME_KEYS = ['name', 'nombre', 'nom', 'nome', 'isim', 'topic'].map(normalizeLabel);

export function parseInstagramTopics(root: Json): string[] {
  const records: Obj[] = [];
  collectRecords(root, records);
  const topics: string[] = [];
  for (const rec of records) {
    const list = Array.isArray(rec.string_list_data) ? rec.string_list_data : [];
    const name =
      str(mapEntry(rec.string_map_data, NAME_KEYS)?.value) ??
      labelValue(rec.label_values, NAME_KEYS)?.value ??
      str(rec.title) ??
      str(list.find(isObj)?.value);
    if (name && !topics.includes(name)) topics.push(name);
  }
  return topics;
}

/** The parts of a DM thread Scrollback needs: who is in it and when videos were traded. */
export interface DmThread {
  participants: string[];
  /** One entry per shared video: who sent it and when (ms). Message text is never kept. */
  shares: Array<{ sender: string; at: number }>;
}

const VIDEO_LINK = /instagram\.com\/(reels?|p)\/|tiktok(v)?\.com\//i;

export function parseInstagramThread(root: Json): DmThread | undefined {
  if (!isObj(root) || !Array.isArray(root.participants) || !Array.isArray(root.messages))
    return undefined;
  const participants = root.participants
    .map((p) => (isObj(p) ? str(p.name) : undefined))
    .filter((n): n is string => Boolean(n));
  const shares: DmThread['shares'] = [];
  for (const m of root.messages) {
    if (!isObj(m) || typeof m.timestamp_ms !== 'number') continue;
    const sender = str(m.sender_name);
    const link = isObj(m.share) ? str(m.share.link) : undefined;
    const content = typeof m.content === 'string' ? m.content : '';
    if (sender && (VIDEO_LINK.test(link ?? '') || VIDEO_LINK.test(content)))
      shares.push({ sender, at: m.timestamp_ms });
  }
  return { participants, shares };
}

/**
 * Turns threads into "dm" activities with the other person as author. Your own
 * display name is the one present in every one-to-one thread; group chats are skipped.
 */
export function threadsToActivities(threads: DmThread[]): Activity[] {
  const pairs = threads.filter((t) => t.participants.length === 2);
  if (pairs.length === 0) return [];
  const seen = new Map<string, number>();
  for (const t of pairs)
    for (const p of new Set(t.participants)) seen.set(p, (seen.get(p) ?? 0) + 1);
  const ranked = [...seen].sort((a, b) => b[1] - a[1]);
  // Can't tell who "you" are when two names are equally common (e.g. a single thread).
  if (ranked.length < 2 || ranked[0]![1] === ranked[1]![1]) return [];
  const self = ranked[0]![0];
  const out: Activity[] = [];
  for (const t of pairs) {
    const other = t.participants.find((p) => p !== self);
    if (!other) continue;
    for (const s of t.shares)
      out.push({ platform: 'instagram', kind: 'dm', at: s.at, author: other });
  }
  return out;
}
