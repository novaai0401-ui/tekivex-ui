// Every tool call runs under a time limit (Tool.timeoutMs, else
// AgentOptions.toolTimeoutMs) and the run's AbortSignal. A call that overruns
// fails with ToolTimeoutError, its ctx.signal is aborted, and the model gets
// the error as the tool result; the loop carries on.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Agent } from '../../src/agent/core/Agent';
import { defineTool, type Tool, type ToolContext } from '../../src/agent/core/Tool';
import {
  effectiveTimeout,
  runToolWithLimits,
  ToolAbortError,
  ToolTimeoutError,
} from '../../src/agent/core/runTool';
import {
  cancellable,
  ToolAbortError as CancellableAbortError,
} from '../../src/agent/tools/cancellable';
import { ToolTimeoutError as PublicTimeoutError } from '../../src/agent';
import { delta, scriptedProvider, stop, toolCall } from './_helpers';

afterEach(() => {
  vi.useRealTimers();
});

/** A tool that resolves after `ms`, recording the signal it was given. */
function slowTool(ms: number, extra: Partial<Tool> = {}) {
  const seen: { signal?: AbortSignal } = {};
  const tool = defineTool({
    name: 'slow',
    description: 'd',
    inputSchema: { type: 'object' },
    execute: (_input: unknown, ctx: ToolContext) => {
      seen.signal = ctx.signal;
      return new Promise((resolve) => setTimeout(() => resolve('late'), ms));
    },
    ...extra,
  });
  return { tool, seen };
}

async function run(
  tool: Tool,
  opts: Partial<ConstructorParameters<typeof Agent>[0]> = {},
  signal?: AbortSignal,
) {
  const provider = scriptedProvider([
    [...toolCall('c1', tool.name, {}), stop('tool_use')],
    [delta('recovered'), stop()],
  ]);
  const agent = new Agent({ provider, model: 'm', tools: [tool], ...opts });
  const errors: Error[] = [];
  const results: unknown[] = [];
  let text = '';
  let done: string | undefined;
  for await (const e of agent.run({ message: 'go', signal })) {
    if (e.type === 'tool_error') errors.push(e.error);
    if (e.type === 'tool_result') results.push(e.output);
    if (e.type === 'text_delta') text += e.text;
    if (e.type === 'done') done = e.reason;
  }
  return { errors, results, text, done };
}

