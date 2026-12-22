import { importReport } from './ui/quality';
import { confirmExport } from './ui/preview';
import { explore } from './ui/explore';
import { generateDemo } from './demo';
import { loadFiles } from './background';
import { IngestError, type InputFile } from './parsers';
import {
  availableYears,
  yearCoverage,
  computeStats,
  coverageByPlatform,
  calendarSpan,
  type Scope,
  type WrappedStats,
} from './stats/compute';
import { h } from './ui/dom';
import { getLocale, isLocale, setLocale, t, translatePage } from './i18n';
import type { Platform } from './types';
import { formatDate } from './ui/format';
import { copyBlob, downloadBlob, renderSummaryPng, shareBlob, type ShareOptions } from './ui/share';
import { recordVideo, videoExtension, videoMimeType } from './ui/video';
import { buildSlides } from './ui/slides';
import { mountStory, type StoryHandle } from './ui/story';
import type { Dataset } from './types';

export interface AppElements {
  landing: HTMLElement;
  ready: HTMLElement;
  story: HTMLElement;
  input: HTMLInputElement;
  folderInput: HTMLInputElement;
  dmOptIn: HTMLInputElement;
  language: HTMLSelectElement;
  dropzone: HTMLElement;
  status: HTMLElement;
  demoButtons: HTMLElement[];
}

function query<T extends Element>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
}

export function findElements(root: ParentNode = document): AppElements {
  return {
    landing: query(root, '#landing'),
    ready: query(root, '#ready'),
    story: query(root, '#story'),
    input: query(root, '#file-input'),
    folderInput: query(root, '#folder-input'),
    dmOptIn: query(root, '#dm-opt-in'),
    language: query(root, '#language'),
    dropzone: query(root, '#dropzone'),
    status: query(root, '#status'),
    demoButtons: [...root.querySelectorAll<HTMLElement>('[data-action="demo"]')],
  };
}

/** A File, renamed to its path inside a chosen or dropped folder. */
export function withPath(file: File, path = file.webkitRelativePath || file.name): InputFile {
  return { name: path, size: file.size, slice: (start, end) => file.slice(start, end) };
}

type Entry = {
  isFile: boolean;
  isDirectory: boolean;
  fullPath: string;
  file?: (ok: (f: File) => void, fail: (e: unknown) => void) => void;
  createReader?: () => {
    readEntries: (ok: (entries: Entry[]) => void, fail: (e: unknown) => void) => void;
  };
};

