import { describe, expect, it } from 'vitest';
import { safeHttpUrl } from '../src/lib/url';

describe('safeHttpUrl', () => {
  it('keeps web links', () => {
    expect(safeHttpUrl(' https://www.tiktokv.com/share/video/1/ ')).toBe(
      'https://www.tiktokv.com/share/video/1/',
    );
    expect(safeHttpUrl('http://instagram.com/reel/x')).toBe('http://instagram.com/reel/x');
  });

  it('drops scripts, data, relative and junk values', () => {
    for (const bad of [
      'javascript:alert(1)',
      ' JavaScript:alert(1)',
      'data:text/html,<b>',
      'vbscript:x',
      '/relative',
      'N/A',
      '',
      42,
      null,
    ]) {
      expect(safeHttpUrl(bad)).toBeUndefined();
    }
  });
});
