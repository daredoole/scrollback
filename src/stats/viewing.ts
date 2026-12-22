import { learnGaps } from './gap-model';
import type { Activity, Platform } from '../types';

export const SESSION_GAP_MS = 600_000;
export const MAX_VIDEO_MS = 180_000;
export const TAIL_MS = 20_000;
const MAX_BATCH_MS = 300_000;
export const MIN_GAPS = 20;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

// Fit once per app using the full import. Sparse histories use explicit defaults.
// Short gaps are proxies for pace, never ground truth for playback duration.
function fit(times: number[], platform: Platform) {
  const gaps: number[] = [];
  let ties = 0;
  for (let i = 1; i < times.length; i++) {
    const gap = times[i]! - times[i - 1]!;
    if (gap === 0) ties++;
    if (gap > 0 && gap <= MAX_VIDEO_MS) gaps.push(gap);
  }
  gaps.sort((a, b) => a - b);
  const adaptive = gaps.length >= MIN_GAPS;
  const percentile = (q: number) => gaps[Math.floor((gaps.length - 1) * q)]!;
  const tail = adaptive ? clamp(percentile(0.5), 2000, 60000) : TAIL_MS;
  const cap = adaptive ? clamp(3 * percentile(0.75), 30000, MAX_VIDEO_MS) : MAX_VIDEO_MS;
  // Only infer batches with repeated evidence. A few collisions in ordinary
  // second-resolution histories should never change the model.
  const batched = adaptive && ties * 2 >= times.length;
  const learned = adaptive && !batched ? learnGaps(times) : undefined;
  if (learned && learned.cap >= tail)
    return { platform, adaptive, samples: gaps.length, tail, ...learned, batched, learned: true };
  const split = batched ? SESSION_GAP_MS : clamp(4 * cap, 180000, SESSION_GAP_MS);
  return { platform, adaptive, samples: gaps.length, tail, cap, split, batched, learned: false };
}

type Profile = ReturnType<typeof fit>;

// Taper long gaps back toward a single typical view. Crossing the session
// boundary changes the grouping without a cliff in estimated viewing time.
function duration(gap: number, p: Profile, factor: number, batch: boolean) {
  const tail = p.tail * factor;
  const cap = batch
    ? Math.min(MAX_BATCH_MS, MAX_BATCH_MS * factor)
    : Math.min(MAX_VIDEO_MS, p.cap * factor);
  if (gap <= cap) return gap;
  if (gap >= p.split) return tail;
  return Math.round(tail + ((cap - tail) * (p.split - gap)) / (p.split - cap));
}

export interface ViewingSession {
  platform: Platform;
  start: number;
  end: number;
  videos: number;
  minutes: number;
  rapid: number;
}

function union() {
  let end = -Infinity,
    ms = 0;
  return {
    add(start: number, stop: number) {
      const left = Math.max(start, end);
      end = Math.max(end, stop);
      ms += Math.max(0, stop - left);
      return left;
    },
    get minutes() {
      return ms / 60000;
    },
  };
}

