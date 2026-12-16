# MCP server: Playwright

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
