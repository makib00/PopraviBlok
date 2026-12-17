import type { Enums } from './database.types';

/** NEW or REOPENED issues at least this many days old are shown as waiting. */
export const WAITING_THRESHOLD_DAYS = 7;

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const WAITING_STATUSES: ReadonlySet<Enums<'issue_status'>> = new Set(['NEW', 'REOPENED']);

/** Slovenian number form by the last two digits: 1 → singular, 2 → dual, otherwise plural. */
function pick(n: number, singular: string, dual: string, plural: string): string {
  const lastTwo = n % 100;
  if (lastTwo === 1) return singular;
  if (lastTwo === 2) return dual;
  return plural;
}

function startOfLocalDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/**
 * Whole calendar days (local time) between `createdAt` and `now`.
 * Rounded so DST shifts do not change the result; future dates count as 0.
 */
export function ageInDays(createdAt: string | Date, now: Date = new Date()): number {
  const created = typeof createdAt === 'string' ? new Date(createdAt) : createdAt;
  const days = Math.round((startOfLocalDay(now) - startOfLocalDay(created)) / MS_PER_DAY);
  return Math.max(0, days);
}

/** Relative age in Slovenian, e.g. "danes", "včeraj", "pred 3 dnevi", "pred 2 tednoma". */
export function formatIssueAge(days: number): string {
  if (days <= 0) return 'danes';
  if (days === 1) return 'včeraj';
  if (days < 7) return `pred ${days} ${pick(days, 'dnem', 'dnevoma', 'dnevi')}`;
  if (days < 30) {
    const weeks = Math.floor(days / 7);
    return `pred ${weeks} ${pick(weeks, 'tednom', 'tednoma', 'tedni')}`;
  }
  if (days < 365) {
    const months = Math.floor(days / 30);
    return `pred ${months} ${pick(months, 'mesecem', 'mesecema', 'meseci')}`;
  }
  const years = Math.floor(days / 365);
  return `pred ${years} ${pick(years, 'letom', 'letoma', 'leti')}`;
}

/** True when a NEW or REOPENED issue has waited at least WAITING_THRESHOLD_DAYS. */
export function isWaiting(status: Enums<'issue_status'>, days: number): boolean {
  return WAITING_STATUSES.has(status) && days >= WAITING_THRESHOLD_DAYS;
}

/** Waiting label in Slovenian, e.g. "Čaka 1 dan", "Čaka 2 dneva", "Čaka 7 dni". */
export function formatWaiting(days: number): string {
  return `Čaka ${days} ${pick(days, 'dan', 'dneva', 'dni')}`;
}
