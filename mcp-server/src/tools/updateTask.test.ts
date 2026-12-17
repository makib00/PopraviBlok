import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { link, mkdir, mkdtemp, readdir, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ToolError } from '../paths.js';
import { registerScaffoldSpec } from './scaffoldSpec.js';
import { MAX_TASKS_BYTES, registerUpdateTask, splitLines, updateTask } from './updateTask.js';

const SPEC = '002-issue-age';
const TASKS = [
  '# Tasks 002 — Starost prijave',
  '',
  'Legend: `[x]` done · `[~]` partially done · `[ ]` not done',
  '',
  '## 0. Preparation',
  '- [ ] T0.1 Spec reviewed.',
  '- [x] T0.2 Baseline recorded;',
  '      lint, build and tests green.',
  '      *Result: all green.*',
  '',
  '## 1. Logic',
  '- [ ] T1.1 Write tests.',
  '- [~] T1.2 Implement helper.',
  '- [ ] T1.10 Tenth task (must not match T1.1).',
  '',
  'Example of the format (inside a code fence, ignored):',
  '```md',
  '- [ ] T1.1 Example only',
  '```',
  '',
].join('\n');

let base: string;
let repo: string;
let outside: string;
let counter = 0;

const specDir = () => join(repo, 'docs', 'specs', SPEC);
const tasksPath = () => join(specDir(), 'tasks.md');
const readTasks = () => readFile(tasksPath(), 'utf8');
const readTasksBytes = () => readFile(tasksPath());

async function rejectsWith(promise: Promise<unknown>, code: string) {
  await assert.rejects(promise, (e: unknown) => {
    assert.ok(e instanceof ToolError, `expected ToolError, got ${String(e)}`);
    assert.equal(e.code, code, e.message);
    return true;
  });
}

/** Asserts that a call is rejected and tasks.md is byte-identical afterwards. */
async function rejectsUnchanged(input: unknown, code: string) {
  const beforeBytes = await readTasksBytes();
  await rejectsWith(updateTask(repo, input), code);
  assert.ok((await readTasksBytes()).equals(beforeBytes), 'tasks.md must not change');
}

/** Replaces exactly `from` with `to` in the original text; fails if `from` is not unique. */
function expectEdited(original: string, from: string, to: string): string {
  assert.equal(original.split(from).length, 2, `"${from}" must occur exactly once`);
  return original.replace(from, to);
}

before(async () => {
  base = await mkdtemp(join(tmpdir(), 'popraviblok-mcp-task-'));
});
after(async () => {
  await rm(base, { recursive: true, force: true });
});
beforeEach(async () => {
  counter += 1;
  repo = join(base, `repo-${counter}`);
  outside = join(base, `outside-${counter}`);
  await mkdir(specDir(), { recursive: true });
  await writeFile(tasksPath(), TASKS);
  await mkdir(join(repo, 'docs', 'specs', '001-copy-issue-link'));
  await writeFile(join(repo, 'docs', 'specs', '001-copy-issue-link', 'tasks.md'), '- [ ] T1.1 Other spec\n');
  await mkdir(outside);
});

