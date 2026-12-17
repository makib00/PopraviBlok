import { execFile } from 'node:child_process';
import { lstat, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import * as z from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ToolError } from '../paths.js';
import { errorResult, formatIssues, textResult } from '../results.js';
import { DELETION_RULE, matchRules, PROTECTED_PATHS_URI, PROTECTED_RULES, rulesDocument } from '../rules.js';

const execFileAsync = promisify(execFile);

/**
 * Accepts branch names, tags, remote refs and SHAs, optionally with ~N or ^/^N
 * (e.g. "main", "origin/main", "feature/naloga-7", "HEAD~1", "0a99f1a").
 * Must start with a letter or digit, so it can never be read as a git option.
 */
const REF_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]*(?:~\d{1,4}|\^\d?)?$/;

export const checkScopeShape = {
  base: z.string()
    .min(1).max(100)
    .regex(REF_RE, 'base must be a branch, tag or commit (letters, digits, . _ / -, optional ~N or ^)')
    .refine((r) => !r.includes('..'), 'base must not contain ".." (ranges are not allowed)')
    .refine((r) => !r.includes('//') && !r.includes('/.'), 'base contains an invalid path component')
    .refine((r) => !/[/.]$/.test(r.replace(/(?:~\d+|\^\d?)$/, '')) && !/\.lock$/i.test(r), 'base must not end with "/", "." or ".lock"')
    .describe('Git base reference to compare against, e.g. "feature/naloga-7" or "main".'),
};

const checkScopeSchema = z.object(checkScopeShape).strict();
export type CheckScopeInput = z.input<typeof checkScopeSchema>;

export type Source = 'committed' | 'staged' | 'unstaged' | 'untracked';
export type ChangedFile = { path: string; status: string; sources: Source[] };
export type ProtectedFile = ChangedFile & { rules: Array<{ id: string; reason: string }> };

export type CheckScopeResult = {
  base: string;
  baseCommit: string;
  mergeBase: string;
  head: string;
  branch: string;
  rulesResource: string;
  counts: { total: number; allowed: number; needsApproval: number };
  allowed: ChangedFile[];
  needsApproval: ProtectedFile[];
};

/** Strips variables that could point git at another repository or index. */
function gitEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C' };
  for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_COMMON_DIR', 'GIT_NAMESPACE', 'GIT_CEILING_DIRECTORIES']) {
    delete env[key];
  }
  return env;
}

/**
 * Runs a read-only git command with execFile (no shell). --no-optional-locks prevents git from
 * refreshing/writing the index; core.fsmonitor=false prevents a repo-configured hook from running.
 */
export async function git(cwd: string, args: readonly string[]): Promise<string> {
  try {
    const { stdout } = await execFileAsync(
      'git',
      ['--no-optional-locks', '-c', 'core.fsmonitor=false', '-c', 'core.quotepath=off', ...args],
      { cwd, env: gitEnv(), shell: false, windowsHide: true, timeout: 15_000, maxBuffer: 16 * 1024 * 1024, encoding: 'utf8' },
    );
    return stdout;
  } catch (e) {
    const err = e as NodeJS.ErrnoException & { stderr?: string };
    if (err.code === 'ENOENT') throw new ToolError('GIT_NOT_FOUND', 'git executable was not found on PATH.');
    throw new ToolError('GIT_FAILED', (err.stderr || err.message).trim().split('\n')[0] ?? 'git failed');
  }
}

/** Parses `git diff --name-status -z --no-renames` output: "M\0path\0A\0path\0". */
export function parseNameStatus(out: string): Array<{ status: string; path: string }> {
  const tokens = out.split('\0');
  const entries: Array<{ status: string; path: string }> = [];
  for (let i = 0; i + 1 < tokens.length; i += 2) {
    const status = tokens[i]!;
    const path = tokens[i + 1]!;
    if (status && path) entries.push({ status: status[0]!, path });
  }
  return entries;
}

export type StatusEntry = { path: string; staged: boolean; unstaged: boolean; untracked: boolean };

/**
 * Parses `git status --porcelain=v2 -z`. Entry kinds: "1 XY ... path", "2 XY ... path\0orig",
 * "u XY ... path", "? path" ("!" ignored entries are not requested). X = index, Y = working tree.
 */
