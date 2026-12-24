---
name: translate
description: Edit localized wording in this personal site's src/content, including single phrases, project descriptions and UI labels. Use for point edits before changing the English source, structural content changes, or review of Spanish and Japanese translations. Skip unrelated copy and other repositories.
---

# Translate the site

Work from the personal-site root. Check the working tree first. Write Spanish and Japanese by hand using local Mojilint patches. For review only, leave files untouched. Run `corepack pnpm -s run i18n:diff` for outstanding changes. The default diff skips unchanged, fully translated entries. Add `--key <hash>` to inspect one existing message. For a broader review, compare the relevant keys in `src/_gt/en.json`, `es.json` and `ja.json` directly.

## Point edits

Use this **before editing the source** for a single plain-text change in `src/content/mdx/*.mdx` or `src/content/ui/labels.ts`. Choose a unique phrase within one message. Use the structural workflow below for shared labels, changes to markup or context, new or moved components, or existing source drift.

1. Pipe one UTF-8 JSON object to `node .agents/skills/translate/scripts/point-edit.js` on stdin. For example, in PowerShell:

   ```powershell
   $edit = @{ file = 'src/content/mdx/Projects.mdx'; from = 'Developed a linter'; to = 'Created a linter' }
   $edit | ConvertTo-Json -Compress | node .agents/skills/translate/scripts/point-edit.js
   ```

2. Read the returned message, prior translations, terms and location. Add the returned `revision` and **complete** hand-written `es` and `ja` messages to the same object. Reuse a prior translation verbatim if it still conveys the meaning. Preserve names, numbers and placeholders.
3. Pipe that object to the same command with `--apply`. The helper checks the revision, dry-runs Mojilint, applies in a temporary project and verifies just one key replacement per catalog before writing catalogs, generated files and finally the source together. Omit `--apply` to validate in isolation. On a stale edit, preview again and review the new values. Never bypass the revision check.
4. Run the checks below. No separate sync or live source edit is needed.

## Structural edits

1. Run `corepack pnpm -s run i18n:diff` to identify pre-existing changes. Keep unrelated work separate. Make the requested English edits in `src/content/`, then immediately run `corepack pnpm -s run i18n:diff --patch <fresh-path>` with a new temporary JSON path outside the working tree. Capture the patch before dev, sync or builds refresh the English baseline. Use `--key <hash>` to revise one existing message. If the baseline was already refreshed, use Git's previous English catalog as the CLI's `--base` when needed.
2. Read just the changed entries, context, matching terminology and suggested translations. A similarity score is a hint. Check the actual meaning, numbers, names, negation and placeholders. Preserve invariant terms, use natural Spanish and Japanese and match nearby tone. Keep buttons short. Keep ICU variables and JSX identifiers intact. Review shared roles with `corepack pnpm -s run i18n:diff --ambiguities` when wording is ambiguous.
3. Keep identical meanings shared. If a split is necessary, scope it to the affected declaration under `src/content/`. In `ui/labels.ts`, replace a string with `{ text: 'Record', context: 'start recording' }`. For standalone MDX labels, use `<ContextText text="Record" context="start recording" />`. Use a stable meaning for identity. A JSDoc `@context` note only helps translators. If the source changes again, regenerate the patch at a fresh path.
4. Fill the empty locale values in the patch yourself. Keep revision and removal keys intact. Check removals before applying. Omit deferred locale fields if the user requests a subset. For a stale patch, rerun diff to a fresh path and review conflicts. Never drop the revision to force an overwrite.
5. Run `corepack pnpm -s run i18n:apply <path> --dry-run`, then repeat without `--dry-run` once correct. The site refreshes English and generated files.

## Checks for both workflows

Check `i18n:diff`, `i18n:check` and `fonts:check` via pnpm. Run `fonts:ja:build` for missing characters, then recheck. Rebuild affected assets with `sync:glyphflux` for morph text or `resume:build` and `resume:check` for résumé changes. Review the resulting Git diff. Report any deferred entries. Remove only temporary files you created. Leave commits and publication to the user unless requested.
