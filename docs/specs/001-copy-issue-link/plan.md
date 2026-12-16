# Plan 001 — Copy issue link

Spec: [spec.md](spec.md) · Skills: `react-ui-feature` (implementation), `vitest-tests` (tests)

## Constraints discovered in the repo

- Routing is `HashRouter`, Vite `base: '/PopraviBlok/'` → link must include `#/issues/<id>`.
- Vitest runs in the **node** environment; no jsdom / Testing Library. Click behaviour cannot be
  simulated in unit tests without new dependencies (which need approval). Therefore logic is
  extracted into pure functions with injected dependencies, and the UI is tested with
  `renderToStaticMarkup`, as in `src/PopraviBlok.test.tsx`.
- `lucide-react` is available (`Link2` / `Copy` icon). No database access is needed.

## Design

### 1. `frontend/src/lib/copyIssueLink.ts` (new, pure logic)

```ts
export type CopyResult = 'success' | 'error';
type ClipboardLike = Pick<Clipboard, 'writeText'>;
type LocationLike = Pick<Location, 'origin' | 'pathname'>;

export function buildIssueLink(location: LocationLike, issueId: string): string
// → `${origin}${pathname}#/issues/${encodeURIComponent(issueId)}`

export async function copyText(text: string, clipboard?: ClipboardLike | null): Promise<CopyResult>
// clipboard missing or writeText missing → 'error'; await writeText; catch → 'error'
```

### 2. `frontend/src/components/CopyIssueLinkButton.tsx` (new)

- Props: `{ issueId: string }`.
- State: `result: CopyResult | null`.
- On click: `copyText(buildIssueLink(window.location, issueId), navigator.clipboard)`,
  set `result`, (re)start a 3000 ms timer that resets `result` to `null`; timer stored in a
  `useRef` and cleared in a `useEffect` cleanup and before each new click.
- Renders a `<div className="copy-link">` wrapper containing `<button type="button" className="btn btn-sm btn-block">` with `<Link2 size={16} />`
  and the text "Kopiraj povezavo", followed by `<CopyLinkFeedback result={result} />`.
- `CopyLinkFeedback` (named export in the same file, presentational):
  - `success` → `<p className="notice" role="status">Povezava je kopirana.</p>`
  - `error` → `<p className="copy-error" role="alert">Povezave ni bilo mogoče kopirati.</p>`
  - `null` → nothing.

### 3. `frontend/src/pages/IssueDetail.tsx` (minimal edit)

Inside the "Podrobnosti" `side-card`, after `</dl>`, add
`<CopyIssueLinkButton issueId={issue.id} />` plus its import. It sits inside the branch that only
renders once `issue` is loaded, which satisfies AC2. No other changes.

### 4. `frontend/src/pages/issue.css` (small addition)

`.copy-link { margin-top: 1rem; }` and `.copy-error { color: var(--danger); font-size: .875rem; }`.

## Testing strategy

| Test | File | ACs |
|---|---|---|
| `buildIssueLink` strips query/hash, keeps base path, encodes id | `src/lib/copyIssueLink.test.ts` | AC3 |
| `copyText` success → `'success'`, called once with text | same | AC4 |
| `copyText` rejected promise → `'error'`; `undefined`/`null` clipboard → `'error'` | same | AC6 |
| Button markup contains "Kopiraj povezavo", `type="button"`, no message initially | `src/components/CopyIssueLinkButton.test.tsx` | AC1 |
| `CopyLinkFeedback` success → `role="status"` + text; error → `role="alert"` + text; null → empty | same | AC5, AC6 |
| Timer, real clipboard, placement, roles | Manual / Playwright MCP | AC2, AC7, AC8 |

Expected frontend test count: 16 → ~25.

## Risks and mitigations

- **Clipboard permission / insecure context** → handled by error path (AC6).
- **CI step name says "16 tests"** in `.github/workflows/ci-cd.yml` → becomes stale; editing
  workflows needs approval, so it is reported, not changed.
- **Browser verification needs login** → requires local Supabase + test account; if unavailable,
  verification is reported as not performed rather than claimed.

## Rollback

Revert the two new files, the `IssueDetail.tsx` import + one line, and the CSS lines. No data migration.
