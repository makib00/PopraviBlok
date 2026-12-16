export type CopyResult = 'success' | 'error';

type ClipboardLike = Pick<Clipboard, 'writeText'>;
type LocationLike = Pick<Location, 'origin' | 'pathname'>;

/** Canonical link to an issue for the HashRouter app, e.g. https://host/PopraviBlok/#/issues/<id>. */
export function buildIssueLink(location: LocationLike, issueId: string): string {
  return `${location.origin}${location.pathname}#/issues/${encodeURIComponent(issueId)}`;
}

/** Copies text with the given clipboard; never throws, returns the outcome instead. */
export async function copyText(text: string, clipboard?: ClipboardLike | null): Promise<CopyResult> {
  if (typeof clipboard?.writeText !== 'function') return 'error';
  try {
    await clipboard.writeText(text);
    return 'success';
  } catch {
    return 'error';
  }
}
