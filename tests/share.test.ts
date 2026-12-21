import { mockCtx } from './canvas';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  availableLists,
  copyBlob,
  defaultShareOptions,
  statCatalog,
  fitText,
  CARD_HEIGHT,
  CARD_WIDTH,
  downloadBlob,
  drawSummary,
  renderSummaryPng,
  shareBlob,
  summaryItems,
  summaryTop,
  wrapText,
} from '../src/ui/share';
import { bareStats, demoStats } from './stats-fixture';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('wrapText', () => {
  it('wraps on word boundaries', () => {
    const { ctx } = mockCtx();
    expect(wrapText(ctx, 'The 3 AM Philosopher', 400)).toEqual(['The 3 AM', 'Philosopher']);
    expect(wrapText(ctx, '  ', 400)).toEqual([]);
    expect(wrapText(ctx, 'Supercalifragilistic', 10)).toEqual(['Supercalifragilistic']);
  });
});

describe('summary content', () => {
  it('prefers watch metrics and likes', () => {
    const items = summaryItems(demoStats());
    expect(items.map((i) => i.label)).toEqual([
      'Recorded views',
      'Hours scrolled',
      'Golden hour',
      'Longest streak',
    ]);
  });

  it('falls back for small or watch-less data', () => {
    expect(
      summaryItems(bareStats({ counts: { ...bareStats().counts, watch: 2 }, watchMinutes: 30 }))[1],
    ).toEqual({
      id: 'time',
      label: 'Minutes scrolled',
      value: '≈ 30',
    });
    const items = summaryItems(bareStats({ total: 9, counts: { ...bareStats().counts, like: 4 } }));
    expect(items).toEqual([
      { id: 'interactions', label: 'Interactions', value: '9' },
      { id: 'hour', label: 'Golden hour', value: '12 AM' },
      { id: 'streak', label: 'Longest streak', value: '1d' },
      { id: 'likes', label: 'Likes given', value: '4' },
    ]);
  });

  it('picks the best top list', () => {
    expect(summaryTop(demoStats())!.heading).toBe('Top creators');
    expect(summaryTop(bareStats({ topSearches: [{ label: 'cats', count: 2 }] }))).toEqual({
      heading: 'Top searches',
      items: ['cats'],
    });
    expect(summaryTop(bareStats())).toBeNull();
  });
});

describe('drawSummary', () => {
  it('draws persona, stats and top list', () => {
    const { ctx, texts } = mockCtx();
    const stats = demoStats();
    drawSummary(ctx, stats, {
      ...defaultShareOptions(stats),
      showUsername: true,
      list: 'creators',
    });
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, CARD_WIDTH, CARD_HEIGHT);
    expect(texts).toContain('@demo.scroller');
    expect(texts).toContain('TOP CREATORS');
    expect(texts.some((t) => t.startsWith('1  @'))).toBe(true);
    expect(ctx.roundRect).toHaveBeenCalledTimes(4);
    expect(ctx.globalAlpha).toBe(1);
  });

  it('handles anonymous, sparse stats', () => {
    const { ctx, texts } = mockCtx();
    drawSummary(ctx, bareStats({ scope: 'all' }));
    expect(texts).toContain('My year in scroll');
    expect(texts).toContain('SCROLLBACK · ALL TIME');
    expect(texts.some((t) => t.startsWith('TOP'))).toBe(false);
  });
});

describe('renderSummaryPng', () => {
  it('renders to a PNG blob', async () => {
    const { ctx } = mockCtx();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (cb) {
      cb(new Blob(['png'], { type: 'image/png' }));
    });
    const blob = await renderSummaryPng(bareStats());
    expect(blob.type).toBe('image/png');
  });

  it('waits for the display font before drawing, and tolerates font failures', async () => {
    const { ctx } = mockCtx();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) =>
      cb(new Blob(['png'])),
    );
    const load = vi.fn().mockResolvedValue([]);
    Object.defineProperty(document, 'fonts', { configurable: true, value: { load } });
    await renderSummaryPng(bareStats());
    expect(load).toHaveBeenCalledWith('900 96px Archivo');
    load.mockRejectedValueOnce(new Error('offline'));
    await expect(renderSummaryPng(bareStats())).resolves.toBeInstanceOf(Blob);
    delete (document as { fonts?: unknown }).fonts;
  });

  it('shortens text that would run off the card', () => {
    const ctx = { measureText: (t: string) => ({ width: [...t].length * 10 }) } as never;
    expect(fitText(ctx, 'short', 100)).toBe('short');
    expect(fitText(ctx, 'a-very-long-handle', 60)).toBe('a-ver…');
    expect(fitText(ctx, 'xyz', 5)).toBe('x…');
  });

  it('fails clearly without canvas support or output', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await expect(renderSummaryPng(bareStats())).rejects.toThrow(/Canvas is not available/);

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx().ctx as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(null));
    await expect(renderSummaryPng(bareStats())).rejects.toThrow(/Could not create image/);
  });
});

describe('downloadBlob', () => {
  it('clicks a temporary link and revokes the URL', () => {
    vi.useFakeTimers();
    const create = vi.fn(() => 'blob:x');
    const revoke = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    downloadBlob(new Blob(['x']), 'card.png');
    expect(click).toHaveBeenCalledOnce();
    expect(document.querySelector('a[download]')).toBeNull();
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith('blob:x');
  });
});

