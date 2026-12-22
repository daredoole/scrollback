<div align="center">

<img src="public/favicon.svg" width="72" alt="" />

# Scrollback

**Your year in scroll.** A beautiful, private Wrapped for your **TikTok** and **Instagram Reels** data.

Drop in your data export and get a story-style recap: how much you watched, when you scrolled,
your top creators, your rewatched videos, your scroll personality, and a share card made for posting.
**Everything runs in your browser. Nothing is uploaded, ever.**

[![CI](../../actions/workflows/ci.yml/badge.svg)](../../actions/workflows/ci.yml)
[![Deploy](../../actions/workflows/deploy.yml/badge.svg)](../../actions/workflows/deploy.yml)
![Coverage 100%](https://img.shields.io/badge/coverage-100%25-brightgreen)
![License MIT](https://img.shields.io/badge/license-MIT-blue)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/daredoole/scrollback/badge)](https://scorecard.dev/viewer/?uri=github.com/daredoole/scrollback)
[![Sponsor](https://img.shields.io/badge/sponsor-%E2%99%A5-ff3d8b?logo=githubsponsors)](https://github.com/sponsors/daredoole)

**[Open Scrollback →](https://daredoole.github.io/scrollback/)** · **[♥ Sponsor this project](https://github.com/sponsors/daredoole)**

<img src="docs/screenshots/landing.jpg" alt="Scrollback landing page" width="860" />

<table>
  <tr>
    <td><img src="docs/screenshots/slide-watched.jpg" alt="Videos watched slide" width="180" /></td>
    <td><img src="docs/screenshots/slide-hour.jpg" alt="Golden hour slide" width="180" /></td>
    <td><img src="docs/screenshots/slide-follow-back.jpg" alt="Follow-back report slide" width="180" /></td>
    <td><img src="docs/screenshots/slide-persona.jpg" alt="Scroll personality slide" width="180" /></td>
    <td><img src="docs/screenshots/slide-summary.jpg" alt="Summary card" width="180" /></td>
  </tr>
</table>

</div>

## Features

- **TikTok + Instagram Reels:** upload either export, or both at once for a combined story with a platform split.
- **Story player:** full-screen slides with progress bars, tap or swipe to navigate, hold to pause, and full keyboard support (`←` `→` `Space` `Esc`).
- **Up to 21 slides:** videos watched, estimated watch time, distance scrolled, golden hour, favorite weekday, peak month, biggest day and longest session, streaks, likes/saves/shares/comments, top creators, your video bestie (opt-in), the video you rewatched most, top searches, hashtags, comment emoji vibe, platform split, the topics the algorithm thinks you like, a follow-back report, and your **scroll personality** (16 archetypes, each with the exact number that decided it).
- **Roasts:** a cheeky one-liner on most slides, chosen only from that slide's own number.
- **Share studio** lets you choose a palette, background, typeface, up to four stats and an optional top list. Names and lists start hidden. Preview the finished image before copying, sharing or saving it in portrait (1080×1920), square (1080×1080) or landscape (1920×1080).
- **Video export** records a vertical highlight reel locally in MP4 or WebM. Choose the scenes and optionally add synthesized music. Review the finished video before sharing.
- **Five languages:** English, Español, Português, Français and Deutsch, with numbers, dates and hours in local formats. Everything is translated except the step-by-step export guides, which quote the apps' English menu names; a translated note says so.
- **Folders too:** drop or pick an already-unzipped export folder.
- **Explore** provides local date filters, daily and hourly heatmaps, monthly estimates, creator rankings, session history, year comparisons and aggregate CSV downloads. The demo includes two years. Save individual calendar, weekday-by-hour and monthly charts as PNGs. Check the preview before saving an image or CSV.
- **Compare** shows two date ranges using the same app filter. Enter measured minutes for the first period to model the second using the same ratio. This scenario leaves the original estimates intact. Device time may include messaging, posting and other activity. To compare with a friend, enter their view count for the second period. The image labels your total A and theirs B.
- **Daily rhythm** shows counts by local hour and the median times of the first and last views on active days. These times describe viewing activity, not sleep. Explore also highlights the busiest seven consecutive calendar days and lets you replay the longest session.
- **Import report** shows selected file count, processed bytes, duplicates, rejected activity rows and retained counts by platform and activity type. Problem counts distinguish invalid JSON, unreadable files, format mismatches and size limits. A dash indicates no matching records. A malformed file or unrecognized section may contain an unknown number of additional rows.
- **Insights** compares the last two 28-day periods ending on the last recorded view in the selection. Both periods need 14 active days overall and at least 7 per participating app. Skipped files suppress this comparison. Mean and median views per active day exclude days without recorded views.
- **Watch sessions → Check individual days** compares the merged local viewing intervals to minutes you enter from Screen Time or Digital Wellbeing. The total difference is the estimate minus the device reading. The mean absolute difference averages the magnitude of each daily difference, so high and low days cannot cancel. Explicit zeros count and omitted dates are excluded. Once at least three entered dates have positive estimated viewing time, a separate scenario scales the selected total by summed device minutes divided by summed estimates on those dates. This assumes those days represent the selection. It never replaces the story estimate. Entries remain in memory until you change filters or leave Explore. Device totals may also include messaging and posting.
- **Partial imports** keep readable records when another file or archive entry fails. A warning also appears when a recognized activity section contains records but none can be parsed. A missing section or a partially changed format can still go undetected.
- **Story controls** let you jump between slides, change speed, enable a locally synthesized soundtrack or save a highlight as a PNG. Individual highlights can show identifying text from the current slide. Summary cards start anonymous.
- **Offline access** caches the application files after a production visit. Import parsing runs in a cancellable worker on supported browsers.
- **Year picker:** relive any year in your export, or all time.
- **Handles huge exports:** a custom lazy ZIP reader (with ZIP64) reads only the JSON it needs, so multi-gigabyte Instagram exports full of media are fine.
- **Robust parsing:** old and new TikTok key names, the legacy TikTok TXT export, both Instagram JSON shapes (`string_map_data` and `label_values`), and repair of Instagram's broken emoji encoding.
- **Accessible:** semantic HTML, a dialog role for the story, a pause control, visible focus, a screen-reader slide counter, and `prefers-reduced-motion` support.
- **Small:** a compact JavaScript entry with separate language and import bundles, no framework, one self-hosted font and one runtime dependency ([fflate](https://github.com/101arrowz/fflate)).

## Privacy

Scrollback is a static site with no backend.

- Your files are read with the browser's File API and processed in memory. They are never uploaded.
- The production build ships a strict **Content-Security-Policy** with `connect-src 'none'`, which blocks page fetches, XHR and WebSocket connections. The offline worker downloads only the static application files listed at build time. An end-to-end test verifies this on every change.
- Explore → Privacy can save selected dates, app and view totals on this device. Clear my data removes those totals and unloads the current import. The app cache and language preference remain.
- There are no analytics, cookies, trackers, third-party fonts or CDNs, and no secrets or API keys in the repo.
- Free-text from your export (comments, searches) is only ever inserted with `textContent`, never as HTML.
- Trusted Types are enforced, so the browser refuses any HTML injection at all; links from your export are limited to `http(s)`.
- Every CI action is pinned to a commit SHA; CodeQL, Dependabot, secret scanning and OpenSSF Scorecard run continuously.

See the full **[security and privacy audit](docs/SECURITY_AUDIT.md)**.

## Get your data

| App           | Where                                                                                                                                                                                                                    | Format                                               |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| **TikTok**    | Profile → ☰ → Settings and privacy → Account → Download your data → select all → _Request data_ ([web](https://www.tiktok.com/setting/download-your-data))                                                              | **JSON** (TXT also works)                            |
| **Instagram** | Settings → Meta Account (older: Accounts Center) → Your information and permissions → Export your information → Create export → Export to device ([web](https://accountscenter.instagram.com/info_and_permissions/dyi/)) | **JSON**, _All time_, all information, media _Lower_ |

|           | Usually ready          | Can take                                   | Download within |
| --------- | ---------------------- | ------------------------------------------ | --------------- |
| TikTok    | Minutes to a few hours | A few days for big accounts                | About 4 days    |
| Instagram | Minutes to a day       | Up to 30 days (Instagram’s stated maximum) | 4 days          |

Upload the `.zip` exactly as downloaded. If Instagram splits your export into several parts, drop them all in together. Menu names were checked in December 2026; both apps rename them often.
See [docs/DATA_FORMATS.md](docs/DATA_FORMATS.md) for the files Scrollback reads.

## How accurate is it?

Scrollback counts exactly what your export contains, and tells you what it doesn't contain:

- **Instagram exports only a short window of watch history**, so Reels watch counts are partial. Likes, saves,
  comments and searches go back much further. The ready screen shows each export's watch-history range.
- **TikTok's watch history depth varies.** If it covers only part of the year you pick, the story says so.
- Times are shown in your browser's time zone; exports store UTC.
- Instagram labels written in other languages are understood (English, Spanish, Portuguese, French, German,
  Italian, Turkish, plus language-independent fallbacks).

## How the numbers work

| Metric            | Method                                                                                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Watch time        | Estimated from each app’s timestamps. Intervals are clipped to the selected dates and overlaps count once. See the model below.                        |
| Distance scrolled | One swipe ≈ one phone-screen height (15 cm).                                                                                                           |
| Times of day      | Exports are in UTC; Scrollback shows them in your browser's time zone.                                                                                 |
| Personality       | Ordered rules over night/early/lunch/weekend share, longest session, and save/social/search rates. See [`src/stats/persona.ts`](src/stats/persona.ts). |

### Watch history and timing warnings

Scrollback marks watch history as partial when an app’s first and last recorded views span fewer than 300 calendar days in the recap. The span includes days without views. Longer spans can also contain gaps. We never project a short history across a full year.

Explore → Watch sessions → View history and repeats compares each linked view with the preceding record for that video in the same app. It separates repeat gaps of up to five seconds, more than five seconds but less than 30 minutes, and 30 minutes or more. The story ranks visits using 30-minute windows anchored to the start of each visit. Neither measure proves that someone intentionally replayed a video.

A timing warning appears for an app with at least 20 views when at least 20% are additional records at identical timestamps, or at least 20 linked views when at least 10% repeat within five seconds. These thresholds are heuristics. Unlinked views are excluded from repeat counts. Rapid repeats stay in the totals and the time estimator still assigns one interval per app per timestamp.

### How Scrollback estimates watch time

The [viewing model](src/stats/viewing.ts) uses each app’s full imported history before applying date filters. At 20 or more positive gaps of up to 180 seconds, the typical final view uses the lower median (2–60 seconds), and the fallback cap uses three times the lower 75th percentile (30–180 seconds). With less data these default to 20 and 180 seconds. The fallback starts a new session after a gap exceeding four times the cap, bounded to 3–10 minutes.

For ungrouped histories with at least 201 views, 20 short gaps and 10 gaps of at least three minutes, Scrollback tries to learn the break and cap from that app’s history. The [gap model](src/stats/gap-model.ts) fits two Gaussian components to binned log gaps in seconds. It looks for the point where a break becomes more likely than a feed transition. It uses the last whole second before that crossing as the session threshold (60–600 seconds). Full credit ends where the feed component’s weight drops below 75%, subject to a three-minute maximum and a limit of two thirds of the session threshold. Weak, overlapping or implausible fits fall back to the pace rule. These choices are heuristics. The weights do not measure confidence in the resulting hours.

Each view contributes the time until the next view up to the cap. Beyond the cap, estimated time decreases linearly toward a typical final view at the session threshold. Each timestamp contributes at most one interval, even when several views share it. Time is split at local date boundaries. Each app has its own sessions, so adding session durations across apps can exceed the combined total.

If at least half the views for an app repeat a timestamp and there are at least 20 short positive gaps, the history may have been logged in groups. For that app we use a ten-minute session threshold. A group with two or more views shares one interval capped at five minutes. Single views keep their usual cap. This rule never multiplies the duration by the number of rows.

A like, save or share with the same video ID and platform can extend the interval to the latest matching action within 180 seconds, before the next view. We skip grouped histories and ambiguous simultaneous starts. This is evidence of interaction, not proof of continuous playback. Explore → Watch sessions shows the timing method, matching views and extensions. A filter changes the displayed totals without refitting the model.

The range varies the final view and cap together by ±50%, keeping the same session threshold and a maximum of 180 seconds for a single view or 300 seconds for a group. It shows sensitivity to those assumptions. It cannot bound missing history or measure actual playback. The optional device comparison stays in memory and leaves the estimate unchanged because device time includes other activities.

Year-over-year changes require matching platforms, at least ten active viewing days per platform each year, first and last viewing dates within seven calendar days of their counterparts, and no skipped files. A partial import also suppresses follow-back claims. These checks cannot detect every gap.

### Measured playback check

The [KuaiRand-1K dataset](https://github.com/chongminggao/KuaiRand) from Gao et al. includes timestamped Kuaishou impressions with recorded play durations. We used the first standard log to investigate errors and reserved the second for a later-date check. The periods can contain the same people. These results apply to this dataset only. They do not establish accuracy for TikTok or Instagram.

| Standard log   | Users | Positive plays | Median absolute percentage error, 1.0.0 |  1.1.0 |  1.1.1 |
| -------------- | ----: | -------------: | --------------------------------------: | -----: | -----: |
| April 8–21     |   983 |      4,016,951 |                                  22.50% | 24.09% | 16.81% |
| April 22–May 8 | 1,000 |      5,357,818 |                                  20.30% | 21.70% | 16.14% |

For each user we retained entries with positive play time, estimated one app from timestamps alone, and compared its total with the sum of recorded milliseconds. We used the median of each person’s absolute error divided by their measured time. This tests the estimator independently of export parsing. The later log had 4,313,563 repeated timestamps. The grouped rule applied to 974 users. The combined estimate with the current model was 2.37% below the measured total, but errors in opposite directions can cancel. Only 454 of 1,000 measured totals fell between the two sensitivity scenarios.

The current model retained the median errors shown for 1.1.1 in both logs. These logs contain no matched interaction signals for the estimator and most users have grouped timestamps. They provide little evidence about personalized cutoffs on TikTok.

The benchmark also applies the 105-second cutoff from [Zannettou et al., CHI 2024](https://arxiv.org/pdf/2301.04945#page=7) to the same logs. It sums consecutive gaps up to and including 105 seconds and assigns no time to session-ending views. We use the published threshold without fitting it again. Median absolute percentage error was 81.42% in the first log and 80.11% in the second. About 80% of the plays in each log shared a timestamp with the previous play for that user, so most gaps contributed zero. These results illustrate a limitation of using that cutoff on grouped records. They cannot establish which method is closer for an individual TikTok export.

To reproduce, download the two standard interaction CSVs from the [KuaiRand-1K mirror](https://huggingface.co/datasets/numberbeat6/kuairand/tree/main) ([original dataset](https://zenodo.org/records/10439422)). Run the following from the repository after installing dependencies. The script reads local numeric CSV files and prints aggregate metrics for the fixed 1.0 model, the 105-second cutoff and the checked-out estimator. To reproduce 1.1.0, run the same script in a checkout of that tag.

```sh
node scripts/benchmark-viewing.mjs /path/to/log_standard_4_08_to_4_21_1k.csv
node scripts/benchmark-viewing.mjs /path/to/log_standard_4_22_to_5_08_1k.csv
```

## Development

Requires Node 22+ (CI uses the version in `.nvmrc`).

```bash
npm install
npm run dev            # http://localhost:5173 (no CSP in dev, for hot reload)
npm run check          # lint + typecheck + unit tests with 100% coverage + build
npm run test:e2e       # Playwright against the production build (Chrome, Firefox, WebKit; desktop + mobile)
npm run build          # static site in dist/
npm run preview        # in another terminal, run node scripts/stress-import.mjs for a million synthetic views
```

The first time you run e2e tests locally: `npx playwright install --with-deps chromium firefox webkit`.

### Testing

- **Unit and integration** (Vitest + jsdom): Regression tests with a **100% statements / branches / functions / lines** threshold enforced in CI. Covers the ZIP reader (including hand-built ZIP64 archives), both parsers with realistic fixtures, stats, slides, rendering, the story player (timers, keyboard, tap, hold, swipe), the share card (mock canvas), and the whole app flow against the real `index.html`.
- **End-to-end** (Playwright in Chrome, Pixel 7, Firefox, Safari/WebKit and iPhone 15): the CSP is present, blocks `fetch` and HTML injection, no CSP violation occurs, the demo plays through to a downloadable PNG, a real ZIP upload works, the HTML-export error appears, controls work, and no request ever leaves the origin, plus language switching and the share studio.

### Project structure

```
src/
  lib/zip.ts             lazy ZIP/ZIP64 reader over Blob slices
  lib/text.ts            mojibake repair, word/emoji extraction
  parsers/tiktok.ts      TikTok JSON + TXT
  parsers/instagram.ts   Instagram JSON (both shapes)
  parsers/index.ts       file routing, dedupe, friendly errors
  stats/compute.ts       sessions, streaks, distributions, rankings
  stats/persona.ts       16 scroll personalities and why each was picked
  i18n/                  typed message catalogs (en is the source; others must match)
  ui/slides.ts           stats → slide descriptors (pure data)
  ui/render.ts           slide descriptors → DOM
  ui/story.ts            story player
  ui/share.ts            1080×1920 share card and studio options (canvas)
  ui/video.ts            story video export (canvas + MediaRecorder)
  ui/roasts.ts           one-liners keyed to each slide's number
  app.ts                 landing → ready → story controller
  demo.ts                seeded demo data generator
```

## Deploy your own

1. Fork this repo (any name works because the build uses relative paths).
2. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
3. Push to `main`. The [deploy workflow](.github/workflows/deploy.yml) runs the full check (lint, types, 100% coverage) and the Playwright e2e suite before it builds and publishes, and it sets the canonical URL, social preview URLs and `sitemap.xml` automatically.

For another static host, run `SITE_URL=https://example.org/scrollback/ npm run build` with your public URL and publish `dist/`. Submit the deployed `sitemap.xml` in Google Search Console. On a project subpath, only the host’s root `/robots.txt` controls crawling. For an even stronger guarantee, also send the CSP from [`vite.config.ts`](vite.config.ts) as an HTTP header.

## Contributing

Found an export layout Scrollback doesn't understand? Please open an issue using the
_My export isn't recognized_ template. Share **file names and record shapes only, never your actual data**.
See [CONTRIBUTING.md](CONTRIBUTING.md).

## Support the project

Scrollback is free, has no ads and never will. If it made you smile, **[sponsor it on GitHub](https://github.com/sponsors/daredoole)**. ♥

## License and disclaimer

[MIT](LICENSE). Scrollback is an independent project and is **not affiliated with, endorsed by, or sponsored by
TikTok, ByteDance, Instagram, or Meta**. All trademarks belong to their owners.
