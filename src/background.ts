import workerUrl from './import.worker.ts?worker&url';
import { getLocale } from './i18n';
import { IngestError, ingestFiles, type InputFile, type IngestProgress } from './parsers';
import type { Dataset } from './types';

// URLs are constants from this build. No user or archive path enters this policy.
export function scripts() {
  const offline = new URL('offline.js', document.baseURI).href;
  const policy = (
    window as Window & {
      trustedTypes?: {
        createPolicy(
          name: string,
          opts: { createScriptURL: (s: string) => string },
        ): { createScriptURL: (s: string) => unknown };
      };
    }
  ).trustedTypes?.createPolicy('scrollback-workers', {
    createScriptURL: (key) => (key === 'offline' ? offline : workerUrl),
  });
  return {
    offline: policy?.createScriptURL('offline') ?? offline,
    worker: policy?.createScriptURL('import') ?? workerUrl,
  };
}
const urls = scripts();
export function enableOffline() {
  if ('serviceWorker' in navigator)
    void navigator.serviceWorker.register(urls.offline as string).catch(() => undefined);
}

export async function loadFiles(
  files: readonly InputFile[],
  progress: (p: IngestProgress) => void,
  includeDms: boolean,
  signal: AbortSignal,
) {
  if (typeof Worker === 'undefined') return ingestFiles(files, progress, undefined, { includeDms });
  const worker = new Worker(urls.worker as string, { type: 'module' });
  try {
    return await new Promise<Dataset>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('cancelled')), { once: true });
      worker.onerror = () => reject(new Error('worker'));
      worker.onmessage = ({ data }) => {
        if (data.progress) progress(data.progress);
        else if (data.error) reject(new IngestError(data.error));
        else resolve(data.result);
      };
      worker.postMessage({
        locale: getLocale(),
        includeDms,
        files: files.map((f) =>
          f instanceof File ? f : new File([f.slice(0, f.size) as Blob], f.name),
        ),
      });
    });
  } finally {
    worker.terminate();
  }
}
