# Tasks 001 — Copy issue link

Spec: [spec.md](spec.md) · Plan: [plan.md](plan.md). Work top to bottom; tick each box when done.
Do not commit, push or open a PR without explicit user approval.

Legend: `[x]` done · `[~]` partially done (see note) · `[ ]` not done

## 0. Preparation
- [x] T0.1 Spec, plan and tasks reviewed and approved by the user (2026-12-17).
- [x] T0.2 Baseline from `frontend/`: `npm run lint` (0 errors), `npm run build`, `npm test` (16 passed);
      from root: `node --test backend-tests/*.test.mjs` (6 passed). Record results.
      *Result: all green; lint shows 6 warnings from the untracked local `frontend/coverage/` folder only.*

## 1. Logic (skill: `vitest-tests`, then `react-ui-feature`)
- [x] T1.1 Write `frontend/src/lib/copyIssueLink.test.ts` for `buildIssueLink` and `copyText`
      (AC3, AC4, AC6). Run `npm test` → new tests fail because the module does not exist.
      *Result: failed with "Cannot find module './copyIssueLink'" as expected.*
- [x] T1.2 Implement `frontend/src/lib/copyIssueLink.ts`. Run `npm test` → all pass. *(9 new tests)*

## 2. Component (skill: `react-ui-feature`)
- [x] T2.1 Write `frontend/src/components/CopyIssueLinkButton.test.tsx` (AC1, AC5, AC6 markup). *(6 new tests)*
- [x] T2.2 Implement `frontend/src/components/CopyIssueLinkButton.tsx` with `CopyLinkFeedback`,
      3 s auto-hide timer and cleanup (AC5–AC7).
- [x] T2.3 Add `.copy-link` and `.copy-error` rules to `frontend/src/pages/issue.css`
      (plus `.copy-link .notice` to compact the existing notice style inside the card).

## 3. Integration
- [x] T3.1 In `frontend/src/pages/IssueDetail.tsx`, import the component and render
      `<CopyIssueLinkButton issueId={issue.id} />` after `</dl>` in the "Podrobnosti" card (AC1, AC2, AC8).
      No other edits to the file. *(diff: +2 lines)*

## 4. Automated verification
- [x] T4.1 `npm run lint` → 0 errors (same 6 coverage-folder warnings as baseline).
- [x] T4.2 `npm run build` → success (pre-existing >500 kB chunk-size warning, unchanged).
- [x] T4.3 `npm test` → 3 files, **31 passed** (16 existing + 15 new).
- [x] T4.4 `node --test backend-tests/*.test.mjs` → 6 pass.
- [x] T4.5 `git status` → only planned files changed; nothing under `supabase/`, `.github/`,
      `package*.json` or `database.types.ts` (AC9).

## 5. Browser verification (Playwright MCP if connected, otherwise manual)
- [~] T5.1 `/mcp` in *this* Claude Code session: the `playwright` server was **not loaded**
      (session started before `.mcp.json` existed; project servers need approval in a new session).
      Instead the same pinned server (`@playwright/mcp@0.0.87`, Edge, headless) was driven directly
      over stdio JSON-RPC by a scratch script. Connection inside Claude Code remains **unverified**.
- [ ] T5.2 Log in on local Supabase. *Not done:* local Supabase is running, but logging in needs
      `frontend/.env.local` and a test account/issue in the local DB — both require user approval
      (AGENTS.md). The dev server was started without env vars.
- [~] T5.3 Button visible (AC1): **verified** by mounting the real `CopyIssueLinkButton` module from
      the Vite dev server in Edge. Placement inside `IssueDetail` and absence on invalid id (AC2)
      **not browser-verified** (needs login); covered by code review only.
- [x] T5.4 Real `browser_click` → "Povezava je kopirana." in `role="status"`; real `writeText`
      resolved and received exactly `http://localhost:5173/PopraviBlok/#/issues/abc` from page
      `?x=1#/issues/abc?foo` (AC3–AC5). Repeated click at ~2 s keeps the message, which disappears
      ~3 s after the last click (AC7). *Clipboard read-back (`readText`) was denied in headless
      Edge, so the copied value was checked with a pass-through spy on `writeText`.*
- [x] T5.5 `writeText` rejecting **and** Clipboard API missing → "Povezave ni bilo mogoče kopirati."
      in `role="alert"`, no uncaught errors from the component (AC6).
- [x] T5.6 Screenshots of success and error states taken (kept outside the repo, not committed).

## 6. Wrap-up
- [x] T6.1 Report to the user: changed files, command outputs, ACs verified automatically /
      in browser / not verified, and that the CI step name "(16 tests)" is now stale (workflow edit needs approval).
- [ ] T6.2 Wait for approval before any commit, push or pull request.
