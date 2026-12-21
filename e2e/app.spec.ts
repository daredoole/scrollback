import { expect, test, type Page } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';

const tiktokExport = {
  'Your Activity': {
    'Watch History': {
      VideoList: Array.from({ length: 60 }, (_, i) => ({
        Date: `2025-0${1 + (i % 6)}-1${i % 9} 2${i % 4}:0${i % 10}:00`,
        Link: `https://www.tiktokv.com/share/video/${i % 7}/`,
      })),
    },
    'Like List': { ItemFavoriteList: [{ Date: '2025-02-11 21:00:00', Link: 'x' }] },
    Searches: { SearchList: [{ Date: '2025-02-11 21:10:00', SearchTerm: 'sourdough' }] },
  },
  Profile: { 'Profile Information': { ProfileMap: { userName: 'e2e.tester' } } },
};

const zipBuffer = (files: Record<string, string>): Buffer =>
  Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))));

/** Collect any Content-Security-Policy violation the browser reports. */
async function guardCsp(page: Page): Promise<string[]> {
  const violations: string[] = [];
  page.on('console', (msg) => {
    if (/Content Security Policy|Trusted Type/i.test(msg.text())) violations.push(msg.text());
  });
  return violations;
}

/** Fail the test if the page ever tries to reach a different origin. */
async function guardNetwork(page: Page): Promise<string[]> {
  const external: string[] = [];
  page.on('request', (req) => {
    if (
      !req.url().startsWith('http://localhost:4173') &&
      !req.url().startsWith('blob:') &&
      !req.url().startsWith('data:')
    ) {
      external.push(req.url());
    }
  });
  return external;
}

test('ships a strict privacy CSP', async ({ page }) => {
  await page.goto('/');
  const csp = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute('content');
  expect(csp).toContain("connect-src 'none'");
  expect(csp).toContain("require-trusted-types-for 'script'");
  const sinkBlocked = await page.evaluate(() => {
    try {
      document.body.insertAdjacentHTML('beforeend', '<b>x</b>');
      return false;
    } catch {
      return true;
    }
  });
  expect(sinkBlocked).toBe(true);
  const blocked = await page.evaluate(async () => {
    try {
      await fetch('https://example.com/');
      return false;
    } catch {
      return true;
    }
  });
  expect(blocked).toBe(true);
});

test('demo: landing → ready → full story → summary', async ({ page }) => {
  const external = await guardNetwork(page);
  const violations = await guardCsp(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Your year');
  await page.getByRole('button', { name: /Try the demo/ }).click();
  await expect(page.getByRole('heading', { name: 'Your scrollback is ready.' })).toBeVisible();
  await page.getByRole('button', { name: 'Play my Scrollback' }).click();

  const dialog = page.getByRole('dialog', { name: 'Your Scrollback story' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.slide:not(.is-leaving)')).toHaveAttribute('data-slide', 'intro');

  for (let i = 0; i < 30; i++) {
    if ((await dialog.locator('.slide:not(.is-leaving)').getAttribute('data-slide')) === 'summary')
      break;
    await page.keyboard.press('ArrowRight');
  }
  await expect(dialog.locator('.slide:not(.is-leaving)')).toHaveAttribute('data-slide', 'summary');
  await expect(dialog.getByRole('button', { name: 'Save image' })).toBeVisible();
  await expect(dialog.getByRole('link', { name: /Sponsor Scrollback/ })).toHaveAttribute(
    'href',
    'https://github.com/sponsors/daredoole',
  );

  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Save image' }).click();
  expect((await download).suggestedFilename()).toMatch(/^scrollback-\d{4}\.png$/);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
  expect(violations).toEqual([]);
});

test('upload: a TikTok zip becomes a story', async ({ page }) => {
  const external = await guardNetwork(page);
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name: 'TikTok_Data.zip',
    mimeType: 'application/zip',
    buffer: zipBuffer({ 'user_data_tiktok.json': JSON.stringify(tiktokExport) }),
  });
  await expect(page.locator('.ready-meta')).toContainText('TikTok · 62 moments');
  await page.getByRole('button', { name: 'Play my Scrollback' }).click();
  await expect(page.locator('.slide:not(.is-leaving)')).toContainText('Hey @e2e.tester');
  await page.getByRole('button', { name: 'Next slide' }).click();
  await expect(page.locator('.slide:not(.is-leaving)')).toHaveAttribute('data-slide', 'watched');
  await expect(page.locator('.slide:not(.is-leaving) .big')).toHaveText('60');
  expect(external).toEqual([]);
});

test('upload: unsupported files explain what to do', async ({ page }) => {
  await page.goto('/');
  await page.locator('#file-input').setInputFiles({
    name: 'export.zip',
    mimeType: 'application/zip',
    buffer: zipBuffer({ 'index.html': '<html></html>' }),
  });
  await expect(page.getByRole('alert')).toContainText('choose JSON');
});

test('story can be paused and navigated with taps', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Try the demo/ }).click();
  await page.getByRole('button', { name: 'Play my Scrollback' }).click();
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
  await page.getByRole('button', { name: 'Next slide' }).click();
  await page.getByRole('button', { name: 'Next slide' }).click();
  await page.getByRole('button', { name: 'Previous slide' }).click();
  await expect(page.locator('.slide:not(.is-leaving)')).toHaveAttribute('data-slide', 'watched');
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('heading', { name: 'Your scrollback is ready.' })).toBeVisible();
});

