# 008 – Plan

| Where | What |
|---|---|
| `supabase/schema.sql` | One table, `user_state (user_id, state jsonb, updated_at)`, with four row-level-security policies. |
| `frontend/src/lib/cloud.ts` | The client, or `null` without configuration; the list of browser stores that are synced; reading and replacing them. |
| `frontend/src/hooks/useAccount.ts` | Session, sign-in, sign-up, sign-out, deletion; load on sign-in, save on change. |
| `frontend/src/hooks/useSavedCv.ts` | The remembered CV. |
| `AccountDialog`, `TopBar`, `Home` | The dialog, its button, the "from last time" row. |

## Dependency

`@supabase/supabase-js`: the official client for authentication and for reading and writing
the person's row. Writing sign-in by hand would mean handling passwords and sessions ourselves.

## Decisions

- **One row of JSON per person**, mirroring the browser's stores, rather than one table per
  kind of data: the app already has a single source of truth (the browser), and a mirror cannot
  drift from it. Queries across people are not needed.
- **The browser talks to the database directly**; the analysis service never sees an account
  and stays stateless.
- **The server's copy wins at sign-in.** Signing in on a second device must bring the first
  device's data, not overwrite it with an empty browser.
- **The keys are public**: they are meant to be shipped to browsers. Row-level security is
  what protects the data, which is why the policies are part of the feature.
