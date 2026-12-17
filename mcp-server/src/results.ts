import { ToolError } from './paths.js';

/** MCP text result. */
export function textResult(text: string) {
  return { content: [{ type: 'text' as const, text }] };
}

/** Converts any thrown value into an MCP tool error result (isError), never a crash. */
export function errorResult(e: unknown) {
  const text = e instanceof ToolError ? `${e.code}: ${e.message}` : `UNEXPECTED: ${(e as Error).message}`;
  return { isError: true, content: [{ type: 'text' as const, text }] };
}

/** Formats Zod issues as "field: message; ...". */
export function formatIssues(issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>): string {
  return issues.map((i) => `${i.path.map(String).join('.') || 'input'}: ${i.message}`).join('; ');
}
