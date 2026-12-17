# popraviblok-dev — custom MCP server for PopraviBlok

A small, local [Model Context Protocol](https://modelcontextprotocol.io) server that automates the
project's own agent workflow from [`AGENTS.md`](../AGENTS.md): **spec → tasks → scope check**.

- **Local only.** Runs over stdio on your machine. No network, no Supabase, no database,
  no credentials, no environment variables. It never reads `.env*` files.
- **Repository-scoped.** It only writes inside `docs/specs/`. `check_scope` only reads git.
- Written in TypeScript with `@modelcontextprotocol/sdk` and `zod`; tests use Node's built-in `node:test`.

| Capability | Kind | Purpose |
|---|---|---|
| [`scaffold_spec`](#scaffold_spec-write) | tool (write) | Create `docs/specs/<NNN-name>/` with `spec.md`, `plan.md`, `tasks.md` templates |
| [`update_task`](#update_task-write) | tool (write) | Tick one task checkbox in a spec's `tasks.md` (`[x]` / `[~]` / `[ ]`), optionally with a note |
| [`check_scope`](#check_scope-read-only) | tool (read-only) | List changed files vs a git base and flag those that need user approval |
| [`popraviblok://rules/protected-paths`](#resource-popraviblokrulesprotected-paths) | resource (JSON) | The protected-path rules used by `check_scope` |

## Requirements

- Node.js 20+ (developed on Node 26, Windows 11; CI uses Node 22)
- git 2.24+ on `PATH` (for `check_scope`; developed with git 2.56)

## Install, build, test

From the repository root:

```bash
cd mcp-server
npm ci            # installs the 4 dependencies from package-lock.json
npm run build     # tsc -> dist/   (required: .mcp.json starts dist/index.js)
npm test          # build + node --test "dist/**/*.test.js"
npm run typecheck # type check only, no output
```

`dist/` and `node_modules/` are git-ignored, so **build once after every checkout or pull**.
Tests create temporary folders and temporary git repositories in the OS temp directory and delete
them afterwards; they never touch the real `docs/specs/` or the real `.git`.

Run it by hand (it waits for JSON-RPC on stdin; logs go to stderr):

```bash
node mcp-server/dist/index.js                     # repo root = folder above mcp-server/
node mcp-server/dist/index.js --repo ../other-checkout   # explicit repo root (e.g. a git worktree)
```

## Agent configuration

The server is registered for Claude Code in the project's [`/.mcp.json`](../.mcp.json):

```json
"popraviblok-dev": {
  "type": "stdio",
  "command": "node",
  "args": ["mcp-server/dist/index.js"],
  "env": {}
}
```

The repository root is derived from the location of `dist/index.js`, so it does not depend on the
working directory. To point the server at another checkout (for example a feature branch in a
separate git worktree) without editing `.mcp.json`, add it in **local scope**:

```bash
claude mcp add --scope local popraviblok-dev -- node <path-to>/mcp-server/dist/index.js --repo <path-to-checkout>
```

## Tools

All tools validate their input with Zod before doing anything. Invalid input, unsafe paths or a
failing git command return an MCP tool error (`isError: true`) with a code such as
`INVALID_INPUT`, `DUPLICATE_NUMBER`, `SYMLINK_REJECTED` or `REF_NOT_FOUND`. The server does not crash.

### `scaffold_spec` (write)

Creates `docs/specs/<number>-<name>/` with `spec.md`, `plan.md` and `tasks.md` templates that follow the
format of [`docs/specs/001-copy-issue-link`](../docs/specs/001-copy-issue-link/). That format covers problem, scope, the
acceptance-criteria table, testing strategy, risks, rollback and numbered `- [ ] T1.1` tasks.

| Argument | Type | Rules |
|---|---|---|
| `number` | string | exactly three digits, `001`–`999`, not used by any existing spec |
| `name` | string | kebab-case `^[a-z0-9]+(-[a-z0-9]+)*$`, 2–40 chars |
| `title` | string | trimmed, 3–80 chars, no control characters / newlines |

Example: `{ "number": "002", "name": "issue-age", "title": "Starost prijave" }`

Never overwrites: it fails if the number is already used or the folder exists. It creates files
exclusively (`wx`), and rolls back only what it created if a write fails.

### `update_task` (write)

Sets the checkbox of **exactly one** task in `docs/specs/<spec>/tasks.md`.

| Argument | Type | Rules |
|---|---|---|
| `spec` | string | spec folder, `^\d{3}-[a-z0-9]+(-[a-z0-9]+)*$`, max 44 chars |
| `taskId` | string | `^T\d{1,3}\.\d{1,3}$`, e.g. `T1.1` (does not match `T1.10`) |
| `state` | `"done"` \| `"partial"` \| `"todo"` | → `[x]`, `[~]`, `[ ]` |
| `note` | string, optional | trimmed, 1–200 chars, single line, no `*`; added as an indented `*Note: …*` line under the task |
| `dryRun` | boolean, optional | return before/after without writing |

Example: `{ "spec": "002-issue-age", "taskId": "T1.1", "state": "done", "note": "12 tests pass" }`

- Fails with `TASK_NOT_FOUND` / `DUPLICATE_TASK` (with line numbers) unless the ID occurs exactly once.
  Lines inside fenced code blocks and mentions in prose are ignored.
- Preserves every other byte: CRLF/LF/mixed line endings, a missing final newline, a UTF-8 BOM.
- Writes atomically: a temporary file in the same folder, then a rename. It aborts with `CONFLICT` if `tasks.md`
  changed meanwhile. No write at all if nothing changes.

### `check_scope` (read-only)

Lists every file changed on the current branch compared with a git base, and groups them into
**allowed** and **needs approval** using the [protected-path rules](#resource-popraviblokrulesprotected-paths).

| Argument | Type | Rules |
|---|---|---|
| `base` | string | branch, tag or commit, optionally with `~N` / `^`: e.g. `feature/naloga-7`, `main`, `HEAD~1`, `0a99f1a`. 1–100 chars, must start with a letter/digit, only `A-Z a-z 0-9 . _ / -`; no `..`, `//`, `/.`, `@{`, `:`, spaces, or trailing `/`, `.`, `.lock` |

Example: `{ "base": "feature/naloga-7" }`

- Compares against the **merge base** of `base` and `HEAD`. Covers **committed, staged, unstaged and
  untracked** files (respecting `.gitignore`); each file appears once with its net status `A`/`M`/`D`
  and its sources.
- Deleted files (`D`) always need approval (`deletion` rule).
- Returns a readable summary followed by the full result as JSON.

## Resource: `popraviblok://rules/protected-paths`

`application/json`. It lists the paths that AGENTS.md says need explicit approval, each with the
reason and the AGENTS.md rule it comes from. The same data, from [`src/rules.ts`](src/rules.ts), drives `check_scope`.

| id | patterns (case-insensitive globs) |
|---|---|
| `migrations` | `supabase/migrations/**` |
| `supabase-config` | `supabase/config.toml` |
| `supabase-other` | `supabase/**` |
| `secrets` | `**/.env*` |
| `workflows` | `.github/workflows/**` |
| `deployment` | `frontend/vite.config.ts`, `frontend/vite.config.*` |
| `generated-types` | `frontend/src/lib/database.types.ts` |
| `dependencies` | `**/package.json`, `**/package-lock.json` |
| `mcp-config` | `.mcp.json` |

Plus `deletions`: any deleted file.

## Verify in Claude Code

1. Build the server: `cd mcp-server && npm ci && npm run build`.
2. Open the repository root in Claude Code (CLI `claude` or the VS Code extension) and start a **new
   session**. Project servers from `.mcp.json` are only loaded at session start.
3. Approve the project server `popraviblok-dev` when asked.
4. Run `/mcp`. Expected: `popraviblok-dev` **connected**, with 3 tools and 1 resource
   (and `playwright` as before).
5. Ask the agent, for example:
   - *"Use check_scope with base feature/naloga-7 and tell me which files need approval."*
   - *"Read the resource popraviblok://rules/protected-paths."*
   - *"Use update_task with dryRun to preview marking T1.1 of spec 002-issue-age as done."*

Troubleshooting:
- `/mcp` shows *failed*: `dist/index.js` is missing. Run `npm run build` in `mcp-server/`.
- `check_scope` returns `GIT_NOT_FOUND`: git is not on `PATH` for the process that starts Claude Code.
- The server is not listed: the project server was rejected earlier. Run `claude mcp reset-project-choices`.

## Safety design and limitations

Safety measures:
- **Paths.** Every path is built from validated parts. `docs/`, `docs/specs/` and the spec folder must
  be real directories inside the real repo root: symlinks and junctions are rejected, and the realpath
  is checked. `tasks.md` must be a regular file with a single hard link, ≤ 512 KB and valid UTF-8.
- **Git.** `check_scope` uses `execFile` with no shell. It passes the ref through `rev-parse --verify --end-of-options`
  and then passes only verified commit IDs to other commands. It runs with `--no-optional-locks`,
  `core.fsmonitor=false` and `core.untrackedCache=false`, and strips `GIT_DIR`, `GIT_WORK_TREE` and
  similar variables from the environment. It never runs `git diff` against the index or working tree,
  because that rewrites `.git/index`. The tests check that `.git` is byte-for-byte unchanged and that
  a repository-configured fsmonitor command is not executed.

Known limitations:
- **Unknown arguments over MCP.** The SDK drops unknown arguments sent over MCP before the tool sees them,
  so they are ignored. Direct function calls reject them.
- **Race conditions.** A concurrent process could still swap a folder for a symlink between the checks
  and the write. Exclusive creates and the `CONFLICT` check narrow the window but cannot close it.
  This is acceptable for a local developer tool.
- **`update_task`.**
  - Notes are only appended, never edited or removed.
  - Only `-`/`*` checkbox items are recognised.
  - Nested code fences with 4+ backticks are not fully handled.
  - On Windows, an editor holding a lock on `tasks.md` can make the rename fail. The tool returns an
    error and leaves no temporary file.
- **`check_scope`.**
  - Renames are reported as delete + add, so the old path is flagged with `deletion`.
  - A file changed and then restored exactly still shows as `M`; contents are not compared.
  - Ignored files are not listed.
  - Patterns have no negation, so `.env.example` is flagged too.
- **Platforms.** Tested on Windows 11 only. File-symlink rejection for `tasks.md` is skipped there without
  admin rights or Developer Mode; a hard-link test covers the same case. Not run on Linux, macOS or CI.
- **CI.** The CI workflow does not run these tests yet. Adding a job requires editing
  `.github/workflows/`, which needs approval.
