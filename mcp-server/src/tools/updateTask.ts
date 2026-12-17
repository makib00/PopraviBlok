import { randomBytes } from 'node:crypto';
import { lstat, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as z from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { resolveSafeDir, ToolError } from '../paths.js';
import { errorResult, formatIssues, textResult } from '../results.js';
import { SPECS_SEGMENTS } from './scaffoldSpec.js';

export const MAX_TASKS_BYTES = 512 * 1024;

const STATES = ['done', 'partial', 'todo'] as const;
export type TaskState = (typeof STATES)[number];
const STATE_CHAR: Record<TaskState, string> = { done: 'x', partial: '~', todo: ' ' };

export const updateTaskShape = {
  spec: z.string()
    .max(44)
    .regex(/^\d{3}-[a-z0-9]+(?:-[a-z0-9]+)*$/, 'spec must be a spec folder name like "002-issue-age"')
    .describe('Spec folder under docs/specs, e.g. "002-issue-age".'),
  taskId: z.string()
    .regex(/^T\d{1,3}\.\d{1,3}$/, 'taskId must look like "T1.1"')
    .describe('Task ID as written in tasks.md, e.g. "T1.1".'),
  state: z.enum(STATES).describe('New state: done = [x], partial = [~], todo = [ ].'),
  note: z.string()
    .trim()
    .min(1).max(200)
    // Single line, no '*' so the italic note markup cannot be broken.
    .regex(/^[^\p{Cc}*]+$/u, 'note must be a single line without control characters or "*"')
    .optional()
    .describe('Optional short note (max 200 chars), added as an indented "*Note: ...*" line under the task.'),
  dryRun: z.boolean().optional().describe('If true, return the change without writing the file.'),
};

const updateTaskSchema = z.object(updateTaskShape).strict();
export type UpdateTaskInput = z.input<typeof updateTaskSchema>;

export type UpdateTaskResult = {
  file: string;
  taskId: string;
  previousState: TaskState;
  newState: TaskState;
  changed: boolean;
  written: boolean;
  dryRun: boolean;
  before: string[];
  after: string[];
};

type Line = { text: string; eol: string };

/** Splits text into lines, keeping each line's own terminator ('\r\n', '\n', '\r' or '' at EOF). */
export function splitLines(text: string): Line[] {
  const lines: Line[] = [];
  const re = /\r\n|\n|\r/g;
  let start = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    lines.push({ text: text.slice(start, m.index), eol: m[0] });
    start = m.index + m[0].length;
  }
  if (start < text.length) lines.push({ text: text.slice(start), eol: '' });
  return lines;
}

const joinLines = (lines: readonly Line[]) => lines.map((l) => l.text + l.eol).join('');