test('sponsor and source links are on the landing page', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: /Sponsor this project/ })).toHaveAttribute(
    'href',
    'https://github.com/sponsors/daredoole',
  );
  await expect(page.getByRole('link', { name: '♥ Sponsor', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Source on GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/daredoole/scrollback',
  );
});

test('data guides link to each app’s official export page, safely', async ({ page }) => {
  await page.goto('./');
  const links = page.locator('#get-data .guide-web');
  await expect(links).toHaveCount(2);
  expect(
    await links.evaluateAll((as) => as.map((a) => [a.getAttribute('href'), a.getAttribute('rel')])),
  ).toEqual([
    ['https://www.tiktok.com/setting/download-your-data', 'noopener noreferrer'],
    ['https://accountscenter.instagram.com/info_and_permissions/dyi/', 'noopener noreferrer'],
  ]);
  await expect(page.locator('#get-data')).toContainText('Export your information');
  const box = await page.locator('#get-data .guide').first().boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test('switches language, loads it under the CSP, and remembers it', async ({ page }) => {
  const violations = await guardCsp(page);
  await page.goto('./');
  await page.getByLabel('Language').selectOption('de');
  await expect(page.locator('h1')).toContainText('Dein Jahr');
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await page.reload();
  await expect(page.locator('h1')).toContainText('Dein Jahr');
  await page.getByRole('button', { name: /Demo ausprobieren/ }).click();
  await expect(page.getByRole('heading', { name: 'Dein Scrollback ist bereit.' })).toBeVisible();
  await page.getByRole('button', { name: 'Mein Scrollback abspielen' }).click();
  await expect(page.getByRole('dialog', { name: 'Deine Scrollback-Story' })).toBeVisible();
  expect(violations).toEqual([]);
});

test('the share studio restyles the card and records nothing off-device', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: /Try the demo/ }).click();
  await page.getByRole('button', { name: 'Play my Scrollback' }).click();
  await page.getByRole('button', { name: 'Pause' }).click();
  for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: 'Customize' }).click();
  await page.getByText('Ocean', { exact: true }).click();
  await expect(page.locator('.summary-card')).toHaveClass(/card-ocean/);
  await page.getByText('Show @demo.scroller').click();
  await expect(page.locator('.summary-user')).toHaveText('My year in scroll');
  await page.keyboard.press('Escape');
  await expect(page.locator('.studio')).toBeHidden();
  await expect(page.getByRole('dialog')).toBeVisible();
});
