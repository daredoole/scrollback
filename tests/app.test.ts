import { confirmExport } from '../src/ui/preview';
vi.mock('../src/ui/preview', () => ({ confirmExport: vi.fn(async () => true) }));
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { filesFromDrop, findElements, LANG_KEY, mountApp, withPath, type App } from '../src/app';
import { loadIndexHtml } from './dom-fixture';
import { file, makeZip } from './helpers';
import { tiktokNew } from './fixtures/tiktok';
import { mockCtx } from './canvas';

const video = vi.hoisted(() => ({ mime: null as string | null, blob: new Blob() }));
vi.mock('../src/ui/video', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/ui/video')>()),
  videoMimeType: () => video.mime,
  recordVideo: vi.fn(async (_s, _st, _o, progress: (f: number) => void) => {
    progress(1);
    return video.blob;
  }),
}));

let app: App;
const els = () => findElements();
const status = () => document.getElementById('status')!;

beforeEach(() => {
  loadIndexHtml();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal('scrollTo', vi.fn());
  app = mountApp(els(), { now: () => new Date(2026, 11, 20) });
});

afterEach(() => {
  app.reset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const tiktokFile = () =>
  file('tiktok.zip', makeZip({ 'user_data_tiktok.json': JSON.stringify(tiktokNew) }));

describe('findElements', () => {
  it('fails loudly when the markup is incomplete', () => {
    document.body.innerHTML = '<main id="landing"></main>';
    expect(() => findElements()).toThrow('Missing element: #ready');
  });
});

describe('app', () => {
  it('loads the demo, shows the ready screen and plays the story', () => {
    document.querySelector<HTMLElement>('[data-action="demo"]')!.click();
    expect(app.dataset).not.toBeNull();
    expect(els().landing.hidden).toBe(true);
    expect(els().ready.hidden).toBe(false);
    expect(document.querySelector('.ready-meta')!.textContent).toMatch(/TikTok \+ Instagram/);
    const chips = [...document.querySelectorAll<HTMLInputElement>('input[name="scope"]')].map(
      (i) => [i.value, i.checked],
    );
    expect(chips[0]).toEqual(['2026', true]);
    expect(chips.at(-1)).toEqual(['all', false]);
    expect(document.activeElement?.getAttribute('data-action')).toBe('play');

    document.querySelector<HTMLElement>('[data-action="play"]')!.click();
    expect(els().story.hidden).toBe(false);
    expect(document.body.classList.contains('is-locked')).toBe(true);
    expect(app.story!.index).toBe(0);
    expect(document.querySelector('.slide')!.textContent).toMatch(/Scrollback · 2026/);

    // Behind the open dialog, the page can't be reached by Tab.
    expect(document.querySelector<HTMLElement>('.site-header')!.inert).toBe(true);
    expect(document.querySelector<HTMLElement>('.site-footer')!.inert).toBe(true);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(app.story).toBeNull();
    expect(els().ready.hidden).toBe(false);
    expect(document.body.classList.contains('is-locked')).toBe(false);
    expect(document.querySelector<HTMLElement>('.site-header')!.inert).toBe(false);
    expect(document.activeElement?.getAttribute('data-action')).toBe('play');
  });

  it('ignores a slow upload that finished after a newer one', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow = tiktokFile();
    const original = slow.slice.bind(slow);
    slow.slice = ((start?: number, end?: number) => {
      const part = original(start, end);
      const read = part.arrayBuffer.bind(part);
      part.arrayBuffer = async () => {
        await gate;
        return read();
      };
      return part;
    }) as typeof slow.slice;
    const pending = app.handleFiles([slow]);
    expect(els().input.disabled).toBe(true);
    app.loadDemo();
    expect(els().input.disabled).toBe(false);
    const demo = app.dataset;
    release();
    await pending;
    expect(app.dataset).toBe(demo);
    expect(els().ready.hidden).toBe(false);

    // A stale failure is ignored too.
    let fail!: () => void;
    const gate2 = new Promise<void>((r) => (fail = r));
    const bad = file('x.zip', 'not a zip');
    const orig2 = bad.slice.bind(bad);
    bad.slice = ((start?: number, end?: number) => {
      const part = orig2(start, end);
      const read = part.arrayBuffer.bind(part);
      part.arrayBuffer = async () => {
        await gate2;
        return read();
      };
      return part;
    }) as typeof bad.slice;
    const pending2 = app.handleFiles([bad]);
    app.loadDemo();
    fail();
    await pending2;
    expect(status().textContent).toBe('');
  });

  it('plays the all-time scope and replaces a running story', () => {
    app.loadDemo();
    document.querySelector<HTMLInputElement>('input[value="all"]')!.checked = true;
    document.querySelector<HTMLElement>('[data-action="play"]')!.click();
    const first = app.story;
    expect(document.querySelector('.slide')!.textContent).toMatch(/All time/);
    app.play(2026);
    expect(app.story).not.toBe(first);
    expect(document.querySelectorAll('.story')).toHaveLength(1);
  });

  it('uses last year for the demo until December', () => {
    app = mountApp(els(), { now: () => new Date(2026, 5, 1) });
    app.loadDemo();
    expect(document.querySelector<HTMLInputElement>('input[name="scope"]')!.value).toBe('2025');
  });

  it('reads uploaded files from the file input', async () => {
    const input = els().input;
    Object.defineProperty(input, 'files', { configurable: true, value: [tiktokFile()] });
    input.dispatchEvent(new Event('change'));
    expect(status().textContent).toMatch(/Reading/);
    expect(els().dropzone.classList.contains('is-busy')).toBe(true);
    await vi.waitFor(() => expect(els().ready.hidden).toBe(false));
    expect(status().textContent).toBe('');
    expect(els().dropzone.classList.contains('is-busy')).toBe(false);
    expect(document.querySelector('.ready-meta')!.textContent).toMatch(
      /^TikTok · 10 moments · January 5, 2025 to April 1, 2025$/,
    );
    expect(document.querySelector('.coverage')!.textContent).toBe(
      'TikTok · 10 moments · watch history March 1, 2025 to March 1, 2025',
    );
    expect(document.querySelector('.ready-note')).toBeNull();
  });

  it('is honest about partial Instagram watch history', async () => {
    const likes = {
      likes_media_likes: [
        {
          title: 'a',
          string_list_data: [{ href: 'https://instagram.com/p/1', timestamp: 1735772440 }],
        },
      ],
    };
    await app.handleFiles([
      file('your_instagram_activity/likes/liked_posts.json', JSON.stringify(likes)),
    ]);
    expect(document.querySelector('.coverage')!.textContent).toBe(
      'Instagram · 1 moment · no watch history in this export',
    );
    expect(document.querySelector('.ready-note')!.textContent).toMatch(
      /short window of watch history/,
    );

    app.loadDemo();
    expect(document.querySelector('.ready-note')).toBeNull();
    expect(document.querySelectorAll('.coverage li')).toHaveLength(2);

    const watched = {
      impressions_history_videos_watched: [
        { string_map_data: { Author: { value: 'x' }, Time: { timestamp: 1735772400 } } },
        {
          string_map_data: { Author: { value: 'x' }, Time: { timestamp: 1735772400 + 3 * 86_400 } },
        },
      ],
    };
    await app.handleFiles([file('a/videos_watched.json', JSON.stringify(watched))]);
    expect(document.querySelector('.window-warning')!.textContent).toContain(
      'Partial history · 4 days',
    );
  });

  it('ignores an empty file selection', () => {
    const input = els().input;
    Object.defineProperty(input, 'files', { configurable: true, value: [] });
    input.dispatchEvent(new Event('change'));
    Object.defineProperty(input, 'files', { configurable: true, value: null });
    input.dispatchEvent(new Event('change'));
    expect(status().textContent).toBe('');
  });

  it('supports drag and drop', async () => {
    const dz = els().dropzone;
    const drag = (type: string, files?: unknown) => {
      const e = new Event(type, { bubbles: true, cancelable: true });
      if (files !== undefined) Object.defineProperty(e, 'dataTransfer', { value: { files } });
      dz.dispatchEvent(e);
      return e;
    };
    expect(drag('dragover').defaultPrevented).toBe(true);
    expect(dz.classList.contains('is-dragging')).toBe(true);
    drag('dragleave');
    expect(dz.classList.contains('is-dragging')).toBe(false);
    drag('dragover');
    expect(drag('drop').defaultPrevented).toBe(true);
    expect(dz.classList.contains('is-dragging')).toBe(false);
    drag('drop', []);
    expect(app.dataset).toBeNull();
    drag('drop', [tiktokFile()]);
    await vi.waitFor(() => expect(app.dataset).not.toBeNull());
  });

  it('reads an unzipped folder from the folder picker, keeping paths', async () => {
    const inner = new File([JSON.stringify(tiktokNew)], 'user_data_tiktok.json');
    Object.defineProperty(inner, 'webkitRelativePath', { value: 'export/user_data_tiktok.json' });
    const picker = els().folderInput;
    Object.defineProperty(picker, 'files', { configurable: true, value: [inner] });
    picker.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(app.dataset).not.toBeNull());
    Object.defineProperty(picker, 'files', { configurable: true, value: null });
    picker.dispatchEvent(new Event('change'));
    expect(withPath(inner).name).toBe('export/user_data_tiktok.json');
    expect(withPath(new File(['x'], 'a.json')).name).toBe('a.json');
    expect(await withPath(inner).slice(0, 1).arrayBuffer()).toBeInstanceOf(ArrayBuffer);
  });

  it('walks dropped folders', async () => {
    const f = new File([JSON.stringify(tiktokNew)], 'user_data_tiktok.json');
    const fileEntry = {
      isFile: true,
      isDirectory: false,
      fullPath: '/dump/user_data_tiktok.json',
      file: (ok: (f: File) => void) => ok(f),
    };
    let calls = 0;
    const dirEntry = {
      isFile: false,
      isDirectory: true,
      fullPath: '/dump',
      createReader: () => ({
        readEntries: (ok: (e: unknown[]) => void) =>
          ok(
            calls++ === 0 ? [fileEntry, { isFile: false, isDirectory: false, fullPath: '/x' }] : [],
          ),
      }),
    };
    const files = await filesFromDrop({
      items: [{ webkitGetAsEntry: () => dirEntry }, { webkitGetAsEntry: () => null }, {}],
      files: [],
    } as unknown as DataTransfer);
    expect(files.map((x) => x.name)).toEqual(['dump/user_data_tiktok.json']);
    expect(await filesFromDrop(null)).toEqual([]);
    const plain = await filesFromDrop({
      items: [{ webkitGetAsEntry: () => fileEntry }],
      files: [f],
    } as unknown as DataTransfer);
    expect(plain).toEqual([f]);
    expect(await filesFromDrop({ files: [f] } as unknown as DataTransfer)).toEqual([f]);
  });

  it('passes the DM opt-in to the parser', async () => {
    els().dmOptIn.checked = true;
    const zip = makeZip({
      'user_data_tiktok.json': JSON.stringify({
        ...tiktokNew,
        'Direct Messages': {
          ChatHistory: {
            'Chat History with maya:': [
              { Date: '2025-03-01 10:00:00', Content: 'https://www.tiktokv.com/share/video/9/' },
            ],
          },
        },
      }),
    });
    await app.handleFiles([file('t.zip', zip)]);
    expect(app.dataset!.activities.some((a) => a.kind === 'dm')).toBe(true);
  });

  it('shows friendly errors', async () => {
    await app.handleFiles([file('notes.txt', 'hello')]);
    expect(status().dataset.tone).toBe('error');
    expect(status().getAttribute('role')).toBe('alert');
    expect(status().textContent).toMatch(/couldn’t find any/);
    expect(els().landing.hidden).toBe(false);

    const weird = {
      get name(): string {
        throw new Error('boom');
      },
      size: 0,
      slice: () => new Blob(),
    };
    await app.handleFiles([weird]);
    expect(status().textContent).toBe('Something went wrong while reading your files.');
  });

  it('saves the summary image, and falls back to download when sharing is unavailable', async () => {
    const create = vi.fn(() => 'blob:x');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx().ctx as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) =>
      cb(new Blob(['p'], { type: 'image/png' })),
    );

    app.loadDemo();
    app.play(2026);
    app.story!.go(99);
    vi.mocked(confirmExport).mockClear().mockResolvedValueOnce(false);
    document.querySelector<HTMLElement>('[data-action="save"]')!.click();
    await vi.waitFor(() => expect(confirmExport).toHaveBeenCalledOnce());
    expect(click).not.toHaveBeenCalled();
    document.querySelector<HTMLElement>('[data-action="save"]')!.click();
    await vi.waitFor(() => expect(click).toHaveBeenCalledTimes(1));

    vi.stubGlobal('navigator', {});
    document.querySelector<HTMLElement>('[data-action="share"]')!.click();
    await vi.waitFor(() => expect(click).toHaveBeenCalledTimes(2));

    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { canShare: () => true, share });
    document.querySelector<HTMLElement>('[data-action="share"]')!.click();
    await vi.waitFor(() => expect(share).toHaveBeenCalledOnce());
    expect(click).toHaveBeenCalledTimes(2);

    // iOS can refuse the share once the tap is "used up": fall back to saving the file.
    const refused = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('no'), { name: 'NotAllowedError' }));
    vi.stubGlobal('navigator', { canShare: () => true, share: refused });
    document.querySelector<HTMLElement>('[data-action="share"]')!.click();
    await vi.waitFor(() => expect(click).toHaveBeenCalledTimes(3));
  });

  it('copies the card, falling back to a download', async () => {
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: vi.fn() }),
    );
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx().ctx as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) =>
      cb(new Blob(['p'], { type: 'image/png' })),
    );
    const write = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('denied'));
    vi.stubGlobal('ClipboardItem', class {});
    vi.stubGlobal('navigator', { clipboard: { write } });
    app.loadDemo();
    app.play(2026);
    app.story!.go(99);
    const copy = document.querySelector<HTMLElement>('[data-action="copy"]')!;
    copy.click();
    await vi.waitFor(() => expect(write).toHaveBeenCalledOnce());
    expect(click).not.toHaveBeenCalled();
    copy.click();
    await vi.waitFor(() => expect(click).toHaveBeenCalledOnce());

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.stubGlobal('alert', vi.fn());
    copy.click();
    await vi.waitFor(() => expect(document.querySelector('.summary-note')!.textContent).toBe(''));
    expect(click).toHaveBeenCalledOnce();
  });

  it('records a video and shares or saves it', async () => {
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: vi.fn() }),
    );
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    app.loadDemo();
    app.play(2026);
    app.story!.go(99);
    expect(document.querySelector('[data-action="video"]')).toBeNull();
    expect(document.querySelector('[data-action="copy"]')).toBeNull();

    video.mime = 'video/mp4';
    video.blob = new Blob(['v'], { type: 'video/mp4' });
    app.play(2026);
    app.story!.go(99);
    vi.stubGlobal('navigator', {});
    vi.mocked(confirmExport).mockResolvedValueOnce(false);
    document.querySelector<HTMLElement>('[data-action=video]')!.click();
    await vi.waitFor(() =>
      expect(document.querySelector<HTMLButtonElement>('[data-action=video]')!.disabled).toBe(
        false,
      ),
    );
    expect(click).not.toHaveBeenCalled();
    document.querySelector<HTMLElement>('[data-action="video"]')!.click();
    await vi.waitFor(() => expect(click).toHaveBeenCalledOnce());
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('scrollback-2026.mp4');

    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { canShare: () => true, share });
    document.querySelector<HTMLElement>('[data-action="video"]')!.click();
    await vi.waitFor(() => expect(share).toHaveBeenCalledOnce());
    expect(click).toHaveBeenCalledOnce();

    const refused = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('no'), { name: 'NotAllowedError' }));
    vi.stubGlobal('navigator', { canShare: () => true, share: refused });
    document.querySelector<HTMLElement>('[data-action="video"]')!.click();
    await vi.waitFor(() => expect(click).toHaveBeenCalledTimes(2));
    video.mime = null;
  });

  it('alerts when the image cannot be created', async () => {
    const alert = vi.fn();
    vi.stubGlobal('alert', alert);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    app.loadDemo();
    app.play('all');
    app.story!.go(99);
    document.querySelector<HTMLElement>('[data-action="save"]')!.click();
    document.querySelector<HTMLElement>('[data-action="share"]')!.click();
    await vi.waitFor(() => expect(alert).toHaveBeenCalledTimes(2));
    expect(alert).toHaveBeenCalledWith('Canvas is not available in this browser.');
  });

  it('switches language, re-renders the ready screen and remembers the choice', async () => {
    app.loadDemo();
    const select = els().language;
    expect(select.value).toBe('en');
    select.value = 'es';
    select.dispatchEvent(new Event('change'));
    await vi.waitFor(() =>
      expect(els().ready.querySelector('h2')!.textContent).toBe('Tu Scrollback está listo.'),
    );
    expect(document.documentElement.lang).toBe('es');
    expect(localStorage.getItem(LANG_KEY)).toBe('es');

    // Not remembered unless chosen, and storage failures are harmless.
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('private mode');
    });
    await app.setLanguage('de', true);
    await app.setLanguage('fr');
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(select.value).toBe('fr');
    setItem.mockRestore();
    await app.setLanguage('klingon');
    expect(select.value).toBe('fr');

    // The landing page also switches, without a ready screen to redraw.
    app.reset();
    await app.setLanguage('en');
    expect(els().ready.children).toHaveLength(0);
    expect(document.querySelector('.dz-title')!.textContent).toBe(
      'Drop your TikTok or Instagram export',
    );
    localStorage.clear();
  });

  it('starts over from the ready screen or a running story', () => {
    app.loadDemo();
    document.querySelector<HTMLElement>('[data-action="reset"]')!.click();
    expect(app.dataset).toBeNull();
    expect(els().landing.hidden).toBe(false);
    expect(els().ready.children).toHaveLength(0);
    expect(document.activeElement).toBe(els().input);

    app.loadDemo();
    app.play(2026);
    app.reset();
    expect(app.story).toBeNull();
    expect(els().story.hidden).toBe(true);
  });
});