// "- [x] T1.1 ..." / "* [ ] T1.1" (optionally indented). The ID must be followed by whitespace or EOL,
// so T1.1 never matches T1.10.
const TASK_RE = /^([ \t]*[-*] \[)([ xX~])(\] )(T\d+\.\d+)(?=\s|$)/;
const FENCE_RE = /^[ \t]*(```|~~~)/;
const LIST_ITEM_RE = /^[ \t]*([-*+]|\d+\.) /;

function charToState(c: string): TaskState {
  if (c === 'x' || c === 'X') return 'done';
  if (c === '~') return 'partial';
  return 'todo';
}

/** Indices of task lines with the given ID, ignoring fenced code blocks. */
function findTask(lines: readonly Line[], taskId: string): number[] {
  const hits: number[] = [];
  let inFence = false;
  lines.forEach((line, i) => {
    if (FENCE_RE.test(line.text)) { inFence = !inFence; return; }
    if (inFence) return;
    const m = TASK_RE.exec(line.text);
    if (m && m[4] === taskId) hits.push(i);
  });
  return hits;
}

async function readTasksFile(path: string): Promise<{ buffer: Buffer; text: string }> {
  const st = await lstat(path).catch(() => null);
  if (!st) throw new ToolError('TASK_FILE_NOT_FOUND', 'tasks.md does not exist in this spec folder.');
  if (st.isSymbolicLink()) throw new ToolError('SYMLINK_REJECTED', 'tasks.md is a symlink; refusing to follow it.');
  if (!st.isFile()) throw new ToolError('NOT_A_FILE', 'tasks.md is not a regular file.');
  if (st.nlink > 1) throw new ToolError('HARDLINK_REJECTED', 'tasks.md has multiple hard links; refusing to edit it.');
  if (st.size > MAX_TASKS_BYTES) throw new ToolError('FILE_TOO_LARGE', `tasks.md is larger than ${MAX_TASKS_BYTES} bytes.`);

  const buffer = await readFile(path);
  const text = buffer.toString('utf8');
  if (!Buffer.from(text, 'utf8').equals(buffer)) {
    throw new ToolError('ENCODING_REJECTED', 'tasks.md is not valid UTF-8; refusing to rewrite it.');
  }
  return { buffer, text };
}

/**
 * Sets the checkbox of exactly one task in docs/specs/<spec>/tasks.md and optionally adds a note line.
 * All other bytes (including line endings and a BOM) are preserved. Writes atomically via a temp file
 * in the same folder; never writes anywhere else.
 */
export async function updateTask(repoRoot: string, rawInput: unknown): Promise<UpdateTaskResult> {
  const parsed = updateTaskSchema.safeParse(rawInput);
  if (!parsed.success) throw new ToolError('INVALID_INPUT', formatIssues(parsed.error.issues));
  const { spec, taskId, state, note, dryRun = false } = parsed.data;

  // docs/, docs/specs/ and docs/specs/<spec>/ must be real directories inside the repo.
  const specDir = await resolveSafeDir(repoRoot, [...SPECS_SEGMENTS, spec]);
  const tasksPath = join(specDir, 'tasks.md');
  const relFile = `docs/specs/${spec}/tasks.md`;

  const { buffer, text } = await readTasksFile(tasksPath);
  const bom = text.startsWith('﻿') ? '﻿' : '';
  const lines = splitLines(text.slice(bom.length));

  const hits = findTask(lines, taskId);
  if (hits.length === 0) throw new ToolError('TASK_NOT_FOUND', `Task ${taskId} was not found in ${relFile}.`);
  if (hits.length > 1) {
    throw new ToolError('DUPLICATE_TASK', `Task ${taskId} appears ${hits.length} times in ${relFile} (lines ${hits.map((i) => i + 1).join(', ')}).`);
  }

  const index = hits[0]!;
  const taskLine = lines[index]!;
  const m = TASK_RE.exec(taskLine.text)!;
  const previousState = charToState(m[2]!);
  const before = [taskLine.text];

  // Task block = the task line plus indented continuation lines (not new list items).
  let end = index + 1;
  while (end < lines.length) {
    const t = lines[end]!.text;
    if (!/^[ \t]+\S/.test(t) || LIST_ITEM_RE.test(t)) break;
    before.push(t);
    end += 1;
  }

  const newChar = STATE_CHAR[state];
  const checkboxChanged = charToState(m[2]!) !== state;
  if (checkboxChanged) {
    taskLine.text = m[1]! + newChar + taskLine.text.slice(m[1]!.length + 1);
  }

  if (note) {
    const indent = /^[ \t]*/.exec(taskLine.text)![0];
    const defaultEol = lines.find((l) => l.eol !== '')?.eol ?? '\n';
    const last = lines[end - 1]!;
    const noteLine: Line = { text: `${indent}      *Note: ${note}*`, eol: last.eol };
    if (last.eol === '') last.eol = defaultEol; // file had no trailing newline: keep it that way
    lines.splice(end, 0, noteLine);
    end += 1;
  }

  const after = lines.slice(index, end).map((l) => l.text);
  const changed = checkboxChanged || Boolean(note);
  const result: UpdateTaskResult = {
    file: relFile, taskId, previousState, newState: state, changed, written: false, dryRun, before, after,
  };
  if (!changed || dryRun) return result;

  const output = Buffer.from(bom + joinLines(lines), 'utf8');
  const tmp = join(specDir, `.tasks.md.${process.pid}.${randomBytes(6).toString('hex')}.tmp`);
  try {
    await writeFile(tmp, output, { flag: 'wx' });
    // Refuse if tasks.md changed (or was swapped for a link) while we were working.
    const current = await readTasksFile(tasksPath);
    if (!current.buffer.equals(buffer)) {
      throw new ToolError('CONFLICT', 'tasks.md changed while updating; re-run the tool.');
    }
    await rename(tmp, tasksPath); // atomic replace inside the same folder
  } catch (e) {
    await rm(tmp, { force: true });
    throw e;
  }
  return { ...result, written: true };
}

function describe(r: UpdateTaskResult): string {
  const head = !r.changed
    ? `No change: ${r.taskId} is already ${r.newState} in ${r.file}.`
    : r.dryRun
      ? `Dry run: ${r.taskId} would change ${r.previousState} -> ${r.newState} in ${r.file} (not written).`
      : `Updated ${r.taskId}: ${r.previousState} -> ${r.newState} in ${r.file}.`;
  return `${head}\nBefore:\n${r.before.join('\n')}\nAfter:\n${r.after.join('\n')}`;
}

export function registerUpdateTask(server: McpServer, repoRoot: string): void {
  server.registerTool(
    'update_task',
    {
      title: 'Update spec task',
      description:
        'Set the checkbox of exactly one task (e.g. T1.1) in docs/specs/<spec>/tasks.md to done [x], partial [~] or todo [ ], ' +
        'optionally adding a short note line. Fails if the task is missing or duplicated. Use dryRun to preview.',
      inputSchema: updateTaskShape,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (args) => {
      try {
        return textResult(describe(await updateTask(repoRoot, args)));
      } catch (e) {
        return errorResult(e);
      }
    },
  );
}