// Accept only stable video IDs. Ignore profile links, tracking parameters,
// ambiguous start times, unrelated actions and stale revisits.
function videoId(a: Activity) {
  if (!a.url) return;
  return a.platform === 'tiktok'
    ? /^https?:\/\/(?:[\w-]+\.)*(?:tiktok|tiktokv)\.com\/(?:[^?#]*\/)?video\/(\d+)(?:[/?#]|$)/i.exec(
        a.url,
      )?.[1]
    : /^https?:\/\/(?:[\w-]+\.)*instagram\.com\/(?:reel|p)\/([\w-]+)(?:[/?#]|$)/i.exec(a.url)?.[1];
}

function interactionDelays(activities: readonly Activity[], profiles: Record<Platform, Profile>) {
  const last = new Map<Platform, Activity>();
  const tied = new Set<Platform>();
  const delays = new Map<Activity, number>();
  for (const a of activities) {
    const p = a.platform;
    if (profiles[p].batched) continue;
    const view = last.get(p);
    if (a.kind === 'watch') {
      if (view?.at === a.at) tied.add(p);
      else tied.delete(p);
      last.set(p, a);
    } else if (
      view &&
      !tied.has(p) &&
      (a.kind === 'like' || a.kind === 'save' || a.kind === 'share')
    ) {
      const delay = a.at - view.at;
      if (delay <= 0 || delay > MAX_VIDEO_MS) continue;
      const id = videoId(a);
      if (id && id === videoId(view)) delays.set(view, delay);
    }
  }
  return delays;
}

export function prepareViewing(activities: readonly Activity[]) {
  // Process watches before same-second interactions, independent of file order.
  const ordered = activities
    .slice()
    .sort((a, b) => a.at - b.at || Number(b.kind === 'watch') - Number(a.kind === 'watch'));
  const views = ordered.filter((a) => a.kind === 'watch');
  const times = { tiktok: [] as number[], instagram: [] as number[] };
  for (const a of views) times[a.platform].push(a.at);
  const profiles = {
    tiktok: fit(times.tiktok, 'tiktok'),
    instagram: fit(times.instagram, 'instagram'),
  };
  const delays = interactionDelays(ordered, profiles);
  return (from = -Infinity, until = Infinity, filter?: Platform) => {
    const cursor = { tiktok: 0, instagram: 0 };
    const current: Partial<Record<Platform, ViewingSession>> = {};
    const intervals: Array<[number, number]> = [];
    const sessions: ViewingSession[] = [];
    const low = union(),
      mid = union(),
      high = union();
    const used = new Set<Profile>();
    let matched = 0,
      extended = 0;
    let switches = 0,
      tied = 0,
      isolated = 0;
    let prev: Activity | undefined;
    for (const a of views) {
      const key = a.platform;
      if (filter && key !== filter) continue;
      const start = a.at;
      if (start >= until) break;
      const gap = (times[key][++cursor[key]] ?? Infinity) - start;
      if (start + MAX_BATCH_MS <= from) continue;
      const p = profiles[key];
      // Earlier entries sharing this timestamp contribute zero. Only the last
      // entry can receive a group interval, never one interval per video.
      const batch = p.batched && times[key][cursor[key] - 2] === start;
      const left = Math.max(start, from);
      const evidence = delays.get(a) ?? 0;
      const stop = (factor: number) =>
        Math.min(until, start + Math.max(evidence, duration(gap, p, factor, batch)));
      if (evidence && start >= from && start + evidence < until) {
        matched++;
        if (evidence > duration(gap, p, 1, batch)) extended++;
      }
      const right = stop(1);
      low.add(left, stop(0.5));
      high.add(left, stop(1.5));
      const uncovered = mid.add(left, right);
      if (right > uncovered) intervals.push([uncovered, right]);
      if (start < from && right <= from) continue;
      used.add(p);
      let session = current[key];
      if (!session || start - session.end > p.split) {
        session = { platform: key, start: left, end: left, videos: 0, minutes: 0, rapid: 0 };
        current[key] = session;
        sessions.push(session);
      }
      session.minutes = (Math.round(session.minutes * 60000) + (right - left)) / 60000;
      session.end = Math.max(left, start);
      if (start < from) continue;
      session.videos++;
      if (gap > 0 && gap <= 3000 && start + gap < until) session.rapid++;
      if (gap === 0) tied++;
      if (gap >= p.split) isolated++;
      if (prev && prev.platform !== key && start > prev.at && start - prev.at <= SESSION_GAP_MS)
        switches++;
      prev = a;
    }
    return {
      sessions,
      intervals,
      minutes: mid.minutes,
      low: low.minutes,
      high: high.minutes,
      profiles: [...used],
      matched,
      extended,
      switches,
      tied,
      isolated,
    };
  };
}

export function watchSummary(watches: readonly Activity[]) {
  return prepareViewing(watches)();
}
export function buildSessions(times: readonly number[]) {
  return watchSummary(times.map((at) => ({ at, kind: 'watch', platform: 'tiktok' }))).sessions;
}
