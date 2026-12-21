import { listEntries, readEntry, type SliceableBlob } from '../lib/zip';
import type { Activity, Dataset, Platform } from '../types';
import {
  type DmThread,
  instagramKind,
  isInstagramProfile,
  isInstagramThread,
  isInstagramTopics,
  parseInstagramThread,
  parseInstagramTopics,
  threadsToActivities,
  parseInstagramFile,
  parseInstagramProfile,
} from './instagram';
import { looksLikeTikTok, parseTikTokJson, parseTikTokTxt, tiktokTxtKind } from './tiktok';

export interface InputFile extends SliceableBlob {
  readonly name: string;
}

export interface IngestProgress {
  file: string;
  done: number;
  total: number;
}

export class IngestError extends Error {
  override name = 'IngestError';
}

/** Entries larger than this are skipped rather than risking the tab crashing. */
export const MAX_ENTRY_BYTES = 512 * 1024 * 1024;
/** Upper bound on everything decompressed in one session (guards against ZIP bombs). */
export const MAX_TOTAL_BYTES = 2 * 1024 * 1024 * 1024;

const decoder = new TextDecoder('utf-8');

interface Sink {
  activities: Activity[];
  usernames: Partial<Record<Platform, string>>;
  topics: string[];
  threads: DmThread[];
  sawHtml: boolean;
  bytesRead: number;
  limits: IngestLimits;
  options: IngestOptions;
}

export interface IngestOptions {
  /** Read who you traded videos with in DMs. Off unless the person opts in. */
  includeDms?: boolean;
}

export interface IngestLimits {
  maxEntryBytes: number;
  maxTotalBytes: number;
}

function isRelevant(path: string, options: IngestOptions): boolean {
  const lower = path.toLowerCase();
  if (lower.endsWith('/')) return false;
  if (/(^|\/)__macosx\//.test(lower)) return false;
  if (/(^|\/)(messages|inbox)\//.test(lower))
    return Boolean(options.includeDms) && isInstagramThread(path);
  return (
    isInstagramTopics(path) ||
    /(^|\/)user_data(_tiktok)?\.json$/.test(lower) ||
    tiktokTxtKind(path) !== undefined ||
    instagramKind(path) !== undefined ||
    isInstagramProfile(path)
  );
}

function absorb(path: string, text: string, sink: Sink): void {
  const txtKind = tiktokTxtKind(path);
  if (txtKind) {
    sink.activities.push(...parseTikTokTxt(txtKind, text));
    return;
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return; // Not JSON we understand; ignore rather than fail the whole upload.
  }
  if (isInstagramThread(path)) {
    const thread = sink.options.includeDms ? parseInstagramThread(json) : undefined;
    if (thread) sink.threads.push(thread);
    return;
  }
  if (isInstagramTopics(path)) {
    for (const t of parseInstagramTopics(json)) if (!sink.topics.includes(t)) sink.topics.push(t);
    return;
  }
  if (isInstagramProfile(path)) {
    const name = parseInstagramProfile(json);
    if (name) sink.usernames.instagram = name;
    return;
  }
  const igKind = instagramKind(path);
  if (igKind) {
    sink.activities.push(...parseInstagramFile(igKind, json));
    return;
  }
  if (looksLikeTikTok(json)) {
    const { activities, username } = parseTikTokJson(json, sink.options);
    sink.activities.push(...activities);
    if (username) sink.usernames.tiktok = username;
  }
}

async function blobText(blob: SliceableBlob): Promise<string> {
  return decoder.decode(await blob.slice(0, blob.size).arrayBuffer());
}

async function ingestOne(file: InputFile, sink: Sink): Promise<void> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.zip')) {
    const entries = await listEntries(file);
    if (entries.some((e) => /\.html?$/i.test(e.name))) sink.sawHtml = true;
    for (const entry of entries) {
      if (
        !isRelevant(entry.name, sink.options) ||
        entry.uncompressedSize > sink.limits.maxEntryBytes
      )
        continue;
      if (sink.bytesRead + entry.uncompressedSize > sink.limits.maxTotalBytes) continue;
      sink.bytesRead += entry.uncompressedSize;
      absorb(entry.name, decoder.decode(await readEntry(file, entry)), sink);
    }
  } else if (lower.endsWith('.json') || lower.endsWith('.txt')) {
    if (
      file.size > sink.limits.maxEntryBytes ||
      sink.bytesRead + file.size > sink.limits.maxTotalBytes
    )
      throw new Error('this file is too large to read in a browser tab.');
    sink.bytesRead += file.size;
    absorb(file.name, await blobText(file), sink);
  } else if (/\.html?$/.test(lower)) {
    sink.sawHtml = true;
  }
}

export function dedupe(activities: Activity[]): Activity[] {
  const seen = new Set<string>();
  const out: Activity[] = [];
  for (const a of activities) {
    const key = `${a.platform}|${a.kind}|${a.at}|${a.url ?? ''}|${a.text ?? ''}|${a.author ?? ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(a);
    }
  }
  return out.sort((x, y) => x.at - y.at);
}

export async function ingestFiles(
  files: readonly InputFile[],
  onProgress?: (p: IngestProgress) => void,
  limits: IngestLimits = { maxEntryBytes: MAX_ENTRY_BYTES, maxTotalBytes: MAX_TOTAL_BYTES },
  options: IngestOptions = {},
): Promise<Dataset> {
  if (files.length === 0) throw new IngestError('Choose at least one file to get started.');
  const sink: Sink = {
    activities: [],
    usernames: {},
    topics: [],
    threads: [],
    sawHtml: false,
    bytesRead: 0,
    limits,
    options,
  };
  for (const [i, file] of files.entries()) {
    onProgress?.({ file: file.name, done: i, total: files.length });
    try {
      await ingestOne(file, sink);
    } catch (err) {
      throw new IngestError(`Couldn't read “${file.name}”: ${(err as Error).message}`);
    }
  }
  onProgress?.({ file: '', done: files.length, total: files.length });

  const activities = dedupe([...sink.activities, ...threadsToActivities(sink.threads)]);
  if (activities.length === 0) {
    throw new IngestError(
      sink.sawHtml
        ? 'This export is in HTML format. Request your data again and choose JSON as the file format.'
        : 'We couldn’t find any TikTok or Instagram activity in those files. Upload the .zip export exactly as you downloaded it.',
    );
  }
  const data: Dataset = { activities, usernames: sink.usernames };
  if (sink.topics.length > 0) data.topics = sink.topics;
  return data;
}
