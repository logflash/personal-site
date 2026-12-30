# Review before handing off

## Run the page

Read each resource link as a visitor would. Check that its icon, badge and description match the actual destination. Some shared components default to a document type. Use an ordinary inline link if the component cannot represent the resource accurately.

Use a current local preview of this checkout. Reuse the user's running server when available. Otherwise follow [the startup order](integration.md#glyphflux) after applying translations. Normal startup is `corepack pnpm run dev --port 5174`. Check the actual port and the server response. Give the user the working URL, including a LAN address only if requested. Leave their server running.

From the site root, replace the slug and origin below. The optional final argument is a Playwright Chromium channel, defaulting to installed Chrome. For Edge use `msedge`.

```sh
node .agents/skills/showcase/scripts/check-project-page.js YOUR_SLUG http://localhost:5174
```

The checker expects the existing literal card, route and `<slug>-title` conventions. It uses fresh browser contexts in English, Spanish and Japanese, at 1440px and 360px. It checks card entry, desktop morph events, title equality, section anchors and navigation, both themes, horizontal overflow, local resource cards, filtered return, Back, Forward, and a locale change. Narrow runs use touch emulation and reduced motion. Investigate errors. If an intentional new pattern differs from the checker, verify it independently and explain the gap.

English desktop last lines and SVG text bounds are advisory. Inspect the rendered result before editing. The checker cannot establish factual accuracy, motion quality, external link availability, exact scroll restoration, or physical device behavior.

## Exercise the actual experience

- Inspect rendered frames with the site's fonts loaded. Compare to neighboring pages. Check desktop at 100%, 320px, a typical phone, intermediate widths and enlarged text. Test normal motion on mobile too. Review both themes, keyboard focus, touch, zoom, reduced motion, and long localized strings. Inspect the page in other available engines for browser-sensitive visuals. Distinguish emulation from device testing.
- Operate the new demo from its initial state through a meaningful outcome. Check boundaries, repeated input, interruptions, reset and leaving mid-animation. Compare visual states with the source. Check layout before and after interaction. Verify local and external resources including targets and file contents.
- Enter from a filtered, scrolled Projects list. Check full-title morphs in both directions and rapid reversals. Return using the heading action and desktop sidebar. Confirm filter and position restoration, then Back to the detail and Forward to the restored list. Test direct entry, hash refresh, section jumps, and changing locales with a panel open. Check equivalent reading position after translation.
- Record through the avatar from Projects, enter the new page and move a control well away from its default or midpoint. Stop recording, seek to the end and compare the visible control, readout and diagram in the replay iframe in two locales. Verify translated labels, pointer placement and animation timing. Follow the whole-site replay examples in `scripts/test-site-experiments.mjs`. Avoid nested recording. If unavailable, report that specific gap.
- gt-rrweb masks inputs. A range thumb can return to its midpoint in replay even when the diagram and readout are correct. Verify the actual thumb position. Preserve masking. For public demo state, a presentation layer can reflect the already-visible value while a native range handles focus, touch and keyboard input. Never mirror private input into the DOM to evade masking.
- Run the translate checks and relevant site checks via `corepack pnpm run <script>`. For a new page run `lint` and set `EXPERIMENT_BASE_URL` to the live development origin for `test:experiments`, `test:page-memory` and `test:font-endpoints`. Then run `build` (includes TypeScript checking) before `test:accessibility`, which launches its own production server. Run `typecheck` separately if build coverage changes or for earlier feedback. Add focused tests for new behavior. Avoid duplicate builds when the same inputs were already verified. Review the final Git diff, generated artifacts and untracked files. Preserve unrelated changes.

## Request independent criticism

For a substantial new page use two independent, read-only reviewers when delegation is available and permitted. Start fresh without the implementation conversation. Supply the brief, explicit user preferences, permitted source materials, relevant files, local URL, and two comparison pages. Never send private material to external services. Do not tell reviewers what verdict to reach. Ask each for concrete, prioritized findings and a verdict. If independent agents are unavailable, perform separate passes using the prompts and disclose the substitution.

**Clarity reviewer**

> Read the page before opening the source materials. Explain the task, contribution, mechanism and takeaway in your own words. What could you now predict about a different input or condition? Point to the part of the page that supports that prediction. Identify the first point where you had to guess. Then compare the claims against the report, code or other supplied evidence. Challenge attribution, missing setup, quantities, causal claims, unexplained terms, redundant conclusions and unclear transitions. Quote the trouble spot and give a concise correction with supporting evidence.

**UX reviewer**

> Start with the rendered page. What does the initial view communicate? Follow one example through the interaction. Point to the exact visual evidence that explains the design decision and the evidence that shows its effect. What did you have to reconstruct mentally? If you could read the result but missed why it happened, identify the missing relationship. Then compare with the supplied sources and two existing pages. Check desktop and mobile widths, intermediate and final frames, geometry, clipping, hierarchy, orphans, typography, interaction cues, layout shifts, accessibility, themes and localization. Cite viewport, locale and reproduction steps. Does this feel like the same author?

Treat a missing explanation of the main contribution as a substantive finding even when the numbers, styling and controls are correct. Repair the specific gap and repeat the reading test. Avoid adding a diagram merely to satisfy a reviewer if a simpler revision conveys the same information.

Resolve substantive issues and ask the same reviewers to examine the affected parts again. Recheck translations and relevant tests after changes. Keep supported user decisions when a reviewer merely prefers different wording. Stop once there are no material unresolved findings and both reviewers find the result satisfactory. If evidence, access or a user decision prevents resolution, report the remaining disagreement or blocker precisely. Do not claim independent approval without receiving it.