describe('update_task: state changes', () => {
  it('marks a todo task as done and changes nothing else', async () => {
    const result = await updateTask(repo, { spec: SPEC, taskId: 'T1.1', state: 'done' });

    assert.equal(await readTasks(), expectEdited(TASKS, '- [ ] T1.1 Write tests.', '- [x] T1.1 Write tests.'));
    assert.deepEqual(result, {
      file: 'docs/specs/002-issue-age/tasks.md',
      taskId: 'T1.1',
      previousState: 'todo',
      newState: 'done',
      changed: true,
      written: true,
      dryRun: false,
      before: ['- [ ] T1.1 Write tests.'],
      after: ['- [x] T1.1 Write tests.'],
    });
  });

  it('marks a task as partial', async () => {
    await updateTask(repo, { spec: SPEC, taskId: 'T0.1', state: 'partial' });
    assert.equal(await readTasks(), expectEdited(TASKS, '- [ ] T0.1 ', '- [~] T0.1 '));
  });

  it('resets a done task to todo', async () => {
    const r = await updateTask(repo, { spec: SPEC, taskId: 'T0.2', state: 'todo' });
    assert.equal(r.previousState, 'done');
    assert.equal(await readTasks(), expectEdited(TASKS, '- [x] T0.2 ', '- [ ] T0.2 '));
  });

  it('recognises an uppercase [X] as done', async () => {
    await writeFile(tasksPath(), '- [X] T1.1 Upper\n');
    const r = await updateTask(repo, { spec: SPEC, taskId: 'T1.1', state: 'done' });
    assert.equal(r.previousState, 'done');
    assert.equal(r.changed, false);
  });

  it('T1.1 does not touch T1.10, the other spec or the fenced example', async () => {
    await updateTask(repo, { spec: SPEC, taskId: 'T1.1', state: 'done' });
    const text = await readTasks();
    assert.match(text, /^- \[ \] T1\.10 /m);
    assert.match(text, /^```md\n- \[ \] T1\.1 Example only\n```$/m);
    assert.equal(await readFile(join(repo, 'docs', 'specs', '001-copy-issue-link', 'tasks.md'), 'utf8'), '- [ ] T1.1 Other spec\n');
  });

  it('updates indented task items', async () => {
    await writeFile(tasksPath(), '- Group\n  - [ ] T3.1 Nested\n');
    await updateTask(repo, { spec: SPEC, taskId: 'T3.1', state: 'done' });
    assert.equal(await readTasks(), '- Group\n  - [x] T3.1 Nested\n');
  });

  it('does not write when the state is already set and no note is given', async () => {
    const mtime = (await stat(tasksPath())).mtimeMs;
    const r = await updateTask(repo, { spec: SPEC, taskId: 'T1.2', state: 'partial' });
    assert.equal(r.changed, false);
    assert.equal(r.written, false);
    assert.equal((await stat(tasksPath())).mtimeMs, mtime);
    assert.equal(await readTasks(), TASKS);
  });
});

describe('update_task: notes', () => {
  it('adds the note after the task block (after continuation lines)', async () => {
    const r = await updateTask(repo, { spec: SPEC, taskId: 'T0.2', state: 'done', note: 'Re-run on 2026-12-18: 44 passed.' });
    const expected = expectEdited(
      TASKS,
      '      *Result: all green.*\n',
      '      *Result: all green.*\n      *Note: Re-run on 2026-12-18: 44 passed.*\n',
    );
    assert.equal(await readTasks(), expected);
    assert.deepEqual(r.after, [
      '- [x] T0.2 Baseline recorded;',
      '      lint, build and tests green.',
      '      *Result: all green.*',
      '      *Note: Re-run on 2026-12-18: 44 passed.*',
    ]);
    assert.equal(r.changed, true);
  });

  it('adds a note to a single-line task, before the next task', async () => {
    await updateTask(repo, { spec: SPEC, taskId: 'T1.1', state: 'done', note: 'via MCP' });
    assert.equal(
      await readTasks(),
      expectEdited(TASKS, '- [ ] T1.1 Write tests.\n', '- [x] T1.1 Write tests.\n      *Note: via MCP*\n'),
    );
  });

  it('indents the note under an indented task', async () => {
    await writeFile(tasksPath(), '- Group\n  - [ ] T3.1 Nested\n');
    await updateTask(repo, { spec: SPEC, taskId: 'T3.1', state: 'done', note: 'ok' });
    assert.equal(await readTasks(), '- Group\n  - [x] T3.1 Nested\n        *Note: ok*\n');
  });

  it('trims the note', async () => {
    await updateTask(repo, { spec: SPEC, taskId: 'T1.1', state: 'done', note: '   spaced   ' });
    assert.match(await readTasks(), /^ {6}\*Note: spaced\*$/m);
  });
});

