---
name: showcase
description: Create or substantially redesign an interactive project detail page on Ian Henriques’s personal site from a report, repository, poster, dataset, or notes. Covers technical storytelling, vector demos, localized routes, Glyphflux transitions, and independent review. Use translate alone for isolated wording changes.
---

# Showcase a project

Write for a technically curious engineer who hasn't read the report. A reader should be able to explain the problem, one consequential decision Ian or the team made, how it worked, and what the evidence shows. Make the page useful even if the reader never touches a control.

Work from the personal-site root. Check Git status and the user's requested scope. Preserve their edits, exact wording, route choices, and existing project card. Change only the card wiring needed to open the page unless asked to change its content. For a proposal or review, stop before implementation. Keep local work reversible. No staging, commits, pushes, or deployment unless requested.

## Understand before building

1. Inspect the supplied materials directly. Look at figures, captions, relevant code, and results as well as abstracts. Check history when attribution matters. Keep a short working record of the evidence for quantitative claims and visual behavior. Flag contradictions and missing evidence. Ask only when an unresolved fact materially changes the page. Never infer permission to publish a private report, dataset, identifying information, or third-party assets from permission to read them.
2. Find the central insight. Identify the problem or research question, the decision Ian or the team made, and what followed. Separate **how it works** from **what the evidence shows**. Explain tradeoffs or comparisons when supported. Never invent a predecessor, benchmark or failure to create a story.
3. Inspect two other project pages. Choose one for its subject and one for how it teaches. Look at rendered pages when possible. Notice the opening paragraphs, the work each visual does, the space around it and how the author interprets it. Use the current site as the style reference. Borrow decisions that fit the project, without copying its wording or layout.
4. Choose short, descriptive section names that match the site's navigation. Reuse existing section labels when the content fits. Let the work decide the emphasis. A physical design might follow assembly and validation, a study might follow the method and evidence, and a tool might start with a working example. Link to useful source materials at the end.

## Build and review

- Before coding, use [writing](references/writing.md) and [visualization](references/visualization.md) to sketch the explanation in working notes. For each difficult idea, identify what the reader can **see happen** and what they can **infer from it**. Fix any gap where the reader must mentally simulate the main contribution. Keep controls simple without losing the mechanism. Adapt the sections to the work.
- Follow [integration](references/integration.md) for card, localized route, navigation, morph assets and checks. Read the repository's [translate skill](../translate/SKILL.md) before editing content. Capture the translation patch before any generation or dev startup can consume the changes.
- Run `corepack pnpm lint:design` during layout work. It checks representative components. Add a small sample when introducing a new shared pattern. Keep one-off visualizations in the page review.
- Render the actual page. Run the [review procedure](references/review.md), including the local checker and independent clarity and UX reviews. Iterate on concrete findings. Recheck affected translations and interactions after revisions.
- Share the local URL, key design choice, evidence limits, checks and reviewer verdicts, any untested cases, and a short suggested commit subject. Distinguish a working preview from a commit-ready page. Report blockers honestly. Never substitute a passing script for reading and looking at the page.
