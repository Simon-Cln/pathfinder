# 002 – Implementation plan

## Structure (`frontend/src/`)

| Path | Role |
|---|---|
| `app/page.tsx` | Composes sidebar, stat cards and the active tab; derives the statistics from the analysis. |
| `app/layout.tsx`, `not-found.tsx`, `error.tsx`, `globals.css` | Shell, error pages, design tokens and component classes. |
| `hooks/useChat.ts` | Reducer holding the conversation, the request status and the last analysis. |
| `hooks/useSettings.ts` | `localStorage`-backed settings through `useSyncExternalStore`. |
| `lib/api.ts` | The only place that calls the API; turns failures into readable messages. |
| `lib/types.ts` | Mirror of `backend/src/pathfinder/schemas.py`. |
| `lib/format.ts` | Percentages, score levels, small string helpers. |
| `components/chat/` | `ChatPanel`, `UploadZone`, `Typewriter`, `AnalysisProgress`, `AnalysisSummary`, `LetterCard`. |
| `components/matches/` | `MatchCard` (shared by chat and tab), `MatchesView`. |
| `components/settings/SettingsView.tsx`, `Sidebar.tsx`, `StatCard.tsx`, `CvPreview.tsx`, `icons.tsx` | Remaining views and primitives. |

## Decisions

- **Messages are data.** The conversation is a list of typed records (`bot`, `user`, `upload`,
  `progress`, `analysis`, `letter`, `error`) rendered by `ChatPanel`; the first version stored
  JSX in state, which froze the props captured when the message was created.
- **State above the tabs.** `useChat` lives in the page, so switching tab or loading does not
  unmount the conversation.
- **Reveal gate.** Messages after an untyped bot line stay hidden until it has been typed,
  which reproduces the original "welcome, then upload button" sequence without timers.
- **No layout shift while typing.** `Typewriter` lays the full text out invisibly and reveals
  it on top, so bubbles have their final height at once.
- **Proxy rewrite.** `next.config.ts` forwards `/api/backend/*` to `BACKEND_URL`: no CORS, no
  API address in the bundle.
- **Business logic moved to the API.** CV parsing, name extraction and the letter template left
  the browser; the frontend formats and displays.
- **One CSS file.** Component classes in `globals.css` built on the existing variables; class
  names are never interpolated (the first `score-${level}` attempt was purged from the build).
- **Next 15.5 / React 19**, Tailwind 3, framer-motion kept for card and dialog transitions.
  `next lint` replaced by `eslint .` (the former is deprecated).

## Removed

`pages/` router, `ChatInterface`, `InternshipCarousel`, `Background`, `TypewriterText`,
`AIAvatar`, `PdfViewer`, `LoadingSpinner`, `lib/llm/*`, the unused `/api/chatbot` route,
template SVGs, 16 unused font files.

## Visual refresh (second pass)

Direction taken from current practice for AI assistants and SaaS dashboards: quiet surfaces
with hairline borders, one sans-serif family with a monospace for figures, the assistant
speaking on the page while only the user gets a bubble, starter suggestions instead of an empty
box, and a visible statement of what the system is working with.

- **Tokens.** Every colour, shadow and radius is a CSS variable with a `[data-theme='dark']`
  override; no component hard-codes a colour.
- **Theme.** An inline script in `layout.tsx` sets `data-theme` before paint; `ThemeToggle`
  keeps it in `localStorage`.
- **Fonts.** The `geist` package (OFL) replaces the trial and personal-use fonts, which are
  removed from the repository.
- **Score ring.** An SVG circle with `pathLength=100`, so the dash offset is the percentage.
- **`useService`.** One call to `/health` and `/api/v1/samples` on load feeds the status line
  and the sample chips; both degrade silently when the API is down.

New dependency: `geist` (fonts shipped locally, no network request at runtime).

## Verdict, table, trace (third pass)

Taken from a review of Linear, Attio, Jobright, Simplify, Teal, Granola, Raycast, Perplexity and
Dub, and of the Vercel and Rauno Freiberg interface guidelines.

- **A score comes with its reasons** (Jobright's "Why you are a good fit", Attio's score column
  next to a one-line explanation). Reasons are built by `matching.explain` in the API, so the
  thresholds live beside the scoring and are tested; the frontend only renders them.
- **Three sub-scores, not five bars.** Profile (meaning, or keywords without the models),
  skills, domain. The five raw signals stay available under "How the score is built".
- **Table first in *Your Matches***: five cards need scrolling to compare, five rows do not.
- **Trace instead of animated steps.** The request is one call of about 350 ms: step-by-step
  progress would be staged. The chat reports what happened, with real figures, once it is done.
- **Minimum loader time** (Vercel guideline) so a fast answer does not flicker, and a typewriter
  driven by elapsed time so a background tab catches up.

Not done from the same review: command palette, text input in the chat, ticker of fresh offers,
state in the URL (see `tasks.md`).
