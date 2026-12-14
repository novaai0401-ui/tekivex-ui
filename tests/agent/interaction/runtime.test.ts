import { describe, expect, it, vi } from 'vitest';
import { Agent } from '../../../src/agent/core/Agent';
import { defineTool, ToolDeniedError } from '../../../src/agent/core/Tool';
import { ToolInputValidationError } from '../../../src/agent/core/validateInput';
import type { AgentEvent } from '../../../src/agent/core/events';
import { createApprovalQueue } from '../../../src/agent/interaction/approvalQueue';
import { createUndoStack, withUndo } from '../../../src/agent/interaction/undoStack';
import { agentStatusFromEvents, buildTimeline } from '../../../src/agent/interaction/agentRun';
import { diffLines, diffStats } from '../../../src/agent/interaction/diff';
import { handoffsFromTimeline } from '../../../src/agent/interaction/handoff';
import { describeAgentError } from '../../../src/agent/interaction/errors';
import { formatValue, safeFilename, safeLinkHref } from '../../../src/agent/interaction/format';
import { delta, scriptedProvider, stop, toolCall } from '../_helpers';

const deleteFile = defineTool<{ path: string }, string>({
  name: 'delete_file',
  description: 'Delete a file',
  inputSchema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
  requiresApproval: true,
  execute: async ({ path }) => `deleted ${path}`,
});
const readFile = defineTool<{ path: string }, string>({
  name: 'read_file',
  description: 'Read a file',
  inputSchema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
  execute: async () => 'contents',
});

