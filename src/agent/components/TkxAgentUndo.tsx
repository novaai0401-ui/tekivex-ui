'use client';

// ══════════════════════════════════════════════════════════════════════════════
// TkxAgentUndo — reverse supported operations. Lists what the agent did that
// can be undone (from createUndoStack / withUndo), newest first.
// ══════════════════════════════════════════════════════════════════════════════

import type { CSSProperties, ReactNode } from 'react';
import { useUndoStack } from '../interaction/hooks';
import type { UndoEntry, UndoStack } from '../interaction/undoStack';

const STATUS_TEXT: Record<UndoEntry['status'], string> = {
  available: '',
  undoing: 'Undoing…',
  undone: 'Undone',
  failed: 'Could not undo',
};

export interface TkxAgentUndoProps {
  stack: UndoStack;
  /** Hide entries that were already undone. Default false. */
  hideUndone?: boolean;
  empty?: ReactNode;
  title?: string;
  className?: string;
  style?: CSSProperties;
}

export function TkxAgentUndo({
  stack,
  hideUndone = false,
  empty = null,
  title = 'Recent agent actions',
  className,
  style,
}: TkxAgentUndoProps) {
  const all = useUndoStack(stack);
  const entries = hideUndone ? all.filter((e) => e.status !== 'undone') : all;
  if (entries.length === 0) return <>{empty}</>;
  return (
    <section className={className} style={style} data-tkx="agent-undo" aria-label={title}>
      <ul>
        {entries.map((e) => (
          <li key={e.id} data-status={e.status} data-tool={e.toolName}>
            <span data-role="label">{e.label}</span>
            <span data-role="status" role="status">
              {STATUS_TEXT[e.status]}
              {e.status === 'failed' && e.error ? `: ${e.error.message}` : ''}
            </span>
            {(e.status === 'available' || e.status === 'failed' || e.status === 'undoing') && (
              <button
                type="button"
                data-action="undo"
                disabled={e.status === 'undoing'}
                aria-label={`${e.status === 'failed' ? 'Retry undo' : 'Undo'}: ${e.label}`}
                onClick={() => void stack.undo(e.id)}
              >
                {e.status === 'failed' ? 'Try again' : 'Undo'}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
