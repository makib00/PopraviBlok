# Spec 002 — Starost prijave

Status: **Approved** (feature brief from the user, Assignment 7) · Date: 2026-12-17

## Problem

Issue cards in the building and technician lists show only the absolute creation date
(`17. 12. 2026`). Residents, admins and technicians cannot tell at a glance how old an issue is,
and nothing highlights new or reopened issues that have been left waiting for a long time.

## Proposal

Each `IssueCard` shows the issue age as relative Slovenian text ("danes", "včeraj",
"pred 3 dnevi", ...), with the exact date kept machine-readable in a `<time>` element. Issues with
status NEW or REOPENED that are at least 7 days old get an extra badge "Čaka X dni".

## Scope

In scope:
- New pure helper module `frontend/src/lib/issueAge.ts` (age in calendar days, relative label,
  waiting label, waiting rule).
- New component `frontend/src/components/IssueAge.tsx` (renders `<time>`).
- Minimal edit of `frontend/src/components/IssueCard.tsx`.
- Vitest tests for the helpers, the component and the card integration.

Out of scope:
- Any database, migration, RLS, Supabase API or type change (unless explicitly approved).
- New npm dependencies, routing changes, CI/CD workflow changes.
- Measuring REOPENED waiting time from the reopen moment: the card only has `created_at`, and
  reading `issue_events` would need a new query. Age is measured from `created_at` (see Risks).
- IssueDetail page (unchanged).

## Acceptance criteria

| ID | Criterion | Verified by |
|---|---|---|
| AC1 | The card shows the age relative to the current date in calendar days (local time): 0 → "danes", 1 → "včeraj", 2–6 → "pred N dnevoma/dnevi", 7–29 → weeks, 30–364 → months, ≥365 → years. Dates in the future show "danes". | Unit |
| AC2 | Slovenian instrumental after "pred" uses singular / dual / plural correctly by the last two digits: 1 → "dnem/tednom/mesecem/letom", 2 → "dnevoma/tednoma/mesecema/letoma", 3+ → "dnevi/tedni/meseci/leti" (101 → singular, 102 → dual). | Unit |
| AC3 | The age is rendered in `<time dateTime="<created_at ISO>" title="<exact sl-SI date>">`, so the exact date stays accessible and machine-readable. | Unit (markup) |
| AC4 | An issue with status NEW or REOPENED and age ≥ 7 days shows a badge "Čaka X dni"; with any other status, or age < 7 days, no badge is shown. | Unit (logic + markup) |
| AC5 | "Čaka X dni" uses correct grammar by the last two digits: 1 → "dan", 2 → "dneva", otherwise "dni" (e.g. "Čaka 7 dni", "Čaka 101 dan", "Čaka 102 dneva"). | Unit |
| AC6 | Existing card content (status/priority badges, title link, location, category, building, reporter) is unchanged. Existing tests still pass. | Unit + existing tests |
| AC7 | No files under `supabase/`, `.github/`, `lib/database.types.ts`, `lib/api/`, `package.json` or `package-lock.json` change. | `check_scope` / `git diff --stat` |
| AC8 | `npm run lint` (0 errors), `npm run build`, `npm test` and `node --test backend-tests/*.test.mjs` all pass. | Commands |

## Non-functional

- User-facing text in Slovenian; reuse existing styles (`badge`, `badge-warn`, `issue-meta`).
- No new CSS, no new dependencies; deterministic tests (time injected / faked).
