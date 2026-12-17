import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { globToRegExp, matchRules, PROTECTED_RULES, rulesDocument } from './rules.js';

describe('protected-path rules', () => {
  const protectedCases: Array<[string, string[]]> = [
    ['supabase/migrations/20261107135238_issues.sql', ['migrations']],
    ['supabase/migrations/new/nested.sql', ['migrations']],
    ['supabase/config.toml', ['supabase-config']],
    ['supabase/seed.sql', ['supabase-other']],
    ['supabase/functions/notify/index.ts', ['supabase-other']],
    ['supabase/functions/.env', ['supabase-other', 'secrets']],
    ['.env', ['secrets']],
    ['.env.local', ['secrets']],
    ['frontend/.env.local', ['secrets']],
    ['frontend/.env.example', ['secrets']],
    ['.github/workflows/ci-cd.yml', ['workflows']],
    ['frontend/vite.config.ts', ['deployment']],
    ['frontend/src/lib/database.types.ts', ['generated-types']],
    ['package.json', ['dependencies']],
    ['frontend/package-lock.json', ['dependencies']],
    ['mcp-server/package.json', ['dependencies']],
    ['.mcp.json', ['mcp-config']],
    // Case-insensitive, and backslashes / "./" are normalised.
    ['SUPABASE/Migrations/x.sql', ['migrations']],
    ['supabase\\migrations\\x.sql', ['migrations']],
    ['./.github/workflows/x.yml', ['workflows']],
  ];
  for (const [path, ids] of protectedCases) {
    it(`${path} -> ${ids.join(', ')}`, () => {
      assert.deepEqual(matchRules(path).sort(), [...ids].sort());
    });
  }

  const allowedCases = [
    'frontend/src/components/IssueCard.tsx',
    'frontend/src/lib/issueAge.ts',
    'frontend/src/lib/database.types.test.ts',
    'docs/specs/002-issue-age/tasks.md',
    'mcp-server/src/index.ts',
    'mcp-server/tsconfig.json',
    'README.md',
    'AGENTS.md',
    'notsupabase/migrations/x.sql',
    'docs/supabase/migrations.md',
    '.github/ISSUE_TEMPLATE/bug.md',
    'frontend/environment.ts',
  ];
  for (const path of allowedCases) {
    it(`${path} -> allowed`, () => {
      assert.deepEqual(matchRules(path), []);
    });
  }

  it('globToRegExp: * stays within one folder, ** crosses folders', () => {
    assert.equal(globToRegExp('a/*.ts').test('a/b.ts'), true);
    assert.equal(globToRegExp('a/*.ts').test('a/b/c.ts'), false);
    assert.equal(globToRegExp('a/**').test('a/b/c.ts'), true);
    assert.equal(globToRegExp('**/x.json').test('x.json'), true);
    assert.equal(globToRegExp('**/x.json').test('a/b/x.json'), true);
    assert.equal(globToRegExp('a.b').test('aXb'), false, '"." is literal');
  });

  it('rules have unique ids, patterns, reasons and sources', () => {
    const ids = PROTECTED_RULES.map((r) => r.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const r of PROTECTED_RULES) {
      assert.ok(r.patterns.length > 0 && r.reason.length > 10 && r.source.length > 5, r.id);
    }
  });

  it('rulesDocument is JSON-serialisable and lists every rule plus deletions', () => {
    const doc = JSON.parse(JSON.stringify(rulesDocument()));
    assert.deepEqual(doc.rules.map((r: { id: string }) => r.id), PROTECTED_RULES.map((r) => r.id));
    assert.equal(doc.deletions.id, 'deletion');
  });
});
