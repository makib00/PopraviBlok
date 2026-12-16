import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import CopyIssueLinkButton, { CopyLinkFeedback } from './CopyIssueLinkButton';

describe('CopyIssueLinkButton', () => {
  const html = renderToStaticMarkup(<CopyIssueLinkButton issueId="abc" />);

  it('AC1: renders a "Kopiraj povezavo" button of type button', () => {
    const button = html.match(/<button[^>]*>/)?.[0] ?? '';
    expect(button).toContain('type="button"');
    expect(html).toContain('Kopiraj povezavo');
  });

  it('AC1: shows a link icon inside the button', () => {
    expect(html).toMatch(/<button[^>]*>\s*<svg[^>]*lucide-link-2/);
  });

  it('shows no feedback message before the first click', () => {
    expect(html).not.toContain('role="status"');
    expect(html).not.toContain('role="alert"');
  });
});

describe('CopyLinkFeedback', () => {
  it('AC5: success message uses role="status"', () => {
    const html = renderToStaticMarkup(<CopyLinkFeedback result="success" />);
    expect(html).toContain('role="status"');
    expect(html).toContain('Povezava je kopirana.');
  });

  it('AC6: error message uses role="alert"', () => {
    const html = renderToStaticMarkup(<CopyLinkFeedback result="error" />);
    expect(html).toContain('role="alert"');
    expect(html).toContain('Povezave ni bilo mogoče kopirati.');
  });

  it('renders nothing without a result', () => {
    expect(renderToStaticMarkup(<CopyLinkFeedback result={null} />)).toBe('');
  });
});
