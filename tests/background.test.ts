import { it, vi, expect, afterEach } from 'vitest';
import { loadFiles, scripts, enableOffline } from '../src/background';
import { parse } from '../src/import.worker';
import { file } from './helpers';
import { withPath } from '../src/app';
import { tiktokNew } from './fixtures/tiktok';
afterEach(() => vi.unstubAllGlobals());
it('restricts the worker policy to bundled scripts and tolerates offline registration failure', () => {
  vi.stubGlobal('trustedTypes', { createPolicy: (_: string, policy: object) => policy });
  expect(String(scripts().offline)).toContain('offline.js');
  const register = vi.fn().mockRejectedValue(new Error());
  vi.stubGlobal('navigator', { serviceWorker: { register } });
  enableOffline();
  expect(register).toHaveBeenCalledOnce();
});
it('parses files, reports progress and returns readable worker errors', async () => {
  const post = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
  await parse({
    data: {
      locale: 'en',
      includeDms: false,
      files: [new File([JSON.stringify(tiktokNew)], 'user_data.json')],
    },
  });
  expect(post).toHaveBeenCalledWith({
    result: expect.objectContaining({ activities: expect.any(Array) }),
  });
  await parse({ data: { locale: 'en', includeDms: false, files: [] } });
  expect(post).toHaveBeenCalledWith({ error: expect.any(String) });
});
it('cleans up workers on success, cancellation and failure', async () => {
  const terminate = vi.fn();
  let worker: Worker;
  vi.stubGlobal(
    'Worker',
    class {
      constructor() {
        worker = this as unknown as Worker;
      }
      postMessage = vi.fn();
      terminate = terminate;
    },
  );
  const ctrl = new AbortController();
  const progress = vi.fn();
  const run = () =>
    loadFiles([file('a', ''), withPath(new File([''], 'b'))], progress, false, ctrl.signal);
  const send = (data: object) => worker.onmessage!(new MessageEvent('message', { data }));
  const first = run();
  send({ progress: { done: 0, total: 1 } });
  send({ result: { activities: [] } });
  expect(progress).toHaveBeenCalled();
  await expect(first).resolves.toEqual({ activities: [] });
  const second = run();
  send({ error: 'bad input' });
  await expect(second).rejects.toThrow('bad input');
  const third = run();
  worker!.onerror!(new ErrorEvent('error'));
  await expect(third).rejects.toThrow('worker');
  const fourth = run();
  ctrl.abort();
  await expect(fourth).rejects.toThrow('cancelled');
  expect(terminate).toHaveBeenCalledTimes(4);
});
