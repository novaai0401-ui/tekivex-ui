// ══════════════════════════════════════════════════════════════════════════════
// TkxAgentStatus — queued, running, waiting, completed, error or cancelled.
// A polite live region, so screen readers hear changes without focus moving.
// Pass `status` (e.g. useAgent().status) or the run's `events`.
// ══════════════════════════════════════════════════════════════════════════════

import type { CSSProperties } from 'react';
import type { AgentEvent } from '../core/events';
import { agentStatusFromEvents, type AgentRunStatus } from '../interaction/agentRun';

export const DEFAULT_AGENT_STATUS_LABELS: Record<AgentRunStatus, string> = {
  idle: 'Ready',
  queued: 'Queued',
  running: 'Working…',
  waiting: 'Waiting for your approval',
  completed: 'Done',
  error: 'Stopped with an error',
  cancelled: 'Cancelled',
};

export interface TkxAgentStatusProps {
  status?: AgentRunStatus;
  /** Used when `status` is not given. */
  events?: readonly AgentEvent[];
  pendingApprovals?: number;
  queued?: boolean;
  labels?: Partial<Record<AgentRunStatus, string>>;
  className?: string;
  style?: CSSProperties;
}

export function TkxAgentStatus({
  status,
  events = [],
  pendingApprovals,
  queued,
  labels,
  className,
  style,
}: TkxAgentStatusProps) {
  const s = status ?? agentStatusFromEvents(events, { pendingApprovals, queued });
  const busy = s === 'queued' || s === 'running';
  return (
    <div
      className={className}
      style={style}
      data-tkx="agent-status"
      data-status={s}
      role="status"
      aria-busy={busy || undefined}
    >
      {labels?.[s] ?? DEFAULT_AGENT_STATUS_LABELS[s]}
    </div>
  );
}
