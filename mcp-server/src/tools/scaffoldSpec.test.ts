import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { isInside, resolveRepoRoot, ToolError } from '../paths.js';
import { registerScaffoldSpec, scaffoldSpec } from './scaffoldSpec.js';

const TODAY = () => '2026-12-17';
const VALID = { number: '002', name: 'issue-age', title: 'Starost prijave' };

let base: string; // per-run temp folder, removed in after()
let repo: string; // fresh fake repo per test
let outside: string; // folder outside the fake repo (symlink targets)
let counter = 0;

async function rejectsWith(promise: Promise<unknown>, code: string) {
  await assert.rejects(promise, (e: unknown) => {
    assert.ok(e instanceof ToolError, `expected ToolError, got ${String(e)}`);
    assert.equal(e.code, code, e.message);
    return true;
  });
}

const specsDir = () => join(repo, 'docs', 'specs');
const listSpecs = () => readdir(specsDir());

before(async () => {
  base = await mkdtemp(join(tmpdir(), 'popraviblok-mcp-'));
});
after(async () => {
  await rm(base, { recursive: true, force: true });
});
beforeEach(async () => {
  counter += 1;
  repo = join(base, `repo-${counter}`);
  outside = join(base, `outside-${counter}`);
  await mkdir(join(repo, 'docs', 'specs', '001-copy-issue-link'), { recursive: true });
  await writeFile(join(repo, 'docs', 'specs', '001-copy-issue-link', 'spec.md'), '# Spec 001\n');
  await mkdir(outside);
});

