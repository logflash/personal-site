---
name: showcase
description: Create or substantially redesign an interactive project detail page on Ian Henriques’s personal site from a report, repository, poster, dataset, or notes. Covers technical storytelling, vector demos, localized routes, Glyphflux transitions, and independent review. Use translate alone for isolated wording changes.
---

# Showcase a project

Write for a technically curious engineer who hasn't read the report. A reader should be able to explain the problem, one consequential decision Ian or the team made, how it worked, and what the evidence shows. Make the page useful even if the reader never touches a control.

Work from the personal-site root. Check Git status and the user's requested scope. Preserve their edits, exact wording, route choices, and existing project card. Change only the card wiring needed to open the page unless asked to change its content. For a proposal or review, stop before implementation. Keep local work reversible. No staging, commits, pushes, or deployment unless requested.

## Understand before building

1. Inspect the supplied materials directly. Look at figures, captions, relevant code, and results as well as abstracts. Check history when attribution matters. Keep a short working record of the evidence for quantitative claims and visual behavior. Flag contradictions and missing evidence. Ask only when an unresolved fact materially changes the page. Never infer permission to publish a private report, dataset, identifying information, or third-party assets from permission to read them.
2. Find the central insight. In a sentence, state what was difficult, what changed, and why it mattered. Choose a visual that makes the mechanism or comparison visible. Drop background that doesn't help the reader understand that insight.
3. Inspect two comparable existing pages, including a rendered example where possible. Choose by teaching problem as well as category. Use these as starting points.

| Goal                                 | Example slugs                                   | Common sections                                         |
| ------------------------------------ | ----------------------------------------------- | ------------------------------------------------------- |
| Explain an experiment or model       | timeskip, hart-mac, interp, fmri, safety, astar | Approach, Evaluation, Code                              |
| Show concurrent hardware             | pqueue                                          | Design, Performance, Code                               |
| Connect physical and digital systems | solar, pacbot                                   | Schematic, Breadboard, Validation or Architecture, Code |
| Demonstrate a developer workflow     | navmemo, mojilint, gt-rrweb, glyphflux          | Demo, Features, Code                                    |

## Build and review

- Draft with [writing](references/writing.md). Read [visualization](references/visualization.md) before choosing graphics or controls. Use the simplest interaction that lets the reader discover the insight. Adapt the sections to the work.
- Follow [integration](references/integration.md) for card, localized route, navigation, morph assets and checks. Read the repository's [translate skill](../translate/SKILL.md) before editing content. Capture the translation patch before any generation or dev startup can consume the changes.
- Render the actual page. Run the [review procedure](references/review.md), including the local checker and independent clarity and UX reviews. Iterate on concrete findings. Recheck affected translations and interactions after revisions.
- Share the local URL, key design choice, evidence limits, checks and reviewer verdicts, any untested cases, and a short suggested commit subject. Distinguish a working preview from a commit-ready page. Report blockers honestly. Never substitute a passing script for reading and looking at the page.