describe('shareBlob', () => {
  const blob = new Blob(['x'], { type: 'image/png' });

  it('returns false when file sharing is unsupported', async () => {
    vi.stubGlobal('navigator', {});
    expect(await shareBlob(blob, 'a.png')).toBe(false);
    vi.stubGlobal('navigator', { canShare: () => false });
    expect(await shareBlob(blob, 'a.png')).toBe(false);
  });

  it('shares and treats cancel as handled', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { canShare: () => true, share });
    expect(await shareBlob(blob, 'a.png')).toBe(true);
    expect(share.mock.calls[0]![0].files[0].name).toBe('a.png');

    share.mockRejectedValueOnce(Object.assign(new Error('cancel'), { name: 'AbortError' }));
    expect(await shareBlob(blob, 'a.png')).toBe(true);

    share.mockRejectedValueOnce(new Error('boom'));
    await expect(shareBlob(blob, 'a.png')).rejects.toThrow('boom');
  });
});

describe('share studio options', () => {
  const rich = () =>
    bareStats({
      counts: { ...bareStats().counts, watch: 10, like: 2, search: 3, comment: 1 },
      watchMinutes: 600,
      scrollMeters: 2500,
      mostRewatched: { url: 'x', count: 7 },
      followBack: {
        platform: 'instagram',
        following: 5,
        followers: 2,
        mutual: 2,
        notBack: 3,
        examples: [],
      },
      topHashtags: [{ label: 'booktok', count: 2 }],
      topSearches: [{ label: 'cats', count: 1 }],
      username: 'me',
    });

  it('offers every stat the data supports', () => {
    expect(statCatalog(rich()).map((i) => [i.id, i.value])).toEqual([
      ['watched', '10'],
      ['time', '≈ 10'],
      ['hour', '12 AM'],
      ['streak', '1d'],
      ['likes', '2'],
      ['distance', '2.5 km'],
      ['searches', '3'],
      ['comments', '1'],
      ['rewatch', '7×'],
      ['notback', '3'],
    ]);
    const lean = statCatalog(
      bareStats({
        scrollMeters: 900,
        followBack: {
          platform: 'tiktok',
          following: 1,
          followers: 1,
          mutual: 1,
          notBack: 0,
          examples: [],
        },
      }),
    );
    expect(lean.map((i) => i.id)).toEqual(['interactions', 'hour', 'streak']);
  });

  it('keeps chosen stats in catalog order, at most four', () => {
    const s = rich();
    expect(summaryItems(s, ['notback', 'hour']).map((i) => i.id)).toEqual(['hour', 'notback']);
    expect(
      summaryItems(
        s,
        statCatalog(s).map((i) => i.id),
      ),
    ).toHaveLength(4);
  });

  it('defaults to the first four stats without personal details', () => {
    expect(defaultShareOptions(demoStats())).toEqual({
      theme: 'aurora',
      stats: ['watched', 'time', 'hour', 'streak'],
      showUsername: false,
      list: 'none',
    });
    expect(defaultShareOptions(bareStats()).list).toBe('none');
    expect(availableLists(rich())).toEqual(['searches', 'hashtags']);
  });

  it('draws the chosen list, theme and privacy', () => {
    const s = rich();
    expect(summaryTop(s, 'hashtags')).toEqual({ heading: 'Top hashtags', items: ['#booktok'] });
    expect(summaryTop(s, 'creators')).toBeNull();
    expect(summaryTop(s, 'none')).toBeNull();
    const { ctx, texts } = mockCtx();
    drawSummary(ctx, s, {
      theme: 'mono',
      stats: ['distance'],
      showUsername: false,
      list: 'hashtags',
    });
    expect(texts).toContain('My year in scroll');
    expect(texts).not.toContain('@me');
    expect(texts).toContain('TOP HASHTAGS');
    expect(texts).toContain('2.5 km');
    const stops = (
      ctx.createLinearGradient.mock.results[0]!.value as { addColorStop: ReturnType<typeof vi.fn> }
    ).addColorStop;
    expect(stops).toHaveBeenCalledWith(0, '#f6f2ea');
  });
});

describe('copyBlob', () => {
  it('returns false where images can’t go on the clipboard', async () => {
    vi.stubGlobal('ClipboardItem', undefined);
    expect(await copyBlob(new Blob())).toBe(false);
    vi.stubGlobal('ClipboardItem', class {});
    vi.stubGlobal('navigator', {});
    expect(await copyBlob(new Blob())).toBe(false);
  });

  it('writes the PNG to the clipboard', async () => {
    class Item {
      constructor(public data: Record<string, Blob>) {}
    }
    const write = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('ClipboardItem', Item);
    vi.stubGlobal('navigator', { clipboard: { write } });
    const blob = new Blob(['p'], { type: 'image/png' });
    expect(await copyBlob(blob)).toBe(true);
    expect((write.mock.calls[0]![0] as Item[])[0]!.data).toEqual({ 'image/png': blob });
  });
});
it('lays out portrait, square and landscape cards with identity controls', async () => {
  const s = demoStats();
  const { ctx, texts } = mockCtx();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    ...ctx,
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
  } as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(new Blob()));
  await renderSummaryPng(s, { ...defaultShareOptions(s), shape: '16:9' });
  for (const shape of ['1:1', '16:9', '9:16'] as const) {
    const solid = shape !== '16:9';
    await renderSummaryPng(s, {
      ...defaultShareOptions(s),
      shape,
      solid,
      serif: solid,
      list: solid ? 'none' : 'creators',
      showUsername: !solid,
    });
    expect(texts.join(' ').includes('@demo.scroller')).toBe(!solid);
    texts.length = 0;
  }
});
