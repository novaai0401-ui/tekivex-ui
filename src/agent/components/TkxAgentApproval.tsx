'use client';

// ══════════════════════════════════════════════════════════════════════════════
// TkxAgentApproval — human approval before an action. Shows each tool call
// the agent is waiting on (from createApprovalQueue) with its input, and lets
// a person approve or deny it. The agent run resumes with the decision.
// ══════════════════════════════════════════════════════════════════════════════

import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import type { ApprovalQueue, PendingApproval } from '../interaction/approvalQueue';
import { useApprovalQueue } from '../interaction/hooks';
import { formatValue } from '../interaction/format';

export interface TkxAgentApprovalProps {
  queue: ApprovalQueue;
  /** Show a reason field, passed back to the model with the decision. Default true. */
  askReason?: boolean;
  /** Custom rendering of the tool input. Default: formatted JSON. */
  renderInput?(item: PendingApproval): ReactNode;
  /** Shown when nothing is waiting. Default: render nothing. */
  empty?: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function TkxAgentApproval({
  queue,
  askReason = true,
  renderInput,
  empty = null,
  className,
  style,
}: TkxAgentApprovalProps) {
  const pending = useApprovalQueue(queue);
  if (pending.length === 0) return <>{empty}</>;
  return (
    <section
      className={className}
      style={style}
      data-tkx="agent-approval"
      aria-label="Actions waiting for approval"
    >
      {pending.map((item) => (
        <ApprovalItem
          key={item.id}
          item={item}
          queue={queue}
          askReason={askReason}
          renderInput={renderInput}
        />
      ))}
    </section>
  );
}

function ApprovalItem({
  item,
  queue,
  askReason,
  renderInput,
}: {
  item: PendingApproval;
  queue: ApprovalQueue;
  askReason: boolean;
  renderInput?(item: PendingApproval): ReactNode;
}) {
  const id = useId();
  const [reason, setReason] = useState('');
  const why = reason.trim() || undefined;
  return (
    <article
      data-role="approval"
      data-tool={item.toolName}
      aria-labelledby={`${id}-t`}
      aria-describedby={`${id}-d`}
    >
      <h3 id={`${id}-t`}>
        Allow <code>{item.toolName}</code>?
      </h3>
      <p id={`${id}-d`}>{item.description}</p>
      <div data-role="input">
        {renderInput ? renderInput(item) : <pre>{formatValue(item.input)}</pre>}
      </div>
      {askReason && (
        <p>
          <label htmlFor={`${id}-r`}>Note for the agent (optional)</label>
          <input
            id={`${id}-r`}
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </p>
      )}
      <div data-role="actions">
        <button type="button" data-action="approve" onClick={() => queue.approve(item.id, why)}>
          Approve
        </button>
        <button type="button" data-action="deny" onClick={() => queue.deny(item.id, why)}>
          Deny
        </button>
      </div>
    </article>
  );
}
