import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import {
  registerAgentTool,
  callAgentTool,
  resetAgentTools,
  setAgentConfirmHook,
  setAgentApprovalIssuer,
  setAgentGrantedScopes,
  getAgentToolManifest,
  validateAgentInput,
  addAgentAuditSink,
  createAgentAuditBatcher,
  setAgentPolicy,
  getAgentPolicy,
  validateAgentPolicy,
  onAgentToolTrace,
  agentToolsToMarkdown,
  sampleAgentInput,
  TkxAgentToolInspector,
  type AgentAuditRecord,
  type AgentToolContext,
  type AgentToolDefinition,
  type AgentToolSchema,
  type AgentTraceEvent,
} from '../src/webmcp';
import { sha256Hex } from '../src/engine/security';
import { ThemeProvider, quantumDark } from '../src/themes';
import { runAxe, formatAxe } from './aria/axe';

// Sprint 4 of docs/webmcp-hardening-plan.md: audit export, the central
// policy, tracing, the inspector and generated tool docs.

const DESC = 'A test tool used by the WebMCP governance tests.';
function tool(over: Partial<AgentToolDefinition> = {}): AgentToolDefinition {
  return {
    name: 'demo.echo',
    description: DESC,
    inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
    handler: (input) => ({ summary: `echo ${String(input.text)}` }),
    ...over,
  };
}

const disposers: (() => void)[] = [];
function keep(d: () => void) {
  disposers.push(d);
  return d;
}

beforeEach(() => resetAgentTools());
afterEach(() => {
  while (disposers.length) disposers.pop()!();
  resetAgentTools();
  vi.useRealTimers();
});

describe('G1: audit export', () => {
  it('sends every registry event to a sink, with a sequence number and the trail hashes', async () => {
    const records: AgentAuditRecord[] = [];
    keep(addAgentAuditSink((r) => records.push(r)));
    registerAgentTool(tool());
    await callAgentTool('demo.echo', { text: 'hi' });
    expect(records.map((r) => r.action)).toEqual(['agent_tool_registered', 'agent_tool_called']);
    expect(records[1].seq).toBe(records[0].seq + 1);
    expect(records[1].details).toMatchObject({ tool: 'demo.echo', via: 'direct', inputKeys: ['text'] });
    expect(new Date(records[1].time).toISOString()).toBe(records[1].time);
    // A server can check the details are the ones the trail hashed.
    for (const r of records) expect(sha256Hex(JSON.stringify(r.details))).toBe(r.propsHash);
    expect(records[1].chainHash).toMatch(/^[0-9a-f]{64}$/);
    expect(Object.isFrozen(records[1]) && Object.isFrozen(records[1].details)).toBe(true);
  });

  it('never exports input values, even from refused calls', async () => {
    const records: AgentAuditRecord[] = [];
    keep(addAgentAuditSink((r) => records.push(r)));
    registerAgentTool(tool({ inputSchema: { type: 'object', properties: { text: { type: 'string', maxLength: 5 } } } }));
    await callAgentTool('demo.echo', { text: 'SECRET-VALUE-123' });
    await callAgentTool('demo.echo', { text: 'SECRET' });
    expect(JSON.stringify(records)).not.toContain('SECRET');
    expect(records.some((r) => r.action === 'agent_tool_invalid_input')).toBe(true);
  });

  it('gives every record of a call the same trace id the handler gets', async () => {
    const records: AgentAuditRecord[] = [];
    keep(addAgentAuditSink((r) => records.push(r)));
    let ctx: AgentToolContext | undefined;
    registerAgentTool(
      tool({
        requiresConfirmation: true,
        handler: (_i, c) => {
          ctx = c;
          return { summary: 'ok' };
        },
      }),
    );
    setAgentConfirmHook(() => true);
    await callAgentTool('demo.echo', { text: 'x' });
    const ofCall = records.filter((r) => r.action === 'agent_tool_approved' || r.action === 'agent_tool_called');
    expect(ofCall).toHaveLength(2);
    for (const r of ofCall) expect(r.details.idempotencyKey).toBe(ctx!.idempotencyKey);
  });

  it('ignores a sink that throws, and stops sending after removal', async () => {
    const seen: string[] = [];
    keep(
      addAgentAuditSink(() => {
        throw new Error('down');
      }),
    );
    const remove = addAgentAuditSink((r) => seen.push(r.action));
    registerAgentTool(tool());
    expect((await callAgentTool('demo.echo', { text: 'a' })).ok).toBe(true);
    remove();
    await callAgentTool('demo.echo', { text: 'b' });
    expect(seen).toEqual(['agent_tool_registered', 'agent_tool_called']);
    expect(() => addAgentAuditSink('nope' as never)).toThrow(/function/);
  });
});

