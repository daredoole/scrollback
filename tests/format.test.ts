import { describe, expect, it } from 'vitest';
import {
  distance,
  distanceComparison,
  formatDate,
  formatDecimal,
  formatDuration,
  formatHour,
  formatInt,
  hostLabel,
  percent,
  plural,
  watchComparison,
  watchTime,
} from '../src/ui/format';
import { at } from './helpers';

describe('format', () => {
  it('formats numbers', () => {
    expect(formatInt(12345.6)).toBe('12,346');
    expect(formatDecimal(1.26)).toBe('1.3');
    expect(plural(1, 'day')).toBe('1 day');
    expect(plural(2, 'day')).toBe('2 days');
    expect(plural(3, 'search', 'searches')).toBe('3 searches');
    expect(percent(0.236)).toBe('24%');
  });

  it('formats hours', () => {
    expect([0, 9, 12, 23].map(formatHour)).toEqual(['12 AM', '9 AM', '12 PM', '11 PM']);
  });

  it('formats dates', () => {
    expect(formatDate(at(2025, 3, 14))).toBe('March 14');
    expect(formatDate(at(2025, 3, 14), true)).toBe('March 14, 2025');
  });

  it('formats durations', () => {
    expect(formatDuration(0.2)).toBe('1 minute');
    expect(formatDuration(45)).toBe('45 minutes');
    expect(formatDuration(120)).toBe('2h');
    expect(formatDuration(135)).toBe('2h 15m');
  });

  it('chooses watch-time units and comparisons', () => {
    expect(watchTime(30)).toEqual({ value: 30, unit: 'minutes' });
    expect(watchTime(0.1)).toEqual({ value: 1, unit: 'minutes' });
    expect(watchTime(600)).toEqual({ value: 10, unit: 'hours' });
    expect(watchComparison(60 * 72)).toMatch(/3 full days\. Or 36 movies/);
    expect(watchComparison(60 * 10)).toMatch(/5 feature films/);
    expect(watchComparison(66)).toMatch(/3 sitcom episodes/);
    expect(watchComparison(5)).toMatch(/disciplined/);
  });

  it('chooses distance units and comparisons', () => {
    expect(distance(1850)).toEqual({ value: 1.85, unit: 'km', decimals: 1 });
    expect(distance(420.4)).toEqual({ value: 420, unit: 'meters', decimals: 0 });
    expect(distanceComparison(84_390)).toMatch(/2 marathons/);
    expect(distanceComparison(1656)).toMatch(/2× the height of the world’s tallest/);
    expect(distanceComparison(250)).toMatch(/2\.5 football fields/);
    expect(distanceComparison(10)).toMatch(/warm-up/);
  });

  it('shortens links', () => {
    expect(hostLabel('https://www.tiktokv.com/share/video/1/')).toBe('tiktokv.com/share/video/1/');
    expect(hostLabel('https://www.tiktokv.com/share/video/7300000000000000001/')).toBe(
      'tiktokv.com/share/video/73000000000…',
    );
    expect(hostLabel('not a url')).toBe('not a url');
  });
});