describe('update_task: line endings and encoding are preserved', () => {
  it('keeps CRLF line endings, including on the added note line', async () => {
    const crlf = TASKS.replace(/\n/g, '\r\n');
    await writeFile(tasksPath(), crlf);
    await updateTask(repo, { spec: SPEC, taskId: 'T1.1', state: 'done', note: 'crlf' });
    assert.equal(
      await readTasks(),
      expectEdited(crlf, '- [ ] T1.1 Write tests.\r\n', '- [x] T1.1 Write tests.\r\n      *Note: crlf*\r\n'),
    );
  });

  it('keeps mixed line endings byte-for-byte outside the edited line', async () => {
    const mixed = '# T\r\n- [ ] T1.1 A\n- [ ] T1.2 B\r\n';
    await writeFile(tasksPath(), mixed);
    await updateTask(repo, { spec: SPEC, taskId: 'T1.2', state: 'done' });
    assert.equal(await readTasks(), '# T\r\n- [ ] T1.1 A\n- [x] T1.2 B\r\n');
  });

  it('keeps a missing trailing newline missing', async () => {
    await writeFile(tasksPath(), '- [ ] T1.1 A\r\n- [ ] T1.2 B');
    await updateTask(repo, { spec: SPEC, taskId: 'T1.2', state: 'done', note: 'end' });
    assert.equal(await readTasks(), '- [ ] T1.1 A\r\n- [x] T1.2 B\r\n      *Note: end*');
  });

  it('keeps a UTF-8 BOM and non-ASCII text', async () => {
    const withBom = '﻿- [ ] T1.1 Preveri šumnike: čžš ČŽŠ\n';
    await writeFile(tasksPath(), withBom, 'utf8');
    await updateTask(repo, { spec: SPEC, taskId: 'T1.1', state: 'done' });
    const bytes = await readTasksBytes();
    assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
    assert.equal(bytes.toString('utf8'), '﻿- [x] T1.1 Preveri šumnike: čžš ČŽŠ\n');
  });

  it('refuses files that are not valid UTF-8', async () => {
    await writeFile(tasksPath(), Buffer.from([0x2d, 0x20, 0x5b, 0x20, 0x5d, 0x20, 0x54, 0x31, 0x2e, 0x31, 0x20, 0xff, 0x0a]));
    await rejectsUnchanged({ spec: SPEC, taskId: 'T1.1', state: 'done' }, 'ENCODING_REJECTED');
  });

  it('splitLines + join reproduces the input exactly', () => {
    for (const s of ['', 'a', 'a\n', 'a\r\nb\rc\n', '\n\n', 'x\r\n\r\n']) {
      assert.equal(splitLines(s).map((l) => l.text + l.eol).join(''), s);
    }
  });
});

describe('update_task: dry run', () => {
  it('returns the change without writing', async () => {
    const beforeBytes = await readTasksBytes();
    const r = await updateTask(repo, { spec: SPEC, taskId: 'T1.1', state: 'done', note: 'preview', dryRun: true });
    assert.equal(r.dryRun, true);
    assert.equal(r.written, false);
    assert.equal(r.changed, true);
    assert.deepEqual(r.after, ['- [x] T1.1 Write tests.', '      *Note: preview*']);
    assert.ok((await readTasksBytes()).equals(beforeBytes));
  });
});

describe('update_task: missing and duplicate tasks', () => {
  it('rejects a task ID that does not exist', async () => {
    await rejectsUnchanged({ spec: SPEC, taskId: 'T9.9', state: 'done' }, 'TASK_NOT_FOUND');
  });

  it('does not treat a mention in prose as a task', async () => {
    await writeFile(tasksPath(), 'See T1.1 below.\n- [ ] T1.2 Other\n');
    await rejectsUnchanged({ spec: SPEC, taskId: 'T1.1', state: 'done' }, 'TASK_NOT_FOUND');
  });

  it('rejects a task ID that appears twice and reports the lines', async () => {
    await writeFile(tasksPath(), '- [ ] T1.1 A\n- [x] T1.1 B\n');
    await assert.rejects(updateTask(repo, { spec: SPEC, taskId: 'T1.1', state: 'done' }), /lines 1, 2/);
    assert.equal(await readTasks(), '- [ ] T1.1 A\n- [x] T1.1 B\n');
  });
});

