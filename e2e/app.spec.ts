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
  expect(csp).toContain('media-src blob:');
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
  await page.locator('.slide-preview .btn-primary').click();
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
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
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
  await expect(page.locator('.summary-user')).toHaveText('My year in scroll');
  await expect(page.locator('.summary-top')).toHaveCount(0);
  await page.getByText('Show @demo.scroller').click();
  await expect(page.locator('.summary-user')).toHaveText('@demo.scroller');
  await page.keyboard.press('Escape');
  await expect(page.locator('.studio')).toBeHidden();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('explore a day and return to the story picker', async ({ page }) => {
  const external = await guardNetwork(page);
  await page.goto('/');
  await page.getByRole('button', { name: /Try the demo/ }).click();
  await page.getByRole('button', { name: 'Explore' }).click();
  await page.getByLabel('Platform', { exact: true }).selectOption({ label: 'Instagram' });
  await page.locator('.x-grid button').first().click();
  await expect(page.locator('.x-grid button').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.explore aside dd')).toHaveCount(7);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: /Back$/ }).click();
  await expect(page.getByRole('button', { name: 'Play my Scrollback' })).toBeVisible();
  expect(external).toEqual([]);
});

test('video bestie is optional and keyboard accessible', async ({ page }) => {
  await page.goto('/');
  const toggle = page.getByRole('switch', { name: 'Find my video bestie' });
  await expect(toggle).not.toBeChecked();
  await expect(toggle).toHaveAccessibleDescription(/one-on-one DMs/);
  const chooser = () => {
    opened = true;
  };
  let opened = false;
  page.on('filechooser', chooser);
  await page.locator('#dropzone #dm-title').click();
  await expect(toggle).toBeChecked();
  await toggle.press('Space');
  expect(opened).toBe(false);
  page.off('filechooser', chooser);
  const picker = page.waitForEvent('filechooser');
  await page.locator('.dz-title').click();
  expect(await (await picker).element().getAttribute('id')).toBe('file-input');
  await expect(toggle).not.toBeChecked();
});

test('dashboard tabs, calendar, CSV and private summaries work together', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-action=demo]').first().click();
  await page.locator('[data-action=explore]').click();
  for (const name of ['Daily activity', 'Watch sessions', 'Creators', 'Insights', 'Privacy']) {
    await page.locator('.lab-nav').getByText(name, { exact: true }).click();
    await expect(page.locator('.lab-nav [aria-pressed=true]')).toHaveText(name);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await page.getByText('Save totals on this device').click();
  await expect(page.locator('.explore pre')).toContainText('Both apps');
  const pending = page.waitForEvent('download');
  await page.getByText('↓ CSV').click();
  await page.locator('.slide-preview .btn-primary').click();
  expect((await pending).suggestedFilename()).toBe('scrollback.csv');
  await page.getByText('Clear my data').click();
  await expect(page.locator('#landing')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('scrollback.totals'))).toBeNull();
});

test('cached shell imports a synthetic export offline', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Check offline emulation in Chromium');
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await page.locator('#file-input').setInputFiles({
    name: 'user_data.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(tiktokExport)),
  });
  await expect(page.locator('[data-action=explore]')).toBeVisible();
});

test('slide PNG shows a cancellable preview before downloading', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-action=demo]').first().click();
  await page.locator('[data-action=play]').click();
  const save = page.locator('[aria-label$="PNG"]');
  await save.click();
  const preview = page.locator('.slide-preview');
  await expect(preview.locator('canvas')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(preview).toHaveCount(0);
  await save.click();
  const pending = page.waitForEvent('download');
  await preview.getByRole('button', { name: 'Save image' }).click();
  expect((await pending).suggestedFilename()).toBe('scrollback-intro.png');
});