describe('scaffold_spec: successful creation', () => {
  it('creates spec.md, plan.md and tasks.md in docs/specs/<NNN-name>', async () => {
    const result = await scaffoldSpec(repo, VALID, { today: TODAY });

    assert.deepEqual(result, {
      directory: 'docs/specs/002-issue-age',
      files: [
        'docs/specs/002-issue-age/spec.md',
        'docs/specs/002-issue-age/plan.md',
        'docs/specs/002-issue-age/tasks.md',
      ],
    });
    assert.deepEqual((await readdir(join(specsDir(), '002-issue-age'))).sort(), ['plan.md', 'spec.md', 'tasks.md']);
  });

  it('fills the templates with number, title and date', async () => {
    await scaffoldSpec(repo, VALID, { today: TODAY });
    const dir = join(specsDir(), '002-issue-age');
    const spec = await readFile(join(dir, 'spec.md'), 'utf8');
    const plan = await readFile(join(dir, 'plan.md'), 'utf8');
    const tasks = await readFile(join(dir, 'tasks.md'), 'utf8');

    assert.match(spec, /^# Spec 002 — Starost prijave\n/);
    assert.match(spec, /Date: 2026-12-17/);
    assert.match(spec, /## Acceptance criteria/);
    assert.match(plan, /^# Plan 002 — Starost prijave\n/);
    assert.match(plan, /## Testing strategy/);
    assert.match(tasks, /^# Tasks 002 — Starost prijave\n/);
    assert.match(tasks, /^- \[ \] T0\.1 /m);
    assert.ok(!tasks.includes('\r'), 'templates use LF line endings like the existing specs');
  });

  it('trims the title and leaves existing specs untouched', async () => {
    await scaffoldSpec(repo, { ...VALID, title: '  Starost prijave  ' }, { today: TODAY });
    const spec = await readFile(join(specsDir(), '002-issue-age', 'spec.md'), 'utf8');
    assert.match(spec, /^# Spec 002 — Starost prijave\n/);
    assert.equal(await readFile(join(specsDir(), '001-copy-issue-link', 'spec.md'), 'utf8'), '# Spec 001\n');
  });
});

describe('scaffold_spec: invalid input is rejected and nothing is created', () => {
  const cases: Array<[string, unknown]> = [
    ['number with one digit', { ...VALID, number: '2' }],
    ['number with four digits', { ...VALID, number: '0002' }],
    ['number with letters', { ...VALID, number: 'abc' }],
    ['number 000', { ...VALID, number: '000' }],
    ['number with traversal', { ...VALID, number: '../' }],
    ['number as a JS number', { ...VALID, number: 2 }],
    ['name with uppercase', { ...VALID, name: 'Issue-Age' }],
    ['name with underscore', { ...VALID, name: 'issue_age' }],
    ['name with leading hyphen', { ...VALID, name: '-issue' }],
    ['name with trailing hyphen', { ...VALID, name: 'issue-' }],
    ['name with double hyphen', { ...VALID, name: 'issue--age' }],
    ['name with ../ traversal', { ...VALID, name: '../evil' }],
    ['name with ..\\ traversal', { ...VALID, name: '..\\evil' }],
    ['name with a slash', { ...VALID, name: 'a/b' }],
    ['name that is only dots', { ...VALID, name: '..' }],
    ['name longer than 40 characters', { ...VALID, name: 'a'.repeat(41) }],
    ['empty title', { ...VALID, title: '' }],
    ['title shorter than 3 characters after trim', { ...VALID, title: '  ab ' }],
    ['title longer than 80 characters', { ...VALID, title: 'x'.repeat(81) }],
    ['title with a newline', { ...VALID, title: 'Starost\n# injected' }],
    ['title with a tab', { ...VALID, title: 'Starost\tprijave' }],
    ['missing name', { number: '002', title: 'Starost prijave' }],
    ['unknown extra property', { ...VALID, path: '../../etc' }],
    ['not an object', 'docs/specs/002-issue-age'],
  ];

  for (const [label, input] of cases) {
    it(`rejects ${label}`, async () => {
      await rejectsWith(scaffoldSpec(repo, input, { today: TODAY }), 'INVALID_INPUT');
      assert.deepEqual(await listSpecs(), ['001-copy-issue-link']);
      assert.deepEqual(await readdir(outside), []);
    });
  }
});

describe('scaffold_spec: never overwrites', () => {
  it('rejects a spec number that is already used by another name', async () => {
    await rejectsWith(scaffoldSpec(repo, { ...VALID, number: '001' }, { today: TODAY }), 'DUPLICATE_NUMBER');
    assert.deepEqual(await readdir(join(specsDir(), '001-copy-issue-link')), ['spec.md']);
  });

  it('rejects an existing directory with the same name and keeps its files unchanged', async () => {
    const dir = join(specsDir(), '002-issue-age');
    await mkdir(dir);
    await writeFile(join(dir, 'spec.md'), 'hand-written spec\n');

    await rejectsWith(scaffoldSpec(repo, VALID, { today: TODAY }), 'DUPLICATE_NUMBER');
    assert.deepEqual(await readdir(dir), ['spec.md']);
    assert.equal(await readFile(join(dir, 'spec.md'), 'utf8'), 'hand-written spec\n');
  });

  it('rejects when a plain file occupies the target name', async () => {
    await writeFile(join(specsDir(), '002-issue-age'), 'not a directory\n');
    await rejectsWith(scaffoldSpec(repo, VALID, { today: TODAY }), 'DUPLICATE_NUMBER');
    assert.equal(await readFile(join(specsDir(), '002-issue-age'), 'utf8'), 'not a directory\n');
  });

  it('a second identical call fails and leaves the first result intact', async () => {
    await scaffoldSpec(repo, VALID, { today: TODAY });
    const before = await readFile(join(specsDir(), '002-issue-age', 'tasks.md'), 'utf8');
    await rejectsWith(scaffoldSpec(repo, VALID, { today: () => '2030-01-01' }), 'DUPLICATE_NUMBER');
    assert.equal(await readFile(join(specsDir(), '002-issue-age', 'tasks.md'), 'utf8'), before);
  });
});

describe('scaffold_spec: symlink / junction escapes', () => {
  // 'junction' works on Windows without admin rights; on POSIX the type is ignored (dir symlink).
  it('rejects docs/specs when it is a symlink pointing outside the repo', async () => {
    await rm(specsDir(), { recursive: true });
    await symlink(outside, specsDir(), 'junction');

    await rejectsWith(scaffoldSpec(repo, VALID, { today: TODAY }), 'SYMLINK_REJECTED');
    assert.deepEqual(await readdir(outside), []);
  });

  it('rejects docs/ when it is a symlink pointing outside the repo', async () => {
    await mkdir(join(outside, 'specs'));
    await rm(join(repo, 'docs'), { recursive: true });
    await symlink(outside, join(repo, 'docs'), 'junction');

    await rejectsWith(scaffoldSpec(repo, VALID, { today: TODAY }), 'SYMLINK_REJECTED');
    assert.deepEqual(await readdir(join(outside, 'specs')), []);
  });

  it('does not write through an existing symlinked spec folder with the same number', async () => {
    await symlink(outside, join(specsDir(), '002-evil'), 'junction');

    await rejectsWith(scaffoldSpec(repo, VALID, { today: TODAY }), 'DUPLICATE_NUMBER');
    assert.deepEqual(await readdir(outside), []);
  });
});

describe('scaffold_spec: repository layout errors', () => {
  it('rejects a repo without docs/specs', async () => {
    await rm(specsDir(), { recursive: true });
    await rejectsWith(scaffoldSpec(repo, VALID, { today: TODAY }), 'NOT_FOUND');
  });

  it('rejects when docs/specs is a file', async () => {
    await rm(specsDir(), { recursive: true });
    await writeFile(specsDir(), 'file\n');
    await rejectsWith(scaffoldSpec(repo, VALID, { today: TODAY }), 'NOT_A_DIRECTORY');
  });

  it('rejects a repo root that does not exist', async () => {
    await rejectsWith(scaffoldSpec(join(base, 'missing-repo'), VALID, { today: TODAY }), 'REPO_NOT_FOUND');
  });
});

describe('paths helpers', () => {
  it('isInside accepts children and rejects siblings and parents', () => {
    const root = resolve('/r/repo');
    assert.equal(isInside(root, root), true);
    assert.equal(isInside(root, resolve('/r/repo/docs/specs')), true);
    assert.equal(isInside(root, resolve('/r/repo-other')), false);
    assert.equal(isInside(root, resolve('/r')), false);
    assert.equal(isInside(root, resolve('/r/repo/../x')), false);
  });

  it('resolveRepoRoot uses --repo when given', () => {
    assert.equal(resolveRepoRoot(['--repo', base], 'file:///ignored/dist/index.js'), resolve(base));
  });

  it('resolveRepoRoot defaults to two levels above the entry file', () => {
    const entry = pathToFileURL(join(base, 'mcp-server', 'dist', 'index.js')).href;
    assert.equal(resolveRepoRoot([], entry), resolve(base));
  });

  it('resolveRepoRoot rejects --repo without a value', () => {
    assert.throws(() => resolveRepoRoot(['--repo'], 'file:///x/dist/index.js'), ToolError);
    assert.throws(() => resolveRepoRoot(['--repo', '--other'], 'file:///x/dist/index.js'), ToolError);
  });
});

describe('scaffold_spec over the MCP protocol', () => {
  async function connect() {
    const server = new McpServer({ name: 'popraviblok-dev', version: 'test' });
    registerScaffoldSpec(server, repo);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test-client', version: 'test' });
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
    return { client, close: () => Promise.all([client.close(), server.close()]) };
  }

  it('lists scaffold_spec with a JSON input schema', async () => {
    const { client, close } = await connect();
    try {
      const { tools } = await client.listTools();
      assert.deepEqual(tools.map((t) => t.name), ['scaffold_spec']);
      const schema = tools[0]!.inputSchema;
      assert.deepEqual([...(schema.required ?? [])].sort(), ['name', 'number', 'title']);
      assert.equal(tools[0]!.annotations?.readOnlyHint, false);
    } finally {
      await close();
    }
  });

  it('creates the spec through a tool call', async () => {
    const { client, close } = await connect();
    try {
      const res = await client.callTool({ name: 'scaffold_spec', arguments: VALID });
      assert.notEqual(res.isError, true);
      assert.match(JSON.stringify(res.content), /docs\/specs\/002-issue-age/);
      assert.deepEqual((await listSpecs()).sort(), ['001-copy-issue-link', '002-issue-age']);
    } finally {
      await close();
    }
  });

  it('returns isError (not a crash) for traversal and duplicates', async () => {
    const { client, close } = await connect();
    try {
      const traversal = await client.callTool({ name: 'scaffold_spec', arguments: { ...VALID, name: '../../evil' } });
      assert.equal(traversal.isError, true);

      const duplicate = await client.callTool({ name: 'scaffold_spec', arguments: { ...VALID, number: '001' } });
      assert.equal(duplicate.isError, true);
      assert.match(JSON.stringify(duplicate.content), /DUPLICATE_NUMBER/);

      assert.deepEqual(await listSpecs(), ['001-copy-issue-link']);
      assert.deepEqual(await readdir(base).then((d) => d.filter((x) => x === 'evil')), []);
    } finally {
      await close();
    }
  });
});
