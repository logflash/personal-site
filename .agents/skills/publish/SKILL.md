---
name: publish
description: Plan, prepare, resume, or verify a personal-site submodule release to npm and GitHub, including coordinated releases of independently versioned workspace packages and plugins. Use for release readiness and numbered release steps. Skip ordinary site deployments and Git-only pushes.
---

# Publish a submodule

Steps 1-3 are preflight, 4-7 prepare the local release, 8 is the user's npm publication, and 9-10 verify and finish the rollout. Execute only authorized steps. Requests for commands alone are read-only. On readiness or "what's next?" questions, recheck the plan and verification results without changing the index, committing or publishing.

## Recommend the next step

Reconcile actual progress before suggesting a range. Distinguish completed, in-progress, blocked and pending steps. Wait for existing checks instead of launching duplicates. If a check becomes stale, repeat only affected checks and refresh the preview if needed.

- During preflight, report what remains. Do not suggest repeating completed steps or claim readiness while verification is pending.
- After steps 1-3 pass and the commit preview is shown, suggest **4-7**. If some of those steps are complete, start at the first unfinished one.
- After step 7, give the exact step 8 commands and stop for the user. Treat "I published it" as a status update. Resume at step 9 if authorized, otherwise confirm scope.

## Identify the release scope

- **Never open, print, or attempt to expose `.env` files**, including `.env.*` variants. Do not inspect their changes through diffs, history or logs. Exclude these paths from content reviews. Only the verifier may hash them internally for cache invalidation. Use documentation for required variable names. Never dump environment variables or log secret values.
- Resolve the target from the request, `.gitmodules`, and package manifests. Check the package name, private flag, workspace boundaries, registry, access, dist-tag, GitHub remote, and branch. Clarify ambiguous targets. A gitlink update or demo deployment alone need not imply an npm release.
- Enumerate the submodule root and its own workspace members, including scoped plugins. Exclude private packages from publication. For multiple packages, track one row per release candidate with directory, name, current and target versions, registry, dist-tag, Git tag, archive path, integrity and publication status. Carry these rows through the handoff.
- Inspect parent and submodule status, staged and unstaged diffs, recent release commits and tags, changesets, CI, and publish scripts. Check for automated publishing before pushing. Follow package-specific conventions. The examples below assume a public stable release using pnpm and Changesets.
- Before proposing or writing a commit, check recent subjects in that repository with `git log -12 --format=%s`. Follow comparable commits for prefixes, capitalization, wording and release naming. Favor short, specific subjects. Apply each submodule's own conventions to its commits and check the parent separately.
- In step 3, show **all proposed commit messages together** by repository, including the fix, release, consumers and parent. Base them on reviewed candidate diffs. Label any remaining prerequisites. A preview does not mean every commit is ready. Show revised messages before committing. Continue within existing authorization.
- Before each commit, inspect `git status --short`, `git diff`, `git diff --cached` and `git diff --cached --check` in that repository. Verify the exact intended paths, contents and passing checks. Keep unrelated staged work separate. Never commit an incomplete bump or include unrelated files.
- On resumption, reconcile each package against the commit, tag target, tarball, npm version, remote refs, and GitHub release as applicable. Skip completed work. Stop on conflicting versions, hashes, or diverged refs. Preserve unrelated edits and existing tags. Never infer permission to amend or force-push.

## Reuse verification

Before any Vercel build, identify producers, consumers, plugins, workspace overrides and direct source imports. Prepare dependencies, verify lockfiles, review tracked working files and confirm required generated assets and tools are available. Review scripts before running them. Use a versioned candidate for release builds. Never count a stale checkout as the proposed release.

From personal-site, inspect the [verification plan](scripts/verify.js) and run it for the producer. For example:

```sh
node .agents/skills/publish/scripts/verify.js repos/example "@verify" --status
node .agents/skills/publish/scripts/verify.js repos/example "@verify"
```

