// ══════════════════════════════════════════════════════════════════════════════
// Undo stack — record reversible agent actions so a person can roll them back.
//
//   const undo = createUndoStack();
//   const rename = withUndo(renameFileTool, undo, {
//     label: (input) => `Renamed ${input.from} to ${input.to}`,
//     undo: (input) => fs.rename(input.to, input.from),
//   });
//   <TkxAgentUndo stack={undo} />
//
// Only operations you give an `undo` for are reversible; everything else is
// simply not offered. React-free.
// ══════════════════════════════════════════════════════════════════════════════

import type { Tool, ToolContext } from '../core/Tool';

export type UndoStatus = 'available' | 'undoing' | 'undone' | 'failed';

export interface UndoEntry {
  id: string;
  label: string;
  toolName?: string;
  /** ms since epoch. */
  at: number;
  status: UndoStatus;
  error?: Error;
}

export interface UndoStackOptions {
  /** Keep at most this many entries (oldest dropped). Default 20. */
  limit?: number;
  now?: () => number;
}

export interface UndoStack {
  push(op: { label: string; undo: () => unknown; toolName?: string; id?: string }): UndoEntry;
  /** Newest first. Same array until it changes. */
  entries(): readonly UndoEntry[];
  subscribe(listener: () => void): () => void;
  /** Run the entry's undo. Resolves false if it was not available. */
  undo(id: string): Promise<boolean>;
  clear(): void;
}

export function createUndoStack(options: UndoStackOptions = {}): UndoStack {
  const { limit = 20, now = Date.now } = options;
  let list: UndoEntry[] = [];
  const undos = new Map<string, () => unknown>();
  const listeners = new Set<() => void>();
  let seq = 0;

  const set = (next: UndoEntry[]) => {
    list = next;
    for (const l of listeners) l();
  };
  const update = (id: string, patch: Partial<UndoEntry>) =>
    set(list.map((e) => (e.id === id ? { ...e, ...patch } : e)));

  return {
    push({ label, undo, toolName, id }) {
      const entry: UndoEntry = {
        id: id ?? `undo-${++seq}`,
        label,
        toolName,
        at: now(),
        status: 'available',
      };
      undos.set(entry.id, undo);
      const next = [entry, ...list.filter((e) => e.id !== entry.id)];
      for (const dropped of next.slice(limit)) undos.delete(dropped.id);
      set(next.slice(0, limit));
      return entry;
    },
    entries: () => list,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async undo(id) {
      const entry = list.find((e) => e.id === id);
      const fn = undos.get(id);
      if (!entry || !fn || (entry.status !== 'available' && entry.status !== 'failed'))
        return false;
      update(id, { status: 'undoing', error: undefined });
      try {
        await fn();
        undos.delete(id);
        update(id, { status: 'undone' });
        return true;
      } catch (err) {
        update(id, {
          status: 'failed',
          error: err instanceof Error ? err : new Error(String(err)),
        });
        return false;
      }
    },
    clear() {
      undos.clear();
      set([]);
    },
  };
}

export interface WithUndoOptions<TInput, TOutput> {
  /** Reverses one successful call. */
  undo(input: TInput, output: TOutput): unknown;
  /** Shown to the person. Default: the tool name. */
  label?(input: TInput, output: TOutput): string;
}

/**
 * Wrap a tool so every successful call is recorded on `stack` with its undo.
 * The entry id is the model's tool-call id when available.
 */
export function withUndo<TInput, TOutput>(
  tool: Tool<TInput, TOutput>,
  stack: UndoStack,
  options: WithUndoOptions<TInput, TOutput>,
): Tool<TInput, TOutput> {
  return {
    ...tool,
    async execute(input: TInput, ctx: ToolContext) {
      const output = await tool.execute(input, ctx);
      stack.push({
        id: ctx.toolCallId,
        toolName: tool.name,
        label: options.label ? options.label(input, output) : tool.name,
        undo: () => options.undo(input, output),
      });
      return output;
    },
  };
}
