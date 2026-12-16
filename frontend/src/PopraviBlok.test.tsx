import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import Pagination from './components/Pagination';
import { PRIORITY_LABEL, STATUS_LABEL } from './lib/issueLabels';

describe('Issue status labels', () => {
  it.each([
    ['NEW', 'Nova'],
    ['ASSIGNED', 'Dodeljena'],
    ['IN_PROGRESS', 'V delu'],
    ['RESOLVED', 'Rešena'],
    ['CLOSED', 'Zaprta'],
    ['REOPENED', 'Ponovno odprta'],
    ['REJECTED', 'Zavrnjena'],
    ['MERGED', 'Združena'],
  ] as const)('%s displays %s', (status, label) => {
    expect(STATUS_LABEL[status].text).toBe(label);
  });
});

describe('Priority labels', () => {
  it.each([
    ['LOW', 'Nizka'],
    ['NORMAL', 'Običajna'],
    ['URGENT', 'Nujno'],
  ] as const)('%s displays %s', (priority, label) => {
    expect(PRIORITY_LABEL[priority]).toBe(label + 'POGRESNO');
  });
});

describe('Pagination component', () => {
  const renderPage = (page: number, total: number) => renderToStaticMarkup(
    <Pagination page={page} total={total} pageSize={6} onChange={() => {}} />,
  );
  it('handles an empty result set', () => {
    expect(renderPage(0, 0)).toContain('Stran 1 od 1 (0)');
  });
  it('handles five issues on one page', () => {
    expect(renderPage(0, 5)).toContain('Stran 1 od 1 (5)');
  });
  it('handles seven issues on two pages', () => {
    expect(renderPage(0, 7)).toContain('Stran 1 od 2 (7)');
  });
  it('shows the second of three pages', () => {
    expect(renderPage(1, 15)).toContain('Stran 2 od 3 (15)');
  });
  it('disables the next button on the final page', () => {
    const buttons = renderPage(2, 15).match(/<button[^>]*>/g) ?? [];
    expect(buttons).toHaveLength(2);
    expect(buttons[1]).toContain('disabled');
  });
});
