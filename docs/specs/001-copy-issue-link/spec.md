# Spec 001 — "Kopiraj povezavo" on the issue detail page

Status: **Proposed — awaiting review** · Date: 2026-12-17

## Problem

Residents, managers and technicians often need to point someone to a specific issue
(e.g. in a chat or e-mail). Today they must select and copy the browser address bar manually,
which is awkward on mobile and error-prone because of the hash route (`#/issues/<id>`).

## Proposal

Add a **"Kopiraj povezavo"** button to the issue detail page (`/#/issues/:id`). Clicking it
copies the link of the current issue to the clipboard and shows a short success or error message.

## Scope

In scope:
- One button on `IssueDetail` in the "Podrobnosti" side card, visible to every user who can open the issue.
- Copying the canonical issue link using the browser Clipboard API.
- Success and error feedback text, accessible to screen readers.
- Unit tests and manual/browser verification.

Out of scope:
- Any database, migration, RLS, Supabase API or type change.
- New npm dependencies, routing changes, CI/CD workflow changes.
- Share sheets (`navigator.share`), QR codes, short links, links for logged-out users.
  (Access control is unchanged: a recipient still needs to log in and have RLS access.)

## Link format

`<origin><pathname>#/issues/<issueId>` — built from `window.location` and the loaded issue's `id`,
ignoring any extra query string or hash state. Examples:
- Local: `http://localhost:5173/PopraviBlok/#/issues/3f2b…`
- Pages: `https://makib00.github.io/PopraviBlok/#/issues/3f2b…`

## Acceptance criteria

| ID | Criterion | Verified by |
|---|---|---|
| AC1 | When an issue has loaded, the "Podrobnosti" card shows a button with visible text **"Kopiraj povezavo"** and a link icon; it is a `type="button"` element. | Unit (markup) + browser |
| AC2 | The button is **not** rendered while the page is loading or when the issue cannot be loaded (error / no access). | Code review + browser |
| AC3 | Given issue id `abc` and location `http://localhost:5173/PopraviBlok/?x=1#/issues/abc?foo`, the copied text is exactly `http://localhost:5173/PopraviBlok/#/issues/abc`. | Unit |
| AC4 | Clicking the button calls `clipboard.writeText` exactly once with the link from AC3's format. | Unit (helper) |
| AC5 | On success the message **"Povezava je kopirana."** appears in an element with `role="status"`. | Unit (feedback markup) + browser |
| AC6 | If the Clipboard API is unavailable or `writeText` rejects, the message **"Povezave ni bilo mogoče kopirati."** appears in an element with `role="alert"`; no uncaught exception/console error. | Unit (helper + feedback markup) + browser |
| AC7 | The message disappears automatically after **3 seconds**; clicking again restarts the timer and shows the new result. The timer is cleared on unmount. | Code review + browser |
| AC8 | The feature is available to all roles that can view the issue (resident, reporter, manager, technician); no role checks are added. | Code review |
| AC9 | No files under `supabase/`, `.github/`, `lib/database.types.ts`, `package.json` or `package-lock.json` change. | `git diff --stat` |
| AC10 | `npm run lint` (0 errors), `npm run build`, `npm test` and `node --test backend-tests/*.test.mjs` all pass; the 16 existing frontend tests still pass. | Commands |

## Non-functional

- Text in Slovenian; uses existing styles (`btn btn-sm btn-block`, `notice`).
- Works in secure contexts (localhost, GitHub Pages HTTPS). On insecure contexts the
  error path (AC6) applies.
