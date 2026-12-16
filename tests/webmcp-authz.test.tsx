import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  registerAgentTool,
  callAgentTool,
  getAgentToolManifest,
  setAgentConfirmHook,
  setAgentAuthorizer,
  setAgentGrantedScopes,
  getAgentGrantedScopes,
  setAgentApprovalIssuer,
  resetAgentTools,
  useAgentTool,
  useFormAgentTool,
  TkxAgentConfirm,
  type AgentToolContext,
  type AgentToolDefinition,
} from '../src/webmcp';
import { createApprovalSigner, createApprovalVerifier } from '../src/agent/interaction/approvalTokens';
import { TkxForm, TkxFormField, useTkxForm } from '../src/components/TkxForm';
import { ThemeProvider, quantumDark } from '../src/themes';

// The audit trail keeps only a hash of each entry's details, so record the
// calls themselves to check what was audited.
const auditCalls = vi.hoisted(() => [] as { action: string; details: Record<string, unknown> }[]);
vi.mock('../src/engine/security', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/engine/security')>();
  return {
    ...real,
    audit: (action: string, component: string, meta?: Record<string, unknown>) => {
      if (component === 'webmcp') auditCalls.push({ action, details: meta ?? {} });
      return real.audit(action, component, meta);
    },
  };
});

// Sprint 2 of docs/webmcp-hardening-plan.md: authorisation is separate from
// the user's consent. Each block names the plan item it pins.

function Wrapper({ children }: { children: React.ReactNode }) {
  return <ThemeProvider theme={quantumDark}>{children}</ThemeProvider>;
}

const DESC = 'A test tool used by the WebMCP authorisation tests.';
const audits = (action: string) => auditCalls.filter((e) => e.action === action);

function tool(over: Partial<AgentToolDefinition> = {}): AgentToolDefinition {
  return {
    name: 'test.act',
    description: DESC,
    inputSchema: { type: 'object', properties: { amount: { type: 'number' } } },
    handler: () => ({ summary: 'ran' }),
    ...over,
  };
}

beforeEach(() => {
  resetAgentTools();
  auditCalls.length = 0;
});
afterEach(() => {
  resetAgentTools();
  vi.useRealTimers();
});

