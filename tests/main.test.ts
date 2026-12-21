import { afterEach, describe, expect, it, vi } from 'vitest';
import { setLocale } from '../src/i18n';
import { loadIndexHtml } from './dom-fixture';

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
  localStorage.clear();
  await setLocale('en');
});

describe('main entry', () => {
  it('mounts the app onto the page', async () => {
    loadIndexHtml();
    vi.stubGlobal('scrollTo', vi.fn());
    await import('../src/main');
    document.querySelector<HTMLElement>('[data-action="demo"]')!.click();
    expect(document.getElementById('ready')!.hidden).toBe(false);
  });

  it('opens in the saved language, or the browser’s', async () => {
    loadIndexHtml();
    localStorage.setItem('scrollback.lang', 'pt');
    await import('../src/main');
    await vi.waitFor(() => expect(document.documentElement.lang).toBe('pt'));

    vi.resetModules();
    loadIndexHtml();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.stubGlobal('navigator', { languages: undefined, language: 'de-CH' });
    await import('../src/main');
    await vi.waitFor(() => expect(document.documentElement.lang).toBe('de'));
  });
});