export function parseStatusV2(out: string): StatusEntry[] {
  const tokens = out.split('\0');
  const entries: StatusEntry[] = [];
  // Number of space-separated fields before the path, per entry kind.
  const FIELDS: Record<string, number> = { '1': 8, '2': 9, u: 10 };
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i]!;
    if (t.startsWith('? ')) {
      entries.push({ path: t.slice(2), staged: false, unstaged: false, untracked: true });
      continue;
    }
    const kind = t[0] ?? '';
    const count = FIELDS[kind];
    if (count === undefined) continue;
    const parts = t.split(' ');
    const xy = parts[1] ?? '..';
    const path = parts.slice(count).join(' ');
    if (kind === '2') i += 1; // skip the original path of a rename/copy
    if (!path) continue;
    entries.push({
      path,
      staged: kind === 'u' || xy[0] !== '.',
      unstaged: kind === 'u' || xy[1] !== '.',
      untracked: false,
    });
  }
  return entries;
}

const DIFF_FLAGS =['--name-status', '-z', '--no-renames', '--no-ext-diff', '--no-textconv', '--ignore-submodules=none'];
const SHA_RE = /^[0-9a-f]{40,64}$/;

async function revParseCommit(root: string, ref: string, code: string, message: string): Promise<string> {
  const sha = await git(root, ['rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`])
    .then((s) => s.trim())
    .catch(() => '');
  if (!SHA_RE.test(sha)) throw new ToolError(code, message);
  return sha;
}

function samePath(a: string, b: string): boolean {
  return process.platform === 'win32' || process.platform === 'darwin' ? a.toLowerCase() === b.toLowerCase() : a === b;
}

/**
 * Lists every file that differs between the merge base of <base> and HEAD and the current working
 * tree (committed + staged + unstaged + untracked), and classifies each against PROTECTED_RULES.
 * Read-only: never writes to the repository.
 */
export async function checkScope(repoRoot: string, rawInput: unknown): Promise<CheckScopeResult> {
  const parsed = checkScopeSchema.safeParse(rawInput);
  if (!parsed.success) throw new ToolError('INVALID_INPUT', formatIssues(parsed.error.issues));
  const { base } = parsed.data;

  const root = await realpath(repoRoot).catch(() => {
    throw new ToolError('REPO_NOT_FOUND', `Repository root not found: ${repoRoot}`);
  });
  const top = await git(root, ['rev-parse', '--show-toplevel']).catch(() => {
    throw new ToolError('NOT_A_GIT_REPO', 'The configured repository root is not a git repository.');
  });
  const realTop = await realpath(top.trim()).catch(() => top.trim());
  if (!samePath(realTop, root)) {
    throw new ToolError('NOT_GIT_ROOT', 'The configured repository root is not the top level of its git repository.');
  }

  const head = await revParseCommit(root, 'HEAD', 'NO_COMMITS', 'HEAD does not point to a commit yet.');
  const baseCommit = await revParseCommit(root, base, 'REF_NOT_FOUND', `Git reference "${base}" was not found.`);
  const mergeBase = (await git(root, ['merge-base', baseCommit, head]).catch(() => {
    throw new ToolError('NO_MERGE_BASE', `"${base}" and HEAD have no common history.`);
  })).trim();
  if (!SHA_RE.test(mergeBase)) throw new ToolError('NO_MERGE_BASE', `"${base}" and HEAD have no common history.`);
  const branch = (await git(root, ['rev-parse', '--abbrev-ref', 'HEAD'])).trim();

  // Only validated SHAs are passed to git, followed by "--" so nothing can be read as a path or option.
  // Deliberately NOT used: `git diff` against the index/working tree, which refreshes and rewrites
  // .git/index even with --no-optional-locks. `git status` honours --no-optional-locks; tree-to-tree
  // diff and ls-tree never touch the index.
  const [committed, status, baseTree] = await Promise.all([
    git(root, ['diff', ...DIFF_FLAGS, mergeBase, head, '--']),
    git(root, ['-c', 'core.untrackedCache=false', 'status', '--porcelain=v2', '-z', '--untracked-files=all', '--no-renames', '--ignore-submodules=none']),
    git(root, ['ls-tree', '-r', '-z', '--name-only', '--full-tree', mergeBase]),
  ]);

  const sourcesByPath = new Map<string, Set<Source>>();
  const add = (path: string, source: Source) => {
    const set = sourcesByPath.get(path) ?? new Set<Source>();
    set.add(source);
    sourcesByPath.set(path, set);
  };
  for (const e of parseNameStatus(committed)) add(e.path, 'committed');
  for (const e of parseStatusV2(status)) {
    if (e.untracked) add(e.path, 'untracked');
    if (e.staged) add(e.path, 'staged');
    if (e.unstaged) add(e.path, 'unstaged');
  }

  // Net status against the merge base: present in base tree? present in the working tree now?
  const inBase = new Set(baseTree.split('\0').filter(Boolean));
  const files = new Map<string, { status: string; sources: Set<Source> }>();
  for (const [path, sources] of sourcesByPath) {
    const existsNow = (await lstat(join(root, path)).catch(() => null)) !== null;
    const before = inBase.has(path);
    if (!before && !existsNow) continue; // added and removed again: not part of the change
    files.set(path, { status: !before ? 'A' : existsNow ? 'M' : 'D', sources });
  }

  const ruleById = new Map(PROTECTED_RULES.map((r) => [r.id, r]));
  const order: Source[] = ['committed', 'staged', 'unstaged', 'untracked'];
  const allowed: ChangedFile[] = [];
  const needsApproval: ProtectedFile[] = [];

  for (const path of [...files.keys()].sort()) {
    const { status, sources } = files.get(path)!;
    const entry: ChangedFile = { path, status, sources: order.filter((s) => sources.has(s)) };
    const rules = matchRules(path).map((id) => ({ id, reason: ruleById.get(id)!.reason }));
    if (status === 'D') rules.push({ id: DELETION_RULE.id, reason: DELETION_RULE.reason });
    if (rules.length > 0) needsApproval.push({ ...entry, rules });
    else allowed.push(entry);
  }

  return {
    base,
    baseCommit,
    mergeBase,
    head,
    branch,
    rulesResource: PROTECTED_PATHS_URI,
    counts: { total: allowed.length + needsApproval.length, allowed: allowed.length, needsApproval: needsApproval.length },
    allowed,
    needsApproval,
  };
}

function summarize(r: CheckScopeResult): string {
  const lines = [
    `Scope check: ${r.branch} (${r.head.slice(0, 7)}) vs ${r.base} (merge base ${r.mergeBase.slice(0, 7)})`,
    `${r.counts.total} changed file(s): ${r.counts.allowed} allowed, ${r.counts.needsApproval} need approval.`,
  ];
  if (r.needsApproval.length > 0) {
    lines.push('', 'NEEDS APPROVAL:');
    for (const f of r.needsApproval) lines.push(`  ${f.status} ${f.path} [${f.rules.map((x) => x.id).join(', ')}] (${f.sources.join(', ')})`);
  }
  if (r.allowed.length > 0) {
    lines.push('', 'Allowed:');
    for (const f of r.allowed) lines.push(`  ${f.status} ${f.path} (${f.sources.join(', ')})`);
  }
  lines.push('', `Rules: ${r.rulesResource}`, '', 'JSON:', JSON.stringify(r, null, 2));
  return lines.join('\n');
}

export function registerCheckScope(server: McpServer, repoRoot: string): void {
  server.registerTool(
    'check_scope',
    {
      title: 'Check change scope',
      description:
        'Read-only. Lists all files changed on the current branch relative to a git base (committed, staged, unstaged ' +
        'and untracked) and groups them into "allowed" and "needs approval" using the AGENTS.md protected-path rules ' +
        `(see resource ${PROTECTED_PATHS_URI}). Deleted files always need approval.`,
      inputSchema: checkScopeShape,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args) => {
      try {
        return textResult(summarize(await checkScope(repoRoot, args)));
      } catch (e) {
        return errorResult(e);
      }
    },
  );
}

export function registerProtectedPathsResource(server: McpServer): void {
  server.registerResource(
    'protected-paths',
    PROTECTED_PATHS_URI,
    {
      title: 'PopraviBlok protected paths',
      description: 'Paths that need explicit user approval before an agent changes them (AGENTS.md), with reasons. Used by check_scope.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(rulesDocument(), null, 2) }],
    }),
  );
}
