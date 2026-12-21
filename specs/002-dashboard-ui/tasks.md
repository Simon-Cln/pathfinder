# 002 – Tasks

## Done

- [x] T01 Remove dead routers, components, assets; flatten `nextjs_frontend/nextjs_frontend` into `frontend/`
- [x] T02 Typed API client, proxy rewrite, client-side file validation (UI-01, UI-02, UI-10)
- [x] T03 `useChat` reducer and message model (UI-03)
- [x] T04 Upload zone with drag-and-drop, progress indicator, typewriter without layout shift
- [x] T05 Analysis summary: domain scores, skills, CV preview dialog (UI-05)
- [x] T06 Offer card with found / missing skills and signal bars (UI-06)
- [x] T07 Cover letter card with copy and download (UI-07)
- [x] T08 *Your Matches* tab with sorting and empty state (UI-08)
- [x] T09 *Settings* tab wired to `localStorage`, profile checklist (UI-09)
- [x] T10 Real statistics in stat cards and sidebar (UI-04)
- [x] T11 Responsive shell, focus styles, reduced motion, dialog keyboard handling
- [x] T12 Next 15.5 upgrade, ESLint flat config, CI job
- [x] T13 Design tokens with light and dark themes, theme toggle (UI-11)
- [x] T14 Sample CVs as one-click starters (UI-12)
- [x] T15 Service status in the chat header (UI-13)
- [x] T16 Score ring, stat gauges, Geist fonts; trial fonts removed (UI-14)
- [x] T17 Verdict block: sub-score rings and reasons from the API (UI-15)
- [x] T18 Table layout in *Your Matches* (UI-16)
- [x] T19 Analysis trace, minimum loader time, clock-driven typewriter (UI-17)

## Backlog

- [ ] B08 Command palette (⌘K): upload, samples, tabs, refresh offers, theme.
- [ ] B09 Text input in the chat with context chips (CV loaded, city, domain) to refine a ranking.
- [ ] B10 Strip of freshly posted offers when a live source is on.
- [ ] B11 Tab, sort and layout in the URL so Back and sharing work.
- [ ] B12 Hide the stat cards until the first analysis.
- [ ] B01 Browser tests (Playwright): upload → results → letter, error paths, tab switching.
- [ ] B02 Visual check of the layout under 600 px on real devices (only the desktop layout was
  verified in a browser during the rewrite).
- [ ] B03 French / English language switch for the interface.
- [ ] B05 Paste-your-CV text input (the API already accepts `text`).
- [ ] B06 Offer detail view with the link to the original posting once offers carry a URL.
- [ ] B07 Re-record `docs/demo.gif` on the current interface.
