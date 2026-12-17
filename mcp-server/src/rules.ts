/**
 * Protected paths from AGENTS.md ("Requires explicit approval from the user").
 * Single source of truth for the check_scope tool and the popraviblok://rules/protected-paths resource.
 */

export type ProtectedRule = {
  id: string;
  patterns: readonly string[]; // repo-relative globs: '*' = within one segment, '**' = any depth
  reason: string;
  source: string;
};

export const PROTECTED_RULES: readonly ProtectedRule[] = [
  {
    id: 'migrations',
    patterns: ['supabase/migrations/**'],
    reason: 'Database migrations are append-only history; creating, editing, renaming or deleting them needs approval.',
    source: 'AGENTS.md: "Create, edit, rename or delete anything in supabase/migrations/"',
  },
  {
    id: 'supabase-config',
    patterns: ['supabase/config.toml'],
    reason: 'Local/hosted Supabase configuration.',
    source: 'AGENTS.md: "Change supabase/config.toml, production/hosted Supabase settings"',
  },
  {
    id: 'supabase-other',
    patterns: ['supabase/**'],
    reason: 'Other Supabase backend files (seed data, edge functions, RLS policies, database functions).',
    source: 'AGENTS.md: "RLS policies or database functions"',
  },
  {
    id: 'secrets',
    patterns: ['**/.env*'],
    reason: 'Environment files may contain secrets (API keys, service-role keys); includes .env.example to stay conservative.',
    source: 'AGENTS.md: "Read, create, print or commit secrets: .env*"',
  },
  {
    id: 'workflows',
    patterns: ['.github/workflows/**'],
    reason: 'CI/CD workflows control tests and deployment.',
    source: 'AGENTS.md: "Edit .github/workflows/**"',
  },
  {
    id: 'deployment',
    patterns: ['frontend/vite.config.ts', 'frontend/vite.config.*'],
    reason: 'Vite config sets the GitHub Pages base path and affects deployment.',
    source: 'AGENTS.md: "anything affecting deployment (vite.config.ts base, Pages settings)"',
  },
  {
    id: 'generated-types',
    patterns: ['frontend/src/lib/database.types.ts'],
    reason: 'Generated Supabase types; never hand-edit or regenerate without approval.',
    source: 'AGENTS.md: "Edit lib/database.types.ts or run type generation"',
  },
  {
    id: 'dependencies',
    patterns: ['**/package.json', '**/package-lock.json'],
    reason: 'Adding, removing or upgrading npm dependencies.',
    source: 'AGENTS.md: "Add, remove or upgrade npm dependencies (package.json, package-lock.json)"',
  },
  {
    id: 'mcp-config',
    patterns: ['.mcp.json'],
    reason: 'Project MCP server configuration changes which tools agents can run.',
    source: 'Assignment 7 plan (approved): .mcp.json edits need approval',
  },
];

/** Deleted files are reported by check_scope as needing approval (not a path pattern). */
export const DELETION_RULE = {
  id: 'deletion',
  reason: 'Deleting files needs approval unless they were created in the current task.',
  source: 'AGENTS.md: "Delete files or folders you did not create in the current task"',
} as const;

/** Converts a glob to an anchored, case-insensitive RegExp ('**' any depth, '*' one segment). */
export function globToRegExp(glob: string): RegExp {
  let re = '';
  for (let i = 0; i < glob.length; i += 1) {
    const c = glob[i]!;
    if (c === '*' && glob[i + 1] === '*') {
      if (glob[i + 2] === '/') { re += '(?:.*/)?'; i += 2; } // "**/" = zero or more folders
      else { re += '.*'; i += 1; } // trailing "**"
    } else if (c === '*') {
      re += '[^/]*';
    } else if (c === '?') {
      re += '[^/]';
    } else {
      re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  // Case-insensitive: Windows/macOS file systems are, so "SUPABASE/Migrations" must not slip through.
  return new RegExp(`^${re}$`, 'i');
}

const COMPILED = PROTECTED_RULES.map((rule) => ({ rule, regexes: rule.patterns.map(globToRegExp) }));

/**
 * Returns the IDs of all rules matching a repo-relative path. The more specific supabase rules
 * replace the generic 'supabase-other'.
 */
export function matchRules(path: string): string[] {
  const normalized = path.replace(/\\/g, '/').replace(/^\.\//, '');
  const ids = COMPILED.filter(({ regexes }) => regexes.some((r) => r.test(normalized))).map(({ rule }) => rule.id);
  return ids.includes('supabase-other') && ids.some((id) => id === 'migrations' || id === 'supabase-config')
    ? ids.filter((id) => id !== 'supabase-other')
    : ids;
}

/** JSON document served by the popraviblok://rules/protected-paths resource. */
export function rulesDocument() {
  return {
    description:
      'Paths in PopraviBlok that an agent may only change after explicit user approval (AGENTS.md). ' +
      'Used by the check_scope tool. Patterns are case-insensitive, repo-relative globs.',
    rules: PROTECTED_RULES.map(({ id, patterns, reason, source }) => ({ id, patterns: [...patterns], reason, source })),
    deletions: { ...DELETION_RULE },
  };
}

export const PROTECTED_PATHS_URI = 'popraviblok://rules/protected-paths';