async function walkEntry(entry: Entry, out: InputFile[]): Promise<void> {
  if (entry.isFile && entry.file) {
    const file = await new Promise<File>((ok, fail) => entry.file!(ok, fail));
    out.push(withPath(file, entry.fullPath.replace(/^\//, '')));
  } else if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader();
    // readEntries returns batches until it returns an empty one.
    for (;;) {
      const batch = await new Promise<Entry[]>((ok, fail) => reader.readEntries(ok, fail));
      if (batch.length === 0) break;
      for (const child of batch) await walkEntry(child, out);
    }
  }
}

/** Files from a drop, walking into dropped folders where the browser allows it. */
export async function filesFromDrop(dt: DataTransfer | null): Promise<InputFile[]> {
  if (!dt) return [];
  const entries = [...(dt.items ?? [])]
    .map((item) => (item as { webkitGetAsEntry?: () => Entry | null }).webkitGetAsEntry?.())
    .filter((e): e is Entry => Boolean(e));
  if (entries.some((e) => e.isDirectory)) {
    const out: InputFile[] = [];
    for (const entry of entries) await walkEntry(entry, out);
    return out;
  }
  return [...dt.files];
}

export const LANG_KEY = 'scrollback.lang';

const platformName = (p: Platform): string =>
  t(p === 'tiktok' ? 'platform.tiktok' : 'platform.instagramShort');

export interface App {
  readonly dataset: Dataset | null;
  readonly story: StoryHandle | null;
  handleFiles(files: readonly InputFile[]): Promise<void>;
  loadDemo(): void;
  play(scope: Scope): void;
  reset(): void;
  /** Switches the page language; remember marks it as the person's own choice. */
  setLanguage(locale: string, remember?: boolean): Promise<void>;
}

export function mountApp(els: AppElements, opts: { now?: () => Date } = {}): App {
  const now = opts.now ?? (() => new Date());
  let dataset: Dataset | null = null;
  let story: StoryHandle | null = null;
  let stats: WrappedStats | null = null;
  /** Bumped on every new load so a slow, older parse can't overwrite a newer one. */
  let generation = 0;
  let job: AbortController | undefined;
  const cancel = h('button', { class: 'btn btn-ghost', type: 'button', hidden: '' });
  const progress = h('progress', { hidden: '' });
  els.status.after(progress, cancel);
  const stop = () => {
    job?.abort();
    cancel.hidden = progress.hidden = true;
    els.dropzone.classList.remove('is-busy');
    els.input.disabled = false;
  };
  cancel.onclick = () => app.reset();

  const setStatus = (message: string, tone: 'info' | 'error' | '' = ''): void => {
    els.status.textContent = message;
    els.status.dataset.tone = tone;
    els.status.setAttribute('role', tone === 'error' ? 'alert' : 'status');
  };

  const show = (view: 'landing' | 'ready' | 'story'): void => {
    els.landing.hidden = view !== 'landing';
    els.ready.hidden = view !== 'ready';
    els.story.hidden = view !== 'story';
    document.body.classList.toggle('is-locked', view === 'story');
    // While the story dialog is open, nothing behind it can take focus.
    for (const el of document.querySelectorAll<HTMLElement>('.site-header, .site-footer'))
      el.inert = view === 'story';
    window.scrollTo?.({ top: 0 });
  };

  const exportImage = async (o: ShareOptions): Promise<Blob | null> => {
    try {
      const blob = await renderSummaryPng(stats as WrappedStats, o);
      return (await confirmExport(blob)) ? blob : null;
    } catch (err) {
      window.alert((err as Error).message);
      return null;
    }
  };
  const filename = (ext = 'png'): string => `scrollback-${(stats as WrappedStats).scope}.${ext}`;

  const renderReady = (data: Dataset, initialYear?: number): void => {
    const years = availableYears(data.activities);
    const first = data.activities[0]!.at;
    const lastAt = data.activities[data.activities.length - 1]!.at;
    const coverage = coverageByPlatform(data.activities);
    const platforms = coverage.map((c) => platformName(c.platform)).join(' + ');
    const coverageList = h(
      'ul',
      { class: 'coverage' },
      ...coverage.map((c) =>
        h(
          'li',
          {},
          h('strong', {}, platformName(c.platform)),
          ` · ${t('ready.moments', { count: c.total })} · ` +
            (c.watchFirst !== undefined
              ? t('ready.watchHistory', {
                  from: formatDate(c.watchFirst, true),
                  to: formatDate(c.watchLast as number, true),
                })
              : t('ready.noWatch')),
        ),
      ),
    );
    const igPartial = coverage.some(
      (c) => c.platform === 'instagram' && c.watchFirst === undefined,
    );
    const { preferred, days, hasWatches } = yearCoverage(data.activities, years);
    const scopes: Scope[] = [...years, 'all'];

    const choices = h(
      'div',
      { class: 'year-chips', role: 'radiogroup', 'aria-label': t('ready.pickLabel') },
      ...scopes.map((scope) => {
        const input = h('input', {
          type: 'radio',
          name: 'scope',
          value: String(scope),
          id: `scope-${scope}`,
        });
        input.checked = scope === (initialYear ?? preferred);
        return h(
          'label',
          { class: 'chip', for: `scope-${scope}` },
          input,
          h(
            'span',
            {},
            scope === 'all' ? t('scope.all') : String(scope),
            scope !== 'all' &&
              years.length > 1 &&
              h('small', {}, t('unit.day', { count: days.get(scope)!.size })),
          ),
        );
      }),
    );
    const warning = h('div', { class: 'window-warning', 'aria-live': 'polite' });
    const showWindow = () => {
      const value = choices.querySelector<HTMLInputElement>('input:checked')!.value;
      const selected =
        value === 'all'
          ? coverage
          : coverageByPlatform(
              data.activities.filter((a) => new Date(a.at).getFullYear() === Number(value)),
            );
      warning.replaceChildren();
      for (const c of selected) {
        if (c.watchFirst === undefined) continue;
        const days = calendarSpan(c.watchFirst, c.watchLast!);
        if (days < 300)
          warning.append(
            h(
              'b',
              {},
              platformName(c.platform) +
                ' · ' +
                t('signal.window', { days: t('unit.day', { count: days }) }),
            ),
          );
      }
      if (warning.childElementCount) warning.append(h('p', {}, t('signal.warning')));
      else if (!selected.some((c) => c.watchFirst !== undefined))
        warning.append(h('b', {}, t('ready.noWatch')));
    };
    choices.onchange = showWindow;
    showWindow();
    const playBtn = h(
      'button',
      { class: 'btn btn-primary btn-lg', type: 'button', 'data-action': 'play' },
      t('ready.play'),
    );
    const exploreBtn = h(
      'button',
      { type: 'button', class: 'btn btn-ghost', 'data-action': 'explore' },
      t('x.title'),
    );
    exploreBtn.onclick = () => {
      const value = choices.querySelector<HTMLInputElement>('input:checked')!.value;
      const panel = explore(
        data,
        value === 'all' ? 'all' : Number(value),
        () => {
          panel.remove();
          card.hidden = false;
          exploreBtn.focus();
        },
        () => app.reset(),
      );
      card.hidden = true;
      els.ready.append(panel);
      window.scrollTo({ top: 0 });
      panel.querySelector('button')!.focus();
    };
    const resetBtn = h(
      'button',
      { class: 'btn btn-ghost', type: 'button', 'data-action': 'reset' },
      t('ready.reset'),
    );
    playBtn.addEventListener('click', () => {
      const value = (choices.querySelector('input:checked') as HTMLInputElement).value;
      app.play(value === 'all' ? 'all' : Number(value));
    });
    resetBtn.addEventListener('click', () => app.reset());

    const card = h(
      'div',
      { class: 'ready-card' },
      h('p', { class: 'eyebrow' }, t('ready.eyebrow')),
      h('h2', {}, t('ready.title')),
      h(
        'p',
        { class: 'ready-meta' },
        t('ready.summary', {
          platforms,
          moments: t('ready.moments', { count: data.activities.length }),
          from: formatDate(first, true),
          to: formatDate(lastAt, true),
        }),
      ),
      coverageList,
      data.report ? importReport(data.activities, data.report) : null,
      data.skippedFiles
        ? h('p', { class: 'ready-note' }, t('x.skipped', { n: data.skippedFiles }))
        : null,
      igPartial ? h('p', { class: 'ready-note' }, t('ready.igNote')) : null,
      h('p', { class: 'ready-label', id: 'scope-label' }, t('ready.pick')),
      years.length > 1 && h('p', { class: 'year-guide' }, t(hasWatches ? 'x.days' : 'year.active')),
      choices,
      warning,
      h('div', { class: 'ready-actions' }, playBtn, exploreBtn, resetBtn),
    );
    els.ready.replaceChildren(card);
    show('ready');
    playBtn.focus({ preventScroll: true });
  };

  const app: App = {
    get dataset() {
      return dataset;
    },
    get story() {
      return story;
    },
    async handleFiles(files) {
      stop();
      job = new AbortController();
      cancel.hidden = progress.hidden = false;
      cancel.textContent = t('lab.cancel');
      progress.removeAttribute('value');
      const mine = ++generation;
      els.dropzone.classList.add('is-busy');
      els.input.disabled = true;
      setStatus(t('status.reading'), 'info');
      try {
        const result = await loadFiles(
          files,
          (p) => {
            if (mine === generation && p.done === p.total) setStatus(t('flow.loading'), 'info');
            if (p.done < p.total && mine === generation) {
              progress.max = p.total;
              if (p.total > 1) progress.value = p.done;
              setStatus(
                t('status.readingFile', { file: p.file, n: p.done + 1, total: p.total }),
                'info',
              );
            }
          },
          els.dmOptIn.checked,
          job.signal,
        );
        if (mine !== generation) return;
        dataset = result;
        setStatus('');
        renderReady(dataset);
      } catch (err) {
        if (mine !== generation) return;
        const message = err instanceof IngestError ? err.message : t('status.failed');
        setStatus(message, 'error');
      } finally {
        if (mine === generation) {
          stop();
          els.folderInput.value = '';
          els.input.value = '';
        }
      }
    },
    loadDemo() {
      stop();
      generation++;
      const year = now().getFullYear() - (now().getMonth() < 11 ? 1 : 0);
      dataset = generateDemo(year);
      dataset.activities = generateDemo(year - 1, 2024)
        .activities.concat(dataset.activities)
        .sort((a, b) => a.at - b.at);
      setStatus('');
      renderReady(dataset, year);
    },
    play(scope) {
      stats = computeStats(dataset as Dataset, scope);
      const slides = buildSlides(stats);
      const canCopy = typeof ClipboardItem !== 'undefined' && Boolean(navigator.clipboard?.write);
      story?.destroy();
      show('story');
      story = mountStory(els.story, {
        slides,
        stats,
        onExit: () => {
          story?.destroy();
          story = null;
          show('ready');
          els.ready.querySelector<HTMLElement>('[data-action="play"]')?.focus();
        },
        onSave: async (o) => {
          const blob = await exportImage(o);
          if (blob) downloadBlob(blob, filename());
        },
        ...(canCopy && {
          onCopy: async (o: ShareOptions) => {
            const blob = await exportImage(o);
            if (!blob) return null;
            const copied = await copyBlob(blob).catch(() => false);
            if (!copied) downloadBlob(blob, filename());
            return copied;
          },
        }),
        ...(videoMimeType() && {
          onVideo: async (o: ShareOptions, progress: (f: number) => void) => {
            const blob = await recordVideo(slides, stats as WrappedStats, o, progress);
            if (!(await confirmExport(blob))) return false;
            const name = filename(videoExtension(blob));
            const shared = await shareBlob(blob, name).catch(() => false);
            if (!shared) downloadBlob(blob, name);
          },
        }),
        onShare: async (o) => {
          const blob = await exportImage(o);
          if (!blob) return;
          // Some browsers refuse to share once the click is "used up" by async work: save instead.
          const shared = await shareBlob(blob, filename()).catch(() => false);
          if (!shared) downloadBlob(blob, filename());
        },
      });
    },
    async setLanguage(locale, remember = false) {
      if (!isLocale(locale)) return;
      await setLocale(locale);
      if (remember) {
        try {
          localStorage.setItem(LANG_KEY, locale);
        } catch {
          // Private mode or storage disabled: the choice lasts until reload.
        }
      }
      els.language.value = locale;
      translatePage();
      if (dataset && !els.ready.hidden) renderReady(dataset);
    },
    reset() {
      generation++;
      stop();
      story?.destroy();
      story = null;
      dataset = null;
      stats = null;
      els.folderInput.value = '';
      els.input.value = '';
      els.dmOptIn.checked = false;
      els.ready.replaceChildren();
      setStatus('');
      show('landing');
      els.input.focus();
    },
  };

  // Wiring
  els.input.addEventListener('change', () => {
    if (els.input.files && els.input.files.length > 0) void app.handleFiles([...els.input.files]);
  });
  els.folderInput.addEventListener('change', () => {
    const files = [...(els.folderInput.files ?? [])];
    els.folderInput.value = '';
    // Keep each file's path inside the folder: Instagram files are recognised by it.
    if (files.length > 0) void app.handleFiles(files.map((f) => withPath(f)));
  });
  els.dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    els.dropzone.classList.add('is-dragging');
  });
  els.dropzone.addEventListener('dragleave', () => els.dropzone.classList.remove('is-dragging'));
  els.dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    els.dropzone.classList.remove('is-dragging');
    void filesFromDrop(e.dataTransfer).then((files) => {
      if (files.length > 0) void app.handleFiles(files);
    });
  });
  for (const btn of els.demoButtons) btn.addEventListener('click', () => app.loadDemo());
  els.language.value = getLocale();
  els.language.addEventListener('change', () => void app.setLanguage(els.language.value, true));

  return app;
}
