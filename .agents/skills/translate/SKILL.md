---
name: translate
description: Update or review Spanish and Japanese translations on this personal site after changes in src/content. Use for local translation patches, terminology and ambiguous UI labels. Skip unrelated copy edits and translations outside this repository.
---

# Translate the site

Work from the personal-site root. Review each change in context and write the Spanish and Japanese translations directly in the local patch.

1. Check the working tree. Before dev, sync or builds regenerate the English baseline, run `corepack pnpm -s run i18n:diff --patch <fresh-path>` with a new temporary JSON path outside the working tree. For a review only, omit `--patch` and leave files untouched. Use `--key <hash>` to revise one existing message. If the baseline was already refreshed, use Git's previous English catalog as the CLI's `--base` when needed.
2. Read just the changed entries, context, matching terminology and suggested translations. A similarity score is a hint. Check the actual meaning, numbers, names, negation and placeholders. Preserve invariant terms, use natural Spanish and Japanese and match nearby tone. Keep buttons short. Keep ICU variables and JSX identifiers intact. Review shared roles with `corepack pnpm -s run i18n:diff --ambiguities` when wording is ambiguous.
3. Keep identical meanings shared. If a split is necessary, scope it to the affected declaration under `src/content/`. In `ui/labels.ts`, replace a string with `{ text: 'Record', context: 'start recording' }`. For standalone MDX labels, use `<ContextText text="Record" context="start recording" />`. Use a stable meaning for identity. A JSDoc `@context` note only helps translators. Regenerate the patch after source edits.
4. Fill the empty locale values in the patch yourself. Keep revision and removal keys intact. Check removals before applying. Omit deferred locale fields if the user requests a subset. For a stale patch, rerun diff to a fresh path and review conflicts. Never drop the revision to force an overwrite.
5. Run `corepack pnpm -s run i18n:apply <path> --dry-run`, then repeat without `--dry-run` once correct. The site refreshes English and generated files. Check `i18n:diff`, `i18n:check` and `fonts:check` via pnpm. Run `fonts:ja:build` for missing characters, then recheck. Rebuild affected assets with `sync:glyphflux` for morph text or `resume:build` and `resume:check` for résumé changes. Review the resulting Git diff. Report any deferred entries. Remove only temporary files you created. Leave commits and publication to the user unless requested.
