# 005 – Implementation plan

## Where the ideas come from

Source-level inspection (stylesheets, loaded fonts, animation curves, rendering technique) of
sites that are not dashboards:

| Site | What was taken |
|---|---|
| Nomic Atlas – embeddings drawn as a zoomable map, WebGL points under 2D labels | Offers as points whose position means something; zoom and pan |
| Every Noise at Once – 12 749 absolutely positioned DOM labels, no canvas | At this scale (under 100 offers) plain SVG is enough |
| Kinopio – cards tied by lines on a canvas | The link between the candidate and the selected offer, carrying shared skills |
| PostHog, Poolsuite – the site as a desktop with draggable windows and a dock | Panels as windows over the map, dock, remembered layout |
| Teenage Engineering – lowercase labels, industrial greys, hardware controls | The mixer: faders with tick marks, lowercase monospace legends |
| rauno.me – one easing curve `cubic-bezier(.2,.8,.2,1)`, 185 DOM nodes | The curve used for points gliding; restraint in everything else |
| Family – `cubic-bezier(0.19,1,0.22,1)`, motion that explains | Points move because their score changed, never for decoration |

## Structure

| Path | Role |
|---|---|
| `backend/.../matching.py` | `_directions` (PCA of offer embeddings, SVD of TF-IDF as fallback), `angle` and `offer_domain` on each match, assumed coverage exposed |
| `backend/.../pipeline.py`, `schemas.py` | `weights` in the analysis response |
| `frontend/src/lib/scoring.ts` | `Mix`, `defaultMix`, `scoreWith`, `rescore` – the browser copy of the ranking formula |
| `frontend/src/hooks/useDesk.ts` | Window state: open, position, stacking order, persistence |
| `frontend/src/hooks/useOfferKeys.ts` | Keyboard for a set of offers |
| `frontend/src/components/desk/` | `Desk` (composition), `OrbitMap`, `Window`, `Dock`, `Mixer` |
| `frontend/src/app/page.tsx` | Holds the mix, re-scores once, gives the result to `Desk` (wide) or `Workspace` (narrow) |

## Decisions

- **Polar layout instead of a 2-D projection.** A UMAP or PCA scatter would put the candidate
  somewhere among the offers and make distance unreadable. Here the one quantity that matters,
  the score, is the radius and is exact; only the angle is approximate.
- **Re-scoring in the browser.** Moving a fader must respond in a frame. The API sends every
  signal for every offer and the weights it used; a backend test pins the formula.
- **Re-rank everything (up to 100 offers).** Otherwise offers outside the shortlist would lack
  the second-reading signal and could not be compared under a new mix. Cost: about 1.1 s per
  analysis on a laptop CPU instead of 0.35 s.
- **SVG with CSS transitions.** Each point is a group moved by `transform`, animated by the
  compositor; marks are scaled by the inverse zoom so they keep their size.
- **Windows reuse the panes of spec 004** (`ProfilePanel`, `OfferList`, `OfferDetail`): one
  implementation of each view, two hosts.
- **Native range inputs, turned vertical** for the faders: keyboard and screen-reader support
  for free.
- **No new dependency.**

## Visual language (second pass)

The first rendering of this spec – a dotted background, coloured dots, rounded chips, capital
monospace labels – looked generated. It was redrawn after a source-level inspection of
podiumautomation.com (Webflow; one typeface, Instrument Sans, in weights 400 and 500; headings
of 69 px at weight 400 with −0.04 em tracking; `#fefbf6`, `#fffce0`, `#252324`, `#1a1a1a` and a
single yellow `#ffec88`; full-width stacked sections; hairlines; line drawings with nodes and
dashes; no gradient, no shadow, no pill).

- **One typeface, two weights**, self-hosted (`@fontsource-variable/instrument-sans`, OFL). The
  root size scales with the window (16 px at 1440), so the page keeps its proportions.
- **Paper, charcoal, one yellow.** Yellow means "act here" or "this one": calls to action, the
  selected offer, skills you have. Scores use a single ink; the weight of the arc carries the level.
- **The map is a blueprint**, always light on dark: a graduated dial with axes and value rings,
  hollow marks for offers, filled marks for the five best, numbered. With room beside the dial
  the best offers are named on leader lines; without it they are only numbered.
- **Home page in sections**: a headline and a sentence; then the drop target, which is a line
  drawing of what happens to a CV (sheet → field, profile, skills → map) whose dashes run while
  a file is being read; then the three steps; then the latest offers as a ruled table.
- **Windows are sheets**: hairline border, square mark in the title bar, no shadow. The dock and
  the menu are black blocks, as on the reference site.
- Removed: dotted grids, monospace capital labels, rounded chips and pills, coloured domain
  dots, drop shadows, `geist`.

## Third pass

- **Positions.** `InternshipIndex._layout` projects offers on two axes (PCA of the embeddings,
  SVD of TF-IDF as fallback), then blends true distance (40 %) with rank along each axis (60 %)
  so the map is used edge to edge. The candidate goes through the same projection (`origin`).
- **Drawing.** `Relief.tsx` builds a height field on a 124 × 124 grid (each offer is a bump as
  tall as its score), quantises it into 22 sheets and paints the cells back to front on a
  canvas; markers, flags and the route are SVG over it. Colours are read from the
  `--relief-*` variables. No new dependency.
- **Palette.** Night blue, chart paper, one beacon orange (`globals.css`). `OrbitMap.tsx` and
  the grid background are gone.