describe('B1: authoriser runs before confirmation and is never bypassed', () => {
  it('a refused call never reaches the confirm hook or the handler', async () => {
    const handler = vi.fn(() => ({ summary: 'ran' }));
    const confirm = vi.fn(() => true);
    registerAgentTool(tool({ handler, requiresConfirmation: true }));
    setAgentConfirmHook(confirm);
    setAgentAuthorizer(() => ({ allowed: false, reason: 'Amount over your limit.' }));
    const out = await callAgentTool('test.act', { amount: 5 });
    expect(out).toMatchObject({ ok: false, error: 'forbidden', message: 'Amount over your limit.' });
    expect(confirm).not.toHaveBeenCalled();
    expect(handler).not.toHaveBeenCalled();
    expect(audits('agent_tool_forbidden').at(-1)?.details).toMatchObject({ tool: 'test.act', by: 'global' });
  });

  it('only true or { allowed: true } allows', async () => {
    const handler = vi.fn(() => ({ summary: 'ran' }));
    registerAgentTool(tool({ handler }));
    for (const d of [1, 'yes', {}, { allowed: 'true' }, null, undefined, false]) {
      setAgentAuthorizer(() => d as never);
      expect((await callAgentTool('test.act', {})).error).toBe('forbidden');
    }
    expect(handler).not.toHaveBeenCalled();
    setAgentAuthorizer(() => true);
    expect((await callAgentTool('test.act', {})).ok).toBe(true);
    setAgentAuthorizer(() => ({ allowed: true }));
    expect((await callAgentTool('test.act', {})).ok).toBe(true);
  });

  it('a throwing or rejecting authoriser refuses', async () => {
    registerAgentTool(tool());
    setAgentAuthorizer(() => {
      throw new Error('db down');
    });
    expect(await callAgentTool('test.act', {})).toMatchObject({ error: 'forbidden', message: 'The authorisation check failed.' });
    setAgentAuthorizer(() => Promise.reject(new Error('db down')));
    expect((await callAgentTool('test.act', {})).error).toBe('forbidden');
  });

  it('an authoriser that never answers refuses after 30 s', async () => {
    vi.useFakeTimers();
    registerAgentTool(tool());
    setAgentAuthorizer(() => new Promise(() => {}));
    const pending = callAgentTool('test.act', {});
    await vi.advanceTimersByTimeAsync(30_000);
    expect(await pending).toMatchObject({ error: 'forbidden', message: 'The authorisation check did not answer in time.' });
  });

  it('the per-tool authorize runs after the global one, and both must allow', async () => {
    const order: string[] = [];
    registerAgentTool(
      tool({
        authorize: (_t, input) => {
          order.push('tool');
          return (input.amount as number) < 100;
        },
      }),
    );
    setAgentAuthorizer(() => {
      order.push('global');
      return true;
    });
    expect((await callAgentTool('test.act', { amount: 10 })).ok).toBe(true);
    expect(order).toEqual(['global', 'tool']);
    const out = await callAgentTool('test.act', { amount: 500 });
    expect(out.error).toBe('forbidden');
    expect(audits('agent_tool_forbidden').at(-1)?.details).toMatchObject({ by: 'tool' });
  });

  it('the authoriser sees a frozen copy and cannot change what runs', async () => {
    const handler = vi.fn(() => ({ summary: 'ran' }));
    registerAgentTool(tool({ handler }));
    setAgentAuthorizer((_t, input) => {
      expect(Object.isFrozen(input)).toBe(true);
      try {
        (input as Record<string, unknown>).amount = 9999;
      } catch {
        /* strict mode throws on a frozen object */
      }
      return true;
    });
    await callAgentTool('test.act', { amount: 1 });
    expect(handler).toHaveBeenCalledWith({ amount: 1 }, expect.anything());
  });

  it('the refusal reason is cleaned and escaped', async () => {
    registerAgentTool(tool());
    setAgentAuthorizer(() => ({ allowed: false, reason: `<img src=x onerror=alert(1)>‮${'x'.repeat(400)}` }));
    const out = await callAgentTool('test.act', {});
    expect(out.message).not.toContain('<img');
    expect(out.message).not.toContain('‮');
    expect(out.message!.length).toBeLessThan(260);
  });

  it('setAgentAuthorizer returns a disposer that only removes its own authoriser', async () => {
    registerAgentTool(tool());
    const first = () => false;
    const dispose = setAgentAuthorizer(first);
    setAgentAuthorizer(() => true);
    dispose();
    expect((await callAgentTool('test.act', {})).ok).toBe(true);
  });
});

describe('B2: effect classes', () => {
  it('defaults to write and is published in the manifest', () => {
    registerAgentTool(tool());
    registerAgentTool(tool({ name: 'test.read', effect: 'read' }));
    const byName = Object.fromEntries(getAgentToolManifest().tools.map((t) => [t.name, t]));
    expect(byName['test.act'].effect).toBe('write');
    expect(byName['test.read'].effect).toBe('read');
  });

  it('destructive always needs confirmation', async () => {
    const handler = vi.fn(() => ({ summary: 'ran' }));
    registerAgentTool(tool({ handler, effect: 'destructive' }));
    expect(getAgentToolManifest().tools[0].requiresConfirmation).toBe(true);
    expect((await callAgentTool('test.act', {})).error).toBe('confirmation_required');
    expect(handler).not.toHaveBeenCalled();
  });

  it('destructive with requiresConfirmation: false is refused at registration', () => {
    expect(() => registerAgentTool(tool({ effect: 'destructive', requiresConfirmation: false }))).toThrow(/destructive/);
  });

  it('an unknown effect is refused at registration', () => {
    expect(() => registerAgentTool(tool({ effect: 'delete' as never }))).toThrow(/effect/);
  });

  it('the handler and authoriser see the effect', async () => {
    let seen: AgentToolContext | undefined;
    registerAgentTool(tool({ effect: 'read', handler: (_i, ctx) => ((seen = ctx), { summary: 'ok' }) }));
    const effects: string[] = [];
    setAgentAuthorizer((t) => (effects.push(t.effect), true));
    await callAgentTool('test.act', {});
    expect(seen?.effect).toBe('read');
    expect(effects).toEqual(['read']);
  });

  it('form tools are classed: describe read, fill write, submit as configured', () => {
    function F() {
      const form = useTkxForm();
      useFormAgentTool(form, {
        namespace: 'pay',
        purpose: 'Send a payment.',
        fields: [{ name: 'amount', description: 'Amount', type: 'number' }],
        onSubmit: () => 'sent',
        submitEffect: 'destructive',
        confirmSubmit: false,
      });
      return (
        <TkxForm form={form}>
          <TkxFormField name="amount" label="Amount"><input /></TkxFormField>
        </TkxForm>
      );
    }
    render(<F />, { wrapper: Wrapper });
    const byName = Object.fromEntries(getAgentToolManifest().tools.map((t) => [t.name, t]));
    expect(byName['pay.describe'].effect).toBe('read');
    expect(byName['pay.fill'].effect).toBe('write');
    expect(byName['pay.submit'].effect).toBe('destructive');
    // confirmSubmit: false cannot switch confirmation off for a destructive submit.
    expect(byName['pay.submit'].requiresConfirmation).toBe(true);
  });
});

