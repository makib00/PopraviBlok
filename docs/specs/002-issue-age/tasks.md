# Tasks 002 — Starost prijave

Spec: [spec.md](spec.md) · Plan: [plan.md](plan.md). Work top to bottom; tick each box when done.
Commit and push of the feature branch were approved in the user's brief; no merge, no PR.

Legend: `[x]` done · `[~]` partially done (see note) · `[ ]` not done

## 0. Preparation
- [x] T0.1 Spec, plan and tasks reviewed and approved by the user.
      *Note: Feature brief from the user (2026-12-17) serves as approval; spec written from it.*
- [x] T0.2 Baseline from `frontend/`: `npm run lint`, `npm run build`, `npm test`;
      from root: `node --test backend-tests/*.test.mjs`. Record results.
      *Note: After npm ci: lint 0 problems, build OK, npm test 31 passed, backend 6 passed.*

## 1. Tests first (skill: `vitest-tests`)
- [x] T1.1 Write `src/lib/issueAge.test.ts` (AC1, AC2, AC4, AC5); confirm it fails without the module.
      *Note: Failed first with Cannot find module ./issueAge as expected.*
- [x] T1.2 Write `src/components/IssueAge.test.tsx` and `src/components/IssueCard.test.tsx` (AC3, AC4, AC6).
      *Note: IssueAge failed on missing module; IssueCard failed 5 badge/time assertions as expected.*

## 2. Implementation (skill: `react-ui-feature`)
- [x] T2.1 Implement `src/lib/issueAge.ts` until its tests pass.
- [x] T2.2 Implement `src/components/IssueAge.tsx`.
- [x] T2.3 Integrate into `src/components/IssueCard.tsx` with a minimal diff.
      *Note: IssueCard.tsx: 2 imports, days const, waiting badge, IssueAge replaces the bare date.*

## 3. Automated verification
- [x] T3.1 `npm run lint` → 0 errors.
      *Note: 0 errors, 0 warnings.*
- [x] T3.2 `npm run build` → success.
      *Note: Success; pre-existing chunk-size warning unchanged.*
- [x] T3.3 `npm test` → all pass (record count).
      *Note: 6 files, 93 passed (31 existing + 62 new); also green with TZ UTC, Los_Angeles, Kiritimati, Ljubljana.*
- [x] T3.4 `node --test backend-tests/*.test.mjs` → all pass.
      *Note: 6 pass, 0 fail.*
- [x] T3.5 Scope check: no protected paths changed.
      *Note: check_scope vs HEAD: 9 files, all allowed. vs main only .mcp.json flagged, from earlier commit 0a99f1a.*

## 4. Browser verification
- [ ] T4.1 Walk through the acceptance criteria in the browser (Playwright MCP if connected).
      *Note: Not done: needs login with frontend/.env.local and test data, both need user approval. Covered by markup tests.*

## 5. Wrap-up
- [x] T5.1 Review the diff, commit and push `feature/naloga-7-issue-age` only (no merge, no PR).
      *Note: Diff reviewed; committed and pushed to origin/feature/naloga-7-issue-age with this file. No merge, no PR.*
- [ ] T5.2 Report changed files, command results, commit hash and unverified criteria to the user.