test('rhythm, cross-year comparisons and replay work on the demo', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-action=demo]').first().click();
  await page.locator('[data-action=explore]').click();
  await expect(page.locator('.pulse button')).toHaveCount(24);
  await page.locator('.lab-nav button').last().click();
  await expect(page.locator('.period-result article')).toHaveCount(2);
  await page.locator('.periods summary').click();
  await page.locator('.periods details input[type=number]').fill('42');
  await expect(page.locator('.periods output')).toContainText('Adjusted');
  await page.locator('.lab-nav button').nth(2).click();
  await page.locator('.scrub button').click();
  await expect(page.locator('.scrub button')).toHaveText('Pause');
  await page.locator('.lab-nav button').nth(4).click();
  await page.locator('.mix-chart summary').first().click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test.describe('Accessible charts', () => {
  test.use({ timezoneId: 'UTC' });
  test('hourly graph keeps its layout and announces keyboard selection', async ({ page }, info) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.setFixedTime(new Date('2026-08-01T12:00:00Z'));
    await page.goto('./');
    await page.locator('[data-action=demo]').first().click();
    await page.locator('[data-action=explore]').click();
    const pulse = page.locator('.pulse');
    await pulse.getByRole('button').first().focus();
    await page.keyboard.press('ArrowRight');
    const hour = pulse.getByRole('button', { pressed: true });
    await expect(hour).toBeFocused();
    await expect(hour).toHaveAccessibleName(/TikTok.*Instagram/);
    await expect(page.locator('.rhythm output')).toHaveText(
      (await hour.getAttribute('aria-label'))!,
    );
    if (info.project.name === 'desktop' && process.platform === 'linux')
      await expect(pulse).toHaveScreenshot('hours.png', { maxDiffPixelRatio: 0.015 });
    await page.locator('.lab-nav button').last().click();
    await page.locator('.friend-card input').fill('142');
    await page.locator('.friend-card button').click();
    await expect(page.getByRole('dialog', { name: /personal details/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.friend-card button')).toBeFocused();
  });
});

test.describe('Local screen time checks', () => {
  test.use({ timezoneId: 'America/New_York' });
  test('reviews partial imports and respects 23 and 25 hour days', async ({ page }) => {
    await page.goto('./');
    await page.locator('#file-input').setInputFiles({
      name: 'test.zip',
      mimeType: 'application/zip',
      buffer: zipBuffer({
        'user_data.json': JSON.stringify(tiktokExport),
        'videos_watched.json': '{',
      }),
    });
    await page.locator('.import-report summary').click();
    await expect(page.locator('.import-report')).toContainText('Invalid JSON');
    await expect(page.locator('.import-report')).not.toContainText('sourdough');
    await page.locator('[data-action=explore]').click();
    await page.locator('.lab-nav button').nth(2).click();
    await page.locator('.days-check summary').click();
    const panel = page.locator('.days-check');
    const date = panel.locator('input[type=date]');
    const input = panel.locator('input[type=number]');
    await date.fill('2025-03-09');
    await expect(input).toHaveAttribute('max', '1380');
    await date.fill('2025-11-02');
    await expect(input).toHaveAttribute('max', '1500');
    await input.fill('10');
    await panel.locator('button[type=submit]').click();
    await expect(panel.locator('output')).toContainText('10 min');
    await page.locator('.x-controls select').last().selectOption({ index: 1 });
    await expect(page.locator('.days-check article')).toHaveCount(0);
  });
});

test('partial watch history and rapid repeats stay visible through the recap', async ({ page }) => {
  await page.goto('./');
  const rows = Array.from({ length: 20 }, (_, i) => ({
    timestamp: Date.UTC(2025, 8, 1, 12) / 1000 + i * 3,
    label_values: [
      { label: 'URL', value: 'https://www.instagram.com/reel/' + Math.max(2, i) + '/' },
    ],
  }));
  await page.locator('#file-input').setInputFiles({
    name: 'videos_watched.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(rows)),
  });
  await expect(page.locator('.window-warning')).toContainText('Partial history · 1 day');
  await page.locator('[data-action=explore]').click();
  await page.locator('.lab-nav button').nth(2).click();
  await expect(page.locator('.estimate')).toContainText('Limited timing data');
  await page.locator('.watch-signals summary').click();
  await expect(page.locator('.watch-signals dd')).toHaveText([
    '20',
    '20',
    '18',
    '2',
    '0',
    '0',
    '0',
  ]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('.x-controls button').first().click();
  await page.locator('[data-action=play]').click();
  await page.locator('[data-action=pause]').click();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.slide:not(.is-leaving)')).toContainText('Recorded views');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.slide:not(.is-leaving)')).toContainText('Limited timing data');
});

test.describe('search visibility', () => {
  test.use({ javaScriptEnabled: false });

  test('serves the recap description and guides without JavaScript', async ({ page }) => {
    await page.goto('./');
    await expect(page).toHaveTitle(/TikTok Wrapped.*Instagram Reels.*Scrollback/);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      /watch history/,
    );
    await expect(page.locator('#get-data h2')).toContainText('TikTok or Instagram');
    await expect(page.locator('#faq')).toContainText('TikTok Wrapped');
    const schema = await page.locator('script[type="application/ld+json"]').textContent();
    expect(JSON.parse(schema!)).toMatchObject({ '@type': 'WebApplication', name: 'Scrollback' });
  });
});

test('year rollover shows the full activity chart and keeps the story inside its frame', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const VideoList = ['2024-07-05', '2024-10-11', '2024-10-11', '2025-01-01'].map((date, i) => ({
    Date: date + ' 12:00:0' + i,
  }));
  await page.locator('#file-input').setInputFiles({
    name: 'user_data_tiktok.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        Activity: { 'Video Browsing History': { VideoList } },
        Profile: { 'Profile Information': { ProfileMap: { userName: 'long_sample_name_42' } } },
      }),
    ),
  });
  await expect(page.locator('#scope-2024')).toBeChecked();
  await page.locator('[data-action=explore]').click();
  await page.locator('.lab-nav button').nth(1).click();
  await expect(page.locator('.annual button')).toHaveCount(366);
  expect(
    await page.locator('.annual').evaluate((el) => el.scrollWidth <= el.parentElement!.clientWidth),
  ).toBe(true);
  await expect(page.locator('.x-calendar strong')).toHaveText('2');
  await page.locator('.x-controls button').click();
  await page.locator('[data-action=play]').click();
  const slide = page.locator('.slide:not(.is-leaving)');
  await expect(slide.locator('.big-text')).toContainText('long_sample_name_42');
  const fits = () =>
    slide.evaluate(
      (el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1,
    );
  expect(await fits()).toBe(true);
  for (let i = 0; i < 20 && (await slide.getAttribute('data-slide')) !== 'peak-day'; i++)
    await page.keyboard.press('ArrowRight');
  await expect(slide).toHaveAttribute('data-slide', 'peak-day');
  expect(await fits()).toBe(true);
});
