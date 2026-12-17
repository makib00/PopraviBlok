import { Building2, MapPin, Tag, Wrench } from 'lucide-react';
import { PRIORITY_LABEL, STATUS_LABEL } from '../lib/issueLabels';
import { ageInDays, formatWaiting, isWaiting } from '../lib/issueAge';
import type { listIssues } from '../lib/api/issues';
import { Link } from 'react-router-dom';
import IssueAge from './IssueAge';


type Issue = Awaited<ReturnType<typeof listIssues>>['rows'][number];

export default function IssueCard({ issue, forTechnician = false }: { issue: Issue; forTechnician?: boolean }) {
  const status = STATUS_LABEL[issue.status];
  const days = ageInDays(issue.created_at);
  return (
    <li className="issue-card card">
      <div className="issue-thumb">
        <Wrench size={40} aria-hidden />
        <div className="issue-hover"><p>{issue.description}</p></div>
      </div>
      <div className="issue-body">
        <div className="issue-badges">
          <span className={`badge badge-${status.tone}`}>{status.text}</span>
          {(forTechnician || issue.priority !== 'NORMAL') && (
            <span className={`badge ${issue.priority === 'URGENT' ? 'badge-urgent' : 'badge-muted'}`}>
              {forTechnician ? 'Prioriteta: ' : ''}{PRIORITY_LABEL[issue.priority]}
            </span>
          )}
          {isWaiting(issue.status, days) && (
            <span className="badge badge-warn">{formatWaiting(days)}</span>
          )}
        </div>
        <h3><Link to={`/issues/${issue.id}`} className="issue-link">{issue.title}</Link></h3>
        <p className="issue-meta"><MapPin size={14} aria-hidden />{issue.location}</p>
        <p className="issue-meta">
          <Tag size={14} aria-hidden />{issue.categories?.name} · <IssueAge createdAt={issue.created_at} />
        </p>
        {forTechnician && issue.buildings?.name && (
          <p className="issue-meta"><Building2 size={14} aria-hidden />{issue.buildings.name}</p>
        )}
        {!forTechnician && issue.reporter?.full_name && (
          <p className="issue-meta">Prijavil: {issue.reporter.full_name}</p>
        )}
      </div>
    </li>
  );
}