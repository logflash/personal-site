# Verify release candidates

## Reuse verification

Before any Vercel build, identify producers, consumers, plugins, workspace overrides and direct source imports. Prepare dependencies, verify lockfiles, review tracked working files and confirm required generated assets and tools are available. Review scripts before running them. Use a versioned candidate for release builds. Never count a stale checkout as the proposed release.

From personal-site, inspect the [verification plan](../scripts/verify.js) and run it for the producer. For example:

```sh
node .agents/skills/publish/scripts/verify.js repos/example "@verify" --status
node .agents/skills/publish/scripts/verify.js repos/example "@verify"
```

- On repeated readiness questions, check the current plan, run outstanding safe checks and report remaining steps. Reuse only matching passes. If the request is strictly read-only, use only `--status`. Flag missing release inputs. Unrelated experiments may remain unstaged. Never stage, unstage or publish on a question alone.
- The plan covers standard lint, typecheck, test, e2e and Vercel builds. Run extra named checks with a script name instead of `@verify`. Review coverage against CI and repository-specific requirements. Resolve missing dependencies and missing checks first. Each isolated build runs its frozen install first and may overlap local checks. E2E scripts rebuild shared outputs, so they run in order after local readers. Use `--jobs 1` for serial execution if scripts share other writable resources.
- A full site build can cover the identical localization checks and TypeScript invocation when all application inputs are tracked. The remaining lint checks still run locally. Build failure prevents reuse of partial passes.
- The verifier keeps one private temporary directory per eligible pinned pnpm build. It removes source and build outputs after success, retains dependency installations and validated generator data, and still runs frozen installs on every build. Use `--force` for a cold check. Repository cleanup removes its temporary directory along with the check results.
- The [graph](../scripts/graph.js) follows initialized submodules and package dependencies across the enclosing checkout. Packages in one repo invalidate together. Review for undeclared edges, sibling imports and external consumers. For uncertain coverage run each potentially affected project with `--force`. Explicitly recheck separate checkouts. Use `--env NAME` for additional variables. Tool, ignored input or external changes outside the fingerprint require a forced rerun.
- Fingerprint tracked working files and Git-visible untracked files. Skip Git-ignored project files except for the explicit environment, npm and pnpm metadata inputs in `graph.js`.
- The root `.verifyignore` lists literal basenames and directory names (trailing slash) at any depth for application checks only. Lint and custom scripts still fingerprint excluded files. Changes to the policy or verifier runtime modules invalidate every check. Keep any files read by application checks out of these exclusions. Inspect README and package contents separately when packing.
- The gitignored `.cache/<package>/` retains one JSON result and output log per check. The latest plan is in `.cache/verification.json`. External candidate clones use their own Git directory, so deleting a temporary clone removes its cache. Keep logs local. A matching pass requires unchanged repository and transitive inputs, graph, environment, verifier and log. A missing or failed receipt requires a run. Use timestamps only for reporting. A cache hit is valid only for deterministic checks with complete inputs. Bypass caching for checks with undeclared dependencies or unpredictable external state.
- The [production helper](../scripts/production-build.js) exports the current working-tree contents of Git-tracked paths, including unstaged edits, deletions and initialized submodules, then runs explicit Vercel install and build commands in isolation. Check remote reachability separately. Use a clean clone manually for builds requiring Git metadata or other deployment settings. Never substitute cached checks for artifact generation, installs, live service verification or publication.

### Cache guarantees

- **Correctness.** Assume deterministic commands, a single writer, stable inputs during a run, and complete dependency and environment declarations. A changed producer invalidates all its direct and transitive consumers. Missing or damaged evidence requires rechecking. If assumptions fail, bypass the cache.
- **Laziness.** Within an active release, reuse a successful check when its own inputs, transitive dependencies, execution environment and verifier still match. Adding a consumer does not invalidate existing checks outside its downstream graph. Never skip a changed consumer just because the producer is unchanged.
- **Freshness.** Verification prunes obsolete results in scope and overwrites previous attempts. Status is read-only. Clean each completed repository automatically during steps 9–10. Preserve checks for unfinished repositories. A local commit or partial npm upload is insufficient.
