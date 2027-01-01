# Make the mechanism visible

## Choose what to show

Start with the relationship the reader needs to understand. Could the same chart describe a completely different implementation with identical results? If so, it can explain the outcome, but the design still needs an explanation.

- **Make the underlying structure recognizable.** Find what actually interacts in the source. Preserve the connections, spatial relationships, dependencies or intermediate representations that determine the behavior. Simplify the number of elements before discarding those relationships. For an abstract system, show the relevant objects and the rule connecting them.
- **Make one change easy to follow.** Choose a small valid example with an interesting decision. Let the reader see what was present before, what changed, and what stayed put. Use stable positions, labels and identities so the same object can be followed across states. Put the explanation near the first paragraph that needs it.
- **Reveal what the design enables.** Follow the change far enough for the consequence to become visible. When sequence matters, show the intermediate states. When a constraint matters, let the reader see where it binds. Pick a meaningful initial state and make the decisive moment easy to revisit. Use a static comparison if it communicates the relationship more clearly than motion.
- **Connect the example to the evidence.** Compare like inputs on common scales. Make the cost, limit or unchanged quantity visible alongside the benefit. If a reader could mistake one example for a general result, use a supported contrast or boundary case. Explain what changes between a teaching example and the full experiment.

These are questions to answer, not a quota of figures. One well-designed view can cover several. Add a separate view when the reader needs a different scale or relationship. Remove views that merely repeat the same fact. For tools, the visible behavior of a real workflow may itself be the mechanism. For observational work, show how a measurement supports the inference without inventing causality.

## Follow the contribution

Use whichever questions fit the material. A project can span more than one. Check each transition in the explanation. If a result appears by magic, show the step that produced it.

- **Physical engineering.** Which constraint changed what Ian built? Trace the path of a signal, force, material or energy through the actual components. Where useful, connect a design choice to its physical realization and the measurement that tested it. Let readers recognize the same part across views. If the control algorithm is familiar, give the hardware decisions room. Never fill gaps in a photograph with speculative wiring.
- **Research.** How did the raw observations become a result? Follow one observation through the method, then show what the broader evidence supports. Choose the contrast that most changes the reader's interpretation, even if it isn't the highest score. If two explanations fit, show the observation that makes each plausible and what the experiment could distinguish.
- **Developer tools.** Start with a realistic task a developer wants to finish. Follow one small artifact from a visible problem to a verified outcome. Show what changes, what deliberately stays the same and where human judgment enters. If the tool has distinct operations that work together, let a reader see how the output of one becomes the input of another. Don't hide the interesting work behind a single “fix” button. Check inputs, outputs and any simulated commands against the actual tool or its tests. Keep secondary capabilities in concise feature bullets.

## Check the first draft

Read the paragraph beside the initial state. Does the reader see the example it describes before touching anything? Compare the alternatives with the simplest competing explanation in mind. If the example changes both the method and the resources available, hold the resources fixed for a second comparison or narrow the claim. Label an illustrative calculation separately from measured results.

Read the visible text and controls in order, without the implementation notes. Can a reader tell what the author actually made, watch one decision take effect and explain the outcome? Check for missing connections between a drawing and a real build, between a measurement and an interpretation, or between a changed source and the visible result. Add only the missing evidence. Often a label, a highlighted path or one more state in an existing figure is enough.

## Build the visual

For independent inputs, write down the expected visible outcome for each meaningful combination before coding. Check that changing one input leaves the others intact. Where order matters, make the dependency visible. A reader should be able to distinguish a partial fix from a complete one.

Treat photographs and video frames as evidence to study. For the site's vector presentation, use verified outlines, landmarks or measurements from those sources. Label an illustration as such when readers could mistake it for an observation. If the original pixels are essential to the claim, link the permitted source and explain what to inspect there.

- Use the report and implementation for geometry, colors with established meanings, units, progression and labels. Prefer small verified data extracts or deterministic simulations. Keep the origin and transformation of derived data auditable. Do not bundle a large dataset or model just to show one result.
- Draw with SVG and HTML/CSS. No raster diagrams, screenshots as page assets, or bitmaps embedded in SVG. Use reusable geometry for repeated structures. In 3D projections check occlusion, viewpoint, scale and physical constraints. Keep labels readable, including when translated. Use HTML labels where scaling an SVG would shrink the text too far.
- Match the site shell, heading hierarchy, paragraph rhythm, monospace size, corner radii, lines and controls. Look in `src/styles/{base,content,walkthrough}.css` and a close page's styles. Reuse category accents from the site's tokens, with translucent fills in either theme. Keep purple for links and established action states. Don't give a static readout button styling. Pair color with a shape, label or position.
- Scope diagram styles to the figure itself. Shared headings, controls and resource cards can contain their own SVGs. Check the whole page down to its final link on a narrow screen, including icon size and text wrapping.
- Use the shared heading components so hashes align with the text and revealing the scroll arrow leaves the heading still. Use body-size semibold subheadings and `--paragraph-gap` on both sides. Match nearby monospace roles (typically 11.5–12px diagram labels and 13px inline code). Keep project filters neutral when selected and match their borders to the category cards in both themes.
- Keep icon hit areas centered and aim for at least 44px on compact layouts. Check that menus stay in the viewport and that hover, selection, disclosure, and theme changes leave unrelated controls in place. Check text at 85%, 100%, and 125%, including the longest translated labels. Keep intentional scrolling within the relevant figure.
- Compare adjacent paragraphs in the rendered page with a neighboring project. Shared wrappers can reset margins. Check the actual gap after the introduction, between paragraphs, and after figures against the site's paragraph gap. Prefer a short label with its value and unit over strings of metadata separated by dots.
- Put essential meaning in accessible text. Provide a concise localized description of informative SVGs. Hide redundant decoration from assistive technology. Label controls, support keyboard and touch, maintain visible focus, and avoid hover-only explanations.
- Keep controls and figures stable as labels and values change. Use the existing play, reset, step or slider idioms only where useful. Guide through the current state instead of forcing a tutorial sequence. Explain a change only when it actually happened. Keep text selectable.
- Check that the final frame still conveys the result. If two methods finish at different times, keep their completion times visible after both finish. A reader who scrubs past the decisive moment should still see the difference.
- Remember meaningful selections such as a chosen cycle or comparison mode with `useRememberedState`. Test a nondefault selection through Back, Forward and a locale switch. Keep transient playback and hover state local.
- Honor reduced motion. Provide a readable still or manual stepping. Derive moving parts from a common timeline. Check first, middle and last frames, pause, restart, rapid input and navigation away. Clean up timers, observers, animation frames and listeners. Keep the first server and client render consistent.
- Fit a narrow screen by changing layout or simplifying labels before reducing font sizes. Test browser text scaling, long translations, enlarged text and both themes. Inspect overlaps and clipping visually even if automated bounds checks pass.
- Keep custom logic and assets local to the page. Reuse existing components before introducing new dependencies. Avoid adding global work to unrelated routes. Keep standalone demos isolated from whole-site recording, following the existing gt-rrweb pattern where needed.