- On repeated readiness questions, check the current plan, run outstanding safe checks and report remaining steps. Reuse only matching passes. If the request is strictly read-only, use only `--status`. Flag missing release inputs. Unrelated experiments may remain unstaged. Never stage, unstage or publish on a question alone.
- The plan covers standard lint, typecheck, test, e2e and Vercel builds. Run extra named checks with a script name instead of `@verify`. Review coverage against CI and repository-specific requirements. Resolve missing dependencies and missing checks first. Each isolated build runs its frozen install first and may overlap local checks. E2E scripts rebuild shared outputs, so they run in order after local readers. Use `--jobs 1` for serial execution if scripts share other writable resources.
- A full site build can cover the identical localization checks and TypeScript invocation when all application inputs are tracked. The remaining lint checks still run locally. Build failure prevents reuse of partial passes.
- The verifier keeps one private temporary directory per eligible pinned pnpm build. It removes source and build outputs after success, retains dependency installations and validated generator data, and still runs frozen installs on every build. Use `--force` for a cold check. Repository cleanup removes its temporary directory along with the check results.
- The [graph](scripts/graph.js) follows initialized submodules and package dependencies across the enclosing checkout. Packages in one repo invalidate together. Review for undeclared edges, sibling imports and external consumers. For uncertain coverage run each potentially affected project with `--force`. Explicitly recheck separate checkouts. Use `--env NAME` for additional variables. Tool, ignored input or external changes outside the fingerprint require a forced rerun.
- Fingerprint tracked working files and Git-visible untracked files. Skip Git-ignored project files except for the explicit environment, npm and pnpm metadata inputs in `graph.js`.
- The root `.verifyignore` lists literal basenames and directory names (trailing slash) at any depth for application checks only. Lint and custom scripts still fingerprint excluded files. Changes to the policy or verifier runtime modules invalidate every check. Keep any files read by application checks out of these exclusions. Inspect README and package contents separately when packing.
- The gitignored `.cache/<package>/` retains one JSON result and output log per check. The latest plan is in `.cache/verification.json`. External candidate clones use their own Git directory, so deleting a temporary clone removes its cache. Keep logs local. A matching pass requires unchanged repository and transitive inputs, graph, environment, verifier and log. A missing or failed receipt requires a run. Use timestamps only for reporting. A cache hit is valid only for deterministic checks with complete inputs. Bypass caching for checks with undeclared dependencies or unpredictable external state.
- The [production helper](scripts/production-build.js) exports the current working-tree contents of Git-tracked paths, including unstaged edits, deletions and initialized submodules, then runs explicit Vercel install and build commands in isolation. Check remote reachability separately. Use a clean clone manually for builds requiring Git metadata or other deployment settings. Never substitute cached checks for artifact generation, installs, live service verification or publication.

### Cache guarantees

- **Correctness.** Assume deterministic commands, a single writer, stable inputs during a run, and complete dependency and environment declarations. A changed producer invalidates all its direct and transitive consumers. Missing or damaged evidence requires rechecking. If assumptions fail, bypass the cache.
- **Laziness.** Within an active release, reuse a successful check when its own inputs, transitive dependencies, execution environment and verifier still match. Adding a consumer does not invalidate existing checks outside its downstream graph. Never skip a changed consumer just because the producer is unchanged.
- **Freshness.** Verification prunes obsolete results in scope and overwrites previous attempts. Status is read-only. Clean each completed repository automatically during steps 9–10. Preserve checks for unfinished repositories. A local commit or partial npm upload is insufficient.

## 1. Prepare dependencies and select release files

Review pending changesets against the changes since each package's last release. Check Changesets fixed and linked groups, internal dependency rules and plugin peer ranges. List each directly affected package with its own bump and a user-facing summary. A core minor and a plugin patch can share a changeset. Leave compatible, unchanged plugins alone unless release rules require a bump. Resolve unrelated pending changesets before versioning.

