import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Link2 } from 'lucide-react';
import { buildIssueLink, copyText, type CopyResult } from '../lib/copyIssueLink';

const FEEDBACK_MS = 3000;

type Props = { issueId: string };

export function CopyLinkFeedback({ result }: { result: CopyResult | null }) {
  if (result === 'success') {
    return <p className="notice" role="status"><CheckCircle2 size={16} /><span>Povezava je kopirana.</span></p>;
  }
  if (result === 'error') {
    return <p className="copy-error" role="alert">Povezave ni bilo mogoče kopirati.</p>;
  }
  return null;
}

export default function CopyIssueLinkButton({ issueId }: Props) {
  const [result, setResult] = useState<CopyResult | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const handleClick = async () => {
    const outcome = await copyText(buildIssueLink(window.location, issueId), navigator.clipboard);
    if (timer.current) clearTimeout(timer.current);
    setResult(outcome);
    timer.current = setTimeout(() => setResult(null), FEEDBACK_MS);
  };

  return (
    <div className="copy-link">
      <button type="button" className="btn btn-sm btn-block" onClick={() => { void handleClick(); }}>
        <Link2 size={16} />Kopiraj povezavo
      </button>
      <CopyLinkFeedback result={result} />
    </div>
  );
}
