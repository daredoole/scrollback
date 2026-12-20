import { describe, expect, it } from 'vitest';
import { generateDemo, mulberry32 } from '../src/demo';
import { computeStats } from '../src/stats/compute';

describe('demo data', () => {
  it('is deterministic', () => {
    const a = mulberry32(1);
    const b = mulberry32(1);
    expect([a(), a()]).toEqual([b(), b()]);
    expect(generateDemo(2025, 7).activities.length).toBe(generateDemo(2025, 7).activities.length);
  });

  it('produces a rich, sorted, single-year dataset across both platforms', () => {
    const data = generateDemo(2024);
    const years = new Set(data.activities.map((a) => new Date(a.at).getFullYear()));
    expect([...years].every((y) => y === 2024 || y === 2025)).toBe(true);
    expect(data.activities.every((a, i, arr) => i === 0 || arr[i - 1]!.at <= a.at)).toBe(true);
    const s = computeStats(data, 2024);
    expect(s.platforms).toEqual(['tiktok', 'instagram']);
    for (const kind of ['watch', 'like', 'save', 'share', 'comment', 'search'] as const) {
      expect(s.counts[kind]).toBeGreaterThan(0);
    }
    expect(s.topCreators.length).toBe(5);
    expect(s.mostRewatched?.count).toBeGreaterThan(1);
    expect(s.topEmojis.length).toBeGreaterThan(0);
  });
});
