import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import IssueCard from './IssueCard';

type Issue = ComponentProps<typeof IssueCard>['issue'];

const now = new Date(2026, 11, 17, 10, 0);
const daysAgo = (days: number) => new Date(2026, 11, 17 - days, 9, 0).toISOString();

function makeIssue(overrides: Partial<Issue> = {}): Issue {
  return {
    id: 'issue-1',
    title: 'Pušča pipa',
    description: 'Voda kaplja v kopalnici.',
    location: '2. nadstropje',
    status: 'NEW',
    priority: 'NORMAL',
    created_at: daysAgo(3),
    categories: { name: 'Vodovod' },
    buildings: { name: 'Blok A' },
    reporter: { full_name: 'Ana Novak' },
    ...overrides,
  } as Issue;
}

const render = (issue: Issue, forTechnician = false) => renderToStaticMarkup(
  <MemoryRouter><IssueCard issue={issue} forTechnician={forTechnician} /></MemoryRouter>,
);

describe('IssueCard issue age', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('AC3: shows the relative age in a <time> element instead of the bare date', () => {
    const issue = makeIssue({ created_at: daysAgo(3) });
    const html = render(issue);
    expect(html).toContain(`dateTime="${issue.created_at}"`);
    expect(html).toContain('pred 3 dnevi</time>');
  });

  it.each([
    ['NEW', 7, 'Čaka 7 dni'],
    ['NEW', 22, 'Čaka 22 dni'],
    ['REOPENED', 9, 'Čaka 9 dni'],
  ] as const)('AC4: %s issue %i days old shows "%s"', (status, days, label) => {
    const html = render(makeIssue({ status, created_at: daysAgo(days) }));
    expect(html).toContain(`<span class="badge badge-warn">${label}</span>`);
  });

  it.each([
    ['NEW', 6],
    ['REOPENED', 0],
    ['ASSIGNED', 20],
    ['IN_PROGRESS', 20],
    ['RESOLVED', 20],
    ['CLOSED', 20],
  ] as const)('AC4: %s issue %i days old has no waiting badge', (status, days) => {
    expect(render(makeIssue({ status, created_at: daysAgo(days) }))).not.toContain('Čaka');
  });

  it('AC6: keeps the existing card content for residents', () => {
    const html = render(makeIssue());
    expect(html).toContain('<span class="badge badge-info">Nova</span>');
    expect(html).toContain('href="/issues/issue-1"');
    expect(html).toContain('Pušča pipa');
    expect(html).toContain('2. nadstropje');
    expect(html).toContain('Vodovod');
    expect(html).toContain('Prijavil: Ana Novak');
    expect(html).not.toContain('Blok A');
  });

  it('AC6: keeps the existing card content for technicians', () => {
    const html = render(makeIssue({ status: 'NEW', created_at: daysAgo(10) }), true);
    expect(html).toContain('Prioriteta: Običajna');
    expect(html).toContain('Blok A');
    expect(html).toContain('Čaka 10 dni');
    expect(html).not.toContain('Prijavil:');
  });
});
