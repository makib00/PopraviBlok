# AGENTS.md — PopraviBlok

Instructions for coding agents (Claude Code, Codex, ...) working in this repository.
PopraviBlok is a React + Vite + TypeScript frontend on top of Supabase (Postgres, RLS, Auth)
for reporting and tracking issues in apartment buildings. UI text is in **Slovenian**.

## Installation

Requirements: Node.js 20+ (CI uses 22), npm, Docker (only for the local Supabase stack).

```bash
npm install                      # repo root: Supabase CLI only
cd frontend && npm ci            # frontend dependencies (use npm ci, lockfile is committed)
```

Local backend (optional, needs Docker): `npx supabase start`, then copy the URL and anon key
from `npx supabase status` into `frontend/.env.local` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
Never commit `.env.local`.

## Commands (run from `frontend/` unless noted)

| Purpose | Command |
|---|---|
| Dev server | `npm run dev` → http://localhost:5173/PopraviBlok/ |
| Lint | `npm run lint` |
| Type check + build | `npm run build` (`tsc -b && vite build`) |
| Frontend tests | `npm test` (Vitest, `vitest run`) |
| Tests + coverage | `npm run test:coverage` |
| SQL contract tests (repo root) | `node --test backend-tests/*.test.mjs` |

Note: `npm run lint` reports 6 warnings from the untracked local `frontend/coverage/` folder.
They do not appear in CI. Lint **errors** are never acceptable.

## Project structure

```
frontend/src/
  main.tsx            routes (HashRouter, base /PopraviBlok/)
  pages/              route-level screens (Home, IssueDetail, Login, Register, admin/)
  components/         reusable UI pieces (IssueCard, StatusActions, Modal, Pagination, ...)
  hooks/              useAuth, useIsAdmin, useMyBuildingState
  context/            AuthContext
  lib/api/            all Supabase calls (issues.ts, buildings.ts, technicians.ts)
  lib/issueLabels.ts  status/priority labels (Slovenian)
  lib/database.types.ts  generated Supabase types — do not hand-edit
  *.test.ts(x)        Vitest tests (currently src/PopraviBlok.test.tsx)
backend-tests/        node:test static checks of SQL migration contents
supabase/migrations/  database schema, RLS, functions (append-only history)
supabase/config.toml  local Supabase configuration
.github/workflows/ci-cd.yml  lint → build → test → deploy (GitHub Pages)
docs/                 project documentation
```

## Documentation locations

- `README.md` — overview, local setup, CI badge.
- `docs/01`–`07` — concept, scope, data model, architecture, user stories, wireframes.
- `docs/08-ci-cd-instructions.md` — CI/CD and production setup.
- `docs/adr/` — architecture decision records (use `adr-template.md` for new ones).
- `docs/specs/<NNN-name>/` — feature specs: `spec.md`, `plan.md`, `tasks.md`.
- `docs/mcp-setup.md` — MCP server (Playwright) setup and verification.
- `.claude/skills/` — project skills (`vitest-tests`, `react-ui-feature`).

## Coding conventions

- TypeScript strict; no `any` unless justified in a comment. Function components + hooks only.
- One default-exported component per file in `components/` or `pages/`, PascalCase filename.
- Data access goes through `lib/api/*`; components must not build new Supabase queries
  for features that do not need data (keep UI-only features free of Supabase).
- Business rules and permissions live in Postgres (functions, RLS), not in the frontend.
- Reuse existing CSS classes from `index.css` / `pages/*.css`: `btn`, `btn-primary`, `btn-sm`,
  `btn-block`, `card`, `side-card`, `notice`, `hint`, `badge-*`. Use CSS variables (`--accent`, `--danger`, ...).
- Icons from `lucide-react`. User-facing text in Slovenian; code identifiers and comments in English
  (existing Slovenian comments may stay).
- Status messages use `role="status"` (success) or `role="alert"` (error) for accessibility.
- Imports with single quotes and semicolons, matching existing files. Keep diffs small and focused.

## Required tests

- Every new component, hook or pure helper gets Vitest tests in `frontend/src/**/*.test.ts(x)`.
- Follow the existing style: `describe`/`it`/`it.each`, `renderToStaticMarkup` for markup checks,
  pure functions with injected dependencies (e.g. a clipboard object) for behaviour.
  The test environment is **node** (no jsdom, no Testing Library installed).
- Before declaring work done, all of these must pass:
  `npm run lint`, `npm run build`, `npm test` (frontend) and `node --test backend-tests/*.test.mjs` (root).
- If the CI workflow hard-codes test counts in step names, report the new count to the user
  instead of editing the workflow (see approval rules).
- Never delete, skip (`.skip`) or weaken an existing test to make a change pass.

## Requires explicit approval from the user

Ask first and wait for a clear "yes" before you:

- Create, edit, rename or delete anything in `supabase/migrations/` (migrations are append-only history).
- Change `supabase/config.toml`, production/hosted Supabase settings, RLS policies or database functions.
- Read, create, print or commit secrets: `.env*`, API keys, service-role keys, GitHub secrets.
- Edit `.github/workflows/**` or anything affecting deployment (`vite.config.ts` `base`, Pages settings).
- Edit `lib/database.types.ts` or run type generation against a database.
- Add, remove or upgrade npm dependencies (`package.json`, `package-lock.json`).
- Run `npx supabase db reset`, `db push` or any command that changes a database.
- `git commit`, `git push`, force-push, open/merge pull requests, or rewrite history.
- Delete files or folders you did not create in the current task.

## Workflow for agents

1. Read the relevant spec in `docs/specs/` (or write one first for a new feature).
2. Make a short plan, then implement in small steps following `tasks.md`.
3. Run lint, build and tests; fix failures — do not hide them.
4. Report what changed, the exact command results, and anything not verified.
5. Never claim the app or an MCP server works without actually running it.
