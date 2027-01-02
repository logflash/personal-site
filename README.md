# ianhenriques.com

TanStack Start (SSR) + React 19 + TypeScript, internationalized with
[General Translation](https://generaltranslation.com/docs).

## Develop

Use Node.js 22.12 or newer. Initialize Glyphflux, gt-rrweb and the Slidev decks
before installing the workspace.

```sh
git submodule update --init --recursive
corepack pnpm install --frozen-lockfile
git config --local core.hooksPath .githooks
pnpm dev        # dev server (SSR)
pnpm host       # dev server exposed on the local network
pnpm build      # production build (dist/) + typecheck
pnpm start      # serve the production build locally
```

The commit hook limits subjects to 45 characters. Leave a blank line before
the optional body, which has no length limit.

`pnpm lint` runs `pnpm lint:design` alongside the source checks. Design lint
uses headless Chrome, local stylesheets, and local fonts. It needs no server.
Without Chrome, install the Playwright Chromium shell with
`node node_modules/playwright-core/cli.js install chromium --only-shell`
and set `TEST_BROWSER=chromium`.

`scripts/regression/design-fixture.jsx` renders site components with local
catalogs, fixed data, and an in-memory router. Vite transforms the components
without opening a port. For page-local wrappers, keep the fixture and the
tag checks in `scripts/regression/design-sources.mjs` in sync.
The checks cover spacing, typography, theme colors and layout stability,
solid-background text contrast, focus, reduced motion, print visibility and
clipping, and simulated text scaling. At mobile and desktop widths, the browser
checks that representative controls receive pointer hits at their centers.
Screen widths include both sides of the shared layout
breakpoints. Source checks cover English MDX prose, explicit line breaks,
Glyphflux selectors, translated titles, font files, and standalone SVG dimensions.
Standalone SVGs and inline fixture artwork are checked for duplicate IDs and
unresolved local references.
Compact numeric ranges and structured metadata retain their own punctuation.
New site artwork should be vector.
The headshot, avatar, favicon, and GT examples are exceptions. Review actual
line wrapping with the showcase skill's page checker. It flags short last lines
as suggestions. Use `pnpm test:print` against a running site to
check real page content, PDF pagination, and print scaling.

## Heading transitions

Edit titles and translations in the usual source files. After adding, renaming,
or removing a morph, run `pnpm glyphflux cache diff` to preview outline changes
and `pnpm morphs:refresh` to update both `glyphflux.outlines/` and
`glyphflux.registrations.json`. On a fresh checkout, build the CLI first with
`corepack pnpm --filter glyphflux build`.

The outline index maps each title to one losslessly compressed file. The
registration table shares alignment results across titles. Commit the generated
changes with the source edit. Normal builds recompute missing entries without
modifying these files.

## Resume

Edit wording in `src/content/mdx/Resume.mdx` and PDF layout in `resume/*.typ`.
The website and PDF share the MDX source; `ResumePdfOnly` and `pdfDetail` keep
PDF-only content off the website.

```sh
pnpm resume:build  # generate English, Spanish and Japanese PDFs from GT catalogs
pnpm resume:check  # verify all PDFs; enforce the <=20% orphan rule for English only
pnpm resume:watch  # rebuild when the MDX changes
```

For Tinymist, run the watcher and pin the preview of `resume/main.typ` before
editing MDX. Production builds generate and check the PDF before Vite; the check
uses deterministic text geometry and blocks deployment on failure.
The English check also verifies wording, links, fonts, margins and date alignment.
Spanish and Japanese use normal wrapping without the orphan constraint.
The download follows the page language: `IanResume.pdf`, `IanResume_es.pdf`, or
`IanResume_ja.pdf`, generated in `public/` and `output/pdf/`. Translations live in
the existing `src/_gt` JSON catalogs; missing entries fail the build. Avenir is
retained for Latin text, with Noto Sans JP Light for Japanese. The watcher also
rebuilds on catalog and Typst changes. Tinymist defaults to English; set the Typst
input `locale=es` or `locale=ja` to preview another language.

## Test

```sh
pnpm build
pnpm test:accessibility
pnpm test:preferences
pnpm test:security
```

Accessibility checks cover English, Spanish, and Japanese on desktop and mobile,
light/dark themes, expanded cards, keyboard navigation, and the replay dialog.
The recorded iframe remains script-disabled; its controls and accessible name
are checked without executing the scanner inside the recording. Automated checks
complement, rather than replace, manual screen-reader testing.

Browser-preference checks cover reduced motion, system/explicit themes, forced
colors, increased contrast, blocked storage, and 320px reflow. They also run as
part of the accessibility and security suites.

### Local experiments

Project filters have shareable URLs such as `/en/projects?topic=robotics`.
The server renders `learning`, `robotics` or `systems` directly. Choosing All projects
clears the parameter. Changing filters replaces the current history entry.

Publication details include copyable citations,
BibTeX, and links that reopen the paper. Hold the avatar to record a visit
and replay it in another language. New copy is
hand-translated in all three `src/_gt` catalogs. Citation metadata lives in
`src/data/publications.ts` and retains the publication's original language.

With a preview running on port 5174, run `pnpm test:experiments` to check the new
controls, clipboard failure handling, desktop/mobile accessibility, and translated
recording/replay. Set `EXPERIMENT_BASE_URL` to test a different local preview.
The local gt-rrweb fork also clamps rewinds to the first DOM snapshot and avoids
resetting an already-active scrub engine during idle warm-up.

`pnpm host` serves the preview on the LAN. Citation copying uses the native
clipboard API where available and a synchronous selection-based fallback on
HTTP LAN origins. `pnpm test:clipboard` exercises Chrome, Edge, Firefox, and
WebKit with mouse and touch, including actual copy/paste and denied permissions.
Set `EXPERIMENT_LAN_URL` to include a LAN address. Install Playwright Firefox and
WebKit first (`node node_modules/playwright-core/cli.js install firefox webkit`);
Chrome and Edge use their installed channels. Windows WebKit's async clipboard
does not round-trip through the OS in this test environment, so that case is
reported as unverified; these tests do not substitute for physical Safari or
Samsung Internet checks.

With the Vite preview on port 5173, `pnpm test:font-endpoints` compares rendered
endpoint weights in both directions, all three languages, and desktop/mobile
layouts through the real gt-rrweb director. The shared Glyphflux renderer derives
weights from endpoint styles and hands the final frame directly to native text.
`pnpm test:contribution-scroll` checks cue dismissal at the right edge across
the four browsers, including blocked storage and resizing.

### Navigation and page memory

Back and Forward animate the heading between the homepage link and the page
title. Reversing mid-transition starts from the last rendered frame. Reduced
motion skips the animation. The gt-rrweb replay uses the recorded turns.

Each history entry, including a résumé section link, remembers scroll position,
open cards and contribution graph scroll. The site stores
these snapshots in session storage and falls back to memory when storage is
blocked. A language switch replaces the current entry, keeping the same
reading anchor and offset as the text reflows. Back and Forward keep the
selected language. For example, open Resume in English, switch to Japanese,
then press Back to return to the Japanese homepage.

With the dev server on port 5173, run `pnpm test:page-memory` and
`pnpm test:locale-restoration` to check history and translated first frames.

## Internationalization

English (default), Spanish, and Japanese, routed by path prefix (`/en`, `/es`,
`/ja`). On direct visits an explicit prefix wins. For unprefixed page paths, the root route
uses the last language saved in the `generaltranslation.locale` cookie and
defaults to English. Its loader supplies the locale and catalog to
`TranslationProvider`. All translatable source text belongs in `src/content/`. Edit page and résumé
copy in `mdx/`. The `ui/` directory holds UI labels and metadata in
`labels.ts`, daily plurals and date formatting in
`calendar.ts` (GT v12 tagged templates), and the structured calendar message in
`contributionSummary.ts`. Components render these values
with `useTranslate()`. Use `invariants.ts` for fixed names, handles and notation.

The display-text checker follows TypeScript types through components, accessibility
attributes, metadata and DOM writes. A `SourceText` must pass through translation
before rendering. Use `LocalizedText` or `InvariantText` for rendered string props.
Numbers and punctuation can render directly. Keep assertions at the data boundary.
Run `pnpm test:i18n` to exercise the checker against valid and invalid components.

1. Run `pnpm sync:mdx` to regenerate the English catalog and hash index.
2. Review `git diff HEAD src/_gt/en.json`. Update only the corresponding keys in
   `src/_gt/es.json` and `src/_gt/ja.json` by hand, preserving variables.
3. Run `pnpm i18n:check`. Lint and production builds also check for inline copy,
   missing translations, stale entries and mismatched variables.

No GT credentials are needed for manual edits.

## SEO

Each public page renders localized metadata, canonical and alternate links,
social previews and JSON-LD on the server. Register each new localized page
with `pageHead` and add its title and description to `src/content/ui/labels.ts`.
The build regenerates `public/sitemap.xml` from localized routes and public
PDFs. It also derives `public/llms.txt` and the JSON-LD records for papers and
software from MDX, citations and page metadata. Run `corepack pnpm sync:discovery`
to refresh these files after editing the sources. Lint checks for a stale guide.
Run `corepack pnpm test:seo` against a running
production preview to verify both files, page metadata and crawler rules.
The slideshows gallery is public. Individual decks, embedded slide PDFs,
shortcuts, the full-resolution headshot and errors stay out of search results.
Unprefixed unknown paths follow the same locale redirect before rendering a 404.

## Deploy

Built for Vercel: connect the repo and Vercel auto-detects TanStack Start
(SSR in serverless functions, static assets on the CDN). `pnpm start`
serves the same build locally via `scripts/serve.mjs`.

## Structure

- `repos/` — Glyphflux, gt-rrweb and slideshows Git submodules
- `src/routes/` — `__root.tsx` (document shell, locale redirects and translations),
  `$locale.tsx` (homepage and SEO head)
- `src/content/` — page MDX and shared translation messages
- `src/data/site.ts` — shared identity and navigation data
- `src/components/` — page chrome plus the parameterized MDX section renderer
- `src/hooks/` — `useTheme` (light/dark, persisted to localStorage), `useHashRoute`
  (click-driven hash routing; scrolling to the top clears it)
- `src/lib/seo.ts` — per-locale head tags; `src/lib/localePath.ts` — locale helpers
- `src/styles/global.css` orders the shared styles, page styles, responsive rules,
  accessibility overrides and print layout. TanStack Start inlines the bundle in production.
- `scripts/security-regression.mjs` starts the production test server and runs
  the browser and HTTP checks in `scripts/regression/`.
- `public/` — static assets and generated résumé PDFs
