# justind.kim

Justin Kim's single-screen personal site: a playful floating origami island,
the name Justin Kim, a 24-hour clock, an infinite day/night bar with a Now
button, and three text links.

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
- Start at local time with Now active. While live, refresh the clock, strip
  and sky every two seconds, on pageshow and on return to a visible tab.
  Pause refreshes during a press. Keep a chosen time until Now is pressed.
- One unwrapped time in minutes drives the clock, strip, darkness, glow and
  light direction. Wrap only for display. Ease darkness from 1 to 0 at dawn
  (05:00 to 09:00, pink) and 0 to 1 at dusk (17:00 to 21:00, orange).
  Set `body.night` at darkness of 0.5 or higher and `body.day` below it.
  Keep the CSS sky, text, `theme-color`, paper palettes and stars in sync.
  All lit paper materials, including clones, share darkness and sunDir uniforms.
  Redraw when time changes, including with reduced motion.
- `#local-clock` is a non-live `time` element above the bar with a visually
  hidden "Time on the island " prefix. Floor minutes and format HH:MM with
  two digits in 24-hour time using arithmetic, independent of language and
  daylight saving changes. Match datetime to the displayed time. Do not put
  aria-label on the time.
- `.time-bar` is a focusable slider labelled "Time of day". Write aria-valuenow
  (0 to 1439) and aria-valuetext (HH:MM) once per change of destination minute.
  Both match the clock at rest. Keep the slider's visible focus ring
  clear of the clock and Now.
- `#time-now` is an always-visible native pill button centred below the bar.
  Fill it and set aria-pressed to true while live. Outline it otherwise.
  Filled text is #eef7fa by day and #101b30 by night with at least 4.5:1
  contrast. Pressing Now fills it immediately and rolls the shorter way back
  to local time. Keep keyboard focus on Now and preserve the island's pose.
- Hide `.sky-controls` in the HTML until the clock, bar and Now are initialized,
  before importing three.js. Preserve the explicit `[hidden]` CSS rule so the
  controls stay absent with JavaScript off. Keep the same renderer, canvas
  and world while rolling, preserving rotation, selection and reactions.
  Reuse Astra's model and surface code.
- Add `.scene-ready` to the body only after a successful render. If the CDN or
  WebGL is unavailable, keep the name, clock, bar, Now and links working on
  the changing CSS sky without loading text or visible error messages. Remove
  the scene's group role, label and hint description. Stop requesting frames
  when the strip rests in this fallback.

## Appearance and interaction

- Day uses a pastel sky, grassy greens, sandy paper, and soft cloud whites.
  Night uses navy, blue-grey paper, and ice-blue highlights. Keep text and
  focus indicators strongly contrasted against both sky colors.
- Model the island and its objects as folded matte paper with flat facets,
  thin edges, and subtle grain. Use shading to describe folds and omit drawn
  triangle lines. The friend is a round paper ghost in dark ink with white oval
  eyes, a wispy tail curled to the left and a small top hat tilted to the right.
- Keep the folded sun and moon centred as they crossfade. The strip repeats
  in both directions with faded ends, tiny stars and paper clouds. Drag it
  horizontally one-to-one at 640px per day. Allow vertical touch panning.
  Tap a spot to centre it or flick to coast. Catching a roll stops it without
  a tap. A still press over 500 ms preserves live or chosen time.
  Holding still before release stops the flick.
- Track only the initiating primary pointer. Ignore other fingers and right
  clicks. Cancellation and lost capture end the press without a tap or flick.
  Use the dominant wheel axis, accounting for pixels, lines and pages. Leave
  Ctrl+wheel to the browser. Arrows step 15 minutes and PageUp/PageDown step
  60 minutes. Leave Ctrl, Meta and Alt key combinations alone.
- The island spins with mouse or touch dragging. A mailbox opens tbh.vc,
  a computer opens GitHub, and a briefcase opens LinkedIn. Hover or tap reveals
  the destination name. Poking the friend or its hat triggers a hop,
  paper flip, or wink with a twinkling star.
- Keep ordinary text links usable independently of the canvas. Each opens
  in a new tab with `rel="noopener noreferrer"`. Preserve a strong visible
  keyboard focus ring and comfortable touch targets.
- Respect `prefers-reduced-motion`: no idle motion, and reactions become quick
  pose changes. Time changes are instant, with no glide or coast, even if the
  setting changes during a roll. Direct dragging remains available. Pause
  rendering in hidden tabs and resume without adding hidden time to motion.
- Keep the heading at the top, a generous scene in the center, and plain links
  near the bottom. Check 390 by 844, 390 by 664 and 1440 by 900 without
  overflow or scrolling.
- Keep copy minimal and avoid em dashes. Do not add biographical content,
  additional destinations, sound, or extra pages.

## Change policy

Keep changes within the authorized files. Do not add repository files or alter
`README`, `CNAME`, `.gitattributes`, or `.gitignore` without explicit permission.
Coordinate scene work through the agreed DOM contract.

Do not commit, push, create a pull request, change Git configuration, or
delegate work unless the user explicitly authorizes it. Local checks do not
require a build step.

- When `index.css` or `game.js` changes, bump its `?v=` value in `index.html`
  to the new short commit hash or date.
