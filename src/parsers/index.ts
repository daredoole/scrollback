import { t } from '../i18n';
import { listEntries, readEntry, type SliceableBlob } from '../lib/zip';
import type { Activity, Dataset, Platform, ImportProblems } from '../types';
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
  rejected: number;
  problems: ImportProblems;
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
  const reject = () => sink.rejected++;
  const txtKind = tiktokTxtKind(path);
  if (txtKind) {
    for (const row of parseTikTokTxt(txtKind, text, reject)) sink.activities.push(row);
    return;
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    sink.problems.json++;
    return;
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
    const rows = parseInstagramFile(igKind, json, reject);
    if (!rows.length && /\[\s*\{/.test(text)) sink.problems.format++;
    for (const row of rows) sink.activities.push(row);
    return;
  }
  if (looksLikeTikTok(json)) {
    const { activities, username, incomplete } = parseTikTokJson(json, sink.options, reject);
    for (const row of activities) sink.activities.push(row);
    if (username) sink.usernames.tiktok = username;
    if (incomplete) sink.problems.format++;
  } else if (/\[\s*\{/.test(text)) sink.problems.format++;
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
      if (!isRelevant(entry.name, sink.options)) continue;
      if (
        entry.uncompressedSize > sink.limits.maxEntryBytes ||
        sink.bytesRead + entry.uncompressedSize > sink.limits.maxTotalBytes
      ) {
        sink.problems.size++;
        continue;
      }
      sink.bytesRead += entry.uncompressedSize;
      let bytes;
      try {
        bytes = await readEntry(file, entry);
      } catch {
        sink.problems.readError++;
        continue;
      }
      absorb(entry.name, decoder.decode(bytes), sink);
    }
  } else if (lower.endsWith('.json') || lower.endsWith('.txt')) {
    if (
      file.size > sink.limits.maxEntryBytes ||
      sink.bytesRead + file.size > sink.limits.maxTotalBytes
    )
      throw new IngestError(t('error.tooLarge'));
    sink.bytesRead += file.size;
    absorb(file.name, await blobText(file), sink);
  } else if (/\.html?$/.test(lower)) {
    sink.sawHtml = true;
  }
}

export function dedupe(activities: Activity[]): Activity[] {
  // Stable sort keeps input order for ties. Only collisions need identity keys.
  const out = activities.slice().sort((x, y) => x.at - y.at);
  const seen = new Set<string>();
  let count = 0;
  for (let i = 0; i < out.length; i++) {
    const a = out[i]!;
    if (a.at !== out[i - 1]?.at) seen.clear();
    if (a.at === out[i - 1]?.at || a.at === out[i + 1]?.at) {
      const key = JSON.stringify([a.platform, a.kind, a.url, a.text, a.author, a.shareMethod]);
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out[count++] = a;
  }
  out.length = count;
  return out;
}

export async function ingestFiles(
  files: readonly InputFile[],
  onProgress?: (p: IngestProgress) => void,
  limits: IngestLimits = { maxEntryBytes: MAX_ENTRY_BYTES, maxTotalBytes: MAX_TOTAL_BYTES },
  options: IngestOptions = {},
): Promise<Dataset> {
  if (files.length === 0) throw new IngestError(t('error.noFiles'));
  const sink: Sink = {
    activities: [],
    usernames: {},
    topics: [],
    threads: [],
    sawHtml: false,
    rejected: 0,
    problems: { size: 0, json: 0, format: 0, readError: 0 },
    bytesRead: 0,
    limits,
    options,
  };
  let failure: IngestError | undefined;
  for (const [i, file] of files.entries()) {
    onProgress?.({ file: file.name, done: i, total: files.length });
    try {
      await ingestOne(file, sink);
    } catch (err) {
      if (err instanceof IngestError) sink.problems.size++;
      else sink.problems.readError++;
      failure = new IngestError(
        t('error.unreadable', { file: file.name, reason: (err as Error).message }),
      );
    }
  }
  onProgress?.({ file: '', done: files.length, total: files.length });

  for (const row of threadsToActivities(sink.threads)) sink.activities.push(row);
  const activities = dedupe(sink.activities);
  if (activities.length === 0) {
    if (failure) throw failure;
    throw new IngestError(sink.sawHtml ? t('error.html') : t('error.nothing'));
  }
  const data: Dataset = {
    activities,
    usernames: sink.usernames,
    report: {
      rejected: sink.rejected,
      problems: sink.problems,
      includeDms: !!options.includeDms,
      files: files.length,
      bytes: sink.bytesRead,
      duplicates: sink.activities.length - activities.length,
    },
  };
  const skipped = Object.values(sink.problems).reduce((n, v) => n + v, 0);
  if (skipped) data.skippedFiles = skipped;
  if (sink.topics.length > 0) data.topics = sink.topics;
  return data;
}
