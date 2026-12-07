# Backlog

Status as of 5 Dec 2026. "Needs Tom" means a wording or approval call only he can make; do not draft and ship without him.

## 1. Decisions waiting on Tom
- **Approved by Tom 5 Dec:** the drafted intro questions and answers and the extra feedback examples. Previously listed as: The intro's three questions and their answers (`NEED`, `WHY`, `WHAT`, `HOW` in `src/intro.js`), and three of the four feedback examples (`FEEDBACK` in `build.py`; only "Make it bigger" is his).
- **Vibe OS Sandbox.** Not embedded. The file is about 860 KB of code once its images are set aside, including a second app packed inside it, which was too much to read in full in the chat session. To add it: copy the file to `dist/work/vibeos-sandbox.html` and add a second button to the Vibe OS row in `fig22` (`build.py`), the same way the other three are wired.
- **Done 6 Dec (Tom placed "Internal shouldn't mean inferior." as a pull quote on page 21).** Previously: **Page 21, "Where can exceptional design make the greatest difference?"** Add one line that carries the senior guidance: question the familiar pattern. Candidate from his own notes: "Internal shouldn't mean inferior." Needs Tom.
- **A home for "AI changes what an interface is."** The intro now acts it out, but no page states it. Needs Tom's wording.
- **Page 09, how we're organized.** Shows roles only. Confirm whether names ever appear, or whether the page is cut for partner audiences.
- **Pilots.** The source lists two proposed pilots (Why Build, Design Crit) and four next priorities. Tom recalled more pilots; confirm which, if any, to promote.
- Move page 22 (the work) up after the pillars: structural, not done in this pass.
- **Sharing.** The published artifact is public. It contains the live Zenith prototype and internal philosophy.

## 0a. Intro visuals: not updated since the story changed (do this with the illustration lift)
The intro's turn was rewritten on 4 Dec around "Does this need to be a dashboard at all?", but the pictures it plays over were not redrawn. Known gaps:
- **Stale tags on the dashboard cards.** Each card still shows three tags, for example "TOOL · TEAM · CALM". The Calm or Bold question was removed, so the third tag refers to nothing. Fix in `makeCard` and `lightTags` (`src/intro.js`) and the `feel` attribute in `ATTR`.
- **Only 12 real layouts.** The 48 options are the same 12 dashboards (`LAYOUTS` in `src/engine.js`) repeated four times. Fine at a glance, thin if anyone looks closely.
- **The dashboards are thin-line SVG drawings**, built from a small kit of parts (`Kit` in `src/engine.js`). Tom has twice called them toy-like. They carry no glass, depth or real component feel.
- **The answer card is plainer than the dashboards it replaces** (`drawAnswer` in `src/intro.js`). It is the payoff of the intro and should be the best-looking thing in it.
- **The alert and prompt-field variants** of the answer card are small marks, easy to miss.
Direction, agreed with Tom: rebuild the cards as real HTML and CSS components, not SVG sketches, using Relay's glass. Sources to copy the treatment from:
- `reference/relay/src/components/ui/glass-button.tsx`, `reference/relay/src/app/globals.css` and `reference/relay/src/style/sections/hero.css` and `product.css`: the glass card, frost, hairline border, float shadow and the stroke that runs round a control on hover.
- `dist/work/vibeos-insights/css/tokens.css` and `components.css`: Tom's own Vibe OS Insights already translates Relay's glass into plain CSS tokens (`--card`, `--card-frost`, `--card-edge`, `.card`, `.gbtn`, `.ring`). This is the fastest starting point and it is his work.
- `reference/relay/src/views/home/sections/hero/product-window.tsx`, `signals/` and `proof/`: what a believable small dashboard, chart and stat look like at card size.
On Tailwind: Relay itself is written in Tailwind, so its class names are the spec to read. This site has no build step beyond `build.py`. Either port the values to plain CSS (recommended, keeps the single-file output), or add Tailwind's CLI as a build step if Tom wants it; raise the trade-off before choosing.
Keep: no numbers or invented metrics on the cards, the fine-print line that says they are composed from a kit and not live AI, the counter, the selection tray, and the motion vocabulary.

