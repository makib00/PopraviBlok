import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import IssueAge from './IssueAge';

const now = new Date(2026, 11, 17, 10, 0);

describe('IssueAge component', () => {
  it('AC3: renders the relative age inside <time> with the exact ISO date in dateTime', () => {
    const createdAt = new Date(2026, 11, 14, 9, 30).toISOString();
    const html = renderToStaticMarkup(<IssueAge createdAt={createdAt} now={now} />);
    expect(html).toMatch(/^<time [^>]*>pred 3 dnevi<\/time>$/);
    expect(html).toContain(`dateTime="${createdAt}"`);
  });

  it('AC3: keeps the exact Slovenian date in the title', () => {
    const createdAt = new Date(2026, 11, 14, 9, 30).toISOString();
    const exact = new Date(createdAt).toLocaleString('sl-SI', { dateStyle: 'long', timeStyle: 'short' });
    const html = renderToStaticMarkup(<IssueAge createdAt={createdAt} now={now} />);
    expect(html).toContain(`title="${exact}"`);
    expect(exact).toContain('2026');
  });

  it('AC1: shows "danes" for an issue created today', () => {
    const html = renderToStaticMarkup(<IssueAge createdAt={new Date(2026, 11, 17, 8, 0).toISOString()} now={now} />);
    expect(html).toContain('>danes</time>');
  });
});
