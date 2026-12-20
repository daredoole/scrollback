import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Loads the real landing markup from index.html into the jsdom document. */
export function loadIndexHtml(): void {
  const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
  const body = /<body>([\s\S]*)<\/body>/.exec(html)![1]!.replace(/<script[\s\S]*?<\/script>/g, '');
  document.body.innerHTML = body;
}