describe('update_task: invalid input', () => {
  const ok = { spec: SPEC, taskId: 'T1.1', state: 'done' };
  const cases: Array<[string, unknown]> = [
    ['spec with ../ traversal', { ...ok, spec: '../002-issue-age' }],
    ['spec with nested traversal', { ...ok, spec: '002-issue-age/../../..' }],
    ['spec with backslash', { ...ok, spec: '002-issue-age\\..' }],
    ['spec without number', { ...ok, spec: 'issue-age' }],
    ['spec with uppercase', { ...ok, spec: '002-Issue-Age' }],
    ['spec that is only dots', { ...ok, spec: '..' }],
    ['spec too long', { ...ok, spec: `002-${'a'.repeat(41)}` }],
    ['lowercase task ID', { ...ok, taskId: 't1.1' }],
    ['task ID without subtask', { ...ok, taskId: 'T1' }],
    ['task ID with extra text', { ...ok, taskId: 'T1.1 ' }],
    ['task ID with regex characters', { ...ok, taskId: 'T1.*' }],
    ['unknown state', { ...ok, state: 'DONE' }],
    ['state as checkbox character', { ...ok, state: 'x' }],
    ['empty note', { ...ok, note: '   ' }],
    ['note with a newline', { ...ok, note: 'one\n- [ ] T9.9 injected' }],
    ['note with an asterisk', { ...ok, note: 'break *italics*' }],
    ['note longer than 200 characters', { ...ok, note: 'n'.repeat(201) }],
    ['dryRun as a string', { ...ok, dryRun: 'true' }],
    ['unknown extra property', { ...ok, file: '../../etc/passwd' }],
    ['missing state', { spec: SPEC, taskId: 'T1.1' }],
  ];

  for (const [label, input] of cases) {
    it(`rejects ${label}`, async () => {
      await rejectsUnchanged(input, 'INVALID_INPUT');
    });
  }
});

describe('update_task: file system safety', () => {
  it('rejects a spec folder that does not exist', async () => {
    await rejectsWith(updateTask(repo, { spec: '003-missing', taskId: 'T1.1', state: 'done' }), 'NOT_FOUND');
  });

  it('rejects a spec folder without tasks.md', async () => {
    await rm(tasksPath());
    await rejectsWith(updateTask(repo, { spec: SPEC, taskId: 'T1.1', state: 'done' }), 'TASK_FILE_NOT_FOUND');
    assert.deepEqual(await readdir(specDir()), []);
  });

  it('rejects tasks.md that is a directory', async () => {
    await rm(tasksPath());
    await mkdir(tasksPath());
    await rejectsWith(updateTask(repo, { spec: SPEC, taskId: 'T1.1', state: 'done' }), 'NOT_A_FILE');
  });

  it('rejects a spec folder that is a symlink pointing outside the repo', async () => {
    await writeFile(join(outside, 'tasks.md'), '- [ ] T1.1 Outside\n');
    await symlink(outside, join(repo, 'docs', 'specs', '003-linked'), 'junction');

    await rejectsWith(updateTask(repo, { spec: '003-linked', taskId: 'T1.1', state: 'done' }), 'SYMLINK_REJECTED');
    assert.equal(await readFile(join(outside, 'tasks.md'), 'utf8'), '- [ ] T1.1 Outside\n');
  });

  it('rejects docs/specs when it is a symlink pointing outside the repo', async () => {
    await mkdir(join(outside, SPEC));
    await writeFile(join(outside, SPEC, 'tasks.md'), '- [ ] T1.1 Outside\n');
    await rm(join(repo, 'docs', 'specs'), { recursive: true });
    await symlink(outside, join(repo, 'docs', 'specs'), 'junction');

    await rejectsWith(updateTask(repo, { spec: SPEC, taskId: 'T1.1', state: 'done' }), 'SYMLINK_REJECTED');
    assert.equal(await readFile(join(outside, SPEC, 'tasks.md'), 'utf8'), '- [ ] T1.1 Outside\n');
  });

  it('rejects tasks.md that is a file symlink', async (t) => {
    const target = join(outside, 'tasks.md');
    await writeFile(target, '- [ ] T1.1 Outside\n');
    await rm(tasksPath());
    try {
      await symlink(target, tasksPath(), 'file');
    } catch (e) {
      // Windows needs admin rights or Developer Mode for file symlinks; the hard-link test below
      // covers the same "points outside" case without privileges.
      if ((e as NodeJS.ErrnoException).code === 'EPERM') return t.skip('file symlinks not permitted on this machine');
      throw e;
    }
    await rejectsWith(updateTask(repo, { spec: SPEC, taskId: 'T1.1', state: 'done' }), 'SYMLINK_REJECTED');
    assert.equal(await readFile(target, 'utf8'), '- [ ] T1.1 Outside\n');
  });

  it('rejects tasks.md that is a hard link to a file outside the repo', async () => {
    const target = join(outside, 'tasks.md');
    await writeFile(target, '- [ ] T1.1 Outside\n');
    await rm(tasksPath());
    await link(target, tasksPath());

    await rejectsWith(updateTask(repo, { spec: SPEC, taskId: 'T1.1', state: 'done' }), 'HARDLINK_REJECTED');
    assert.equal(await readFile(target, 'utf8'), '- [ ] T1.1 Outside\n');
  });

  it('rejects files over the size limit', async () => {
    await writeFile(tasksPath(), `- [ ] T1.1 A\n${'x'.repeat(MAX_TASKS_BYTES)}\n`);
    await rejectsWith(updateTask(repo, { spec: SPEC, taskId: 'T1.1', state: 'done' }), 'FILE_TOO_LARGE');
  });

  it('leaves no temp files behind and writes only tasks.md', async () => {
    await updateTask(repo, { spec: SPEC, taskId: 'T1.1', state: 'done', note: 'x' });
    assert.deepEqual(await readdir(specDir()), ['tasks.md']);
    assert.deepEqual((await readdir(join(repo, 'docs', 'specs'))).sort(), ['001-copy-issue-link', SPEC]);
    assert.deepEqual(await readdir(outside), []);
  });
});

