# The redesign, phase by phase

The approved direction: ivory paper, forest serif headings, one filled action per screen, the river panorama. It
moves over one phase at a time, and each phase is reviewed on its own. Advice, requirements, saved plans and routes
don't change.

| Phase | Screens | State |
|---|---|---|
| 1 | Shared foundation, public homepage, first pass on Home | In review |
| 2 | First questions, navigation, Home | Not started |
| 3 | Explore and Universities | Not started |
| 4 | Plan, progress and applying | Not started |
| 5 | Everything else, including the generated pages | Not started |

## How it fits together

- **`tokens.css`**, the `--alt-*` set: every value a migrated screen uses. The older `--ce-*` and `--color-*` sets
  serve the other screens until they move, and go when nothing uses them.
- **`design.css`**: the shared parts. Every rule needs an `alt-` class, so it can't restyle a screen that hasn't moved.
- **`images/campus-*`**: made from the master artwork by `scripts/build-artwork.py`. The master isn't in this
  repository. If the art changes, give the files new names: they carry no `?v=`.
- **Type:** Georgia for headings and Helvetica Neue or Arial for reading, from the student's own device. Android has
  no Georgia and uses its own serif.
- **Temporary:** the "Home, first pass" block in `design.css` puts the look on Home's present markup. Phase 2
  rebuilds Home and deletes it.

## Before phase 1 (commit `739b7bb`)

- Pages were drawn in Bricolage Grotesque, Hanken Grotesk and Space Mono from `/fonts`. `tokens.css` also names Lora,
  Plus Jakarta Sans and JetBrains Mono, which the site doesn't ship. `styles.css` names them early and overrides most
  of them later.
- No page loads `tokens/*.css`. Its colours and fonts match nothing on screen.
- `index.html` and `app.html` are written by hand, with marked blocks filled in by the generators. `courses/`,
  `universities/`, `fields/`, the information pages and `404.html` are generated, and take their logo from `app.html`.

| Homepage, lab measurements in Chromium | Before | After |
|---|---|---|
| Download at 390 × 844 | 145 KB | 130 KB |
| Download at 1440 × 900 | 145 KB | 279 KB |
| Largest paint at 390 × 844, slow 4G and a slow phone | 0.8 s | 1.0 s |
| Layout shift, worst size | 0.016 | 0 |
| Smallest text | 12 px | 14 px |
| Main button height | 42 px | 58 px |
