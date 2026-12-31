---
name: audit
description: Find and reproduce user-facing bugs in this personal site, especially across navigation, localization, recording, and interactive demos. Use for exploratory bug searches and regression audits. Report by default. Fix and verify when requested.
---

# Audit the site

- `$audit` discovers and documents issues. Keep source, tests, and the index unchanged. Use scratch files for probes.
- `$audit fix` also fixes confirmed issues and adds regression coverage. An explicit request to fix an existing list gives the same authorization within that list. Preserve its IDs and account for every item.
- Honor a narrower scope such as `$audit /en/projects/navmemo` or `$audit fix replay`. Do not stage, stash, commit, push, publish, or deploy unless separately requested.

## Establish a baseline

Check Git status in the site and affected submodules. Preserve local edits and distinguish the working tree from HEAD. Never open, print, or inspect changes to `.env` files. Use local previews and fresh browser contexts. Keep builds, downloads, and recordings away from user data.

Start a running log in ignored `tmp/audit/` for a broad pass. Use an existing requested log if supplied. Record the revision, local changes relevant to the test, browser, viewport, and locale. For each finding keep a stable ID, impact, shortest reproducer, expected and observed results, evidence, and status. Separate confirmed bugs, intermittent observations, and design questions. Group symptoms that share a cause. When asked to find more, keep earlier findings and explore a different interaction or failure path.

## Test the promise

Read the page and its relevant tests before choosing checks. Turn the behavior a visitor expects into an observable assertion. For each affected demo, identify what would make a convincing-looking result wrong. Prioritize silent misrepresentation, lost work, crashes, and inaccessible controls.

Start with a working control, then vary one condition. For a broad audit, cover representative desktop and compact layouts, touch and keyboard, and English, Spanish, and Japanese. Include short landscape windows and text scaling where geometry matters. Exercise combinations that single-feature tests miss.

- **Navmemo and routing.** Track URL, history entry, visible anchor and offset, open panels, and focus. Compare Back, Forward, a return link, a new filter after Back, and a locale switch. Try zero, a partial scroll, and the bottom. Check nested scrollers separately. Distinguish deliberate navigation from layout clamping.
- **Glyphflux.** Interrupt a morph in both directions, change locale mid-flight, and inspect the first and final painted frames. Check text, selected control, position, weight, and selection behavior. Compare normal and reduced motion.
- **gt-rrweb.** Record a changing action, replay in another language, pause, seek both ways, and switch languages again. Compare the live and replayed action, time, target, overlay bounds, and language. Exercise isolated and whole-site recording separately. Check that each releases its controls on exit or failure.
- **Other demos and shared UI.** Compare displayed values, labels, and animations to the actual state. Exercise refresh, keyboard traversal, modified clicks, text selection, denied clipboard access, theme changes, and disclosure resizing where relevant. Check hidden content and accessible names.
- **Failure recovery.** Intercept one asset in a local browser context, confirm the request was intercepted, and restore it before retrying. Test a persistent failure separately. Verify that the original work survives and recovery terminates. Label simulated failures and device emulation accurately.

Use real input for gesture and focus tests. Playwright can scroll a control into view before interacting. When measuring scroll restoration, use the existing in-place locale helper in `scripts/regression/locale.mjs` and measure relative to the correct viewport. A screenshot alone cannot establish timing, focus, or history.

## When to stop

For a specific reproduction or a supplied list, finish once every requested case has a verdict and any requested fixes have been rechecked or explicitly marked blocked. Do not expand a targeted request into a site-wide search.

For an exploratory audit, mark the in-scope areas above in the log. Record a working control and a materially different stress case for each, with evidence or a concrete coverage gap. After the first pass, try a new combination on the highest-risk remaining path, such as switching locales during recovery. If it exposes a new root cause, follow the affected paths and repeat with another distinct variation. Stop discovery once coverage is accounted for and a follow-up pass finds no new root cause. Repeating the same checks or finding another symptom of an existing issue does not establish coverage.

Respect any user time or scope limit. If a limit or blocker prevents completion, identify the missing checks and next useful probe. In fix mode, finish the verification below for confirmed findings. A clean follow-up is evidence about the tested paths only.

## Fix and verify

In report mode, stop after reporting evidence and coverage. In fix mode, reproduce the failure before editing, add a focused assertion that fails on the original behavior where feasible, and correct the cause in the owning layer. Check whether the site integration or a shared library owns it before changing a submodule. Use the translate skill before changing localized content. Preserve the intended interaction and existing passing cases. Explain any change to an existing test expectation.

Use the pinned package manager through `corepack pnpm`. Check current scripts in `package.json` and their browser settings. Choose checks by impact.

- Run `build` then `start` for production behavior, especially lazy imports, hydration, and asset failures. Set `EXPERIMENT_BASE_URL` to the actual preview URL for suites that use it. Rebuild and restart after source edits. Never replace the served build mid-suite.
- Start with `test:interactions` for cross-feature regressions and `test:experiments` for project demos and translated recording. Add relevant suites such as `test:page-memory`, `test:locale-switcher`, `test:headshot`, or `test:accessibility`. Avoid running a suite that writes over existing user artifacts. Check affected browser engines where supported.
- Recheck the original sequence and a nearby variation. Run affected submodule tests and site integration tests for shared changes. For a broad fix pass include lint, type checking, and a production build.

Finish with confirmed fixes, unresolved IDs, untested conditions, and a link to the log. Report which checks actually passed and any submodule changes the parent repo needs. Leave a reproducible failure open if verification is blocked.
