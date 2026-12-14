// ══════════════════════════════════════════════════════════════════════════════
// Approval queue — a human-in-the-loop `authorize` policy for the Agent.
//
//   const approvals = createApprovalQueue();
//   const agent = new Agent({ provider, model, tools, authorize: approvals.authorize });
//   <TkxAgentApproval queue={approvals} />
//
// When the agent is about to run a tool marked `requiresApproval`, the run
// pauses on `authorize` until a person approves or denies the call (or the run
// is aborted, or the optional timeout passes). A denial reaches the model as
// the tool error, through the agent's existing ToolDeniedError path.
// React-free: subscribe() works with useSyncExternalStore or any store.
// ══════════════════════════════════════════════════════════════════════════════

import type { ToolAuthorization, ToolAuthorizer, ToolCallRequest } from '../core/Tool';

export interface PendingApproval {
  /** The model's tool-call id. */
  id: string;
  toolName: string;
  description: string;
  input: unknown;
  /** ms since epoch. */
  requestedAt: number;
  request: ToolCallRequest;
}

export interface ApprovalQueueOptions {
  /**
   * Decide without asking. Return a decision to skip the person, or
   * undefined to queue the call. Runs before anything is queued.
   */
  policy?: (
    call: ToolCallRequest,
  ) => ToolAuthorization | undefined | Promise<ToolAuthorization | undefined>;
  /**
   * Only queue tools marked `requiresApproval` (default). Set false to ask
   * about every tool call.
   */
  onlyRequiresApproval?: boolean;
  /** Deny automatically after this many ms. Default: wait indefinitely. */
  timeoutMs?: number;
  /** Clock, for tests. */
  now?: () => number;
}

export interface ApprovalQueue {
  /** Pass as `AgentOptions.authorize`. */
  readonly authorize: ToolAuthorizer;
  /** Calls waiting for a decision, oldest first. Same array until it changes. */
  pending(): readonly PendingApproval[];
  subscribe(listener: () => void): () => void;
  approve(id: string, reason?: string): boolean;
  deny(id: string, reason?: string): boolean;
  /** Deny everything waiting, e.g. when the user leaves the page. */
  denyAll(reason?: string): void;
}

interface Entry {
  item: PendingApproval;
  settle(decision: ToolAuthorization): void;
}

export function createApprovalQueue(options: ApprovalQueueOptions = {}): ApprovalQueue {
  const { policy, onlyRequiresApproval = true, timeoutMs, now = Date.now } = options;
  const entries = new Map<string, Entry>();
  const listeners = new Set<() => void>();
  let snapshot: readonly PendingApproval[] = [];

  const changed = () => {
    snapshot = Array.from(entries.values(), (e) => e.item);
    for (const l of listeners) l();
  };

  const decide = (id: string, decision: ToolAuthorization): boolean => {
    const entry = entries.get(id);
    if (!entry) return false;
    entries.delete(id);
    entry.settle(decision);
    changed();
    return true;
  };

  const authorize: ToolAuthorizer = async (call) => {
    if (onlyRequiresApproval && !call.tool.requiresApproval) return { allowed: true };
    const auto = policy ? await policy(call) : undefined;
    if (auto) return auto;
    if (call.signal?.aborted)
      return { allowed: false, reason: 'The run was cancelled before approval.' };

    return new Promise<ToolAuthorization>((resolve) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const onAbort = () =>
        decide(call.id, { allowed: false, reason: 'The run was cancelled before approval.' });
      const settle = (decision: ToolAuthorization) => {
        if (timer) clearTimeout(timer);
        call.signal?.removeEventListener('abort', onAbort);
        resolve(decision);
      };
      // A repeated id replaces (and denies) the stale request.
      if (entries.has(call.id))
        decide(call.id, { allowed: false, reason: 'Superseded by a newer request.' });
      entries.set(call.id, {
        item: {
          id: call.id,
          toolName: call.tool.name,
          description: call.tool.description,
          input: call.input,
          requestedAt: now(),
          request: call,
        },
        settle,
      });
      call.signal?.addEventListener('abort', onAbort, { once: true });
      if (timeoutMs !== undefined) {
        timer = setTimeout(
          () =>
            decide(call.id, {
              allowed: false,
              reason: `No decision within ${Math.round(timeoutMs / 1000)}s.`,
            }),
          timeoutMs,
        );
      }
      changed();
    });
  };

  return {
    authorize,
    pending: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    approve: (id, reason) => decide(id, { allowed: true, reason }),
    deny: (id, reason) => decide(id, { allowed: false, reason: reason || 'Denied by the user.' }),
    denyAll(reason) {
      for (const id of Array.from(entries.keys()))
        decide(id, { allowed: false, reason: reason || 'Denied by the user.' });
    },
  };
}