Run `node .agents/skills/publish/scripts/release-order.js <package> ...` from the site root with the selected npm package names. Use the [planner](scripts/release-order.js) output for the step 3 preview, step 8 npm order and steps 9-10 Git rollout. Recheck the plan after versioning. Resolve ambiguous edges and cycles before publication. Only requested public packages are included in npm order. The Git order also covers downstream repositories. Skip unchanged repositories.

Identify consumers and deployment targets from manifests, workspace overrides, imports, gitlinks, CI and Vercel configuration. Preview version changes in an isolated copy, including automatic dependent bumps. Test plugins against the proposed core version before widening peer ranges.

When authorized to prepare the release, use judgment to stage only relevant source, changesets, new build inputs, consumer manifests, overrides and resolvable lockfile changes in their respective repositories. Review each index for unrelated work, including tooling experiments and formatting-only edits. Unstage unrelated files with `git restore --staged -- <paths>` or unrelated hunks with `git restore --staged --patch -- <path>`. Preserve all working files and edits. If the index contains unique work absent from the working tree, preserve it in a separate local patch or isolated index before unstaging. Never discard changes to clean up a release. Compare the staged diff and working files before and after, then report what was unstaged. Use an isolated candidate checkout if needed. Defer registry-dependent lock entries and future gitlink SHAs until available.

## 2. Verify tracked working files

Run the verification plan above. Checks do not require a clean working tree. Production builds copy current tracked files, including unstaged edits and deletions. Stage new release inputs so they are tracked. Leave unrelated experiments unstaged.

Use isolated versioned copies for unpublished packages. Keep temporary dependency paths and overrides out of release files. Test affected standalone consumers, plugins and Vercel projects with pinned tools, frozen installs and verified outputs. A passing check covers only the tested inputs. If an unstaged edit could affect a release, verify the exact candidate in isolation before committing.

## 3. Preview commits

Report staged paths per repository, deferred changes, checks and any differences from hosted deployments. Show all proposed commit messages together. Stop here if only preparation was requested.

## 4. Commit the change

Confirm step 2 passed on the current candidate and review the actual index before committing the source change and changeset. Skip an existing commit.

## 5. Version and validate

Run `corepack pnpm exec changeset version` once at the submodule's release root when applicable. Reconcile the actual manifest and changelog changes with the plan, including automatic dependent bumps. Check consumed changesets and confirm every released dependency and peer range accepts its intended version. Resolve unexpected additions or omissions before proceeding. Update affected lockfiles with the pinned package manager and review overrides for drift.

Compare the result with step 2. Repeat affected checks if build inputs changed. Resolve failures before tagging.

## 6. Commit and tag the release

Stage only reviewed release files, including deleted changesets. Follow tag history for shared versus per-package tags. For a plugin-only release without a clear tag precedent, clarify naming before tagging. Confirm every planned tag is unused locally and remotely. Follow the existing convention, typically `git commit -m "chore: release vX.Y.Z"` and `git tag -a vX.Y.Z -m "vX.Y.Z"`. Record the release SHA and verify each tag peels to it.

## 7. Pack and inspect

Pack each affected package once from its own directory at the tagged commit. For pnpm packages with `workspace:` dependencies, use `corepack pnpm pack` and verify that the archived `package.json` resolves them to publishable versions or ranges. Otherwise use `npm pack --json` or the configured equivalent.

For each archive, capture the actual filename and integrity. If the packer omits integrity, compute it from the archive with `node -e "console.log('sha512-'+require('node:crypto').createHash('sha512').update(require('node:fs').readFileSync(process.argv[1])).digest('base64'))" "<tarball>"`.

Inspect each archive's package name, version, dependency and peer ranges, exports, types, CLI, license, and contents for missing files, workspace-only dependencies, or secrets. Run `npm publish "<tarball>" --access public --dry-run` for each archive with its intended access, registry and dist-tag. Verify tracked files still match the tag. Report the package, version, SHA, checks, archive path, integrity, and any remaining caveats.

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