## 0. First job in Claude Code: lift the illustrations (asked for by Tom, 4 Dec)
Tom likes the ideas behind the figures but wants the elements inside them to look and move better. They read as plain next to the rest of the site.
Go figure by figure, with `reference/relay/` open, and propose before building. For each: what Relay pattern applies, what changes, a screenshot before and after.
- Page 03, timeline (`fig03`): redrawn 5 Dec as Before and Now on one shared timeline (wait shrinks, exploration keeps its room, the line passes the first plausible answer). It sweeps in but does not move afterwards. Consider Relay's drift and crossing markers, and a travelling point on the chosen path.
- Page 08, altitudes (`fig08`, `[data-alt]`): the frame zoom works; the content inside the frames is thin. Give each level something real to look at.
- Page 10, feedback (`fig10`): type only. Consider a strike-through that draws, and the reframed line resolving with the focus reveal.
- Page 12, pods (`fig12`): static after it draws. Consider slow drift, lines that pulse toward the work, Relay's face-stack or ring-gauge treatment for the three facts.
- Page 14, loop and page 18, capacity (`fig14`, `fig18`): plain orbits. Look at Relay's `scale/runtime-hub.tsx` and orbit assets.
- Pages 11 and 13, selectors (`fig11`, `fig13`): text panels. Consider Relay's `product/` card transitions.
- Page 15, library (`fig15`): functional. Consider staggered reveal by family and a stronger selected state.
- Pages 16 and 17, the model (`[data-model]`): dots and hairlines. Look at Relay's `hero/flow-live.tsx`, `stream/` and `integrations/relay.tsx` for packets travelling along the lines.
- Pages 05, 19, 23 cards and page 24 chips: check hover and reveal against Relay's `product/feature-row.tsx`.
Sizing rule, set 4 Dec: a figure is never larger than its section needs. A diagram sits beside its explanation (7 columns to 5), not full width above it. Keep that when lifting.
Motion rule: springs and steps from `reference/relay/src/lib/motion.ts`; animate only while in view; respect reduced motion.

## 2. Proposed, agreed in principle, not built
- **Move the work up.** Put page 22, "We're already exploring what this can look like," straight after the three pillars so proof comes early.
- **Appendix.** Move the three-model comparison (16), stage criteria (13) and review cadence (24) behind an "open for detail" layer; keep the library and the composable model on the main path.
- **Audience toggle (dynamic storytelling).** Three modes: partner, team, non-technical. Change depth, not wording: which pages show, whether figures open expanded, whether plain lead lines appear. Build the appendix first; the toggle is then a filter on page metadata in `content/master-narrative.md`.
- **Chapter 06 in a plainer voice, plus a three-door map** (point of view / how we practice / tools) for non-linear entry. Needs Tom's copy pass.
- **Plain lead lines per section** from his early conversation: "Raise the floor", "builders, not designers", "Not everything needs to be an 11/10", "Access is not enablement". Needs Tom to place them.

## 3. Assets and demos not placed
- Done 5 Dec: Mars colony (`dist/work/mars/`) and Vibe OS Insights (`dist/work/vibeos-insights/`) are embedded on page 22 beside Zenith. Tom confirmed he built them and has permission to show them.
- Do-Go Mapping example and a Vibe session photo: not supplied. Do-Go Mapping came off page 22 on 7 Dec (replaced by the Golden Ticket); its line was "Do-Go Mapping — Making experience thinking tangible before committing to code."
- Done 7 Dec: Zenith Golden Ticket supplied (team build, 23 Nov) and placed on page 22 as `dist/work/golden-ticket.html`, unchanged. Its description line on the page is drafted and needs Tom.
- Voice playbook click-through: asked for early on, not built.

## 4. Not yet verified
- Mars and Vibe OS Insights on a phone, and inside the Claude mobile app.
- The phone half sheet for the library on a real iPhone (built and checked in a phone-sized browser).
- The new anchored title screen and the resized figures on a phone (built and checked at desktop size on 4 Dec).
- Phone replay of the intro's "explore the data" path after the last layout pass.
- Full phone pass after the width and spacing change of 4 Dec (desktop was re-captured; phone was not).
- Performance on real hardware. All checks so far ran in a headless browser with software rendering.
- The chapter colour palettes (`PAL` in `src/intro.js`) are hand-made, not the theme's own variants. Review by eye.

## 5. Elsewhere
- Partner deck (made earlier as slides): still carries labels added during drafting; strip if it is going to be used.
