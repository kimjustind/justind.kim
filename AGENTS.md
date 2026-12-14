# justind.kim

Justin Kim's single-screen personal site: a playful floating origami island,
the name Justin Kim, a local clock, a day/night button, and three text links. Static GitHub Pages site
with a custom domain supplied by `CNAME`.

## Stack

- Three hand-written runtime files, no build step, framework, package manager,
  or generated assets: `index.html`, `index.css`, and `game.js`.
- `index.html` owns the heading, accessible text links, ink-blob data favicon,
  and scene mount. Preserve the exact existing destination URLs and favicon.
- `index.css` owns the responsive layout, typography, day/night tokens, text
  links, focus ring, and scene text. Use one stylesheet and one reduced-motion
  block at its end. No autonomous CSS animation.
- `game.js` is an ES module. It loads a pinned three.js version from a CDN and
  builds all geometry and interactions directly in code. No model files,
  images, icon libraries, analytics, or additional network dependencies.
- The 3D models and paper surface design in `game.js` were authored by
  GPT-6.2-Astra. Route model, geometry, and surface changes through that work.
- Fredoka loads from one Google Fonts stylesheet link. No CSS `@import`.

## Scene contract

- `#island-scene` is the full available scene container for the renderer canvas.
  Measure this element and resize the renderer and camera when it changes.
- `#object-label` provides object names and polite live announcements.
- `#island-hint` provides a short gesture hint, visible only with `.scene-ready`.
- Follow the visitor's local clock on each minute tick, on return to the
  visible tab, and on pageshow. Ease darkness from 1 to 0 at dawn (06:00 to
  08:00) and 0 to 1 at dusk (18:00 to 20:00). Set `body.night` at darkness
  of 0.5 or higher and `body.day` below it.
- `#theme-toggle` is a native button naming the destination mode. Blend from
  the current darkness to full day or night over 1.2 seconds, instantly with
  reduced motion. The manual choice lasts for this visit and leaves the clock alone.
- `#local-clock` is a non-live `time` element formatted in the visitor's locale
  with hours and minutes. Its datetime is an ISO timestamp. Update on minute
  boundaries and when the page becomes visible. A visually hidden plain-text
  "Local time " prefix labels the value; do not put aria-label on the time.
  Both controls work without 3D. Hide `.sky-controls` in the HTML until the
  clock and button are initialized, before importing three.js. Preserve the
  explicit `[hidden]` CSS rule so controls stay absent with JavaScript off.
- One darkness value drives the CSS sky, text, `theme-color`, paper palettes,
  lighting and stars. Keep the same renderer, canvas and world throughout
  the blend, preserving rotation, selection and reactions. Reuse Astra's model
  and surface code. Redraw on darkness changes even with reduced motion.
- Add `.scene-ready` to the body only after a successful render. If the CDN or
  WebGL is unavailable, leave the name, clock, theme button, and links visible on the changing CSS sky
  background without loading text or visible error messages. The fallback
  also removes the scene's group role, label, and hint description.

## Appearance and interaction

- Day uses a pastel sky, grassy greens, sandy paper, and soft cloud whites.
  Night uses navy, blue-grey paper, and ice-blue highlights. Keep text and
  focus indicators strongly contrasted against both sky colors.
- Model the island and its objects as folded matte paper with flat facets,
  thin edges, and subtle grain. Use shading to describe folds and omit drawn
  triangle lines. The friend is a round paper ghost in dark ink with white oval
  eyes, a wispy tail curled to the left and a small top hat tilted to the right.
- The island spins with mouse or touch dragging. A mailbox opens tbh.vc,
  a computer opens GitHub, and a briefcase opens LinkedIn. Hover or tap reveals
  the destination name. Poking the friend or its hat triggers a hop,
  paper flip, or wink with a twinkling star.
- Keep ordinary text links usable independently of the canvas. Each opens
  in a new tab with `rel="noopener noreferrer"`. Preserve a strong visible
  keyboard focus ring and comfortable touch targets.
- Respect `prefers-reduced-motion`: no idle motion, and reactions become quick
  pose changes. Direct dragging remains available. Pause rendering while the
  tab is hidden.
- Keep the heading at the top, a generous scene in the center, and plain links
  near the bottom. Check 390 by 844 and 1440 by 900 without horizontal overflow.
- Keep copy minimal and avoid em dashes. Do not add biographical content,
  additional destinations, sound, or extra pages.

## Change and publication policy

Keep changes within the authorized files. Do not add repository files or alter
`README`, `CNAME`, `.gitattributes`, or `.gitignore` without explicit permission.
Coordinate scene work through the agreed DOM contract.

A push to `main` publishes the site. Publication requires explicit approval
and Auditor Andy's review before any push. Do not commit, push, create a pull
request, publish, change Git configuration, or delegate work unless the user
explicitly authorizes it. Local checks do not require a build step.

- When `index.css` or `game.js` changes, bump its `?v=` value in `index.html`
  to the new short commit hash or date. Cloudflare caches both files for 4 hours.
