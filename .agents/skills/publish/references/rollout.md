# Publish and verify the rollout

## 8. User publishes to npm

Give the user the working directory and one copyable command per inspected archive in dependency order. When releasing both core and dependent plugins, publish core first. For a plugin-only release, publish only the affected plugins. When a plugin requires the new core, wait for that version to resolve on npm before publishing the plugin. Use the same archive and flags as the dry run, typically `npm publish "./<tarball>" --access public`. Leave authentication and publication to the user by default. Keep all archives through verification. If npm is validating or an upload outcome is uncertain, check status before any retry.

## Incremental cleanup during steps 9–10

As each repository finishes, preview with `node .agents/skills/publish/scripts/verify.js <repo> "@clean" --status`, then run the same command without `--status` as part of the authorized rollout. Use the repository path relative to personal-site, including `.` for the site. This clears checks for all packages in that repository and drops a summary that references them. Downstream and unrelated checks remain reusable. Resume verification from the next unfinished consumer, so completed repositories stay cleared. Track deployment status separately.

## 9. Verify npm and release on GitHub

For each planned package, use `npm view "<name>@<version>" version dist.integrity --json` against the intended registry. Compare with the packed integrity and check the intended dist-tag. Report partial success by package. Skip verified uploads, wait on pending reviews and investigate mismatches or uncertain uploads without republishing. Resume step 8 only for confirmed outstanding uploads. Wait for all planned packages to verify before pushing.

Verify the intended branch tip and tags still match the release SHA. Push only that branch and the planned tags to the verified remote. Inspect existing releases and automation before creating a missing release per tag. Prepare notes from the changelog or generated notes. Before publishing, verify the notes explicitly list every `name@version` released under that tag against the verified npm results. Add any missing entries, then publish the reviewed notes with `gh release create <tag> --verify-tag --title <tag> --notes-file <notes-file>`. Verify remote refs and the release URL. Monitor relevant deployment checks separately. Once all planned npm packages, remote refs and GitHub releases for a producer repository are verified, clean that repository immediately, before starting consumers. Clean up only verified temporary archives created for this release.

## 10. Finalize and verify staged consumers

1. Reconcile step 1's staged candidates with the verified npm versions. Regenerate registry-backed lockfiles using the pinned package manager, verify versions and integrity, and stage the reviewed files. Recheck frozen installs and affected checks where published inputs differ from tested candidates.
2. Before each push, confirm the final build and regression coverage, rerunning only affected checks. Review each final index against the preview. Commit and push only as authorized, in dependency order. Stage parent gitlinks once the child commits exist and verify their SHAs. Confirm remote reachability before pushing the parent. After verifying each consumer push, clean that repository before moving on to the next, including the final parent after its push.
3. Report verified versions, links, checks and pending work by repository.
