---
name: react-ui-feature
description: Safely add or change a React UI feature in the PopraviBlok frontend (pages, components, buttons, status messages) without touching the database, workflows or secrets. Use when implementing a UI task from docs/specs, adding a button or panel to a page such as IssueDetail, or changing frontend behaviour.
---

# Adding a React UI feature safely

## Before writing code

1. Read `AGENTS.md` (approval rules) and the feature's `docs/specs/<NNN-name>/spec.md`,
   `plan.md`, `tasks.md`. If no spec exists, write one and ask for review first.
2. Read the target page/component completely and one similar existing component
   (e.g. `components/ReporterActions.tsx` for a side-card with buttons).
3. Confirm scope: list the files you will create/modify. If the list includes anything under
   `supabase/`, `.github/`, `lib/database.types.ts`, `package.json` or `.env*`, **stop and ask**.

## Implementation rules

- Function component, default export, PascalCase file in `frontend/src/components/`.
  Props typed with a `type Props = {...}` alias.
- Keep side-effectful logic (clipboard, timers, browser APIs) in a small helper that takes the
  dependency as a parameter, so it can be unit tested in node (see the `vitest-tests` skill).
- Guard browser APIs: check that they exist (`navigator.clipboard?.writeText`) and handle
  rejected promises; never let an exception escape a click handler.
- Local UI state via `useState`; clean up timers in a `useEffect` return.
- Reuse styling: `btn btn-sm`, `btn-block`, `card side-card`, `notice`, `hint`, CSS variables.
  Add new CSS only to the matching file (`pages/issue.css` for the issue page), with short class names.
- Icons from `lucide-react` (already a dependency), `size={16}` for buttons.
- Text in Slovenian. Success feedback: `role="status"`; errors: `role="alert"`.
  Buttons need visible text or `aria-label`; always `type="button"` outside forms.
- Do not change routing (`main.tsx`), Supabase calls, RLS or permissions for a UI-only feature.
- Minimal diff in existing files: insert the new component where the plan says, nothing else.
  No drive-by refactors or reformatting.

## Verification (all required)

From `frontend/`:
1. `npm run lint` — 0 errors.
2. `npm run build` — type check and Vite build succeed.
3. `npm test` — all tests pass, including the new ones.
From repo root: `node --test backend-tests/*.test.mjs` still passes.
4. Manual / browser check: `npm run dev`, open http://localhost:5173/PopraviBlok/ and walk through
   the acceptance criteria. If the Playwright MCP server is connected (`/mcp` shows it), use it to
   navigate, click and take a screenshot; otherwise state clearly that browser verification
   was not performed. Note that pages behind login need a running Supabase and a test account.

## Report back

- Files changed and why; command outputs (pass/fail counts).
- Which acceptance criteria were verified automatically, which manually, which not at all.
- Do not commit, push or open a PR unless the user explicitly asks.
