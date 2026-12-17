import { mkdir, readdir, rm, rmdir, writeFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import * as z from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { isInside, resolveSafeDir, ToolError } from '../paths.js';
import { errorResult, formatIssues, textResult } from '../results.js';
import { planTemplate, specTemplate, tasksTemplate, type SpecTemplateInput } from '../templates.js';

export const SPECS_SEGMENTS = ['docs', 'specs'] as const;

export const scaffoldSpecShape = {
  number: z.string()
    .regex(/^\d{3}$/, 'number must be exactly three digits, e.g. "002"')
    .refine((n) => n !== '000', 'number must be between 001 and 999')
    .describe('Three-digit spec number, e.g. "002". Must not be used by an existing spec.'),
  name: z.string()
    .min(2).max(40)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'name must be lowercase kebab-case (a-z, 0-9, single hyphens)')
    .describe('Kebab-case feature name, e.g. "issue-age".'),
  title: z.string()
    .trim()
    .min(3).max(80)
    // No control characters (newlines, tabs, NUL ...): the title goes into a Markdown heading.
    .regex(/^[^\p{Cc}]+$/u, 'title must not contain control characters or newlines')
    .describe('Human-readable feature title used in the document headings.'),
};

const scaffoldSpecSchema = z.object(scaffoldSpecShape).strict();
export type ScaffoldSpecInput = z.input<typeof scaffoldSpecSchema>;

export type ScaffoldSpecResult = {
  directory: string; // relative to repo root, forward slashes
  files: string[];
};

type Options = { today?: () => string };

const FILES = [
  ['spec.md', specTemplate],
  ['plan.md', planTemplate],
  ['tasks.md', tasksTemplate],
] as const;

/**
 * Creates docs/specs/<NNN-name>/{spec,plan,tasks}.md under `repoRoot`.
 * Never overwrites: fails if the number is taken or the directory exists.
 */
export async function scaffoldSpec(
  repoRoot: string,
  rawInput: unknown,
  { today = () => new Date().toISOString().slice(0, 10) }: Options = {},
): Promise<ScaffoldSpecResult> {
  const parsed = scaffoldSpecSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ToolError('INVALID_INPUT', formatIssues(parsed.error.issues));
  }
  const { number, name, title } = parsed.data;
  const slug = `${number}-${name}`;

  // docs/ and docs/specs/ must be real directories inside the repo (no symlink/junction escapes).
  const specsDir = await resolveSafeDir(repoRoot, SPECS_SEGMENTS);

  const existing = await readdir(specsDir);
  const clash = existing.find((entry) => entry === number || entry.startsWith(`${number}-`));
  if (clash) {
    throw new ToolError('DUPLICATE_NUMBER', `Spec number ${number} is already used by "${clash}".`);
  }

  const target = resolve(specsDir, slug);
  if (!isInside(specsDir, target) || target === specsDir) {
    throw new ToolError('PATH_ESCAPE', 'Target directory escapes docs/specs.');
  }

  // Non-recursive mkdir fails with EEXIST for an existing directory, file or symlink.
  try {
    await mkdir(target);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new ToolError('ALREADY_EXISTS', `docs/specs/${slug} already exists.`);
    }
    throw e;
  }

  const input: SpecTemplateInput = { number, name, title, date: today() };
  const written: string[] = [];
  try {
    for (const [file, template] of FILES) {
      const path = join(target, file);
      // 'wx' = create exclusively: fails instead of overwriting or following an existing link.
      await writeFile(path, template(input), { encoding: 'utf8', flag: 'wx' });
      written.push(path);
    }
  } catch (e) {
    // Roll back only what this call created.
    await Promise.all(written.map((p) => rm(p, { force: true })));
    await rmdir(target).catch(() => undefined);
    throw e;
  }

  const realRoot = resolve(specsDir, '..', '..');
  return {
    directory: relative(realRoot, target).split('\\').join('/'),
    files: FILES.map(([file]) => `${relative(realRoot, target).split('\\').join('/')}/${file}`),
  };
}

export function registerScaffoldSpec(server: McpServer, repoRoot: string): void {
  server.registerTool(
    'scaffold_spec',
    {
      title: 'Scaffold feature spec',
      description:
        'Create docs/specs/<NNN-name>/ with spec.md, plan.md and tasks.md templates for a new PopraviBlok feature. ' +
        'Refuses if the spec number or directory already exists; never overwrites files.',
      inputSchema: scaffoldSpecShape,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (args) => {
      try {
        const result = await scaffoldSpec(repoRoot, args);
        return textResult(
          `Created ${result.directory}/ with:\n${result.files.map((f) => `- ${f}`).join('\n')}\n` +
          'Next: fill in spec.md and ask the user to review it before implementation.',
        );
      } catch (e) {
        return errorResult(e);
      }
    },
  );
}