it('opens Explore and returns to the same year choice', () => {
  app.loadDemo();
  const ready = els().ready;
  ready.querySelector<HTMLButtonElement>('[data-action=explore]')!.click();
  expect(ready.querySelector('.x-calendar')).toBeTruthy();
  ready.querySelector<HTMLButtonElement>('.x-controls button')!.click();
  expect(ready.querySelector('.explore')).toBeNull();
  expect(document.activeElement?.getAttribute('data-action')).toBe('explore');
  ready.querySelector<HTMLInputElement>('#scope-all')!.click();
  ready.querySelector<HTMLButtonElement>('[data-action=explore]')!.click();
  expect(ready.querySelectorAll('.x-trend div')).toHaveLength(2);
});

it('flags partial imports in the picker and dashboard', async () => {
  await app.handleFiles([tiktokFile(), file('liked_posts.json', '{')]);
  expect(els().ready.textContent).toContain('Incomplete import');
  els().ready.querySelector<HTMLButtonElement>('[data-action=explore]')!.click();
  expect(els().ready.querySelector('.explore')!.textContent).toContain('Incomplete import');
});
it('cancels import and clears in-memory data from Explore', async () => {
  const pending = app.handleFiles([tiktokFile()]);
  document.querySelector<HTMLButtonElement>('#status + progress + button')!.click();
  await pending;
  expect(app.dataset).toBeNull();
  app.loadDemo();
  els().ready.querySelector<HTMLButtonElement>('[data-action=explore]')!.click();
  const buttons = [...els().ready.querySelectorAll('button')];
  buttons.find((b) => b.textContent === 'Clear my data')!.click();
  expect(app.dataset).toBeNull();
});

