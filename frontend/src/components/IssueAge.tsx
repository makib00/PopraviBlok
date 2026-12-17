import { ageInDays, formatIssueAge } from '../lib/issueAge';

type Props = {
  /** ISO timestamp, e.g. issue.created_at. */
  createdAt: string;
  /** Reference time; injectable for deterministic tests. */
  now?: Date;
};

/** Relative issue age; the exact date stays in dateTime (machine-readable) and title (tooltip). */
export default function IssueAge({ createdAt, now = new Date() }: Props) {
  const exact = new Date(createdAt).toLocaleString('sl-SI', { dateStyle: 'long', timeStyle: 'short' });
  return (
    <time dateTime={createdAt} title={exact}>
      {formatIssueAge(ageInDays(createdAt, now))}
    </time>
  );
}
