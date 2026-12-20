# Security and privacy audit

**Date:** 2026-12-20 · **Commit audited:** the commit that adds this file · **Scope:** everything in this repository
(application code, build configuration, GitHub Actions, repository settings).

> **What this is, and isn't.** This is a documented review combining manual code review with independent
> automated scanners and GitHub's own security services. It is **not** a paid third-party penetration test.
> If you need that assurance, the threat model and findings below are a good brief for an outside firm.

## Threat model

Scrollback processes highly personal data (viewing history, searches, comments) from files the visitor
chooses. The assets to protect are that data and the visitor's browser session.

| Threat                                      | Why it matters                                                              | Primary control                                                                                 |
| ------------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Data exfiltration                           | The data must never leave the device                                        | No backend; CSP `connect-src 'none'`, `form-action 'none'`, no third-party resources            |
| XSS from file contents                      | Comments, searches and links are attacker-controllable if a file is crafted | Text only via `textContent`; Trusted Types enforced; URL allow-list                             |
| Malicious archive (ZIP bomb, corrupt ZIP64) | Could hang or crash the tab                                                 | Per-entry 512 MB and total 2 GB decompression caps; strict header validation                    |
| Prototype pollution                         | Keys come from the file                                                     | Null-prototype objects for parsed key/value data                                                |
| Supply-chain compromise                     | A dependency or CI action could inject code into the site                   | One runtime dependency; actions pinned to commit SHAs; Dependabot, dependency review, Scorecard |
| Leaked secrets                              | A token in the repo could compromise the account                            | No secrets exist; Gitleaks clean; secret scanning with push protection on                       |

## Findings

| #   | Severity | Finding                                                                                                                                                                     | Status                                                                                                                    |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 1   | Medium   | The "Watch it again" link used the export's URL as-is, so a crafted file could create a `javascript:` link. CSP already blocked execution, but the link should never exist. | **Fixed:** URLs are reduced to `http(s)` at parse time (`src/lib/url.ts`) and re-checked at render time.                  |
| 2   | Low      | `Math.min(...arr)` on very large histories (300k+ rows) could throw a stack overflow and break the upload.                                                                  | **Fixed:** loop-based `span()`; tested with 300k rows.                                                                    |
| 3   | Low      | No cap on _total_ decompressed bytes across entries (self-inflicted DoS only).                                                                                              | **Fixed:** 2 GB total cap.                                                                                                |
| 4   | Low      | TXT parser built objects with a normal prototype from file keys. Not exploitable (`__proto__ = "string"` is ignored), but fragile.                                          | **Fixed:** `Object.create(null)`; regression test.                                                                        |
| 5   | Low      | CI actions referenced by mutable tags.                                                                                                                                      | **Fixed:** pinned to full commit SHAs, `persist-credentials: false`, least-privilege `permissions`.                       |
| 6   | Info     | CSP could be stricter.                                                                                                                                                      | **Fixed:** added `require-trusted-types-for 'script'`, `trusted-types 'none'`, `media-src 'none'`, `manifest-src 'self'`. |

### Accuracy findings (correctness, not security)

| Finding                                                                                           | Status                                                                                                                       |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Instagram's export keeps only a short window of watch history, so Reels watch counts are partial. | Ready screen shows each export's watch-history range and warns when Instagram's is short.                                    |
| TikTok watch-history depth varies between exports.                                                | Watch slide states the covered date range when it is under ~300 days of the chosen year.                                     |
| Newer Instagram exports write field labels in the account's language.                             | Labels are repaired, accent-folded and matched in 8 languages, with language-independent fallbacks for timestamps and links. |
| The platform split used watches only, which under-counts Instagram.                               | Split now uses all activity.                                                                                                 |

## Independent tooling results

| Tool                                                                                                         | What it checks                                                                                         | Result                                                |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| Semgrep 1.190 (`p/javascript`, `p/typescript`, `p/xss`, `p/secrets`, `p/github-actions`, `p/security-audit`) | SAST over source, config and workflows (45 files)                                                      | **0 findings**                                        |
| Gitleaks 8.30                                                                                                | Secrets in the working tree **and full git history**                                                   | **No leaks**                                          |
| OSV-Scanner 2.8                                                                                              | Known vulnerabilities in `package-lock.json`                                                           | **No issues**                                         |
| `npm audit`                                                                                                  | GitHub Advisory DB, all dependencies                                                                   | **0 vulnerabilities**                                 |
| Bundle sink check                                                                                            | `innerHTML`, `insertAdjacentHTML`, `outerHTML`, `document.write`, `eval`, `new Function` in shipped JS | **0 occurrences**                                     |
| GitHub CodeQL (extended suite), Dependabot alerts, secret scanning + push protection, OpenSSF Scorecard      | Continuous, run by GitHub on every push / weekly                                                       | Enabled; results in the repository's **Security** tab |

## Verified by tests on every change

- **Unit tests** (100% statement/branch/function/line coverage) cover unsafe URLs (`javascript:`, `data:`,
  `vbscript:`), `__proto__` keys, size caps, corrupt and ZIP64 archives, localized and mis-encoded labels.
- **End-to-end tests** against the production build assert: the CSP is present, `fetch` to another origin is
  blocked, HTML injection is blocked by Trusted Types, **zero CSP violations** occur during a full run, and no
  request ever leaves the origin.

## Repository hardening

Dependabot alerts and security updates, secret scanning with push protection, private vulnerability reporting,
CodeQL default setup, OpenSSF Scorecard, dependency review on pull requests, and a ruleset blocking deletion and
force-pushes on `main`.

## Residual risks

- **Clickjacking:** `frame-ancestors` can't be set from a `<meta>` tag, and GitHub Pages can't send custom
  headers. Impact is minimal: the page has no account, no state-changing actions, and a framing site can't read
  the files a visitor picks. On a host that supports headers, send the CSP as a header.
- **Trusted Types** are enforced in Chromium-based browsers; other browsers rely on the code never using HTML sinks
  (verified above) plus the rest of the CSP.
- **Your own device:** an infected browser or a malicious extension can read anything on the page. No website can
  prevent that.
- **Scraping:** the site is public, open-source, static code. There is no user data on any server to scrape.
  `robots.txt` and `noai` meta tags ask AI-training crawlers to stay away, but compliance is voluntary, and a
  `robots.txt` on a project site (`/scrollback/robots.txt`) is only honored at a domain root, so it takes effect
  with a custom domain.
