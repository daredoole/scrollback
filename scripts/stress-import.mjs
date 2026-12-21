import { chromium } from '@playwright/test';
import { mkdtempSync, appendFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

// Run against the local production preview. Keep the generator out of the browser heap.
const browser = await chromium.launch({ args: ['--js-flags=--max-old-space-size=512'] });
const dir = mkdtempSync(join(tmpdir(), 'scrollback-'));
try {
  const path = join(dir, 'user_data.json');
  appendFileSync(path, '{"Activity":{"Watch History":{"VideoList":[');
  for (let i = 0; i < 1000000; i += 10000) {
    const batch = Array.from({ length: 10000 }, (_, j) =>
      JSON.stringify({
        Date: new Date(Date.UTC(2025, 0, 1) + (i + j) * 15000)
          .toISOString()
          .slice(0, 19)
          .replace('T', ' '),
        Link: 'https://www.tiktokv.com/share/video/' + (i + j) + '/',
      }),
    );
    appendFileSync(path, (i ? ',' : '') + batch.join(','));
  }
  appendFileSync(path, ']}}}');
  const page = await browser.newPage({
    viewport: { width: 375, height: 810 },
    isMobile: true,
    hasTouch: true,
    locale: 'en-US',
    timezoneId: 'UTC',
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(120000);
  await page.goto('http://localhost:4173');
  const start = Date.now();
  await page.locator('#file-input').setInputFiles(path);
  assert.match(await page.locator('.ready-meta').innerText(), /1,000,000 moments/);
  const importMs = Date.now() - start;
  await page.locator('[data-action=explore]').click();
  await page.locator('.pulse').waitFor();
  assert.equal(await page.locator('.pulse button').count(), 24);
  assert.deepEqual(errors, []);
  process.stdout.write(JSON.stringify({ importMs, throughExploreMs: Date.now() - start }) + '\n');
} finally {
  rmSync(dir, { recursive: true, force: true });
  await browser.close();
}
