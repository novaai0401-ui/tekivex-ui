// ══════════════════════════════════════════════════════════════════════════════
// RUN TOOL WITH LIMITS
// The agent runs every tool call through `runToolWithLimits`:
//   - a time limit (`Tool.timeoutMs`, else `AgentOptions.toolTimeoutMs`): the
//     call is rejected with ToolTimeoutError when the limit passes;
//   - the run's AbortSignal: the call is rejected with ToolAbortError as soon
//     as the run is cancelled, even if the tool ignores the signal.
// Either way the signal handed to the tool is aborted, so a tool that honours
// `ctx.signal` stops its own work (fetch, timers, child processes). A tool
// that ignores it may still finish in the background; its result is dropped.
// ══════════════════════════════════════════════════════════════════════════════

import type { Tool, ToolContext } from './Tool';

export class ToolTimeoutError extends Error {
  constructor(
    public readonly toolName: string,
    public readonly timeoutMs: number,
  ) {
    super(`Tool '${toolName}' timed out after ${timeoutMs} ms`);
    this.name = 'ToolTimeoutError';
  }
}

export class ToolAbortError extends Error {
  constructor(public readonly toolName: string) {
    super(`Tool '${toolName}' aborted`);
    this.name = 'ToolAbortError';
  }
}

/** A usable limit in ms, or undefined for "no limit". */
export function effectiveTimeout(
  toolLimit: number | false | undefined,
  agentLimit: number | undefined,
): number | undefined {
  const pick = toolLimit === false ? undefined : (toolLimit ?? agentLimit);
  return typeof pick === 'number' && Number.isFinite(pick) && pick > 0 ? pick : undefined;
}

export interface RunToolLimits {
  timeoutMs?: number;
  signal?: AbortSignal;
}

export async function runToolWithLimits(
  tool: Tool,
  input: unknown,
  ctx: Omit<ToolContext, 'signal'>,
  { timeoutMs, signal }: RunToolLimits,
): Promise<unknown> {
  if (signal?.aborted) throw new ToolAbortError(tool.name);
  if (timeoutMs === undefined && !signal) return tool.execute(input, ctx);

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;

  const limit = new Promise<never>((_, reject) => {
    if (timeoutMs !== undefined) {
      timer = setTimeout(() => {
        const err = new ToolTimeoutError(tool.name, timeoutMs);
        controller.abort(err);
        reject(err);
      }, timeoutMs);
    }
    if (signal) {
      onAbort = () => {
        const err = new ToolAbortError(tool.name);
        controller.abort(err);
        reject(err);
      };
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });

  try {
    // Promise.resolve().then: a tool that throws synchronously still rejects here.
    const run = Promise.resolve().then(() =>
      tool.execute(input, { ...ctx, signal: controller.signal }),
    );
    return await Promise.race([run, limit]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    if (signal && onAbort) signal.removeEventListener('abort', onAbort);
  }
}
