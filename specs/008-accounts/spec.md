# 008 – Accounts

## Problem

Everything a person builds in the app (their CV, what they look for, their applications, their
answers) lives in one browser. Another device, or a cleared browser, starts from nothing, and
the CV has to be dropped again at every visit.

## What changes

1. The text of the last CV analysed is remembered in the browser; the home page offers to
   analyse it again, and to forget it.
2. With an account service configured (Supabase), a person can create an account and sign in.
   What the browser keeps is then saved to their own row and loaded on any device.

The constitution's first principle was amended for this (see `specs/constitution.md`).

## Functional requirements

| Id | Requirement |
|---|---|
| AC-01 | After an analysis, the CV's name and text are kept in the browser. The home page shows "Your CV, from last time" with one button to analyse it and one to forget it. |
| AC-02 | Without `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, the app never mentions accounts and behaves as before. |
| AC-03 | With them, the way in opens on the account question (see 009, PL-10) and the top bar carries a sign-in button. Signing in or creating an account takes an email and a password of eight characters or more. After creating one, a confirmation screen says to check the mailbox and offers to sign in; the usual failures are said in French. |
| AC-04 | On sign-in, the person's saved copy replaces the browser's when one exists; otherwise the browser's copy is saved. While signed in, any change to the CV, settings, request, applications or answers is saved within a few seconds. Nothing is saved before the load has finished. |
| AC-05 | The account dialog says what is kept, and offers "Sign out" and "Delete my data", which removes the row after a confirmation and signs out. |
| AC-06 | A row is readable and writable by its owner only (`supabase/schema.sql`, row-level security). |

## Limits

- **Partly exercised against a real project** (22 December 2026): creating an account, signing
  in, saving (the row is written), and that a visitor who is not signed in can neither read nor
  write the table. Not exercised yet: loading on a second device, deletion, and that one account
  cannot read another's row.
- The free plan limits confirmation emails per hour; the message is shown in French.
- Deleting data removes the row, not the account itself: removing the sign-in needs the
  service's admin key, which a browser must not hold. It is done from the Supabase dashboard.
- Two devices changing things at the same time: the last one to save wins, for everything.
- The text of the CV is stored, not the original file.
- Search by kind of contract beyond internships and apprenticeships (VIE, permanent,
  fixed-term) is not part of this feature.