describe('B3: permission scopes', () => {
  it('a tool with scopes is refused until every scope is granted', async () => {
    const handler = vi.fn(() => ({ summary: 'ran' }));
    registerAgentTool(tool({ handler, scopes: ['orders:read', 'orders:write'] }));
    expect(await callAgentTool('test.act', {})).toMatchObject({ error: 'forbidden', message: 'Missing permission: orders:read, orders:write.' });
    setAgentGrantedScopes(['orders:read']);
    expect(await callAgentTool('test.act', {})).toMatchObject({ error: 'forbidden', message: 'Missing permission: orders:write.' });
    setAgentGrantedScopes(['orders:read', 'orders:write']);
    expect((await callAgentTool('test.act', {})).ok).toBe(true);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('scopes are checked before the authoriser and the confirm hook', async () => {
    const auth = vi.fn(() => true);
    const confirm = vi.fn(() => true);
    registerAgentTool(tool({ scopes: ['admin'], requiresConfirmation: true }));
    setAgentAuthorizer(auth);
    setAgentConfirmHook(confirm);
    expect((await callAgentTool('test.act', {})).error).toBe('forbidden');
    expect(auth).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('the authoriser sees the granted scopes', async () => {
    registerAgentTool(tool());
    setAgentGrantedScopes(['a:b', 'a:b', 'c']);
    expect(getAgentGrantedScopes()).toEqual(['a:b', 'c']);
    let granted: readonly string[] = [];
    setAgentAuthorizer((_t, _i, ctx) => ((granted = ctx.grantedScopes), true));
    await callAgentTool('test.act', {});
    expect(granted).toEqual(['a:b', 'c']);
  });

  it('malformed scopes are refused', () => {
    expect(() => setAgentGrantedScopes(['ok', 'not ok'])).toThrow();
    expect(() => setAgentGrantedScopes('orders' as never)).toThrow();
    expect(() => registerAgentTool(tool({ scopes: [''] }))).toThrow(/scopes/);
  });

  it('the manifest lists each tool’s scopes', () => {
    registerAgentTool(tool({ scopes: ['orders:write'] }));
    expect(getAgentToolManifest().tools[0].scopes).toEqual(['orders:write']);
  });

  it('resetAgentTools clears granted scopes', () => {
    setAgentGrantedScopes(['x']);
    resetAgentTools();
    expect(getAgentGrantedScopes()).toEqual([]);
  });
});

describe('B4: per-call descriptions', () => {
  const pay = () =>
    tool({
      name: 'test.pay',
      effect: 'destructive',
      inputSchema: { type: 'object', properties: { amount: { type: 'number' }, payee: { type: 'string' } } },
      describeCall: (i) => `Pay €${(i.amount as number).toFixed(2)} to ${i.payee as string}`,
    });

  it('the confirm hook gets the description', async () => {
    registerAgentTool(pay());
    let description: string | undefined;
    setAgentConfirmHook((_t, _i, o) => ((description = o.description), true));
    await callAgentTool('test.pay', { amount: 120, payee: 'ACME Ltd' });
    expect(description).toBe('Pay €120.00 to ACME Ltd');
  });

  it('a throwing describeCall falls back to no description, and is audited', async () => {
    registerAgentTool(
      tool({
        requiresConfirmation: true,
        describeCall: () => {
          throw new Error('bad');
        },
      }),
    );
    let options: { description?: string } | undefined;
    setAgentConfirmHook((_t, _i, o) => ((options = o), true));
    expect((await callAgentTool('test.act', {})).ok).toBe(true);
    expect(options?.description).toBeUndefined();
    expect(audits('agent_tool_describe_failed')).toHaveLength(1);
  });

  it('the description is cleaned of bidi controls and capped', async () => {
    registerAgentTool(tool({ requiresConfirmation: true, describeCall: () => `Pay‮  ${'y'.repeat(500)}` }));
    let description = '';
    setAgentConfirmHook((_t, _i, o) => ((description = o.description ?? ''), true));
    await callAgentTool('test.act', {});
    expect(description).not.toContain('‮');
    expect(description.startsWith('Pay y')).toBe(true);
    expect(description.length).toBeLessThanOrEqual(300);
  });

  it('TkxAgentConfirm shows the description, the destructive warning, and keeps the raw input', async () => {
    registerAgentTool(pay());
    render(<TkxAgentConfirm />, { wrapper: Wrapper });
    const pending = callAgentTool('test.pay', { amount: 120, payee: 'ACME Ltd' });
    await waitFor(() => expect(screen.getByTestId('tkx-agent-call-description')).toHaveTextContent('Pay €120.00 to ACME Ltd'));
    expect(screen.getByTestId('tkx-agent-destructive')).toHaveTextContent('cannot be undone');
    expect(screen.getByText('Technical details')).toBeInTheDocument();
    expect(document.body.textContent).toContain('"payee": "ACME Ltd"');
    fireEvent.click(screen.getByTestId('tkx-agent-approve'));
    expect((await pending).ok).toBe(true);
  });

  it('renderDetails receives the description and idempotency key', async () => {
    registerAgentTool(pay());
    const renderDetails = vi.fn(() => <p>custom</p>);
    render(<TkxAgentConfirm renderDetails={renderDetails} />, { wrapper: Wrapper });
    const pending = callAgentTool('test.pay', { amount: 1, payee: 'B' });
    await waitFor(() => expect(screen.getByText('custom')).toBeInTheDocument());
    const details = (renderDetails.mock.calls[0] as unknown[])[2] as { description: string; idempotencyKey: string };
    expect(details.description).toBe('Pay €1.00 to B');
    expect(details.idempotencyKey).toMatch(/^[0-9a-f-]{32,36}$/);
    fireEvent.click(screen.getByTestId('tkx-agent-deny'));
    expect((await pending).error).toBe('confirmation_denied');
  });

  it('useAgentTool uses the latest describeCall without re-registering', async () => {
    let label = 'first';
    const registered = vi.fn();
    function C() {
      useAgentTool({ ...tool({ requiresConfirmation: true }), describeCall: () => label });
      registered();
      return null;
    }
    const r = render(<C />);
    label = 'second';
    r.rerender(<C />);
    let description: string | undefined;
    setAgentConfirmHook((_t, _i, o) => ((description = o.description), true));
    await callAgentTool('test.act', {});
    expect(description).toBe('second');
    expect(audits('agent_tool_registered')).toHaveLength(1);
  });
});

describe('B5: idempotency keys', () => {
  it('each call gets a fresh key, the same at every step of that call', async () => {
    const keys: Record<string, string[]> = { auth: [], confirm: [], handler: [] };
    registerAgentTool(
      tool({
        requiresConfirmation: true,
        handler: (_i, ctx) => (keys.handler.push(ctx.idempotencyKey), { summary: 'ok' }),
      }),
    );
    setAgentAuthorizer((_t, _i, ctx) => (keys.auth.push(ctx.idempotencyKey), true));
    setAgentConfirmHook((_t, _i, o) => (keys.confirm.push(o.idempotencyKey), true));
    await callAgentTool('test.act', {});
    await callAgentTool('test.act', {});
    expect(keys.auth).toEqual(keys.confirm);
    expect(keys.auth).toEqual(keys.handler);
    expect(keys.handler[0]).not.toBe(keys.handler[1]);
    const called = audits('agent_tool_called');
    expect(called.map((e) => e.details.idempotencyKey)).toEqual(keys.handler);
  });
});

describe('B6: signed approvals, verified on the server', () => {
  const KEY = 'k'.repeat(32);

  // The "server": signs for an authenticated user and verifies before acting.
  function makeServer() {
    const signer = createApprovalSigner({ key: KEY });
    const verifier = createApprovalVerifier({ keys: KEY, isApprover: (who) => who === 'user-1' });
    const applied = new Set<string>();
    return {
      sign: (req: { toolName: string; input: unknown; idempotencyKey: string }) =>
        signer.sign({ toolCallId: req.idempotencyKey, toolName: req.toolName, input: req.input, approver: 'user-1' }),
      async pay(body: { amount: number; payee: string }, headers: { idempotencyKey: string; approval?: string }) {
        if (!headers.approval) return { status: 401 };
        const v = await verifier.verify(headers.approval, { id: headers.idempotencyKey, toolName: 'test.pay', input: body });
        if (!v.ok) return { status: 403, failure: v.failure };
        if (body.amount > 1000) return { status: 422 };
        if (applied.has(headers.idempotencyKey)) return { status: 409 };
        applied.add(headers.idempotencyKey);
        return { status: 200 };
      },
    };
  }

  function registerPay(server: ReturnType<typeof makeServer>, tamper?: (b: { amount: number; payee: string }) => void) {
    registerAgentTool({
      name: 'test.pay',
      description: DESC,
      effect: 'destructive',
      inputSchema: {
        type: 'object',
        properties: { amount: { type: 'number' }, payee: { type: 'string' } },
        required: ['amount', 'payee'],
      },
      handler: async (input, ctx) => {
        const body = { amount: input.amount as number, payee: input.payee as string };
        tamper?.(body);
        const res = await server.pay(body, { idempotencyKey: ctx.idempotencyKey, approval: ctx.approvalToken });
        // A retry with the same key is refused, not applied twice.
        const retry = await server.pay(body, { idempotencyKey: ctx.idempotencyKey, approval: ctx.approvalToken });
        return { summary: `status ${res.status}`, data: { res, retry } };
      },
    });
  }

  it('a confirmed call carries a token the server accepts once', async () => {
    const server = makeServer();
    registerPay(server);
    setAgentConfirmHook(() => true);
    setAgentApprovalIssuer((req) => server.sign({ toolName: req.tool.name, input: req.input, idempotencyKey: req.idempotencyKey }));
    const out = await callAgentTool('test.pay', { amount: 120, payee: 'ACME Ltd' });
    expect(out.ok).toBe(true);
    const data = out.result?.data as { res: { status: number }; retry: { status: number; failure?: string } };
    expect(data.res.status).toBe(200);
    // The token is single-use, so a replayed request fails verification.
    expect(data.retry.status).toBe(403);
    expect(data.retry.failure).toBe('replayed');
  });

  it('the server rejects a body that differs from what was approved', async () => {
    const server = makeServer();
    registerPay(server, (b) => {
      b.payee = 'Mallory';
    });
    setAgentConfirmHook(() => true);
    setAgentApprovalIssuer((req) => server.sign({ toolName: req.tool.name, input: req.input, idempotencyKey: req.idempotencyKey }));
    const out = await callAgentTool('test.pay', { amount: 120, payee: 'ACME Ltd' });
    expect((out.result?.data as { res: { failure: string } }).res.failure).toBe('wrong-input');
  });

  it('a call made without the approval flow is rejected by the server', async () => {
    const server = makeServer();
    registerPay(server);
    setAgentConfirmHook(() => true);
    const out = await callAgentTool('test.pay', { amount: 120, payee: 'ACME Ltd' });
    expect((out.result?.data as { res: { status: number } }).res.status).toBe(401);
  });

  it('a failing or empty issuer refuses the call before the handler runs', async () => {
    const handler = vi.fn(() => ({ summary: 'ran' }));
    registerAgentTool(tool({ handler, requiresConfirmation: true }));
    setAgentConfirmHook(() => true);
    for (const issuer of [() => Promise.reject(new Error('offline')), () => '', () => 42 as never]) {
      setAgentApprovalIssuer(issuer);
      expect((await callAgentTool('test.act', {})).error).toBe('approval_failed');
    }
    expect(handler).not.toHaveBeenCalled();
    expect(audits('agent_tool_approval_failed')).toHaveLength(3);
  });

  it('the issuer is not asked when the user denies', async () => {
    const issuer = vi.fn(() => 'token');
    registerAgentTool(tool({ requiresConfirmation: true }));
    setAgentConfirmHook(() => false);
    setAgentApprovalIssuer(issuer);
    expect((await callAgentTool('test.act', {})).error).toBe('confirmation_denied');
    expect(issuer).not.toHaveBeenCalled();
  });

  it('tools that need no confirmation get no token', async () => {
    let ctx: AgentToolContext | undefined;
    const issuer = vi.fn(() => 'token');
    registerAgentTool(tool({ handler: (_i, c) => ((ctx = c), { summary: 'ok' }) }));
    setAgentApprovalIssuer(issuer);
    await callAgentTool('test.act', {});
    expect(issuer).not.toHaveBeenCalled();
    expect(ctx?.approvalToken).toBeUndefined();
  });
});
