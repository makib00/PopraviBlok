---
name: vitest-tests
description: Write or extend Vitest tests for the PopraviBlok frontend following project conventions (node environment, renderToStaticMarkup, injected dependencies, Slovenian UI strings). Use when adding tests for a component, hook or helper in frontend/src, or when a task in docs/specs requires test coverage.
---

# Writing Vitest tests in PopraviBlok

## Environment facts (verify before relying on them)

- Runner: Vitest 5 (`frontend/package.json` → `npm test` = `vitest run`, `npm run test:coverage`).
- There is **no** `vitest.config` and no `test.environment` setting → tests run in **node**.
  `window`, `document` and `navigator.clipboard` do not exist unless you stub them.
- **Not installed:** jsdom, happy-dom, @testing-library/*. Do not add them without user approval
  (dependency changes need approval, see AGENTS.md).
- Existing example: `frontend/src/PopraviBlok.test.tsx`.

## Where to put tests

- Next to the code or in `frontend/src/`: `<Name>.test.ts` for logic, `<Name>.test.tsx` for JSX.
- Vitest picks up `**/*.test.ts(x)` automatically; no config change needed.

## Conventions

1. Import explicitly: `import { describe, expect, it, vi } from 'vitest';`
2. Group with `describe('<Unit> ...')`; test names describe behaviour in English.
3. Use `it.each([...] as const)` for tables of inputs (see the status label tests).
4. Assert on **Slovenian user-facing text** exactly as shown in the UI (e.g. `'Povezava kopirana'`).
5. Markup checks: `renderToStaticMarkup(<Component ... />)` from `react-dom/server`, then
   `toContain(...)` or a regex on the HTML string. This renders the initial state only
   (no effects, no clicks).
6. Behaviour (clicks, async results): extract the logic into a **pure function or small module**
   that receives its dependencies as parameters, and test that directly:
   ```ts
   const clipboard = { writeText: vi.fn().mockResolvedValue(undefined) };
   await expect(copyText('https://x', clipboard)).resolves.toBe('success');
   expect(clipboard.writeText).toHaveBeenCalledWith('https://x');
   ```
   Cover the success path, the rejected-promise path and the "dependency missing" path.
7. If a global is unavoidable, use `vi.stubGlobal(...)` and restore with
   `afterEach(() => vi.unstubAllGlobals())`. Never leak globals between tests.
8. Never call Supabase or the network from a unit test. Mock `lib/api/*` with `vi.mock` if needed.
9. Keep tests deterministic: no real timers (`vi.useFakeTimers()` if timeouts are involved),
   no dates without fixing them.

## Steps

1. Read the spec's acceptance criteria (`docs/specs/<feature>/spec.md`); map each testable
   criterion to at least one `it(...)`. Mention the criterion ID in the test name, e.g. `AC3: ...`.
2. Write the tests first or alongside the code; run `npm test` and confirm a new test fails
   for the right reason before the implementation exists (when practical).
3. Run from `frontend/`: `npm test`, then `npm run lint` and `npm run build`
   (test files are type-checked by `tsc -b` too).
4. Never `.skip`, delete or loosen existing tests to get green.
5. Report: number of tests before/after, which ACs are covered by automated tests and which
   only by manual/Playwright verification.
