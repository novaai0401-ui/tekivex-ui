// ══════════════════════════════════════════════════════════════════════════════
// TkxAgentHandoff — work moving from one agent to another. Use it for a
// handoff the person must confirm (status "proposed", with onAccept/onDecline)
// or to show a delegation from the run (handoffsFromTimeline).
// ══════════════════════════════════════════════════════════════════════════════

import type { CSSProperties, ReactNode } from 'react';
import type { HandoffStatus } from '../interaction/handoff';
import { formatValue, SR_ONLY } from '../interaction/format';

export interface HandoffParty {
  name: string;
  description?: string;
}

const STATUS_TEXT: Record<HandoffStatus, string> = {
  proposed: 'Waiting for confirmation',
  'in-progress': 'In progress',
  completed: 'Completed',
  declined: 'Declined',
  failed: 'Failed',
};

export interface TkxAgentHandoffProps {
  from: HandoffParty | string;
  to: HandoffParty | string;
  /** What is being handed over. */
  task?: ReactNode;
  reason?: ReactNode;
  status?: HandoffStatus;
  result?: unknown;
  error?: Error;
  onAccept?(): void;
  onDecline?(): void;
  className?: string;
  style?: CSSProperties;
}

const party = (p: HandoffParty | string): HandoffParty => (typeof p === 'string' ? { name: p } : p);

export function TkxAgentHandoff({
  from,
  to,
  task,
  reason,
  status = 'proposed',
  result,
  error,
  onAccept,
  onDecline,
  className,
  style,
}: TkxAgentHandoffProps) {
  const a = party(from);
  const b = party(to);
  return (
    <section
      className={className}
      style={style}
      data-tkx="agent-handoff"
      data-status={status}
      aria-label={`Handoff from ${a.name} to ${b.name}`}
    >
      <p data-role="parties">
        <span data-role="from" title={a.description}>
          {a.name}
        </span>
        <span aria-hidden="true"> → </span>
        <span className="tkx-sr-only" style={SR_ONLY}>
          {' '}
          hands over to{' '}
        </span>
        <span data-role="to" title={b.description}>
          {b.name}
        </span>
      </p>
      {task !== undefined && <p data-role="task">{task}</p>}
      {reason !== undefined && <p data-role="reason">{reason}</p>}
      <p data-role="status">{STATUS_TEXT[status]}</p>
      {result !== undefined && (
        <details>
          <summary>Result</summary>
          <pre>{formatValue(result)}</pre>
        </details>
      )}
      {error && <p data-role="error">{error.message}</p>}
      {status === 'proposed' && (onAccept || onDecline) && (
        <div data-role="actions">
          {onAccept && (
            <button type="button" data-action="accept" onClick={onAccept}>
              Hand over to {b.name}
            </button>
          )}
          {onDecline && (
            <button type="button" data-action="decline" onClick={onDecline}>
              Keep with {a.name}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
