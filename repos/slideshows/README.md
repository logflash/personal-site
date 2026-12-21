# slideshows

I’m Ian Henriques. I created these presentations and the reusable template
for my talks. They use Slidev’s default theme with my own diagrams, animations
and styles.

## Create a presentation

From the personal-site root, create a talk with a unique directory and package name.

```sh
corepack pnpm slides:new my-talk
corepack pnpm install
corepack pnpm --filter my-talk-slides dev
```

Edit `repos/slideshows/decks/my-talk/slides.md`. Set the browser title in the front matter and the cover title
in the first heading. The example shows a reversible visual, a click reveal, two columns
and a closing slide. Delete `components/WaitTimes.vue` when you replace its example.

The generator copies `template/` into `decks/`. Both decks use `shared/SlideCanvas.vue`
for 980 × 552 SVGs and `useClickTracks` from `shared/useTweens.js` for reversible
animations. Edit `shared/closing.md` to change the closing slide across talks.

Use `shared/style.css` for common heading styles and fade timing. Each deck keeps its
own font settings in the front matter and its own overrides in `style.css`.
For a recap, set `class: conclusion` in the slide front matter and use a heading
and a list with `v-click` on each item to reveal it. See `decks/llm-arch/slides.md`.

Run `corepack pnpm --filter my-talk-slides build` for a local build in `decks/my-talk/dist/`.
The website builds `/slides/mmsleep` and `/slides/llm-arch` with `corepack pnpm slides:build`.
The shortcuts `/mmsleep` and `/llm-arch` redirect to those pages. New talks stay out of the
site build until you explicitly add a build command and route. Their source is still
visible in the public repository.
