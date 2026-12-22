# 005 – Orbit desk

Status: implemented (v0.5) · Owner: frontend + backend · Wide-screen interface; spec 004 remains the narrow-screen layout

## Problem

The three-pane workspace of spec 004 is clear, and it is the layout of every issue tracker.
It shows a ranking as a list, which hides the two things this product knows that a list cannot
show: how far each offer is from the candidate, and how the offers relate to each other. It
also presents the score as a verdict, when the weights behind it are a choice.

## What it is

One screen where four ideas work together:

- **Map.** The candidate is at the centre and every offer is a point around them. Distance to
  the centre is the score; direction groups offers by theme; colour is the offer's field.
- **Instrument.** A mixer with one fader per signal. Moving a fader changes what counts, and
  the points glide to their new distance while the ranking reorders.
- **Canvas.** The selected offer is tied to the candidate by a line that carries the skills
  they share.
- **Desk.** Profile, offer, ranking and mixer are windows floating over the map, dragged by
  their title bar, opened and closed from a dock.

## Functional requirements

| ID | Requirement |
|---|---|
| OD-01 | Every offer returned by an analysis is drawn at distance `1 − score` from the centre, on rings marked 75, 50 and 25. |
| OD-02 | An offer's direction comes from the API (`angle`), so that offers with similar content sit in the same sector; points that would overlap are pushed apart along their circle. |
| OD-03 | The map states what it shows and that direction is approximate. The five best offers are drawn as filled marks and numbered; offers past rank 24 are drawn fainter. |
| OD-04 | With room beside the dial, the five best offers and the selected one are named on leader lines that never cross each other; otherwise they are numbered on the dial. Any mark shows title, company, score and rank on hover. |
| OD-05 | Clicking a point selects the offer, opens its window and draws the link to the centre with up to three shared skills. |
| OD-06 | The map zooms around the pointer with the wheel, pans by dragging, and resets on double-click or from the dock. Marks keep their size on screen while zooming. |
| OD-07 | The mixer has a fader for meaning, keywords, skills, domain and second reading (the two model-based faders are hidden when the models are off). Scores are recomputed in the browser with the same formula as the API; double-clicking a fader or "Reset" restores the defaults. |
| OD-08 | A mix applies to the analysis it was set on and to every view of it: map, ranking, offer window. |
| OD-09 | Windows can be moved, closed and reopened; the one last touched is on top; positions and open state are remembered in the browser. "Reset" restores the default arrangement. |
| OD-10 | The keyboard of spec 004 works unchanged (`J`/`K`, `1`–`3`, `L`, `O`, `/`, `⌘K`); `/` opens the ranking window and focuses its filter. The ranking window is the non-visual equivalent of the map. |
| OD-11 | Under 1024 px the three-pane layout of spec 004 is shown instead, with the same re-scored offers. |
| OD-12 | The API returns, for up to 100 offers, every signal, the direction, the offer's field, and the weights and assumed coverage needed to recompute a score. |

## Acceptance

| Criterion | Check |
|---|---|
| A score recomputed from a match's breakdown and the returned weights equals the API's score | `test_matching.py` |
| Offers get a direction in [0, 2π) spread around the circle, and a field | `test_matching.py` |
| `top_k` accepts up to 100 | `test_api.py` |
| Lint, type-check and build pass | CI commands |
| Manual run: analyse a sample, move each fader, select points, drag and close windows, reset, switch theme, zoom and pan | done on live offers, wide screen |

## Limits

- **Direction is a projection.** It comes from the two main axes of variation of the offer
  embeddings (of TF-IDF vectors without the models). Two offers in the same sector are
  probably similar; two in different sectors are not proven different. The interface says so.
- **Analyses take about a second**: every offer is now read by the re-ranker, so that re-weighting
  needs no further request.
- **The map is not keyboard-navigable point by point**; `J`/`K` and the ranking window cover it.
- **No automated test of the layout or of the browser-side formula**; the API-side test fixes
  the formula and the data, the TypeScript copy is kept beside a reference to it.

## Third pass: the relief replaces the dial

The dial read as decoration and the grid behind it as filler. The map is now a relief.

| Id | Requirement |
|---|---|
| OD-20 | Offers are drawn as a landscape seen from above at an angle. Each offer raises a summit at its position (`x`, `y` from the API); the height of the summit is its score. |
| OD-21 | When the mixer changes the scores, the land moves to its new shape and the markers follow. Reduced-motion settings skip the movement. |
| OD-22 | The five best offers carry a numbered flag; the selected one also carries its score and title. Flags never overlap. Any summit shows title, company, score and rank on hover, and selects its offer on click. |
| OD-23 | The candidate stands on the same map (`origin` from the API); a route follows the ground from them to the selected offer. |
| OD-24 | The caption states that height is the score and that positions are approximate. |

Acceptance: `test_offers_and_candidate_share_a_map` (positions bounded and spread out); in the
browser, lowering a fader reshapes the land and renumbers the flags.

The home page was rearranged at the same time: the first screen holds the title, the sample CVs
and the drop target (an isometric drawing of a CV coming apart into field, skills and
experience); live offers follow; a short "About this project" replaces the three-step
explanation; the logo is a route between two points.

## Fourth pass: a light desk and a row of cards

The desk was dark and crowded with windows. It now uses the page's own light colours, and the
offers worth applying to sit in a row of cards along the bottom.

| Id | Requirement |
|---|---|
| OD-30 | The offers are listed as cards in a row that scrolls sideways (arrows, wheel, keyboard selection): rank, score, title, company and place, contract or application stage, age. Offers worth applying to come first; a mark shows where the margin starts. "View all" opens the full list. |
| OD-31 | Selecting a card, a summit or a row selects the same offer everywhere; the selected card scrolls into view. |
| OD-32 | Only the offer window is open at first. The other windows open from a row of buttons at the top left. |
| OD-33 | The relief is drawn pale at the shore and dark at the summits on a light ground (the reverse in the dark theme). Offers worth applying to are ringed points, the others faint ones. A key in the corner says how to read it. Flags never cover each other or the candidate's beacon. |

The home page's first screen is a contour map cut in four by two hairlines: title, drop target,
sample CVs, and the map itself; the bar floats over it.

## Fifth pass: a relief one can handle

| Id | Requirement |
|---|---|
| OD-40 | The wheel zooms the relief, dragging slides it, a double click or "Recentrer" puts it back. Three buttons do the same without a wheel. |
| OD-41 | Anywhere on a mountain answers for its nearest summit: hovering lights it and shows title, company, score and rank; a click selects it. |
| OD-42 | The land casts a shadow, each terrace edge that drops catches the light, and the land rises from the table the first time it is drawn (not with reduced motion). |
| OD-43 | The field `angle` of the first map is gone from the API: nothing read it any more. |
