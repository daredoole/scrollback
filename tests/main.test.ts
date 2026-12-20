import { describe, expect, it, vi } from 'vitest';
import { loadIndexHtml } from './dom-fixture';

describe('main entry', () => {
  it('mounts the app onto the page', async () => {
    loadIndexHtml();
    vi.stubGlobal('scrollTo', vi.fn());
    await import('../src/main');
    document.querySelector<HTMLElement>('[data-action="demo"]')!.click();
    expect(document.getElementById('ready')!.hidden).toBe(false);
    vi.unstubAllGlobals();
  });
});
