# Prepare the release

## 1. Prepare dependencies and select release files

Review pending changesets against the changes since each package's last release. Check Changesets fixed and linked groups, internal dependency rules and plugin peer ranges. List each directly affected package with its own bump and a user-facing summary. A core minor and a plugin patch can share a changeset. Leave compatible, unchanged plugins alone unless release rules require a bump. Resolve unrelated pending changesets before versioning.

Run `node .agents/skills/publish/scripts/release-order.js <package> ...` from the site root with the selected npm package names. Use the [planner](../scripts/release-order.js) output for the step 3 preview, step 8 npm order and steps 9-10 Git rollout. Recheck the plan after versioning. Resolve ambiguous edges and cycles before publication. Only requested public packages are included in npm order. The Git order also covers downstream repositories. Skip unchanged repositories.

Identify consumers and deployment targets from manifests, workspace overrides, imports, gitlinks, CI and Vercel configuration. Preview version changes in an isolated copy, including automatic dependent bumps. Test plugins against the proposed core version before widening peer ranges.

When authorized to prepare the release, use judgment to stage only relevant source, changesets, new build inputs, consumer manifests, overrides and resolvable lockfile changes in their respective repositories. Review each index for unrelated work, including tooling experiments and formatting-only edits. Unstage unrelated files with `git restore --staged -- <paths>` or unrelated hunks with `git restore --staged --patch -- <path>`. Preserve all working files and edits. If the index contains unique work absent from the working tree, preserve it in a separate local patch or isolated index before unstaging. Never discard changes to clean up a release. Compare the staged diff and working files before and after, then report what was unstaged. Use an isolated candidate checkout if needed. Defer registry-dependent lock entries and future gitlink SHAs until available.

## 2. Verify tracked working files

Follow [verification](verification.md) before counting a pass. Checks do not require a clean working tree. Production builds copy current tracked files, including unstaged edits and deletions. Stage new release inputs so they are tracked. Leave unrelated experiments unstaged.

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
