import { t } from '../i18n';
import { h } from './dom';
import { downloadBlob } from './share';

export function confirmExport(blob: Blob, csv?: string): Promise<boolean> {
  const url = URL.createObjectURL(blob);
  const content =
    csv !== undefined
      ? h('pre', { tabindex: '0' }, csv)
      : blob.type.startsWith('video/')
        ? h('video', { controls: '', playsinline: '', src: url })
        : h('img', { src: url, alt: t('summary.save') });
  const cancel = h('button', { class: 'btn btn-ghost' }, t('lab.cancel'));
  const accept = h('button', { class: 'btn btn-primary' }, t('out.next'));
  const dialog = h(
    'dialog',
    { class: 'slide-preview', 'aria-label': t('out.review') },
    content,
    h('p', {}, t('out.review')),
    h('div', {}, cancel, accept),
  );
  document.body.append(dialog);
  return new Promise((resolve) => {
    dialog.onkeydown = (e) => e.stopPropagation();
    dialog.onclose = () => {
      dialog.remove();
      URL.revokeObjectURL(url);
      resolve(false);
    };
    cancel.onclick = () => dialog.close();
    accept.onclick = () => {
      resolve(true);
      dialog.close();
    };
    dialog.showModal();
  });
}
export async function reviewDownload(blob: Blob, name: string, csv?: string) {
  if (await confirmExport(blob, csv)) downloadBlob(blob, name);
}
