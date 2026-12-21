# 004 – Implementation plan

## Where the ideas come from

A review of Linear, Attio, Jobright, Simplify, Teal, Granola, Raycast, Perplexity and Dub, and
of the interface guidelines published by Vercel and by Rauno Freiberg.

| Decision | Taken from |
|---|---|
| List and detail side by side, selection instead of navigation | Linear |
| Home reduced to one input | Perplexity |
| Score with sub-scores and reasons in sentences | Jobright |
| One-line reason on every row of the list | Attio (score column next to its explanation) |
| Command menu and visible shortcuts | Linear, Raycast, Attio |
| Strip of freshly posted offers | Jobright |
| Hairline grids, monospace capital labels, two-tone headline | Dub, Linear, Raycast |
| No statistics on the first screen; metrics appear where they explain something | Linear |
| Minimum loader time, tabular figures, focus handling, short animations | Vercel and Rauno guidelines |

## Structure (`frontend/src/`)

| Path | Role |
|---|---|
| `app/page.tsx` | Chooses Home or Workspace, owns the dialogs and builds the command list. |
| `hooks/useWorkspace.ts` | Reducer: phase (home / analysing / workspace), analysis, selection, letters, error. |
| `hooks/useService.ts` | API health, sample CVs, latest offers, refresh. |
| `components/home/Home.tsx` | Hero, drop zone, samples, three steps, ticker. |
| `components/workspace/` | `Workspace` (layout, filter, sort, keyboard), `ProfilePanel`, `OfferList`, `OfferDetail`. |
| `components/score.tsx` | `ScoreRing`, `ReasonItem`, `SignalBars`, `subScores`. |
| `components/CommandPalette.tsx`, `SettingsDialog.tsx`, `Dialog.tsx`, `TopBar.tsx` | Shell. |

## Decisions

- **No chat.** Without a language model answering, a chat is theatre. The steps it staged are
  now a profile pane that shows the same facts permanently.
- **Selection is state, not a route.** The analysis is not persisted, so a URL per offer would
  point at nothing after a reload.
- **Three panes scroll independently** and the page itself never scrolls in the workspace
  (`.app:has(.workspace)` is exactly one window tall).
- **One primary colour: ink.** Buttons and the active marker use the text colour; the accent
  is reserved for scores and focus, so colour always means something.
- **Dialog built in-house** (focus trap, Escape, restore focus) and CSS animations only:
  `framer-motion` is removed.
- **Backend additions**: `GET /api/v1/offers/recent` for the ticker; the workspace asks for
  `top_k=20`, the number of offers the re-ranker reads.

## Removed

Sidebar, stat cards, chat panel and its message model, typewriter, tabs, matches table and
cards (the list and detail panes replace both), settings page, `framer-motion`.