describe('Agent tool timeouts', () => {
  it('fails a call that exceeds toolTimeoutMs, aborts its signal, and lets the model recover', async () => {
    vi.useFakeTimers();
    const { tool, seen } = slowTool(5_000);
    const p = run(tool, { toolTimeoutMs: 1_000 });
    await vi.advanceTimersByTimeAsync(1_000);
    const r = await p;
    expect(r.errors[0]).toBeInstanceOf(ToolTimeoutError);
    expect(r.errors[0]!.message).toBe("Tool 'slow' timed out after 1000 ms");
    expect(seen.signal?.aborted).toBe(true);
    expect(seen.signal?.reason).toBeInstanceOf(ToolTimeoutError);
    expect(r.results).toEqual([]);
    expect(r.text).toBe('recovered');
    expect(r.done).toBe('end_turn');
  });

  it("a tool's own timeoutMs overrides the agent default", async () => {
    vi.useFakeTimers();
    const { tool } = slowTool(5_000, { timeoutMs: 200 });
    const p = run(tool, { toolTimeoutMs: 60_000 });
    await vi.advanceTimersByTimeAsync(200);
    expect((await p).errors[0]).toMatchObject({ name: 'ToolTimeoutError', timeoutMs: 200 });
  });

  it('timeoutMs: false exempts a tool from the agent default', async () => {
    vi.useFakeTimers();
    const { tool } = slowTool(5_000, { timeoutMs: false });
    const p = run(tool, { toolTimeoutMs: 100 });
    await vi.advanceTimersByTimeAsync(5_000);
    const r = await p;
    expect(r.errors).toEqual([]);
    expect(r.results).toEqual(['late']);
  });

  it('a call that finishes in time is unaffected and its timer is cleared', async () => {
    vi.useFakeTimers();
    const { tool } = slowTool(10);
    const p = run(tool, { toolTimeoutMs: 1_000 });
    await vi.advanceTimersByTimeAsync(10);
    const r = await p;
    expect(r.results).toEqual(['late']);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('no limit by default', async () => {
    vi.useFakeTimers();
    const { tool } = slowTool(120_000);
    const p = run(tool);
    await vi.advanceTimersByTimeAsync(120_000);
    expect((await p).results).toEqual(['late']);
  });

  it('time spent in authorize (human approval) does not count', async () => {
    vi.useFakeTimers();
    const { tool } = slowTool(50, { requiresApproval: true });
    const authorize = () =>
      new Promise<{ allowed: boolean }>((r) => setTimeout(() => r({ allowed: true }), 10_000));
    const p = run(tool, { toolTimeoutMs: 100, authorize });
    await vi.advanceTimersByTimeAsync(10_050);
    const r = await p;
    expect(r.errors).toEqual([]);
    expect(r.results).toEqual(['late']);
  });

  it('cancelling the run stops a tool that ignores its signal', async () => {
    vi.useFakeTimers();
    const ignoresSignal = defineTool({
      name: 'stubborn',
      description: 'd',
      inputSchema: { type: 'object' },
      execute: () => new Promise((resolve) => setTimeout(() => resolve('never seen'), 60_000)),
    });
    const ac = new AbortController();
    const p = run(ignoresSignal, {}, ac.signal);
    await vi.advanceTimersByTimeAsync(10);
    ac.abort();
    await vi.advanceTimersByTimeAsync(0);
    const r = await p;
    expect(r.errors[0]).toBeInstanceOf(ToolAbortError);
    expect(r.results).toEqual([]);
  });
});

describe('runToolWithLimits', () => {
  const tool = (execute: Tool['execute']): Tool => ({
    name: 't',
    description: '',
    inputSchema: {},
    execute,
  });

  it('rejects synchronous throws as rejections', async () => {
    await expect(
      runToolWithLimits(
        tool(() => {
          throw new Error('sync');
        }),
        {},
        { messages: [] },
        { timeoutMs: 100 },
      ),
    ).rejects.toThrow('sync');
  });

  it('rejects at once when the signal is already aborted, without calling the tool', async () => {
    const execute = vi.fn(async () => 'x');
    const ac = new AbortController();
    ac.abort();
    await expect(
      runToolWithLimits(tool(execute), {}, { messages: [] }, { signal: ac.signal }),
    ).rejects.toBeInstanceOf(ToolAbortError);
    expect(execute).not.toHaveBeenCalled();
  });

  it('removes its abort listener when the call finishes', async () => {
    const ac = new AbortController();
    const remove = vi.spyOn(ac.signal, 'removeEventListener');
    await runToolWithLimits(
      tool(async () => 'ok'),
      {},
      { messages: [] },
      { signal: ac.signal, timeoutMs: 50 },
    );
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
  });

  it('a tool rejecting after the timeout does not cause an unhandled rejection', async () => {
    vi.useFakeTimers();
    const p = runToolWithLimits(
      tool(
        () => new Promise((_, reject) => setTimeout(() => reject(new Error('late failure')), 500)),
      ),
      {},
      { messages: [] },
      { timeoutMs: 100 },
    );
    const assertion = expect(p).rejects.toBeInstanceOf(ToolTimeoutError);
    await vi.advanceTimersByTimeAsync(600);
    await assertion;
  });
});

describe('effectiveTimeout', () => {
  it('picks the tool limit, then the agent limit, ignoring invalid values', () => {
    expect(effectiveTimeout(200, 1000)).toBe(200);
    expect(effectiveTimeout(undefined, 1000)).toBe(1000);
    expect(effectiveTimeout(false, 1000)).toBeUndefined();
    expect(effectiveTimeout(undefined, undefined)).toBeUndefined();
    for (const bad of [0, -5, Number.NaN, Number.POSITIVE_INFINITY])
      expect(effectiveTimeout(bad, undefined)).toBeUndefined();
  });
});

describe('exports', () => {
  it('cancellable and the agent throw the same ToolAbortError; ToolTimeoutError is public', () => {
    expect(CancellableAbortError).toBe(ToolAbortError);
    expect(PublicTimeoutError).toBe(ToolTimeoutError);
    const t = cancellable(
      defineTool({
        name: 'x',
        description: '',
        inputSchema: {},
        timeoutMs: 5,
        execute: async () => 1,
      }),
    );
    expect(t.timeoutMs).toBe(5);
  });
});
