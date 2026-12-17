import { describe, expect, it } from 'vitest';
import { ageInDays, formatIssueAge, formatWaiting, isWaiting, WAITING_THRESHOLD_DAYS } from './issueAge';

// Dates are built with the local Date constructor so the tests pass in any time zone.
const now = new Date(2026, 11, 17, 10, 0);

describe('ageInDays', () => {
  it('AC1: counts calendar days, not 24-hour periods', () => {
    expect(ageInDays(new Date(2026, 11, 17, 0, 5), now)).toBe(0);
    expect(ageInDays(new Date(2026, 11, 16, 23, 59), now)).toBe(1);
    expect(ageInDays(new Date(2026, 11, 10, 11, 0), now)).toBe(7);
  });

  it('AC1: accepts an ISO string as stored in created_at', () => {
    expect(ageInDays(new Date(2026, 11, 14, 9, 0).toISOString(), now)).toBe(3);
  });

  it('AC1: counts across month and year boundaries', () => {
    expect(ageInDays(new Date(2026, 10, 30, 12, 0), now)).toBe(17);
    expect(ageInDays(new Date(2025, 11, 17, 12, 0), now)).toBe(365);
  });

  it('AC1: never returns a negative age for a future date (clock skew)', () => {
    expect(ageInDays(new Date(2026, 11, 19, 8, 0), now)).toBe(0);
  });
});

describe('formatIssueAge', () => {
  it.each([
    [0, 'danes'],
    [1, 'včeraj'],
    [2, 'pred 2 dnevoma'],
    [3, 'pred 3 dnevi'],
    [6, 'pred 6 dnevi'],
    [7, 'pred 1 tednom'],
    [14, 'pred 2 tednoma'],
    [21, 'pred 3 tedni'],
    [29, 'pred 4 tedni'],
    [30, 'pred 1 mesecem'],
    [60, 'pred 2 mesecema'],
    [150, 'pred 5 meseci'],
    [364, 'pred 12 meseci'],
    [365, 'pred 1 letom'],
    [730, 'pred 2 letoma'],
    [1100, 'pred 3 leti'],
  ] as const)('AC1/AC2: %i days displays "%s"', (days, label) => {
    expect(formatIssueAge(days)).toBe(label);
  });

  it.each([
    [101 * 365, 'pred 101 letom'],
    [102 * 365, 'pred 102 letoma'],
    [111 * 365, 'pred 111 leti'],
    [112 * 365, 'pred 112 leti'],
  ] as const)('AC2: grammar follows the last two digits (%i days → "%s")', (days, label) => {
    expect(formatIssueAge(days)).toBe(label);
  });
});

describe('isWaiting', () => {
  it('AC4: threshold is 7 days', () => {
    expect(WAITING_THRESHOLD_DAYS).toBe(7);
  });

  it.each([
    ['NEW', 6, false],
    ['NEW', 7, true],
    ['NEW', 40, true],
    ['REOPENED', 6, false],
    ['REOPENED', 7, true],
    ['ASSIGNED', 30, false],
    ['IN_PROGRESS', 30, false],
    ['RESOLVED', 30, false],
    ['CLOSED', 30, false],
    ['REJECTED', 30, false],
    ['MERGED', 30, false],
  ] as const)('AC4: %s after %i days → %s', (status, days, expected) => {
    expect(isWaiting(status, days)).toBe(expected);
  });
});

describe('formatWaiting', () => {
  it.each([
    [1, 'Čaka 1 dan'],
    [2, 'Čaka 2 dneva'],
    [3, 'Čaka 3 dni'],
    [4, 'Čaka 4 dni'],
    [7, 'Čaka 7 dni'],
    [11, 'Čaka 11 dni'],
    [12, 'Čaka 12 dni'],
    [21, 'Čaka 21 dni'],
    [101, 'Čaka 101 dan'],
    [102, 'Čaka 102 dneva'],
    [111, 'Čaka 111 dni'],
  ] as const)('AC5: %i days displays "%s"', (days, label) => {
    expect(formatWaiting(days)).toBe(label);
  });
});
