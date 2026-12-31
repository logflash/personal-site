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
- Inspect parent and submodule status, staged and unstaged diffs, recent release commits and tags, changesets, CI, and publish scripts. Check for automated publishing before pushing. Follow package-specific conventions. The examples in the references assume a public stable release using pnpm and Changesets.
- Before proposing or writing a commit, check recent subjects in that repository with `git log -12 --format=%s`. Follow comparable commits for prefixes, capitalization, wording and release naming. Favor short, specific subjects. Apply each submodule's own conventions to its commits and check the parent separately.
- In step 3, show **all proposed commit messages together** by repository, including the fix, release, consumers and parent. Base them on reviewed candidate diffs. Label any remaining prerequisites. A preview does not mean every commit is ready. Show revised messages before committing. Continue within existing authorization.
- Before each commit, inspect `git status --short`, `git diff`, `git diff --cached` and `git diff --cached --check` in that repository. Verify the exact intended paths, contents and passing checks. Keep unrelated staged work separate. Never commit an incomplete bump or include unrelated files.
- On resumption, reconcile each package against the commit, tag target, tarball, npm version, remote refs, and GitHub release as applicable. Skip completed work. Stop on conflicting versions, hashes, or diverged refs. Preserve unrelated edits and existing tags. Never infer permission to amend or force-push.

## Release steps

Read the linked procedure for the requested phase before acting. For a partial range, verify prerequisites from existing evidence and perform only the requested steps. Run commands from the personal-site root unless a procedure specifies another directory.

### Preflight and local release

Use [preparation](references/preparation.md) for steps 1–7. Read [verification](references/verification.md) for readiness, cache decisions, builds and any required rechecks, including after versioning or a consumer change. On a strictly read-only request use only status checks.

1. Select packages, plan dependency order and prepare relevant producer and consumer changes.
2. Verify tracked working files and isolated versioned candidates, including affected Vercel builds.
3. Preview all commit subjects, staged paths and deferred work. Stop here for preflight.
4. Commit the reviewed source change and changeset.
5. Version and validate the affected packages and lockfiles.
6. Commit and tag the release.
7. Pack and inspect each archive. Use the [npm handoff](references/rollout.md#8-user-publishes-to-npm) to give the user commands and stop.

### Publication and rollout

Follow [rollout](references/rollout.md) for steps 8–10 and per-repository cleanup.

8. The user publishes the inspected archives in dependency order.
9. Verify all npm versions and integrity before pushing producer refs and creating missing GitHub releases.
10. Finalize and verify consumers in dependency order. Clean each repository only after its own rollout succeeds.
