# Make the mechanism visible

Choose the smallest example that exposes the decision or tradeoff. Write down what someone should be able to predict after trying it. Keep a useful initial frame, a clear affordance, and an observable consequence. Prefer one meaningful comparison to several decorative controls.

Ask what the reader must already understand to interpret the comparison. If a chart shows the benefit but leaves the mechanism to the imagination, show one concrete operation first. For example, a timing chart shows how much work overlaps. A parent and two children exchanging values show why separate circuits can do that work. Use a small static diagram when it teaches enough.

| Teaching problem                               | Pattern to study                                                                                  |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Several operations overlap                     | Pqueue shows work advancing through levels. Distinguish elapsed cycles from completed operations. |
| Different model outputs need a fair comparison | Timeskip and Hart keep inputs or controls aligned. State what changes between runs.               |
| Several views describe one system              | Interp and Pacbot share state between diagrams. Project positions from one coordinate model.      |
| A reader needs spatial context                 | Fmri links measured values to areas. Solar follows a circuit across representations.              |
| A library preserves state across navigation    | Navmemo uses a miniature browser. Keep its history separate from the site's own history.          |

## Build the visual

- Use the report and implementation for geometry, colors with established meanings, units, progression and labels. Prefer small verified data extracts or deterministic simulations. Keep the origin and transformation of derived data auditable. Do not bundle a large dataset or model just to show one result.
- Draw with SVG and HTML/CSS. No raster diagrams, screenshots as page assets, or bitmaps embedded in SVG. Use reusable geometry for repeated structures. In 3D projections check occlusion, viewpoint, scale and physical constraints. Keep labels readable, including when translated. Use HTML labels where scaling an SVG would shrink the text too far.
- Match the site shell, heading hierarchy, paragraph rhythm, monospace size, corner radii, lines and controls. Look in `src/styles/{base,content,walkthrough}.css` and a close page's styles. Reuse category accents from the site's tokens, with translucent fills in either theme. Keep purple for links and established action states. Don't give a static readout button styling. Pair color with a shape, label or position.
- Put essential meaning in accessible text. Provide a concise localized description of informative SVGs. Hide redundant decoration from assistive technology. Label controls, support keyboard and touch, maintain visible focus, and avoid hover-only explanations.
- Keep controls and figures stable as labels and values change. Use the existing play, reset, step or slider idioms only where useful. Guide through the current state instead of forcing a tutorial sequence. Explain a change only when it actually happened. Keep text selectable.
- Check that the final frame still conveys the result. If two methods finish at different times, keep their completion times visible after both finish. A reader who scrubs past the decisive moment should still see the difference.
- Remember meaningful selections such as a chosen cycle or comparison mode with `useRememberedState`. Test a nondefault selection through Back, Forward and a locale switch. Keep transient playback and hover state local.
- Honor reduced motion. Provide a readable still or manual stepping. Derive moving parts from a common timeline. Check first, middle and last frames, pause, restart, rapid input and navigation away. Clean up timers, observers, animation frames and listeners. Keep the first server and client render consistent.
- Fit a narrow screen by changing layout or simplifying labels before reducing font sizes. Test browser text scaling, long translations, enlarged text and both themes. Inspect overlaps and clipping visually even if automated bounds checks pass.
- Keep custom logic and assets local to the page. Reuse existing components before introducing new dependencies. Avoid adding global work to unrelated routes. Keep standalone demos isolated from whole-site recording, following the existing gt-rrweb pattern where needed.
