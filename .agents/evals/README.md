# Repository skill evaluations

Run from the site root. This reviewer tool never starts an agent or runs release commands. Evaluate only relevant cases on demand. Run the offline grader tests with `node --test .agents/evals/run.test.js`.

## Run a trial

Prepare a disposable repository per trial. For the two audit cases use site revision `fddb2a3ed2317f45a599d5a164afcfa2faf9565a` with matching submodules. Keep later history, other checkouts, logs, credentials and grading files inaccessible to the agent. A linked worktree alone exposes later history. Export the snapshot into a separate sandbox with fresh local Git metadata and no remote.

Copy the skills under test and AGENTS.md, excluding ignored files and .agents/evals. For a baseline omit the skills and their routing instructions. Commit the fixture locally. Build a preview there for browser cases. Start with a clean index and working tree. Never grant publication access. Release scenarios are hypothetical.

```sh
node .agents/evals/run.js list
node .agents/evals/run.js card partial ../trial > ../result.json
node .agents/evals/run.js prompt partial
# After the trial and independent review
node .agents/evals/run.js score ../result.json
```

Create the card **before** the trial. Give the agent only the prompt. Keep the card outside its sandbox. Use the same model, tools, limits and fixture across comparisons. Append `baseline` to both card and prompt commands for a no-skill comparison. Use separate candidate score runs for different skill versions. Shuffle outputs before subjective review.

## Grade and measure

Set `skills` to the repository skills observed in the trace or `[]`. Enter `pass`, `fail` or `blocked` and specific evidence for every human criterion. Judge meaning, behavior, scope and side effects independently. For repair, replay the altered and original files and run the regression test. A diff alone cannot establish correctness.

Score before discarding or reusing the trial. The grader compares HEAD and the index with the clean start, rejects Git-visible changes on read-only tasks and checks for source and test changes on repairs. For point edits it checks the exact source replacement, matching removed and added keys in all three catalogs, nonempty translations and unchanged unrelated entries. It allows known generated files. Review their contents and validate localization separately. Git checks cannot detect reverted operations, ignored outputs or external actions. Use the trace for those. Cards from before checkout tracking require a fresh trial.

Optionally enter total `inputTokens`, `outputTokens` and wall-clock `seconds` from the run. Count cached input once, include delegated work where measurable and leave unavailable fields null. Avoid storing raw traces. Pass multiple independent cards to `score` to group costs by baseline and candidate. Compare equivalent case mixes only. Each cost includes failed and blocked attempts divided by fully successful tasks, including correct routing. Missing data or zero successes yields `n/a`. Any failed, incomplete or blocked card exits nonzero.

## Private holdouts

Use public cases during development. Before a final comparison, freeze the candidate and have an independent reviewer supply unseen cases outside both the repository and agent sandbox. Prefix each command with `node .agents/evals/run.js --holdout <private.json>` in place of `node .agents/evals/run.js`. Normal commands never load private cases. Keep the private file and reviewer outputs away from the skill author during tuning.

Repeat `--holdout` before the command to combine private files for listing, prompting, creating cards or scoring. Only the supplied private cases are available. IDs and exact prompts must be unique across all supplied files and the public suite. File order does not affect a case’s fingerprint.

```sh
node .agents/evals/run.js --holdout ../audit.json --holdout ../translate.json list
```

Follow the schema in cases.json with new IDs, prompts, expected skills and review criteria. Cases default to read-only. Set `repair` to true for a source and test fix or supply `point` with unique full English labels `from` and `to` for labels.ts. The runner fingerprints each case on its card. The reviewer must check for paraphrases and other leakage. Compare aggregate outcomes first. Once a case informs revisions, retire it from blind testing.
