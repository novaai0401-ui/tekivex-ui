'use client';

// ══════════════════════════════════════════════════════════════════════════════
// TkxAgentTimeline — the run's history: steps, what the agent said, each tool
// call with its input, result, error or denial. Built from the AgentEvent[]
// of a run (useAgent().events, or anything collecting agent.run()).
// ══════════════════════════════════════════════════════════════════════════════

import { useMemo, type CSSProperties, type ReactNode } from 'react';
import type { AgentEvent } from '../core/events';
import { buildTimeline, type TimelineEntry } from '../interaction/agentRun';
import { formatValue } from '../interaction/format';

type ToolEntry = Extract<TimelineEntry, { kind: 'tool' }>;

const TOOL_STATUS: Record<ToolEntry['status'], string> = {
  pending: 'Preparing',
  running: 'Running',
  success: 'Done',
  error: 'Failed',
  denied: 'Not allowed',
};

export interface TkxAgentTimelineProps {
  events: readonly AgentEvent[];
  /** Hide the assistant's text and show only steps and actions. */
  actionsOnly?: boolean;
  renderEntry?(entry: TimelineEntry): ReactNode | undefined;
  label?: string;
  className?: string;
  style?: CSSProperties;
}

export function TkxAgentTimeline({
  events,
  actionsOnly = false,
  renderEntry,
  label = 'Agent activity',
  className,
  style,
}: TkxAgentTimelineProps) {
  const entries = useMemo(() => buildTimeline(events), [events]);
  const shown = actionsOnly ? entries.filter((e) => e.kind !== 'text') : entries;
  return (
    <ol className={className} style={style} data-tkx="agent-timeline" aria-label={label}>
      {shown.map((e) => (
        <li
          key={e.key}
          data-kind={e.kind}
          data-step={e.step}
          {...(e.kind === 'tool' ? { 'data-status': e.status } : {})}
        >
          {renderEntry?.(e) ?? <DefaultEntry entry={e} />}
        </li>
      ))}
    </ol>
  );
}

function DefaultEntry({ entry: e }: { entry: TimelineEntry }) {
  switch (e.kind) {
    case 'step':
      return <span>Step {e.step + 1}</span>;
    case 'text':
      return <p>{e.text}</p>;
    case 'tool':
      return (
        <>
          <span>
            <code>{e.name}</code> <span data-role="status">{TOOL_STATUS[e.status]}</span>
          </span>
          {e.input !== undefined && (
            <details>
              <summary>Input</summary>
              <pre>{formatValue(e.input)}</pre>
            </details>
          )}
          {e.output !== undefined && (
            <details>
              <summary>Result</summary>
              <pre>{formatValue(e.output)}</pre>
            </details>
          )}
          {e.error && <p data-role="error">{e.error.message}</p>}
        </>
      );
    case 'error':
      return <p data-role="error">Error: {e.error.message}</p>;
    case 'done':
      return <span>Finished ({e.reason.replace(/_/g, ' ')})</span>;
  }
}
