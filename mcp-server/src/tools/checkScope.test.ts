import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ToolError } from '../paths.js';
import { PROTECTED_PATHS_URI, rulesDocument } from '../rules.js';
import { checkScope, parseNameStatus, parseStatusV2, registerCheckScope, registerProtectedPathsResource } from './checkScope.js';
import { registerScaffoldSpec } from './scaffoldSpec.js';
import { registerUpdateTask } from './updateTask.js';

let base: string;
let repo: string;
let counter = 0;

const ENV: NodeJS.ProcessEnv = { ...process.env, GIT_TERMINAL_PROMPT: '0' };
delete ENV.GIT_DIR;
delete ENV.GIT_WORK_TREE;
delete ENV.GIT_INDEX_FILE;

/** Test-only git helper (the tool under test has its own). */
function g(...args: string[]): string {
  return execFileSync('git', args, { cwd: repo, env: ENV, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

async function put(path: string, content = `${path}\n`) {
  await mkdir(dirname(join(repo, path)), { recursive: true });
  await writeFile(join(repo, path), content);
}

async function rejectsWith(promise: Promise<unknown>, code: string) {
  await assert.rejects(promise, (e: unknown) => {
    assert.ok(e instanceof ToolError, `expected ToolError, got ${String(e)}`);
    assert.equal(e.code, code, e.message);
    return true;
  });
}

/** Fingerprint of everything under .git (path, size, mtime, content hash) plus the working tree. */
async function snapshot(): Promise<string> {
  const hash = createHash('sha256');
  async function walk(dir: string) {
    for (const name of (await readdir(dir)).sort()) {
      const p = join(dir, name);
      const st = await stat(p);
      hash.update(`${p}|${st.size}|${st.mtimeMs}\n`);
      if (st.isDirectory()) await walk(p);
      else hash.update(await readFile(p));
    }
  }
  await walk(repo);
  return hash.digest('hex');
}

before(async () => {
  base = await mkdtemp(join(tmpdir(), 'popraviblok-mcp-scope-'));
});
after(async () => {
  await rm(base, { recursive: true, force: true });
});
beforeEach(async () => {
  counter += 1;
  repo = join(base, `repo-${counter}`);
  await mkdir(repo);
  g('init', '-q', '-b', 'main');
  g('config', 'user.name', 'Test');
  g('config', 'user.email', 'test@example.invalid');
  g('config', 'core.autocrlf', 'false');
  g('config', 'commit.gpgsign', 'false');
  await put('.gitignore', 'node_modules/\n*.local\n');
  await put('frontend/src/a.ts');
  await put('frontend/package.json', '{}\n');
  await put('supabase/migrations/001_init.sql');
  await put('docs/old.md');
  g('add', '-A');
  g('commit', '-q', '-m', 'base');
  g('switch', '-q', '-c', 'feature/x');
});

describe('check_scope: classification', () => {
  it('reports a clean branch as empty', async () => {
    const r = await checkScope(repo, { base: 'main' });
    assert.deepEqual(r.counts, { total: 0, allowed: 0, needsApproval: 0 });
    assert.equal(r.branch, 'feature/x');
    assert.equal(r.rulesResource, PROTECTED_PATHS_URI);
  });

  it('groups committed, staged, unstaged and untracked changes', async () => {
    // committed
    await put('frontend/src/a.ts', 'changed\n');
    await put('supabase/migrations/002_more.sql');
    g('add', '-A');
    g('commit', '-q', '-m', 'feature work');
    // staged
    await put('.github/workflows/ci.yml');
    await put('frontend/src/b.ts');
    g('add', '.github/workflows/ci.yml', 'frontend/src/b.ts');
    // unstaged
    await put('frontend/package.json', '{"dependencies":{"x":"1"}}\n');
    await rm(join(repo, 'docs', 'old.md'));
    // untracked (+ one ignored file that must not appear)
    await put('docs/specs/002-issue-age/spec.md');
    await put('.env.production', 'SECRET=1\n');
    await put('frontend/.env.local', 'IGNORED=1\n');

    const r = await checkScope(repo, { base: 'main' });

    assert.deepEqual(r.allowed, [
      { path: 'docs/specs/002-issue-age/spec.md', status: 'A', sources: ['untracked'] },
      { path: 'frontend/src/a.ts', status: 'M', sources: ['committed'] },
      { path: 'frontend/src/b.ts', status: 'A', sources: ['staged'] },
    ]);
    assert.deepEqual(
      r.needsApproval.map((f) => [f.path, f.status, f.sources.join('+'), f.rules.map((x) => x.id).join('+')]),
      [
        ['.env.production', 'A', 'untracked', 'secrets'],
        ['.github/workflows/ci.yml', 'A', 'staged', 'workflows'],
        ['docs/old.md', 'D', 'unstaged', 'deletion'],
        ['frontend/package.json', 'M', 'unstaged', 'dependencies'],
        ['supabase/migrations/002_more.sql', 'A', 'committed', 'migrations'],
      ],
    );
    assert.deepEqual(r.counts, { total: 8, allowed: 3, needsApproval: 5 });
    assert.ok(r.needsApproval.every((f) => f.rules.every((x) => x.reason.length > 0)));
  });

  it('merges one file changed in several places into one entry with the net status', async () => {
    await put('frontend/src/new.ts', 'v1\n');
    g('add', '-A');
    g('commit', '-q', '-m', 'add');
    await put('frontend/src/new.ts', 'v2\n');
    g('add', '-A');
    await put('frontend/src/new.ts', 'v3\n');

    const r = await checkScope(repo, { base: 'main' });
    assert.deepEqual(r.allowed, [{ path: 'frontend/src/new.ts', status: 'A', sources: ['committed', 'staged', 'unstaged'] }]);
  });

  it('flags a deleted migration with both migrations and deletion rules', async () => {
    g('rm', '-q', 'supabase/migrations/001_init.sql');
    g('commit', '-q', '-m', 'delete migration');
    const r = await checkScope(repo, { base: 'main' });
    assert.deepEqual(r.needsApproval[0]!.rules.map((x) => x.id), ['migrations', 'deletion']);
  });

  it('ignores commits that are only on the base branch (uses the merge base)', async () => {
    g('switch', '-q', 'main');
    await put('supabase/config.toml');
    g('add', '-A');
    g('commit', '-q', '-m', 'main moved on');
    g('switch', '-q', 'feature/x');
    await put('frontend/src/c.ts');
    g('add', '-A');
    g('commit', '-q', '-m', 'feature');

    const r = await checkScope(repo, { base: 'main' });
    assert.deepEqual(r.allowed.map((f) => f.path), ['frontend/src/c.ts']);
    assert.deepEqual(r.needsApproval, []);
  });

  it('handles paths with spaces and non-ASCII characters', async () => {
    await put('docs/zapiski s šumniki.md');
    const r = await checkScope(repo, { base: 'main' });
    assert.deepEqual(r.allowed.map((f) => f.path), ['docs/zapiski s šumniki.md']);
  });

  it('accepts a commit SHA, HEAD~N and a slash branch name as base', async () => {
    const mainSha = g('rev-parse', 'main').trim();
    await put('frontend/src/d.ts');
    g('add', '-A');
    g('commit', '-q', '-m', 'one');
    g('branch', 'feature/naloga-7', 'main');

    for (const ref of [mainSha, mainSha.slice(0, 7), 'HEAD~1', 'HEAD^', 'feature/naloga-7']) {
      const r = await checkScope(repo, { base: ref });
      assert.deepEqual(r.allowed.map((f) => f.path), ['frontend/src/d.ts'], ref);
      assert.equal(r.mergeBase, mainSha, ref);
    }
  });
});

describe('check_scope: read-only', () => {
  it('does not change .git or the working tree', async () => {
    await put('frontend/src/a.ts', 'unstaged change\n');
    await put('frontend/src/staged.ts');
    g('add', 'frontend/src/staged.ts');
    await put('untracked.txt');
    // Make the index stat info stale so a normal `git status` would want to rewrite it.
    await writeFile(join(repo, 'frontend', 'package.json'), '{}\n');

    const beforeSnap = await snapshot();
    await checkScope(repo, { base: 'main' });
    await checkScope(repo, { base: 'main' });
    assert.equal(await snapshot(), beforeSnap);
  });

  it('does not run a repo-configured fsmonitor hook', async () => {
    const marker = join(repo, 'pwned.txt');
    g('config', 'core.fsmonitor', `node -e "require('fs').writeFileSync('pwned.txt','x')"`);
    await checkScope(repo, { base: 'main' });
    await assert.rejects(stat(marker), { code: 'ENOENT' });
  });
});

describe('check_scope: input validation', () => {
  const bad: Array<[string, unknown]> = [
    ['empty', ''],
    ['option injection', '--output=/tmp/x'],
    ['short option', '-p'],
    ['range a..b', 'main..feature/x'],
    ['symmetric range', 'main...HEAD'],
    ['space', 'main branch'],
    ['shell metacharacters', 'main;rm -rf /'],
    ['command substitution', '$(whoami)'],
    ['backticks', '`id`'],
    ['reflog syntax', 'HEAD@{1}'],
    ['parent traversal', '../main'],
    ['double slash', 'refs//heads/main'],
    ['hidden component', 'feature/.hidden'],
    ['trailing slash', 'feature/'],
    ['trailing dot', 'main.'],
    ['.lock suffix', 'main.lock'],
    ['colon (path spec)', 'HEAD:README.md'],
    ['newline', 'main\n--output=x'],
    ['too long', `a${'b'.repeat(100)}`],
    ['not a string', 42],
  ];
  for (const [label, value] of bad) {
    it(`rejects ${label}`, async () => {
      await rejectsWith(checkScope(repo, { base: value }), 'INVALID_INPUT');
    });
  }

  it('rejects unknown properties and a missing base', async () => {
    await rejectsWith(checkScope(repo, { base: 'main', cwd: '/' }), 'INVALID_INPUT');
    await rejectsWith(checkScope(repo, {}), 'INVALID_INPUT');
  });

  it('rejects a well-formed ref that does not exist', async () => {
    await rejectsWith(checkScope(repo, { base: 'does-not-exist' }), 'REF_NOT_FOUND');
  });

  it('rejects a folder that is not a git repository', async () => {
    const plain = join(base, `plain-${counter}`);
    await mkdir(plain);
    await rejectsWith(checkScope(plain, { base: 'main' }), 'NOT_A_GIT_REPO');
  });

  it('rejects a sub-folder of a repository as the root', async () => {
    await rejectsWith(checkScope(join(repo, 'frontend'), { base: 'main' }), 'NOT_GIT_ROOT');
  });

  it('rejects a repository root that does not exist', async () => {
    await rejectsWith(checkScope(join(base, 'missing'), { base: 'main' }), 'REPO_NOT_FOUND');
  });

  it('rejects a base with no common history', async () => {
    g('switch', '-q', '--orphan', 'unrelated');
    await put('x.txt');
    g('add', 'x.txt');
    g('commit', '-q', '-m', 'orphan');
    await rejectsWith(checkScope(repo, { base: 'main' }), 'NO_MERGE_BASE');
  });

  it('parseStatusV2 reads ordinary, rename, unmerged and untracked entries (paths with spaces)', () => {
    const out = [
      '1 M. N... 100644 100644 100644 aaa bbb frontend/src/a b.ts',
      '1 .D N... 100644 100644 000000 aaa aaa docs/old.md',
      '2 R. N... 100644 100644 100644 aaa bbb R100 new name.ts',
      'old name.ts',
      'u UU N... 100644 100644 100644 100644 a b c conflict.ts',
      '? untracked file.txt',
      '',
    ].join('\0');
    assert.deepEqual(parseStatusV2(out), [
      { path: 'frontend/src/a b.ts', staged: true, unstaged: false, untracked: false },
      { path: 'docs/old.md', staged: false, unstaged: true, untracked: false },
      { path: 'new name.ts', staged: true, unstaged: false, untracked: false },
      { path: 'conflict.ts', staged: true, unstaged: true, untracked: false },
      { path: 'untracked file.txt', staged: false, unstaged: false, untracked: true },
    ]);
  });

  it('parseNameStatus reads NUL-separated output', () => {
    assert.deepEqual(parseNameStatus('M\0a b.ts\0D\0x/y\0'), [{ status: 'M', path: 'a b.ts' }, { status: 'D', path: 'x/y' }]);
    assert.deepEqual(parseNameStatus(''), []);
  });
});

describe('check_scope and protected-paths resource over the MCP protocol', () => {
  async function connect() {
    const server = new McpServer({ name: 'popraviblok-dev', version: 'test' });
    registerScaffoldSpec(server, repo);
    registerUpdateTask(server, repo);
    registerCheckScope(server, repo);
    registerProtectedPathsResource(server);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test-client', version: 'test' });
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
    return { client, close: () => Promise.all([client.close(), server.close()]) };
  }

  it('lists all three tools; check_scope is marked read-only', async () => {
    const { client, close } = await connect();
    try {
      const { tools } = await client.listTools();
      assert.deepEqual(tools.map((t) => t.name).sort(), ['check_scope', 'scaffold_spec', 'update_task']);
      const tool = tools.find((t) => t.name === 'check_scope')!;
      assert.equal(tool.annotations?.readOnlyHint, true);
      assert.deepEqual(tool.inputSchema.required, ['base']);
    } finally {
      await close();
    }
  });

  it('lists and reads the protected-paths resource as JSON', async () => {
    const { client, close } = await connect();
    try {
      const { resources } = await client.listResources();
      assert.deepEqual(resources.map((r) => [r.uri, r.mimeType]), [[PROTECTED_PATHS_URI, 'application/json']]);

      const res = await client.readResource({ uri: PROTECTED_PATHS_URI });
      const content = res.contents[0]!;
      assert.equal(content.mimeType, 'application/json');
      assert.ok('text' in content);
      assert.deepEqual(JSON.parse(content.text), rulesDocument());
    } finally {
      await close();
    }
  });

  it('tool and resource use the same rule ids', async () => {
    await put('supabase/config.toml', 'changed\n');
    await put('.mcp.json', '{}\n');
    const { client, close } = await connect();
    try {
      const res = await client.callTool({ name: 'check_scope', arguments: { base: 'main' } });
      assert.notEqual(res.isError, true);
      const text = (res.content as Array<{ text: string }>)[0]!.text;
      const json = JSON.parse(text.slice(text.indexOf('JSON:\n') + 6));
      const resource = await client.readResource({ uri: PROTECTED_PATHS_URI });
      const content = resource.contents[0]!;
      assert.ok('text' in content);
      const ruleIds = new Set(JSON.parse(content.text).rules.map((r: { id: string }) => r.id));
      const used: string[] = json.needsApproval.flatMap((f: { rules: Array<{ id: string }> }) => f.rules.map((x) => x.id));
      assert.deepEqual(used.sort(), ['mcp-config', 'supabase-config']);
      assert.ok(used.every((id) => ruleIds.has(id)));
      assert.match(text, /NEEDS APPROVAL:/);
    } finally {
      await close();
    }
  });

  it('returns isError for an unsafe ref', async () => {
    const { client, close } = await connect();
    try {
      const res = await client.callTool({ name: 'check_scope', arguments: { base: '--output=x' } });
      assert.equal(res.isError, true);
    } finally {
      await close();
    }
  });
});
