'use client';

// React subscriptions for the interaction stores (approval queue, undo stack).

import { useSyncExternalStore } from 'react';
import type { ApprovalQueue, PendingApproval } from './approvalQueue';
import type { UndoEntry, UndoStack } from './undoStack';

/** Calls waiting for a decision on `queue`, re-rendering when it changes. */
export function useApprovalQueue(queue: ApprovalQueue): readonly PendingApproval[] {
  return useSyncExternalStore(queue.subscribe, queue.pending, queue.pending);
}

/** Entries on `stack`, newest first, re-rendering when it changes. */
export function useUndoStack(stack: UndoStack): readonly UndoEntry[] {
  return useSyncExternalStore(stack.subscribe, stack.entries, stack.entries);
}
