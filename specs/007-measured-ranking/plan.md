# 007 – Plan

| Where | What |
|---|---|
| `backend/src/pathfinder/judged.py` | `load_judged`, the four measures, `evaluate_set` (builds an index over the judged offers of one CV and ranks them exactly as the API would, without the hard filters), `evaluate_judged`. |
| `backend/src/pathfinder/evaluation.py` | Command-line arguments; `--judged` prints the report; model overrides through a copy of the settings. |
| `frontend/src/hooks/useJudgments.ts` | Answers in `localStorage`, per CV fingerprint; export as a file. |
| `OfferDetail` | The "Would you apply?" row, with the count and the export link. |

No new dependency.

## Decisions

- **Yes / no, not a scale.** One click, no hesitation; graded answers can come later.
- **The offer is copied with the answer.** Live offers disappear within weeks; a judgement that
  points to a vanished id would be lost.
- **Filters are off in the measurement.** The user judged the offer, so it was shown: what is
  measured is the order.
- **The CV text travels in the export**, because ranking needs it. It never reaches the server:
  the file is written by the browser, on the user's own action.
