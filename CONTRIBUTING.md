# Contributing to Scrollback

Thanks for helping! A few ground rules keep Scrollback private and reliable.

## Principles

1. **No network, ever.** Don't add analytics, remote fonts, CDNs, or `fetch` calls. The production CSP (`connect-src 'none'`) and the e2e test will fail if you do.
2. **Never commit real exports.** Test fixtures must be synthetic. When reporting a new export layout, share file names and record _shapes_ with placeholder values.
3. **Text is untrusted.** Render export content with `textContent` (the `h()` helper does this), never `innerHTML`.
4. **Coverage stays at 100%.** Every new branch needs a test; CI enforces the threshold.

## Workflow

Use the Node version in `.nvmrc` (currently 22). Before your first commit, run
`git var GIT_AUTHOR_IDENT` in this checkout. Check that the email matches a verified
address on your GitHub account or your GitHub-provided private commit address.
If it differs, set `git config --local user.email "YOUR_COMMIT_EMAIL"` here.

```bash
npm ci
npm run dev
npm run check      # must pass before you open a PR
npm run test:e2e   # for UI changes
```

## Adding support for a new export layout

- **TikTok:** add the section alias to `SECTIONS` in `src/parsers/tiktok.ts` (and `TXT_FILES` for TXT).
- **Instagram:** add the file pattern to `FILES` in `src/parsers/instagram.ts`; records are extracted generically.
- Add a trimmed, synthetic fixture under `tests/fixtures/` and a test that exercises it.
- Document the new file in `docs/DATA_FORMATS.md`.

## Adding a slide

Slides are plain data: add a descriptor in `src/ui/slides.ts` (only when the data exists), reuse a `Visual`
type or add one in `src/ui/render.ts`, and cover both its presence and absence in `tests/slides.test.ts`.
