/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';

/**
 * Strict Content-Security-Policy injected into production builds only (the dev
 * server needs a websocket for hot reload). `connect-src 'none'` is the privacy
 * guarantee: the page is technically unable to send your data anywhere.
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-src 'none'",
  "worker-src 'self'",
  'media-src blob:',
  "manifest-src 'self'",
  // No code path builds HTML from strings, so the DOM XSS sinks can be locked off entirely.
  "require-trusted-types-for 'script'",
  'trusted-types scrollback-workers',
].join('; ');

function productionHtml(): Plugin {
  // Social previews need an absolute image URL; CI passes the Pages URL in.
  const siteUrl = process.env.SITE_URL;
  const site = siteUrl ? new URL(siteUrl.replace(/\/?$/, '/')).href : undefined;
  return {
    name: 'scrollback-production-html',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        if (site) {
          // Keep Search Console ownership verification out of forks and local builds.
          if (site === 'https://daredoole.github.io/scrollback/') {
            const fileName = 'google5e6df9bee8cf9584.html';
            this.emitFile({
              type: 'asset',
              fileName,
              source: `google-site-verification: ${fileName}`,
            });
          }
          const location = site.replaceAll('&', '&amp;');
          this.emitFile({
            type: 'asset',
            fileName: 'sitemap.xml',
            source: `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${location}</loc></url>
</urlset>
`,
          });
        }
        const assets = [
          'favicon.svg',
          'site.webmanifest',
          'apple-touch-icon.png',
          'icon-192.png',
          'icon-512.png',
          ...Object.keys(bundle).filter((file) => /\.(html|css|js|woff2)$/.test(file)),
        ];
        const hash = createHash('sha256');
        for (const name of assets) {
          const file = bundle[name];
          hash.update(
            file
              ? file.type === 'chunk'
                ? file.code
                : file.source
              : readFileSync('public/' + name),
          );
        }
        const source = readFileSync('offline.template.js', 'utf8')
          .replace('__ASSETS__.map', JSON.stringify(assets) + '.map')
          .replace('__VERSION__', hash.digest('hex'));
        this.emitFile({ type: 'asset', fileName: 'offline.js', source });
      },
    },
    transformIndexHtml(html) {
      let out = html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
      );
      if (site) {
        out = out
          .replaceAll('content="og.jpg"', `content="${new URL('og.jpg', site).href}"`)
          .replace(
            '<meta property="og:type" content="website" />',
            `<meta property="og:type" content="website" />\n    <meta property="og:url" content="${site}" />\n    <link rel="canonical" href="${site}" />`,
          );
      }
      return out;
    },
  };
}

export default defineConfig({
  // Relative base so the build works on any GitHub Pages repo path.
  base: './',
  plugins: [productionHtml()],
  build: {
    target: 'es2022',
    modulePreload: { polyfill: false },
    sourcemap: true,
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['tests/setup.ts'],
    include: ['tests/**/*.test.ts'],
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.d.ts'],
      reporter: ['text', 'html', 'lcov', 'json-summary'],
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
});
