import { fixMojibake } from '../lib/text';
import type { Activity, Kind } from '../types';

/**
 * Instagram "Download your information" (JSON format). Each file is classified
 * by name; records are extracted generically so both the classic
 * `string_map_data` shape and the newer `label_values` shape work.
 */

const FILES: Array<[RegExp, Kind]> = [
  [/(videos_watched|reels_watched|reels_viewed)\.json$/, 'watch'],
  [/(liked_posts|liked_reels)\.json$/, 'like'],
  [/(saved_posts|saved_reels)\.json$/, 'save'],
  [/(post_comments(_\d+)?|reels_comments)\.json$/, 'comment'],
  [/(word_or_phrase_searches|account_searches|profile_searches|tag_searches)\.json$/, 'search'],
  [/content\/reels\.json$/, 'post'],
  [/followers_and_following\/following\.json$/, 'follow'],
];

export function instagramKind(path: string): Kind | undefined {
  const p = path.toLowerCase();
  return FILES.find(([re]) => re.test(p))?.[1];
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
    if (typeof node.label === 'string' && labels.includes(node.label.toLowerCase())) {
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
    if (keys.includes(k.toLowerCase()) && isObj(v)) return v;
  }
  return undefined;
}

const AUTHOR_KEYS = ['author', 'media owner', 'owner', 'username'];
const TEXT_KEYS = ['comment', 'search'];

function firstTimestamp(rec: Obj): number | undefined {
  for (const key of ['timestamp', 'creation_timestamp']) {
    if (typeof rec[key] === 'number' && rec[key] > 0) return rec[key];
  }
  const candidates: Json[] = [];
  if (isObj(rec.string_map_data)) candidates.push(...Object.values(rec.string_map_data));
  if (Array.isArray(rec.string_list_data)) candidates.push(...rec.string_list_data);
  for (const c of candidates) {
    if (isObj(c) && typeof c.timestamp === 'number' && c.timestamp > 0) return c.timestamp;
  }
  return undefined;
}

export function parseInstagramRecord(kind: Kind, rec: Obj): Activity | undefined {
  const ts = firstTimestamp(rec);
  if (ts === undefined) return undefined;
  const activity: Activity = { platform: 'instagram', kind, at: ts * 1000 };
  const map = rec.string_map_data;
  const list = Array.isArray(rec.string_list_data) ? rec.string_list_data : [];
  const firstListItem = list.find(isObj);

  const author =
    str(mapEntry(map, AUTHOR_KEYS)?.value) ??
    labelValue(rec.label_values, AUTHOR_KEYS)?.value ??
    (kind === 'post' ? undefined : str(rec.title)) ??
    (kind === 'follow' ? str(firstListItem?.value) : undefined);
  if (author) activity.author = author;

  const text =
    str(mapEntry(map, TEXT_KEYS)?.value) ??
    labelValue(rec.label_values, TEXT_KEYS)?.value ??
    (kind === 'post' ? str(rec.title) : undefined);
  if (text) activity.text = text;

  const labelUrl = labelValue(rec.label_values, ['url']);
  const url = str(firstListItem?.href) ?? labelUrl?.href ?? labelUrl?.value;
  if (url) activity.url = url;

  return activity;
}

export function parseInstagramFile(kind: Kind, root: Json): Activity[] {
  const records: Obj[] = [];
  collectRecords(root, records);
  const out: Activity[] = [];
  for (const rec of records) {
    const a = parseInstagramRecord(kind, rec);
    if (a) out.push(a);
  }
  return out;
}

export function parseInstagramProfile(root: Json): string | undefined {
  const records: Obj[] = [];
  collectRecords(root, records);
  for (const rec of records) {
    const name =
      str(mapEntry(rec.string_map_data, ['username'])?.value) ??
      labelValue(rec.label_values, ['username'])?.value;
    if (name) return name;
  }
  return undefined;
}
