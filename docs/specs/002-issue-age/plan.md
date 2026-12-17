# Plan 002 — Starost prijave

Spec: [spec.md](spec.md) · Skills: `react-ui-feature` (implementation), `vitest-tests` (tests)

## Constraints discovered in the repo

- Vitest runs in the **node** environment (no jsdom / Testing Library): keep logic in pure
  functions with injected dependencies, check markup with `renderToStaticMarkup`.
- `IssueCard` receives rows from `listIssues` (`ISSUE_SELECT` = `*`), so `created_at` and
  `status` are already available. No API change needed.
- `IssueCard` renders a react-router `<Link>`, so card markup tests wrap it in `MemoryRouter`.
- Badge styles `badge` + `badge-warn` already exist in `components/issues.css`.

## Design

### 1. `frontend/src/lib/issueAge.ts` (pure, no React)

- `ageInDays(createdAt, now)` — difference of local calendar days (midnight to midnight,
  rounded to absorb DST), never negative.
- `formatIssueAge(days)` — "danes" / "včeraj" / "pred N <unit>" with weeks, months (30 days)
  and years (365 days); instrumental form chosen by `n % 100` (1 / 2 / other).
- `isWaiting(status, days)` — `status` is NEW or REOPENED and `days >= 7`
  (`WAITING_THRESHOLD_DAYS = 7`).
- `formatWaiting(days)` — "Čaka N dan/dneva/dni" by `n % 100`.

### 2. `frontend/src/components/IssueAge.tsx`

`<time dateTime={iso} title={exact sl-SI date}>{formatIssueAge(days)}</time>`, with an
optional `now` prop (default `new Date()`) for deterministic tests.

### 3. `IssueCard.tsx` (minimal edit)

- Compute `days` once; in `.issue-badges` add `<span className="badge badge-warn">Čaka X dni</span>`
  when `isWaiting(...)`.
- Replace `new Date(created_at).toLocaleDateString('sl-SI')` with `<IssueAge createdAt={...} />`.

## Testing strategy

| Test | File | ACs |
|---|---|---|
| Calendar-day age, future dates, relative labels and grammar tables | `src/lib/issueAge.test.ts` | AC1, AC2 |
| Waiting rule per status and threshold; "Čaka" grammar | `src/lib/issueAge.test.ts` | AC4, AC5 |
| `<time>` markup with `dateTime` and `title` | `src/components/IssueAge.test.tsx` | AC3 |
| Card shows / hides the badge, keeps existing content (fake system time) | `src/components/IssueCard.test.tsx` | AC3, AC4, AC6 |

## Risks and mitigations

- REOPENED age counts from `created_at`, not from the reopen event → documented as out of scope;
  a later spec can pass the reopen time from `issue_events` into the same helpers.
- Server-side render vs. client clock / timezone → age uses the viewer's local calendar days;
  tests build dates with the local `Date` constructor so they pass in any TZ.
- Relative text hides the exact date visually → kept in `title` and `dateTime` of `<time>`.

## Rollback

Revert `IssueCard.tsx` and delete `lib/issueAge.ts`, `components/IssueAge.tsx` and their tests.
No data migration.
