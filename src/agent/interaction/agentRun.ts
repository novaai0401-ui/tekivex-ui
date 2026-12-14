// ══════════════════════════════════════════════════════════════════════════════
// Run state from the agent event stream — feeds TkxAgentTimeline and
// TkxAgentStatus. Pure functions over the AgentEvent[] that `agent.run()`
// yields (and that `useAgent().events` collects). React-free.
// ══════════════════════════════════════════════════════════════════════════════

import type { AgentEvent } from '../core/events';

/** Where a run is, for TkxAgentStatus. */
export type AgentRunStatus =
  | 'idle'
  | 'queued'
  | 'running'
  | 'waiting'
  | 'completed'
  | 'error'
  | 'cancelled';

export type TimelineToolStatus = 'pending' | 'running' | 'success' | 'error' | 'denied';

export type TimelineEntry =
  | { kind: 'step'; key: string; step: number }
  | { kind: 'text'; key: string; step: number; text: string }
  | {
      kind: 'tool';
      key: string;
      step: number;
      id: string;
      name: string;
      status: TimelineToolStatus;
      input?: unknown;
      output?: unknown;
      error?: Error;
    }
  | { kind: 'error'; key: string; step: number; error: Error }
  | { kind: 'done'; key: string; step: number; reason: string };

const isAbort = (e: Error) => e.name === 'AbortError' || /\baborted?\b/i.test(e.message);

/**
 * Group raw events into one entry per step, per assistant text run and per
 * tool call (start → input → result/error merged), in order.
 */
export function buildTimeline(events: readonly AgentEvent[]): TimelineEntry[] {
  const out: TimelineEntry[] = [];
  const tools = new Map<string, Extract<TimelineEntry, { kind: 'tool' }>>();
  let step = 0;
  let text = null as Extract<TimelineEntry, { kind: 'text' }> | null;

  const tool = (id: string, name: string) => {
    let t = tools.get(id);
    if (!t) {
      t = { kind: 'tool', key: `tool-${id}`, step, id, name, status: 'pending' };
      tools.set(id, t);
      out.push(t);
    }
    return t;
  };

  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e.type !== 'text_delta') text = null;
    switch (e.type) {
      case 'step_start':
        step = e.step;
        out.push({ kind: 'step', key: `step-${i}`, step });
        break;
      case 'text_delta':
        if (!text) {
          text = { kind: 'text', key: `text-${i}`, step, text: '' };
          out.push(text);
        }
        text.text += e.text;
        break;
      case 'tool_call_start':
        tool(e.id, e.name);
        break;
      case 'tool_call_end': {
        const t = tools.get(e.id) ?? tool(e.id, '(unknown)');
        t.input = e.input;
        t.status = 'running';
        break;
      }
      case 'tool_result': {
        const t = tool(e.id, e.name);
        t.output = e.output;
        t.status = 'success';
        break;
      }
      case 'tool_error': {
        const t = tool(e.id, e.name);
        t.error = e.error;
        t.status = e.error.name === 'ToolDeniedError' ? 'denied' : 'error';
        break;
      }
      case 'error':
        out.push({ kind: 'error', key: `error-${i}`, step, error: e.error });
        break;
      case 'done':
        out.push({ kind: 'done', key: `done-${i}`, step, reason: e.reason });
        break;
      default:
        break;
    }
  }
  return out;
}

export interface AgentStatusContext {
  /** Approvals waiting on a person (e.g. `queue.pending().length`). */
  pendingApprovals?: number;
  /** The run was requested but has produced no event yet. */
  queued?: boolean;
}

/** Derive a single status from the events of the current run. */
export function agentStatusFromEvents(
  events: readonly AgentEvent[],
  { pendingApprovals = 0, queued = false }: AgentStatusContext = {},
): AgentRunStatus {
  if (events.length === 0) return queued ? 'queued' : 'idle';
  const lastError = [...events].reverse().find((e) => e.type === 'error') as
    | Extract<AgentEvent, { type: 'error' }>
    | undefined;
  const done = events[events.length - 1].type === 'done';
  if (done) {
    if (lastError) return isAbort(lastError.error) ? 'cancelled' : 'error';
    return 'completed';
  }
  if (lastError) return isAbort(lastError.error) ? 'cancelled' : 'error';
  if (pendingApprovals > 0) return 'waiting';
  return 'running';
}
