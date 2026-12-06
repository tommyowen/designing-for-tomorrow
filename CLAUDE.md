# Designing for Tomorrow (Growth AI / Creative)

Tom Fallon's design point of view, as one scrolling site: a played intro, then eight chapters.
Owner: Tom. Taste and copy calls are his. Internal draft: keep it private unless he says otherwise.

## Build
- `python3 build.py` writes `dist/index.html` (one self-contained page; needs only Python 3).
- Preview: `cd dist && python3 -m http.server 8766`, then open http://localhost:8766. Use a server, not the file, because `work/zenith.html` loads in a frame.
- `tests/sections.py d p03:0,p15:0 name` and `tests/intro.py` take screenshots with Playwright (`pip install playwright pillow && playwright install chromium`). Look at the images before calling a visual change done.

## Where things live
- `content/master-narrative.md`: the copy, 25 pages in 8 chapters. Only the **On-page** lines are published. Presenter notes and visual notes are not.
- `content/capability-catalog.json`, `content/practice-playbook.md`: the library of 30 capabilities, critique levels and stage criteria.
- `build.py`: parses the content and renders each page. `FIG` maps a page number to its custom figure; other pages use `generic()`.
- `src/engine.js`: the Occultation gradient (WebGL2), springs, and the kit that draws the intro's dashboards. The shader and its settings are Tom's supplied values; do not retune them.
- `src/intro.js`, `src/intro.css`: the intro sequence.
- `src/hub.js`, `src/hub2.js`, `src/hub.css`: chapter behaviour and figures.
- `src/type.css`, then `src/sys.css`: type roles, spacing, the 12-column grid. `sys.css` loads last and wins.
- `dist/media/`: the chapter 07 film (two sizes) and its poster. `dist/work/zenith.html`: the live Zenith prototype.

## Design reference: Relay (read before any visual or motion change)
The Relay theme is in `reference/relay/` (public-domain licence, see its LICENSE.md). It is the reference for how this site should move and feel.
It is a Next.js and React project; this site is plain HTML, CSS and JS, so reimplement its techniques, do not import its code or its look wholesale.
Before changing a figure, a reveal or any spacing, read the matching Relay source first:
- `reference/relay/src/lib/motion.ts`: spring presets (280/32 and 120/26), the 70ms sibling step, the reveal offset.
- `reference/relay/src/components/ui/focus-text.tsx`: text that resolves out of a blur with a mask sweep. Used for the intro narrator (`.ph` in `src/sys.css`).
- `reference/relay/src/components/ui/draw-line.tsx` and `reveal.tsx`: hairlines that draw in, and the standard reveal.
- `reference/relay/src/views/home/sections/signals/curves-chart.tsx`: lines that draw in and then drift while in view. Used for the page 03 paths (`[data-drift]` in `src/hub2.js`).
- `reference/relay/src/views/home/sections/signals/`, `proof/`, `product/`: charts, gauges, count-ups and cards. Look here first when a figure feels flat.
- `reference/relay/src/components/common/grid/grid.config.ts` and `DESIGN-MAP.md`: breakpoints (1200 / 900 / 580) and content insets (80 / 48 / 40 / 20).
- `reference/relay/src/style/`: section styles, for spacing and type relationships.
- Glass: `reference/relay/src/components/ui/glass-button.tsx`, `reference/relay/src/app/globals.css`, `reference/relay/src/style/sections/hero.css`. A plain-CSS translation of the same glass already exists in `dist/work/vibeos-insights/css/tokens.css` and `components.css`; start there for cards, buttons and rings.
Borrow contextually: use a Relay pattern only where it helps the point being made. Tom's rule is to think like a designer, not to use pieces because they came with the template.
This site keeps its own palette, typeface and Occultation ground. Do not adopt Relay's colours, serif accent or lime accent.

## Rules
- `content/TOM-VOICE-AND-WRITING-GUIDE.md` is the standard for any future on-page copy. Read it before drafting or editing a line. Do not rewrite existing copy against it unless Tom asks.
- Use Tom's words verbatim. Copy changes are surgical and get flagged. Lines not from the narrative are marked in code comments as drafted (the intro's questions and answers, three of the four feedback examples, the lead line on page 03 which is from his presenter notes).
- No fabricated metrics, quotes, staff names, live agents or brand approvals. Label illustrations and placeholders. Model C is a direction to test. Why Build and Design Crit are proposed pilots, subject to change.
- Nothing about roles, hiring or org lanes on the site.
- System: Material 3 foundations (4 / 8 / 12 columns, 4px spacing base, its type roles), one typeface (Onest), Outfit for the wordmark only. Motion follows Relay: springs 280/32 and 120/26, 70ms sibling step, strokes that draw in.
- One accent colour (#f24d12), one meaning. Each chapter re-colours the ground (`PAL` in intro.js, `GROUND` in hub2.js).
- Check phone width (390) as well as desktop for every layout change.

## Open items
See `BACKLOG.md`. Read it at the start of a session. Items marked "Needs Tom" wait for his wording or approval.
