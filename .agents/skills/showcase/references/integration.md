# Wire a project into personal-site

Use the repository root, Corepack and the pinned pnpm. Read the current scripts before running them. Keep changes scoped to the project. Never inspect or disclose .env files or their diffs.

## Follow a neighbor

Trace a comparable project from its card to its route, section navigation, morph and browser tests. Search for both its slug and its component names across `src/`, `scripts/` and `glyphflux.config.json`. Check which parts are shared before borrowing a pattern.

1. **Card.** In `src/content/mdx/Projects.mdx`, keep the year, order, topic, title, description, languages, colors and repository URL of an existing card. Set `to="/$locale/projects/<slug>"` and `transition="<slug>-title"`. For a brand-new project, use the right year and one existing topic. Check `src/lib/projectRepositories.ts`, star tests, list counts and chronological order. Keep the GitHub URL for stars even when navigation is internal.
2. **Title.** In a sibling MDX file use `TransitionHeading` with exactly the same transition, `returnTo="/$locale/projects"`, `returnLabel="Projects"` and the card's full `translatedName` as `translatedLabel`. Keep the same meaning and rendered title at both ends in every locale.
3. **Route.** Add `src/routes/$locale_.projects.<slug>.tsx` with route ID `/$locale_/projects/<slug>`. Quote literal dollar signs in the shell. Reuse the Projects layout and its stars loader. For developer tools consider `ToolPage`. Otherwise follow the nearest route's `SiteShell`, localized document title, MDX heading with `pageMdxComponents`, `resume-copy walkthrough`, topic, `Section`, `Copy`, styles and hash hooks. Use stable section IDs and reading anchors. Let TanStack generate the route tree. Check the unlocalized redirect in `src/routes/__root.tsx` if a short alias was requested. Do not invent extra URLs.
4. **Navigation.** Register the exact source, destination and transition in `morphRoutes` and the ordered section links in `pageNavItems` in `src/data/site.ts`. Use the existing Projects return item. Preserve `useProjectOrigin` and `useProjectReturn`. Returning pushes a new list entry with the original filter and reading position. Direct entry falls back to Projects. Keep demo steps out of real browser history. Use Navmemo's existing remembered-state hooks for persistent disclosure or reading state where appropriate.
5. **Resources.** Reuse `ResourceLink` with the existing code/star behavior and localized descriptions. Check the actual repository, paper, poster, demo and dataset URLs. Only include useful, shareable resources. Check public files for unintended disclosures before adding them.
6. **Coverage.** Extend `scripts/test-site-experiments.mjs` or the closest focused suite. Assert a meaningful outcome of the new interaction, such as a final measured value or a geometric invariant. Update relevant project counts, navigation, title and replay fixtures. Avoid hardcoding the new page into unrelated tests.

## Translation and compilation order

Start [translate](../../translate/SKILL.md) before making the first source edit. Check the initial translation diff. Keep all visible text, including controls, SVG labels, accessible names and units, classified as localized or invariant. Use `src/content/mdx/`, `src/content/ui/labels.ts` and `src/content/ui/invariants.ts` with established helpers. Use localized rich text or structured copy for emphasis and grammar. Reuse existing navigation and resource strings. Never mark prose invariant to silence a check.

After the baseline diff, register the new `morphRoutes` entry first. Add the card wiring, matching MDX heading and English content together. Only then run `i18n:diff --patch`. Even snapshot mode runs `scripts/sync-mdx-messages.js`, which checks the forward and return paths, requires both endpoints and compares their source labels. A failed snapshot is not an empty diff. Fix the registration or endpoint mismatch and capture a fresh patch before dev, sync or builds.

Follow translate's structural workflow to apply hand-written Spanish and Japanese translations, review removals, and check Japanese font coverage. Use its point-edit helper for subsequent eligible single-message changes.

## Glyphflux

- Register the Project element in `glyphflux.config.json` under the MDX sources with the matching transition and `translatedName` text attribute. Inspect the card and heading selectors in `src/styles/content.css` and `src/styles/walkthrough.css`. Match the actual font family and weight used by the compilation at both ends, including mixed-script Japanese. Don't force a font override if the shared styles already match.
- After translations and fonts are current, build the local CLI if missing or stale. Run from the site root for new or changed morph inputs.

```sh
corepack pnpm --filter glyphflux build
corepack pnpm run glyphflux cache diff
corepack pnpm run morphs:refresh
corepack pnpm run glyphflux cache diff
corepack pnpm run test:glyphflux-manifests
```

Inspect the first diff before refreshing. Investigate unrelated additions or removals first. The site refresh script builds the CLI, syncs the per-title outline cache, and refreshes registration data and split manifests. Expect a clean second diff. Review `glyphflux.outlines/index.json`, changed per-title `.br` files and `glyphflux.registrations.json`. Use the CLI for binary changes. Keep generated tracked inputs for cold builds. Don't edit binary files, delete unrelated cached work or commit ignored build outputs. For unchanged titles and fonts, skip the cache refresh if the diff is clean.

Run one writer at a time. `morphs:refresh`, `sync:glyphflux`, `predev`, `prehost`, the manifest test and the production build share generated files. A changed Japanese font subset can invalidate otherwise unchanged titles. Wait for the refresh to finish and verify the second diff before starting the next command.

For a fresh local preview immediately after a successful refresh, avoid recompiling the same titles in `predev`. If the translate workflow already synced MDX, prepare missing or stale dependencies with `corepack pnpm --filter gt-rrweb build` and `corepack pnpm run resume:build`, then use `corepack pnpm exec vite dev --port 5174`. Otherwise use normal dev startup after generation completes.

If a new checkout lacks dependencies, follow the root README for submodules and frozen installation. Use the normal site build path to verify cold-build compatibility. A successful development render alone does not validate the production manifests.
