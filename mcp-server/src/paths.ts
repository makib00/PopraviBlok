import { lstat, realpath } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Error returned to the MCP client as a tool error (never a crash). */
export class ToolError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'ToolError';
    this.code = code;
  }
}

/**
 * Repo root: `--repo <path>` if given, otherwise two levels above the compiled
 * entry (`mcp-server/dist/index.js` -> repo root).
 */
export function resolveRepoRoot(argv: readonly string[], moduleUrl: string): string {
  const i = argv.indexOf('--repo');
  if (i !== -1) {
    const value = argv[i + 1];
    if (!value || value.startsWith('--')) {
      throw new ToolError('INVALID_ARGS', 'Missing path after --repo.');
    }
    return resolve(value);
  }
  return resolve(dirname(fileURLToPath(moduleUrl)), '..', '..');
}

/** True if `child` is `parent` itself or lies below it (no `..` escape, same drive). */
export function isInside(parent: string, child: string): boolean {
  const rel = relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !rel.startsWith(sep) && !isAbsolute(rel));
}

/**
 * Returns the real path of `<repoRoot>/<segments...>` after checking that every
 * segment exists, is a real directory (not a symlink or junction) and that the
 * real path stays inside the real repo root.
 */
export async function resolveSafeDir(repoRoot: string, segments: readonly string[]): Promise<string> {
  const realRoot = await realpath(repoRoot).catch(() => {
    throw new ToolError('REPO_NOT_FOUND', `Repository root not found: ${repoRoot}`);
  });
  let current = realRoot;
  for (const segment of segments) {
    current = resolve(current, segment);
    const st = await lstat(current).catch(() => null);
    if (!st) throw new ToolError('NOT_FOUND', `Directory not found: ${relative(realRoot, current)}`);
    if (st.isSymbolicLink()) {
      throw new ToolError('SYMLINK_REJECTED', `Refusing to follow a symlink/junction: ${relative(realRoot, current)}`);
    }
    if (!st.isDirectory()) throw new ToolError('NOT_A_DIRECTORY', `Not a directory: ${relative(realRoot, current)}`);
  }
  const real = await realpath(current);
  if (!isInside(realRoot, real)) {
    throw new ToolError('PATH_ESCAPE', 'Resolved path escapes the repository root.');
  }
  return real;
}