async function collect(it: AsyncIterable<AgentEvent>) {
  const out: AgentEvent[] = [];
  for await (const e of it) out.push(e);
  return out;
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('createApprovalQueue with the Agent', () => {
  const script = () =>
    scriptedProvider([[...toolCall('c1', 'delete_file', { path: 'a.txt' }), stop('tool_use')], [delta('ok'), stop()]]);

  it('pauses the run until approved, then runs the tool', async () => {
    const queue = createApprovalQueue();
    const execute = vi.spyOn(deleteFile, 'execute');
    const agent = new Agent({ provider: script(), model: 't', tools: [deleteFile], authorize: queue.authorize });
    const run = collect(agent.run({ message: 'go' }));
    await vi.waitFor(() => expect(queue.pending()).toHaveLength(1));
    const [p] = queue.pending();
    expect(p).toMatchObject({ id: 'c1', toolName: 'delete_file', input: { path: 'a.txt' } });
    expect(execute).not.toHaveBeenCalled();
    expect(queue.approve('c1')).toBe(true);
    const events = await run;
    expect(events.find((e) => e.type === 'tool_result')).toMatchObject({ output: 'deleted a.txt' });
    expect(queue.pending()).toHaveLength(0);
    execute.mockRestore();
  });

  it('denial reaches the model as a ToolDeniedError with the reason', async () => {
    const queue = createApprovalQueue();
    const agent = new Agent({ provider: script(), model: 't', tools: [deleteFile], authorize: queue.authorize });
    const run = collect(agent.run({ message: 'go' }));
    await vi.waitFor(() => expect(queue.pending()).toHaveLength(1));
    queue.deny('c1', 'not that file');
    const err = (await run).find((e) => e.type === 'tool_error') as Extract<AgentEvent, { type: 'tool_error' }>;
    expect(err.error).toBeInstanceOf(ToolDeniedError);
    expect(err.error.message).toContain('not that file');
  });

  it('does not queue tools that do not require approval', async () => {
    const queue = createApprovalQueue();
    const listener = vi.fn();
    queue.subscribe(listener);
    expect(await queue.authorize({ id: 'x', tool: readFile, input: {}, messages: [] })).toEqual({ allowed: true });
    expect(listener).not.toHaveBeenCalled();
  });

  it('policy decides without asking', async () => {
    const queue = createApprovalQueue({ policy: (c) => ((c.input as { path: string }).path.startsWith('/tmp') ? { allowed: true } : undefined) });
    expect(await queue.authorize({ id: 'x', tool: deleteFile, input: { path: '/tmp/a' }, messages: [] })).toEqual({ allowed: true });
    void queue.authorize({ id: 'y', tool: deleteFile, input: { path: '/etc/a' }, messages: [] });
    await tick();
    expect(queue.pending().map((p) => p.id)).toEqual(['y']);
  });

  it('denies on abort, timeout, denyAll and supersede; snapshot is stable', async () => {
    vi.useFakeTimers();
    try {
      const queue = createApprovalQueue({ timeoutMs: 5000 });
      const ac = new AbortController();
      const aborted = queue.authorize({ id: 'a', tool: deleteFile, input: {}, messages: [], signal: ac.signal });
      const timed = queue.authorize({ id: 'b', tool: deleteFile, input: {}, messages: [] });
      const first = queue.authorize({ id: 'c', tool: deleteFile, input: {}, messages: [] });
      const second = queue.authorize({ id: 'c', tool: deleteFile, input: {}, messages: [] });
      await vi.advanceTimersByTimeAsync(0);
      expect(queue.pending()).toBe(queue.pending());
      expect(queue.pending().map((p) => p.id)).toEqual(['a', 'b', 'c']);
      ac.abort();
      expect(await aborted).toMatchObject({ allowed: false, reason: expect.stringMatching(/cancelled/) });
      expect(await first).toMatchObject({ allowed: false, reason: expect.stringMatching(/Superseded/) });
      await vi.advanceTimersByTimeAsync(5000);
      expect(await timed).toMatchObject({ allowed: false, reason: 'No decision within 5s.' });
      expect(await second).toMatchObject({ allowed: false });
      expect(queue.pending()).toEqual([]);
      expect(queue.approve('c')).toBe(false);

      const q2 = createApprovalQueue();
      const left = q2.authorize({ id: 'd', tool: deleteFile, input: {}, messages: [] });
      await vi.advanceTimersByTimeAsync(0);
      q2.denyAll('left the page');
      expect(await left).toEqual({ allowed: false, reason: 'left the page' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('an already-aborted signal is denied without queueing', async () => {
    const queue = createApprovalQueue();
    const ac = new AbortController();
    ac.abort();
    expect((await queue.authorize({ id: 'z', tool: deleteFile, input: {}, messages: [], signal: ac.signal })).allowed).toBe(false);
    expect(queue.pending()).toHaveLength(0);
  });
});

describe('undo stack', () => {
  it('withUndo records successful calls under the tool-call id and undoes them once', async () => {
    const stack = createUndoStack();
    const undone: string[] = [];
    const tool = withUndo(deleteFile, stack, { label: (i) => `Deleted ${i.path}`, undo: (i) => void undone.push(i.path) });
    const agent = new Agent({
      provider: scriptedProvider([[...toolCall('c9', 'delete_file', { path: 'b.txt' }), stop('tool_use')], [stop()]]),
      model: 't',
      tools: [tool],
      authorize: () => ({ allowed: true }),
    });
    await collect(agent.run({ message: 'go' }));
    expect(stack.entries()).toMatchObject([{ id: 'c9', label: 'Deleted b.txt', toolName: 'delete_file', status: 'available' }]);
    expect(await stack.undo('c9')).toBe(true);
    expect(await stack.undo('c9')).toBe(false);
    expect(undone).toEqual(['b.txt']);
    expect(stack.entries()[0].status).toBe('undone');
  });

  it('does not record failed calls; a failing undo can be retried', async () => {
    const stack = createUndoStack();
    const failing = withUndo({ ...deleteFile, execute: async () => Promise.reject(new Error('nope')) }, stack, { undo: () => {} });
    await expect(failing.execute({ path: 'x' }, { messages: [] })).rejects.toThrow('nope');
    expect(stack.entries()).toHaveLength(0);

    let attempts = 0;
    stack.push({ label: 'flaky', undo: () => { if (++attempts === 1) throw new Error('busy'); } });
    const id = stack.entries()[0].id;
    expect(await stack.undo(id)).toBe(false);
    expect(stack.entries()[0]).toMatchObject({ status: 'failed', error: { message: 'busy' } });
    expect(await stack.undo(id)).toBe(true);
  });

  it('keeps at most `limit` entries, newest first', () => {
    const stack = createUndoStack({ limit: 2 });
    for (const l of ['a', 'b', 'c']) stack.push({ label: l, undo: () => {} });
    expect(stack.entries().map((e) => e.label)).toEqual(['c', 'b']);
    stack.clear();
    expect(stack.entries()).toEqual([]);
  });
});

describe('buildTimeline / agentStatusFromEvents', () => {
  const events: AgentEvent[] = [
    { type: 'step_start', step: 0 },
    delta('Let me '),
    delta('look.') as AgentEvent,
    ...(toolCall('t1', 'read_file', { path: 'a' }) as AgentEvent[]),
    { type: 'tool_result', id: 't1', name: 'read_file', output: 'contents' },
    ...(toolCall('t2', 'delete_file', { path: 'a' }) as AgentEvent[]),
    { type: 'tool_error', id: 't2', name: 'delete_file', error: new ToolDeniedError('delete_file') },
    { type: 'step_start', step: 1 },
    delta('Done.') as AgentEvent,
    { type: 'done', reason: 'end_turn' },
  ];

  it('merges text deltas and tool lifecycles in order', () => {
    const t = buildTimeline(events);
    expect(t.map((e) => e.kind)).toEqual(['step', 'text', 'tool', 'tool', 'step', 'text', 'done']);
    expect(t[1]).toMatchObject({ text: 'Let me look.' });
    expect(t[2]).toMatchObject({ name: 'read_file', status: 'success', input: { path: 'a' }, output: 'contents' });
    expect(t[3]).toMatchObject({ name: 'delete_file', status: 'denied' });
    expect(new Set(t.map((e) => e.key)).size).toBe(t.length);
  });

  it('derives status', () => {
    expect(agentStatusFromEvents([])).toBe('idle');
    expect(agentStatusFromEvents([], { queued: true })).toBe('queued');
    expect(agentStatusFromEvents(events.slice(0, 4))).toBe('running');
    expect(agentStatusFromEvents(events.slice(0, 4), { pendingApprovals: 1 })).toBe('waiting');
    expect(agentStatusFromEvents(events)).toBe('completed');
    const abort = Object.assign(new Error('The operation was aborted'), { name: 'AbortError' });
    expect(agentStatusFromEvents([{ type: 'error', error: abort }, { type: 'done', reason: 'error' }])).toBe('cancelled');
    expect(agentStatusFromEvents([{ type: 'error', error: new Error('500') }, { type: 'done', reason: 'error' }])).toBe('error');
  });

  it('finds handoffs to sub-agents', () => {
    const t = buildTimeline([
      ...(toolCall('h1', 'researcher', { input: 'find papers' }) as AgentEvent[]),
      { type: 'tool_result', id: 'h1', name: 'researcher', output: 'three papers' },
      ...(toolCall('h2', 'read_file', {}) as AgentEvent[]),
    ]);
    expect(handoffsFromTimeline(t, ['researcher'])).toEqual([
      { id: 'h1', to: 'researcher', task: 'find papers', status: 'completed', result: 'three papers', error: undefined },
    ]);
    expect(handoffsFromTimeline(t, (n) => n === 'read_file')[0].status).toBe('in-progress');
  });
});

describe('diffLines', () => {
  it('produces a minimal line diff with line numbers', () => {
    const d = diffLines('a\nb\nc\nd', 'a\nB\nc\nd\ne');
    expect(d.map((l) => `${l.type[0]}${l.text}`)).toEqual(['ca', 'rb', 'aB', 'cc', 'cd', 'ae']);
    expect(d[2]).toMatchObject({ newLine: 2 });
    expect(d[4]).toMatchObject({ oldLine: 4, newLine: 4 });
    expect(diffStats(d)).toEqual({ added: 2, removed: 1 });
  });

  it('handles empty sides, CRLF and identical input', () => {
    expect(diffLines('', 'x').map((l) => l.type)).toEqual(['add']);
    expect(diffLines('x\r\ny', 'x\ny').every((l) => l.type === 'context')).toBe(true);
    expect(diffStats(diffLines('same', 'same'))).toEqual({ added: 0, removed: 0 });
  });

  it('falls back to replace-all for huge changed regions instead of hanging', () => {
    const a = Array.from({ length: 2000 }, (_, i) => `a${i}`).join('\n');
    const b = Array.from({ length: 2000 }, (_, i) => `b${i}`).join('\n');
    const started = Date.now();
    expect(diffStats(diffLines(a, b))).toEqual({ added: 2000, removed: 2000 });
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

describe('describeAgentError / format helpers', () => {
  it('classifies the runtime errors', () => {
    expect(describeAgentError(new ToolDeniedError('x')).kind).toBe('denied');
    expect(describeAgentError(new ToolInputValidationError('x', ['bad'])).kind).toBe('invalid-input');
    expect(describeAgentError(Object.assign(new Error('x'), { name: 'AbortError' })).kind).toBe('cancelled');
    expect(describeAgentError(Object.assign(new Error('x'), { status: 429 })).kind).toBe('rate-limit');
    expect(describeAgentError(new Error('HTTP 401 Unauthorized')).kind).toBe('auth');
    expect(describeAgentError(new Error('HTTP 503')).kind).toBe('network');
    expect(describeAgentError(new Error('weird')).kind).toBe('unknown');
    expect(describeAgentError(new ToolDeniedError('x')).retryable).toBe(false);
  });

  it('safeLinkHref allows only http(s), mailto and relative links', () => {
    expect(safeLinkHref('https://a.example/x')).toBe('https://a.example/x');
    expect(safeLinkHref('/docs')).toBe('/docs');
    expect(safeLinkHref('mailto:a@b.c')).toBe('mailto:a@b.c');
    for (const bad of ['javascript:alert(1)', 'java\nscript:alert(1)', ' JAVASCRIPT:x', 'data:text/html,x', 'vbscript:x', 'file:///etc', '']) {
      expect(safeLinkHref(bad)).toBeNull();
    }
  });

  it('safeFilename strips paths and reserved characters', () => {
    expect(safeFilename('../../etc/passwd')).toBe('passwd');
    expect(safeFilename('a<b>:c?.txt')).toBe('abc.txt');
    expect(safeFilename('...')).toBe('artifact.txt');
  });

  it('formatValue survives cycles and BigInt', () => {
    const o: Record<string, unknown> = { n: 1n };
    o.self = o;
    expect(formatValue(o)).toContain('[Circular]');
    expect(formatValue(o)).toContain('"1n"');
  });
});