it('opens the best-covered watch year while keeping the January tail selectable', async () => {
  const rows = ['2024-07-08', '2024-10-14', '2025-01-01', '2025-01-01', '2025-01-01'].map(
    (date, i) => ({ Date: date + ' 12:00:0' + i }),
  );
  await app.handleFiles([
    file(
      'user_data_tiktok.json',
      JSON.stringify({ Activity: { 'Video Browsing History': { VideoList: rows } } }),
    ),
  ]);
  const ready = els().ready;
  expect(ready.querySelector<HTMLInputElement>('input:checked')!.value).toBe('2024');
  expect(ready.querySelector('label[for=scope-2024] small')!.textContent).toBe('2 days');
  ready.querySelector<HTMLButtonElement>('[data-action=explore]')!.click();
  const year = ready.querySelector('select')!;
  expect(year.value).toBe('2024');
  year.value = '2025';
  year.dispatchEvent(new Event('change'));
  expect(ready.querySelector('.x-calendar strong')!.textContent).toBe('3');
  ready.querySelector<HTMLButtonElement>('.x-controls button')!.click();
  ready.querySelector<HTMLInputElement>('#scope-2025')!.click();
  ready.querySelector<HTMLButtonElement>('[data-action=play]')!.click();
  expect(document.querySelector('.slide')!.textContent).toContain('2025');
});

it('uses recorded action days when an export has no watch history', async () => {
  const rows = ['2024-02-29', '2024-03-01', '2025-01-01'].map((day) => ({
    Date: day + ' 12:00:00',
  }));
  await app.handleFiles([
    file(
      'user_data_tiktok.json',
      JSON.stringify({ Activity: { 'Like List': { ItemFavoriteList: rows } } }),
    ),
  ]);
  expect(els().ready.querySelector('.year-guide')!.textContent).toBe('Days with recorded actions');
  expect(els().ready.querySelector<HTMLInputElement>('input:checked')!.value).toBe('2024');
});
