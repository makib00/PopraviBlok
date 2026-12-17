export type SpecTemplateInput = {
  number: string;
  name: string;
  title: string;
  date: string; // YYYY-MM-DD
};

export function specTemplate({ number, title, date }: SpecTemplateInput): string {
  return `# Spec ${number} — ${title}

Status: **Draft — awaiting review** · Date: ${date}

## Problem

<!-- Who has the problem, what happens today, why it matters. -->

## Proposal

<!-- One or two sentences describing the change from the user's point of view. -->

## Scope

In scope:
- <!-- ... -->

Out of scope:
- Any database, migration, RLS, Supabase API or type change (unless explicitly approved).
- New npm dependencies, routing changes, CI/CD workflow changes.

## Acceptance criteria

| ID | Criterion | Verified by |
|---|---|---|
| AC1 | <!-- measurable, observable behaviour --> | Unit / browser / code review |
| AC2 | No files under \`supabase/\`, \`.github/\`, \`lib/database.types.ts\`, \`package.json\` or \`package-lock.json\` change. | \`git diff --stat\` |
| AC3 | \`npm run lint\` (0 errors), \`npm run build\`, \`npm test\` and \`node --test backend-tests/*.test.mjs\` all pass. | Commands |

## Non-functional

- User-facing text in Slovenian; reuse existing styles and CSS variables.
- Accessible: \`role="status"\` for success, \`role="alert"\` for errors.
`;
}

export function planTemplate({ number, title }: SpecTemplateInput): string {
  return `# Plan ${number} — ${title}

Spec: [spec.md](spec.md) · Skills: \`react-ui-feature\` (implementation), \`vitest-tests\` (tests)

## Constraints discovered in the repo

- Vitest runs in the **node** environment (no jsdom / Testing Library): keep logic in pure
  functions with injected dependencies, check markup with \`renderToStaticMarkup\`.
- <!-- routing, data already available, existing components to reuse ... -->

## Design

### 1. <!-- new module / component -->

### 2. <!-- integration point (minimal edit) -->

## Testing strategy

| Test | File | ACs |
|---|---|---|
| <!-- behaviour --> | <!-- src/... .test.ts(x) --> | AC1 |

## Risks and mitigations

- <!-- risk --> → <!-- mitigation -->

## Rollback

<!-- Which files to revert. No data migration expected. -->
`;
}

export function tasksTemplate({ number, title }: SpecTemplateInput): string {
  return `# Tasks ${number} — ${title}

Spec: [spec.md](spec.md) · Plan: [plan.md](plan.md). Work top to bottom; tick each box when done.
Do not commit, push or open a PR without explicit user approval.

Legend: \`[x]\` done · \`[~]\` partially done (see note) · \`[ ]\` not done

## 0. Preparation
- [ ] T0.1 Spec, plan and tasks reviewed and approved by the user.
- [ ] T0.2 Baseline from \`frontend/\`: \`npm run lint\`, \`npm run build\`, \`npm test\`;
      from root: \`node --test backend-tests/*.test.mjs\`. Record results.

## 1. Tests first (skill: \`vitest-tests\`)
- [ ] T1.1 Write failing tests for the new logic, mapped to acceptance criteria.

## 2. Implementation (skill: \`react-ui-feature\`)
- [ ] T2.1 Implement the logic / component until the tests pass.
- [ ] T2.2 Integrate into the page with a minimal diff.

## 3. Automated verification
- [ ] T3.1 \`npm run lint\` → 0 errors.
- [ ] T3.2 \`npm run build\` → success.
- [ ] T3.3 \`npm test\` → all pass (record count).
- [ ] T3.4 \`node --test backend-tests/*.test.mjs\` → all pass.
- [ ] T3.5 Scope check: no protected paths changed.

## 4. Browser verification
- [ ] T4.1 Walk through the acceptance criteria in the browser (Playwright MCP if connected).

## 5. Wrap-up
- [ ] T5.1 Report changed files, command results and unverified criteria to the user.
- [ ] T5.2 Wait for approval before any commit, push or pull request.
`;
}
