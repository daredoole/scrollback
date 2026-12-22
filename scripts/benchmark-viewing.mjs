// Input is one unmodified KuaiRand-1K numeric interaction log. Only aggregate
// error metrics leave the process. Playback labels never enter the estimator.
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { createServer } from 'vite';
import assert from 'node:assert/strict';

const path = process.argv[2];
assert(path, 'Supply a KuaiRand-1K interaction CSV path');
const lines = createInterface({ input: createReadStream(path), crlfDelay: Infinity });
const users = new Map();
let header = true;
for await (const line of lines) {
  const fields = line.split(',');
  if (header) {
    assert.equal(fields[0], 'user_id');
    assert.equal(fields[4], 'time_ms');
    assert.equal(fields[12], 'play_time_ms');
    header = false;
    continue;
  }
  const id = Number(fields[0]),
    at = Number(fields[4]),
    play = Number(fields[12]);
  assert(Number.isSafeInteger(id) && Number.isSafeInteger(at) && Number.isFinite(play));
  if (play <= 0) continue;
  if (!users.has(id)) users.set(id, { times: [], actual: 0 });
  const u = users.get(id);
  u.times.push(at);
  u.actual += play;
}
assert(users.size);
function baseline(times) {
  let sum = 0;
  for (let i = 0; i < times.length; i++) {
    const gap = (times[i + 1] ?? Infinity) - times[i];
    sum += gap > 600000 ? 20000 : Math.min(180000, gap);
  }
  return sum;
}
// Zannettou et al., CHI 2024, §§4.4–5 (https://arxiv.org/pdf/2301.04945).
// Apply their published cutoff without refitting. Omit the final view in each
// session, including the last observation in the log.
function academic105(times) {
  let ms = 0;
  for (let i = 1; i < times.length; i++) {
    const gap = times[i] - times[i - 1];
    if (gap <= 105_000) ms += gap;
  }
  return ms;
}
assert.equal(academic105([0, 105_000, 210_001, 211_001]), 106_000);
const server = await createServer({
  configFile: false,
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false },
});
try {
  const { prepareViewing } = await server.ssrLoadModule('/src/stats/viewing.ts');
  const results = [];
  let batchedUsers = 0,
    ties = 0;
  for (const { times, actual } of users.values()) {
    times.sort((a, b) => a - b);
    const views = times.map((at) => ({ at, platform: 'tiktok', kind: 'watch' }));
    const summary = prepareViewing(views)();
    if (summary.profiles[0].batched) batchedUsers++;
    ties += summary.tied;
    results.push({
      n: times.length,
      actual,
      previous: baseline(times),
      academic: academic105(times),
      batched: summary.profiles[0].batched,
      current: Math.round(summary.minutes * 60000),
      inside: summary.low * 60000 <= actual && summary.high * 60000 >= actual,
    });
  }
  const sum = (fn) => results.reduce((s, x) => s + fn(x), 0);
  const percent = (x) => Number((x * 100).toFixed(2));
  function metrics(key, rows = results) {
    const errors = rows.map((x) => Math.abs(x[key] - x.actual) / x.actual).sort((a, b) => a - b);
    const total = rows.reduce((s, x) => s + x.actual, 0);
    return {
      biasPct: percent(rows.reduce((s, x) => s + x[key], 0) / total - 1),
      absoluteErrorWeightedPct: percent(
        rows.reduce((s, x) => s + Math.abs(x[key] - x.actual), 0) / total,
      ),
      medianAbsoluteErrorPct: percent(
        (errors[Math.floor((errors.length - 1) / 2)] + errors[Math.floor(errors.length / 2)]) / 2,
      ),
    };
  }
  function compare(rows) {
    if (!rows.length) return null;
    return {
      users: rows.length,
      current: metrics('current', rows),
      academic105: metrics('academic', rows),
      academicCloser: rows.filter(
        (x) => Math.abs(x.academic - x.actual) < Math.abs(x.current - x.actual),
      ).length,
    };
  }
  process.stdout.write(
    JSON.stringify(
      {
        users: users.size,
        batchedUsers,
        ties,
        plays: sum((x) => x.n),
        recordedHours: Math.round(sum((x) => x.actual) / 3600000),
        fixedV1: metrics('previous'),
        current: metrics('current'),
        academic105: metrics('academic'),
        unbatched: compare(results.filter((x) => !x.batched)),
        batched: compare(results.filter((x) => x.batched)),
        insideSensitivityRange: sum((x) => Number(x.inside)),
      },
      null,
      2,
    ) + '\n',
  );
} finally {
  await server.close();
}
