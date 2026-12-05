# Project instructions

This repository is a Chrome Manifest V3 new-tab extension with local HTML, CSS,
and JavaScript. Keep the minimum supported Chrome version in `manifest.json`
authoritative when choosing web APIs or CSS features.

## Installed guidance

- Before HTML, CSS, or client-side JavaScript work, read
  `.agents/skills/modern-web-guidance/SKILL.md` and follow its search/retrieve
  workflow. Read the relevant retrieved guidance before implementing changes.
- For extension behavior, Chrome APIs, permissions, storage, CSP, and packaging,
  read `.agents/skills/chrome-extensions/SKILL.md` and the relevant references.
- Both skill directories were installed from
  `https://github.com/GoogleChrome/modern-web-guidance`. Keep upstream guidance
  separate from application code. Do not copy newer examples without checking
  compatibility with this extension's declared minimum Chrome version.

## Validation

- Run `node scripts/check.cjs` for manifest, assets, syntax, and unit regressions.
- Run `pnpm run test:browser` for UI/storage changes; it requires the pinned
  Playwright development dependency and `pnpm exec playwright install chromium`.
  It runs `tests/browser.cjs`, `tests/audit-regressions.cjs`,
  `tests/extension-storage.cjs`, `tests/workspace-browser.cjs`,
  `tests/workspace-extension.cjs`, `tests/workspace-layout.cjs`,
  `tests/smart-workspace-browser.cjs`, and `tests/tracker-upgrade.cjs` in sequence.
- UI tests serve the page over HTTP with mocked remote services. The extension
  storage test loads this repository in an isolated Chromium profile and tests
  native Web Locks and `chrome.storage` events across two extension tabs.
  These tests do not validate live service availability or Chrome 114 itself.
- Tracker logic and worker notification/alarm regressions are in
  `tests/tracker-core.cjs` and `tests/tracker-worker.cjs`. Persist all time state;
  never rely on a service worker interval. Keep notifications optional and
  request their permission only from a user action.
- Run `node scripts/package.cjs` when checking release packaging.
- See `AUDIT.md` for the December 5, 2026 findings, fixes, and regression coverage.
