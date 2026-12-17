# MCP server: Playwright

> `.mcp.json` configures two servers: **Playwright** (this section) and the project's own
> **popraviblok-dev** server ([section below](#custom-mcp-server-popraviblok-dev)).

The project-scoped MCP configuration lives in [`/.mcp.json`](../.mcp.json). It starts the
official Playwright MCP server so an agent can open the running app in a browser, click,
read the accessibility snapshot and take screenshots (used to verify UI features).

```json
"playwright": {
  "type": "stdio",
  "command": "npx",
  "args": ["-y", "@playwright/mcp@0.0.87", "--isolated", "--browser", "msedge", "--output-dir", ".playwright-mcp"]
}
```

- **No credentials or secrets.** The server needs none; `env` is empty. Never add Supabase keys,
  passwords or test-account credentials to `.mcp.json`. Type test logins in the session if needed.
- `@0.0.87` — version pinned for reproducibility (upgrade deliberately).
- `--isolated` — browser profile kept in memory: no cookies/sessions persist between runs.
- `--browser msedge` — Microsoft Edge (preinstalled on Windows). Chrome was not installed on the
  development machine, and the default `chrome` channel failed. On macOS/Linux replace with
  `chromium` and run `npx playwright install chromium` once.
- `--output-dir .playwright-mcp` — screenshots/snapshots go here; the folder is in `.gitignore`.

## Setup

1. Node.js 20+ and Microsoft Edge installed. No `npm install` is required (`npx` downloads the server).
2. Open the repository in Claude Code (CLI or VS Code extension) and start a **new session**.
3. Approve the project MCP server `playwright` when Claude Code asks (project servers from
   `.mcp.json` require approval once).

## Verification

### A. Server itself (verified 2026-12-17 on Windows 11, Node 26)

A stdio JSON-RPC smoke test (`initialize` → `tools/list` → `browser_navigate` to a `data:` URL):

| Step | Result |
|---|---|
| `npx -y @playwright/mcp@0.0.87 --help` | ✅ runs |
| `initialize` | ✅ server `Playwright` 1.66.0-alpha |
| `tools/list` | ✅ 25 tools (`browser_navigate`, `browser_click`, `browser_snapshot`, `browser_take_screenshot`, …) |
| `browser_navigate` with default browser (`chrome`) | ❌ Chrome not found → switched to `msedge` |
| `browser_navigate` with `--browser msedge --headless` | ✅ page loaded, snapshot written |

### B. Inside Claude Code (to be done by the user — **not yet verified**)

1. In a new Claude Code session run `/mcp`. Expected: `playwright` listed as **connected**
   with its tools. (CLI alternative: `claude mcp list` — the `claude` CLI was not on PATH on
   the dev machine, so this was not run.)
2. Start the app: `cd frontend && npm run dev`.
3. Ask Claude: *"Use the Playwright MCP to open http://localhost:5173/PopraviBlok/ and take a
   screenshot."* Expected: an Edge window opens, the login page is shown, a screenshot is saved
   in `.playwright-mcp/`.
4. Pages behind login (e.g. `#/issues/<id>`) additionally need the local Supabase stack
   (`npx supabase start`) and a test account.

### Troubleshooting

- `/mcp` shows *failed* on native Windows: some Claude Code versions require wrapping `npx`:
  `"command": "cmd", "args": ["/c", "npx", "-y", "@playwright/mcp@0.0.87", ...]`.
- `Chromium distribution 'chrome' is not found`: use `--browser msedge` or install the browser
  (`npx playwright install chrome`).
- Server not listed at all: the project server was rejected earlier — reset with
  `claude mcp reset-project-choices` and restart the session.

# Custom MCP server: popraviblok-dev

A local TypeScript MCP server in [`/mcp-server`](../mcp-server/) that automates the project's
agent workflow: **spec → tasks → scope check**. Full reference: [mcp-server/README.md](../mcp-server/README.md).

```json
"popraviblok-dev": {
  "type": "stdio",
  "command": "node",
  "args": ["mcp-server/dist/index.js"],
  "env": {}
}
```

| Capability | Kind | Purpose |
|---|---|---|
| `scaffold_spec` | tool (write) | Create `docs/specs/<NNN-name>/` with `spec.md`, `plan.md`, `tasks.md` templates |
| `update_task` | tool (write) | Set one task checkbox in `tasks.md` to `[x]` / `[~]` / `[ ]`, optional note, `dryRun` |
| `check_scope` | tool (read-only) | Changed files vs a git base (committed, staged, unstaged, untracked), grouped into *allowed* / *needs approval* |
| `popraviblok://rules/protected-paths` | resource (JSON) | Protected paths from AGENTS.md with reasons; the same rules `check_scope` uses |

- **No credentials, no network, no database.** `env` is empty. Writes happen only inside `docs/specs/`.
  `check_scope` runs read-only git commands via `execFile`, with no shell.
- The repository root is derived from the location of `dist/index.js`. You can override it with `--repo <path>`,
  for example for a git worktree, preferably in local scope (`claude mcp add --scope local ...`) so `.mcp.json` stays unchanged.

## Setup

1. Node.js 20+ and git on `PATH`.
2. Build once after every checkout or pull. `dist/` is git-ignored, and `.mcp.json` starts the compiled file:
   ```bash
   cd mcp-server
   npm ci
   npm run build
   npm test        # optional: all tests use temporary folders and repos
   ```
3. Start a **new** Claude Code session in the repository root and approve the project server
   `popraviblok-dev` when asked.

## Verification

### A. Server itself (verified 2026-12-17 on Windows 11, Node 26, git 2.56)

| Step | Result |
|---|---|
| `npm run typecheck`, `npm run build` | ✅ |
| `npm test` | ✅ see `mcp-server/README.md` / PR for the current count |
| stdio `initialize` → `tools/list` | ✅ `scaffold_spec`, `update_task`, `check_scope` (read-only) |
| stdio `resources/list` | ✅ `popraviblok://rules/protected-paths` (`application/json`) |
| stdio `tools/call check_scope {"base":"feature/naloga-7"}` on the real repo | ✅ lists changed files; `.git/index` unchanged |

### B. Inside Claude Code (to be done by the user, **not yet verified**)

1. In a new session run `/mcp`. Expected: `popraviblok-dev` **connected**, 3 tools, 1 resource;
   `playwright` still listed.
2. Ask: *"Use check_scope with base feature/naloga-7."* Expected: a summary with *NEEDS APPROVAL*
   and *Allowed* groups.
3. Ask: *"Read the MCP resource popraviblok://rules/protected-paths."* Expected: JSON with 9 rules.
4. Ask: *"Preview with update_task (dryRun) marking T1.1 in 002-issue-age as done."* This only works
   once that spec exists. Without it, the expected answer is a `NOT_FOUND` tool error, not a crash.

### Troubleshooting

- `/mcp` shows *failed*: `mcp-server/dist/index.js` is missing. Run `npm run build` in `mcp-server/`.
- `GIT_NOT_FOUND` from `check_scope`: git is not on `PATH` for the process that started Claude Code.
- Not listed at all: the server was rejected earlier. Run `claude mcp reset-project-choices` and restart.
