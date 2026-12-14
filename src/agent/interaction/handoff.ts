// ══════════════════════════════════════════════════════════════════════════════
// Handoffs from the event stream — a delegation to a sub-agent (agentAsTool)
// is a tool call, so the timeline already holds it. This picks those out so
// TkxAgentHandoff can show who handed what to whom, and how it went.
// ══════════════════════════════════════════════════════════════════════════════

import type { TimelineEntry } from './agentRun';

export type HandoffStatus = 'proposed' | 'in-progress' | 'completed' | 'declined' | 'failed';

export interface AgentHandoff {
  /** The tool-call id. */
  id: string;
  /** The sub-agent (its tool name). */
  to: string;
  /** What it was asked to do (`input.input` for agentAsTool). */
  task?: string;
  status: HandoffStatus;
  result?: unknown;
  error?: Error;
}

const STATUS: Record<Extract<TimelineEntry, { kind: 'tool' }>['status'], HandoffStatus> = {
  pending: 'in-progress',
  running: 'in-progress',
  success: 'completed',
  error: 'failed',
  denied: 'declined',
};

/**
 * Handoffs in `timeline` (from buildTimeline). `isAgent` names the tools that
 * are sub-agents: a list of tool names or a predicate.
 */
export function handoffsFromTimeline(
  timeline: readonly TimelineEntry[],
  isAgent: readonly string[] | ((toolName: string) => boolean),
): AgentHandoff[] {
  const match = typeof isAgent === 'function' ? isAgent : (n: string) => isAgent.includes(n);
  const out: AgentHandoff[] = [];
  for (const e of timeline) {
    if (e.kind !== 'tool' || !match(e.name)) continue;
    const input = e.input as { input?: unknown } | undefined;
    out.push({
      id: e.id,
      to: e.name,
      task: typeof input?.input === 'string' ? input.input : undefined,
      status: STATUS[e.status],
      result: e.output,
      error: e.error,
    });
  }
  return out;
}