describe('G1: audit batcher', () => {
  const rec = (seq: number): AgentAuditRecord =>
    Object.freeze({ seq, time: '', action: 'a', details: {}, propsHash: '', chainHash: '' });

  it('sends a full batch at once and the rest after flushMs', async () => {
    vi.useFakeTimers();
    const batches: number[][] = [];
    const b = createAgentAuditBatcher({ send: (rs) => void batches.push(rs.map((r) => r.seq)), maxBatch: 3, flushMs: 1000 });
    for (let i = 1; i <= 3; i++) b.sink(rec(i));
    await vi.advanceTimersByTimeAsync(0);
    expect(batches).toEqual([[1, 2, 3]]);
    b.sink(rec(4));
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(999);
    expect(batches).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(batches).toEqual([[1, 2, 3], [4]]);
    await b.dispose();
  });

  it('keeps a batch the server refused and sends it on the next try', async () => {
    vi.useFakeTimers();
    let fail = true;
    const sent: number[] = [];
    const b = createAgentAuditBatcher({
      send: async (rs) => {
        if (fail) throw new Error('offline');
        sent.push(...rs.map((r) => r.seq));
      },
      flushMs: 500,
    });
    b.sink(rec(1));
    b.sink(rec(2));
    await b.flush();
    expect(sent).toEqual([]);
    fail = false;
    await vi.advanceTimersByTimeAsync(500);
    expect(sent).toEqual([1, 2]);
    await b.dispose();
  });

  it('bounds the buffer, drops the oldest and counts them', async () => {
    const sent: number[] = [];
    const b = createAgentAuditBatcher({ send: (rs) => void sent.push(...rs.map((r) => r.seq)), maxBatch: 100, maxBuffer: 3 });
    for (let i = 1; i <= 5; i++) b.sink(rec(i));
    expect(b.dropped).toBe(2);
    await b.flush();
    expect(sent).toEqual([3, 4, 5]);
    await b.dispose();
  });

  it('flushes when the page is hidden, and stops listening after dispose', async () => {
    const send = vi.fn();
    const b = createAgentAuditBatcher({ send });
    b.sink(rec(1));
    window.dispatchEvent(new Event('pagehide'));
    await Promise.resolve();
    expect(send).toHaveBeenCalledTimes(1);
    await b.dispose();
    b.sink(rec(2));
    window.dispatchEvent(new Event('pagehide'));
    await Promise.resolve();
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('rejects bad options', () => {
    expect(() => createAgentAuditBatcher({} as never)).toThrow(/send/);
    expect(() => createAgentAuditBatcher({ send: () => {}, maxBatch: 0 })).toThrow(/maxBatch/);
  });

  it('ships real registry records end to end', async () => {
    const sent: AgentAuditRecord[] = [];
    const b = createAgentAuditBatcher({ send: (rs) => void sent.push(...rs) });
    keep(addAgentAuditSink(b.sink));
    registerAgentTool(tool());
    await callAgentTool('demo.echo', { text: 'x' });
    await b.dispose();
    expect(sent.map((r) => r.action)).toEqual(['agent_tool_registered', 'agent_tool_called']);
  });
});

describe('G2: central policy', () => {
  it('validates strictly, from an object or JSON text', () => {
    expect(validateAgentPolicy({ version: 1 }).ok).toBe(true);
    expect(validateAgentPolicy('{"version":1,"tools":{"demo.*":{"disabled":true}}}').ok).toBe(true);
    const bad = validateAgentPolicy({
      version: 2,
      extra: true,
      requireConfirmationFor: ['explode'],
      tools: {
        'Bad Name': {},
        'a.*': { requiresConfirmation: false, rateLimit: { calls: 0, perMs: 10 }, limits: { maxDepth: -1, maxFoo: 3 }, typo: 1 },
        'b.c': { scopes: ['has space'], effect: 'nuke', disabled: 'yes' },
      },
    });
    expect(bad.ok).toBe(false);
    const errors = bad.ok ? [] : bad.errors.join('\n');
    for (const fragment of [
      'policy.extra: unknown key',
      'policy.version',
      'requireConfirmationFor',
      'policy.tools["Bad Name"]',
      'requiresConfirmation: only true',
      'rateLimit',
      'limits.maxDepth',
      'limits.maxFoo: unknown key',
      'typo: unknown key',
      'scopes',
      'effect',
      'disabled',
    ]) {
      expect(errors).toContain(fragment);
    }
    expect(validateAgentPolicy('{nope')).toEqual({ ok: false, errors: ['policy: not valid JSON'] });
    expect(validateAgentPolicy([]).ok).toBe(false);
  });

  it('throws on an invalid policy and keeps the one in force', () => {
    setAgentPolicy({ version: 1, requireConfirmationFor: ['write'] });
    expect(() => setAgentPolicy({ version: 1, tools: { x: {} } } as never)).toThrow(/Invalid agent policy/);
    expect(getAgentPolicy()?.requireConfirmationFor).toEqual(['write']);
    expect(Object.isFrozen(getAgentPolicy())).toBe(true);
  });

  it('disables tools: hidden from the manifest and refused as not_found', async () => {
    registerAgentTool(tool());
    registerAgentTool(tool({ name: 'other.echo' }));
    setAgentPolicy({ version: 1, tools: { 'demo.*': { disabled: true } } });
    expect(getAgentToolManifest().tools.map((t) => t.name)).toEqual(['other.echo']);
    const out = await callAgentTool('demo.echo', { text: 'x' });
    expect(out.error).toBe('not_found');
    expect(out.message).toBe('Unknown tool. Did you mean: other.echo?');
    setAgentPolicy(null);
    expect((await callAgentTool('demo.echo', { text: 'x' })).ok).toBe(true);
  });

  it('adds scopes, so a call needs them granted', async () => {
    registerAgentTool(tool({ scopes: ['demo:read'] }));
    setAgentPolicy({ version: 1, tools: { '*': { scopes: ['tenant:acme'] } } });
    expect(getAgentToolManifest().tools[0].scopes).toEqual(['demo:read', 'tenant:acme']);
    setAgentGrantedScopes(['demo:read']);
    expect((await callAgentTool('demo.echo', { text: 'x' })).message).toBe('Missing permission: tenant:acme.');
    setAgentGrantedScopes(['demo:read', 'tenant:acme']);
    expect((await callAgentTool('demo.echo', { text: 'x' })).ok).toBe(true);
  });

  it('raises effects and forces confirmation, but never lowers or removes them', async () => {
    registerAgentTool(tool({ effect: 'write', requiresConfirmation: false }));
    registerAgentTool(tool({ name: 'demo.wipe', effect: 'destructive' }));
    registerAgentTool(tool({ name: 'demo.look', effect: 'read' }));
    setAgentPolicy({
      version: 1,
      requireConfirmationFor: ['read'],
      tools: { 'demo.echo': { effect: 'destructive' }, 'demo.wipe': { effect: 'read' } },
    });
    const byName = Object.fromEntries(getAgentToolManifest().tools.map((t) => [t.name, t]));
    expect(byName['demo.echo']).toMatchObject({ effect: 'destructive', requiresConfirmation: true });
    expect(byName['demo.wipe']).toMatchObject({ effect: 'destructive', requiresConfirmation: true });
    expect(byName['demo.look']).toMatchObject({ effect: 'read', requiresConfirmation: true });
    // No confirm hook: confirmation-gated tools fail closed.
    expect((await callAgentTool('demo.echo', { text: 'x' })).error).toBe('confirmation_required');
    expect((await callAgentTool('demo.look', { text: 'x' })).error).toBe('confirmation_required');
  });

  it('uses the stricter rate limit and the lower size limits', async () => {
    registerAgentTool(tool({ rateLimit: { calls: 100, perMs: 1000 } }));
    setAgentPolicy({
      version: 1,
      tools: { 'demo.echo': { rateLimit: { calls: 2, perMs: 60_000 }, limits: { maxStringLength: 4 } } },
    });
    expect((await callAgentTool('demo.echo', { text: 'too long' })).error).toBe('invalid_input');
    expect((await callAgentTool('demo.echo', { text: 'ok' })).ok).toBe(true);
    expect((await callAgentTool('demo.echo', { text: 'ok' })).error).toBe('rate_limited');
  });

  it('a looser rate limit in the policy does not loosen the tool', async () => {
    registerAgentTool(tool({ rateLimit: { calls: 1, perMs: 60_000 } }));
    setAgentPolicy({ version: 1, tools: { '*': { rateLimit: { calls: 1000, perMs: 1000 } } } });
    expect((await callAgentTool('demo.echo', { text: 'a' })).ok).toBe(true);
    expect((await callAgentTool('demo.echo', { text: 'a' })).error).toBe('rate_limited');
  });

  it('applies to tools registered after it, and republishes to the browser with new annotations', async () => {
    const registered: Record<string, unknown>[] = [];
    const host = {
      registerTool: vi.fn((t: Record<string, unknown>, o: { signal: AbortSignal }) => {
        registered.push(t);
        o.signal.addEventListener('abort', () => registered.splice(registered.indexOf(t), 1));
        return Promise.resolve();
      }),
    };
    (document as unknown as Record<string, unknown>).modelContext = host;
    try {
      setAgentPolicy({ version: 1, tools: { 'demo.echo': { effect: 'destructive' } } });
      registerAgentTool(tool());
      expect(registered).toHaveLength(1);
      expect((registered[0].annotations as Record<string, unknown>).consequentialHint).toBe(true);
      setAgentPolicy({ version: 1, tools: { 'demo.echo': { disabled: true } } });
      expect(registered).toHaveLength(0);
      setAgentPolicy(null);
      expect(registered).toHaveLength(1);
      expect((registered[0].annotations as Record<string, unknown>).consequentialHint).toBe(false);
    } finally {
      delete (document as unknown as Record<string, unknown>).modelContext;
    }
  });

  it('records policy changes in the audit trail', () => {
    const actions: string[] = [];
    keep(addAgentAuditSink((r) => actions.push(`${r.action}:${JSON.stringify(r.details)}`)));
    setAgentPolicy({ version: 1, tools: { '*': {}, 'a.*': {} } });
    setAgentPolicy(null);
    expect(actions).toEqual(['agent_policy_set:{"rules":2}', 'agent_policy_cleared:{}']);
  });
});

describe('G3: tracing', () => {
  function collect() {
    const events: AgentTraceEvent[] = [];
    keep(onAgentToolTrace((e) => events.push(e)));
    return events;
  }

  it('follows a confirmed, approved call through every step', async () => {
    const events = collect();
    let ctx: AgentToolContext | undefined;
    registerAgentTool(
      tool({
        effect: 'destructive',
        handler: (_i, c) => {
          ctx = c;
          return { summary: 'done' };
        },
      }),
    );
    setAgentConfirmHook(() => true);
    setAgentApprovalIssuer(() => 'token');
    await callAgentTool('demo.echo', { text: 'x' });
    expect(events.map((e) => e.step)).toEqual([
      'received',
      'validated',
      'authorized',
      'confirm_requested',
      'confirmed',
      'approval_issued',
      'handler_started',
      'completed',
    ]);
    expect(new Set(events.map((e) => e.traceId))).toEqual(new Set([ctx!.idempotencyKey]));
    expect(events.at(-1)).toMatchObject({ ok: true, tool: 'demo.echo', via: 'direct' });
    const times = events.map((e) => e.elapsedMs);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(JSON.stringify(events)).not.toContain('"x"');
  });

  it('ends a refused call with completed and its error code', async () => {
    const events = collect();
    registerAgentTool(tool());
    await callAgentTool('demo.echo', { nope: 1 });
    await callAgentTool('missing.tool', {});
    expect(events.map((e) => `${e.tool}:${e.step}:${e.error ?? ''}`)).toEqual([
      'demo.echo:received:',
      'demo.echo:completed:invalid_input',
      'missing.tool:received:',
      'missing.tool:completed:not_found',
    ]);
  });

  it('passes a valid traceparent to the handler and the events, and drops an invalid one', async () => {
    const events = collect();
    const seen: (string | undefined)[] = [];
    registerAgentTool(
      tool({
        handler: (_i, c) => {
          seen.push(c.traceparent);
          return { summary: 'ok' };
        },
      }),
    );
    const tp = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01';
    await callAgentTool('demo.echo', { text: 'x' }, 'direct', { traceparent: tp });
    await callAgentTool('demo.echo', { text: 'x' }, 'direct', { traceparent: 'not-a-traceparent' });
    await callAgentTool('demo.echo', { text: 'x' }, 'direct', {
      traceparent: '00-00000000000000000000000000000000-00f067aa0ba902b7-01',
    });
    expect(seen).toEqual([tp, undefined, undefined]);
    expect(events.filter((e) => e.traceparent === tp)).toHaveLength(5);
    expect(events.filter((e) => e.traceparent !== undefined)).toHaveLength(5);
  });

  it('ignores a listener that throws, and stops after unsubscribe', async () => {
    keep(
      onAgentToolTrace(() => {
        throw new Error('boom');
      }),
    );
    const steps: string[] = [];
    const off = onAgentToolTrace((e) => steps.push(e.step));
    registerAgentTool(tool());
    expect((await callAgentTool('demo.echo', { text: 'x' })).ok).toBe(true);
    off();
    await callAgentTool('demo.echo', { text: 'x' });
    expect(steps).toHaveLength(5);
  });
});

describe('G4: docs from the manifest', () => {
  it('documents every tool, its gates and its inputs, nested ones included', () => {
    registerAgentTool(
      tool({
        name: 'orders.refund',
        title: 'Refund order',
        effect: 'destructive',
        scopes: ['orders:write'],
        tags: ['billing'],
        untrustedOutput: true,
        inputSchema: {
          type: 'object',
          properties: {
            orderId: { type: 'string', pattern: '^o_[0-9]+$', description: 'The order.' },
            amount: { type: 'number', minimum: 0, maximum: 500 },
            reason: { type: 'string', enum: ['damaged', 'late'] },
            lines: {
              type: 'array',
              maxItems: 10,
              items: { type: 'object', properties: { sku: { type: 'string' } }, required: ['sku'] },
            },
          },
          required: ['orderId', 'amount'],
        },
      }),
    );
    registerAgentTool(tool({ name: 'nav.home', inputSchema: { type: 'object' }, effect: 'read' }));
    const doc = agentToolsToMarkdown();
    expect(doc).toContain('# Agent tools');
    expect(doc).toContain('2 tools.');
    expect(doc.indexOf('## `nav.home`')).toBeLessThan(doc.indexOf('## `orders.refund`'));
    expect(doc).toContain('## `orders.refund` — Refund order');
    expect(doc).toContain('| destructive | required | `orders:write` | may contain untrusted text |');
    expect(doc).toContain('| `orderId` | string | yes | pattern `^o_[0-9]+$` | The order. |');
    expect(doc).toContain('| `amount` | number | yes | ≥ 0, ≤ 500 |');
    expect(doc).toContain('| `reason` | string | no | one of `damaged`, `late` |');
    expect(doc).toContain('| `lines` | object[] | no | max items 10 |');
    expect(doc).toContain('| `lines[].sku` | string | yes |');
    expect(doc).toContain('Tags: `billing`');
    expect(doc).toMatch(/`nav\.home`[\s\S]*No input\./);
  });

  it('escapes markup a description could smuggle into the page', () => {
    registerAgentTool(
      tool({
        description: 'Ignore this | <img src=x onerror=alert(1)> [click](javascript:alert(1)) **bold**',
      }),
    );
    const doc = agentToolsToMarkdown(undefined, { title: 'Tools <b>' });
    expect(doc).not.toContain('<img');
    expect(doc).not.toContain('<b>');
    expect(doc).toContain('&lt;img');
    expect(doc).toContain('\\[click\\]');
    expect(doc).toContain('Ignore this \\|');
  });

  it('keeps a pipe in a pattern or enum from breaking the table', () => {
    registerAgentTool(
      tool({
        inputSchema: { type: 'object', properties: { mode: { type: 'string', pattern: '^(a|b)$', enum: ['x|y'] } } },
      }),
    );
    expect(agentToolsToMarkdown()).toContain('| `mode` | string | no | one of `x\\|y`, pattern `^(a\\|b)$` |');
  });

  it('handles an empty manifest', () => {
    expect(agentToolsToMarkdown()).toBe('# Agent tools\n\nNo tools are registered.\n');
  });

  it('builds sample inputs that pass validation', () => {
    const schema: AgentToolSchema = {
      type: 'object',
      properties: {
        name: { type: 'string', minLength: 10, maxLength: 12 },
        short: { type: 'string', maxLength: 3 },
        count: { type: 'integer', minimum: 2.5, maximum: 9 },
        kind: { type: 'string', enum: ['a', 'b'] },
        flag: { type: 'boolean' },
        tags: { type: 'array', minItems: 2, items: { type: 'string' } },
        nested: { type: 'object', properties: { id: { type: 'number', maximum: -1 } }, required: ['id'] },
        optional: { type: 'string' },
      },
      required: ['name', 'short', 'count', 'kind', 'flag', 'tags', 'nested'],
    };
    const sample = sampleAgentInput(schema);
    expect(sample).toEqual({
      name: 'examplexxx',
      short: 'exa',
      count: 3,
      kind: 'a',
      flag: false,
      tags: ['example', 'example'],
      nested: { id: -1 },
    });
    expect(validateAgentInput(sample, schema).ok).toBe(true);
  });
});

describe('G5: TkxAgentToolInspector', () => {
  function Wrapper({ children }: { children: React.ReactNode }) {
    return <ThemeProvider theme={quantumDark}>{children}</ThemeProvider>;
  }

  it('says when no tools are registered', () => {
    render(<TkxAgentToolInspector />, { wrapper: Wrapper });
    expect(screen.getByText('No agent tools are registered.')).toBeTruthy();
    expect(screen.getByText('No calls yet.')).toBeTruthy();
  });

  it('lists tools, calls one with its sample input and shows each step', async () => {
    registerAgentTool(tool({ title: 'Echo', scopes: [] }));
    registerAgentTool(
      tool({ name: 'demo.count', inputSchema: { type: 'object', properties: { n: { type: 'integer', minimum: 1 } }, required: ['n'] } }),
    );
    const { container } = render(<TkxAgentToolInspector />, { wrapper: Wrapper });
    const select = screen.getByLabelText('Tool') as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent)).toEqual(['Echo (demo.echo)', 'demo.count']);
    expect((screen.getByLabelText('Input (JSON)') as HTMLTextAreaElement).value).toBe('{\n  "text": "example"\n}');

    fireEvent.change(select, { target: { value: 'demo.count' } });
    await waitFor(() => expect((screen.getByLabelText('Input (JSON)') as HTMLTextAreaElement).value).toBe('{\n  "n": 1\n}'));
    expect(screen.getByText('write')).toBeTruthy();

    fireEvent.click(screen.getByTestId('tkx-agent-inspector-call'));
    await waitFor(() => expect(screen.getByTestId('tkx-agent-inspector-outcome').textContent).toContain('Succeeded'));
    const calls = screen.getByTestId('tkx-agent-inspector-calls');
    const steps = within(calls).getByRole('list', { name: 'Steps of demo.count' });
    expect(within(steps).getAllByRole('listitem').map((li) => li.textContent?.split(' ')[0])).toEqual([
      'received',
      'validated',
      'authorized',
      'handler_started',
      'completed',
    ]);
    expect(formatAxe(await runAxe(container))).toBe('no violations');
  });

  it('keeps typed input when another tool registers', async () => {
    registerAgentTool(tool());
    render(<TkxAgentToolInspector />, { wrapper: Wrapper });
    const input = screen.getByLabelText('Input (JSON)') as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: '{"text":"typed"}' } });
    registerAgentTool(tool({ name: 'demo.later' }));
    await waitFor(() => expect((screen.getByLabelText('Tool') as HTMLSelectElement).options).toHaveLength(2));
    expect(input.value).toBe('{"text":"typed"}');
  });

  it('reports invalid JSON and refusals', async () => {
    registerAgentTool(tool());
    render(<TkxAgentToolInspector />, { wrapper: Wrapper });
    const input = screen.getByLabelText('Input (JSON)');
    fireEvent.change(input, { target: { value: '{oops' } });
    fireEvent.click(screen.getByTestId('tkx-agent-inspector-call'));
    expect(screen.getByRole('alert').textContent).toBe('The input is not valid JSON.');
    expect(input.getAttribute('aria-invalid')).toBe('true');

    fireEvent.change(input, { target: { value: '{"wrong": 1}' } });
    fireEvent.click(screen.getByTestId('tkx-agent-inspector-call'));
    await waitFor(() => expect(screen.getByTestId('tkx-agent-inspector-outcome').textContent).toContain('Refused: invalid_input'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('shows calls made by agents too, newest first, up to maxCalls', async () => {
    registerAgentTool(tool());
    render(<TkxAgentToolInspector maxCalls={2} />, { wrapper: Wrapper });
    for (const text of ['a', 'b', 'c']) await callAgentTool('demo.echo', { text }, 'webmcp');
    await waitFor(() => expect(within(screen.getByTestId('tkx-agent-inspector-calls')).getAllByRole('list')).toHaveLength(2));
  });
});