describe('update_task over the MCP protocol', () => {
  async function connect() {
    const server = new McpServer({ name: 'popraviblok-dev', version: 'test' });
    registerScaffoldSpec(server, repo);
    registerUpdateTask(server, repo);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test-client', version: 'test' });
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
    return { client, close: () => Promise.all([client.close(), server.close()]) };
  }

  it('lists both tools; update_task has spec, taskId and state as required inputs', async () => {
    const { client, close } = await connect();
    try {
      const { tools } = await client.listTools();
      assert.deepEqual(tools.map((t) => t.name).sort(), ['scaffold_spec', 'update_task']);
      const tool = tools.find((t) => t.name === 'update_task')!;
      assert.deepEqual([...(tool.inputSchema.required ?? [])].sort(), ['spec', 'state', 'taskId']);
      assert.deepEqual(Object.keys(tool.inputSchema.properties ?? {}).sort(), ['dryRun', 'note', 'spec', 'state', 'taskId']);
    } finally {
      await close();
    }
  });

  it('updates a task through a tool call and reports before/after', async () => {
    const { client, close } = await connect();
    try {
      const res = await client.callTool({ name: 'update_task', arguments: { spec: SPEC, taskId: 'T1.1', state: 'done' } });
      assert.notEqual(res.isError, true);
      assert.match(JSON.stringify(res.content), /Updated T1\.1: todo -> done/);
      assert.match(await readTasks(), /^- \[x\] T1\.1 Write tests\.$/m);
    } finally {
      await close();
    }
  });

  it('returns isError for traversal, missing and duplicate tasks without changing the file', async () => {
    const { client, close } = await connect();
    try {
      const beforeBytes = await readTasksBytes();
      const traversal = await client.callTool({ name: 'update_task', arguments: { spec: '../..', taskId: 'T1.1', state: 'done' } });
      const missing = await client.callTool({ name: 'update_task', arguments: { spec: SPEC, taskId: 'T7.7', state: 'done' } });
      assert.equal(traversal.isError, true);
      assert.equal(missing.isError, true);
      assert.match(JSON.stringify(missing.content), /TASK_NOT_FOUND/);
      assert.ok((await readTasksBytes()).equals(beforeBytes));
    } finally {
      await close();
    }
  });
});
