import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useEffect } from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import {
  registerAgentTool,
  callAgentTool,
  validateAgentInput,
  getAgentToolManifest,
  setAgentConfirmHook,
  setAgentConfirmTimeout,
  resetAgentTools,
  useFormAgentTool,
  TkxAgentConfirm,
  DEFAULT_AGENT_TOOL_LIMITS,
  type AgentToolSchema,
} from '../src/webmcp';
import { TkxForm, TkxFormField, useTkxForm, type FormInstance } from '../src/components/TkxForm';
import { ThemeProvider, quantumDark } from '../src/themes';
import { getAuditLog } from '../src/engine/security';

// Regression tests for the WebMCP source audit of v5.1.0 (Sprint 1 of
// docs/webmcp-hardening-plan.md). Each block names the finding it pins.

function Wrapper({ children }: { children: React.ReactNode }) {
  return <ThemeProvider theme={quantumDark}>{children}</ThemeProvider>;
}

const DESC = 'A test tool used by the WebMCP hardening regression tests.';

beforeEach(() => resetAgentTools());
afterEach(() => resetAgentTools());

describe('A1: form describe returns only declared, readable fields', () => {
  let formRef: FormInstance | null = null;
  function Signup() {
    const form = useTkxForm();
    formRef = form;
    useFormAgentTool(form, {
      namespace: 'signup',
      purpose: 'Create an account.',
      fields: [
        { name: 'email', description: 'Email address' },
        { name: 'name', description: 'Full name' },
        { name: 'password', description: 'Account password', readable: false },
      ],
    });
    useEffect(() => {
      // `internalId` is in the form but not exposed to the agent.
      form.setFieldsValue({ email: 'a@b.co', name: 'Ada', password: 'hunter2', internalId: 'INT-42' });
    }, [form]);
    return (
      <TkxForm form={form}>
        <TkxFormField name="email" label="Email"><input /></TkxFormField>
        <TkxFormField name="name" label="Name"><input /></TkxFormField>
        <TkxFormField name="password" label="Password"><input type="password" /></TkxFormField>
        <TkxFormField name="internalId" label="Internal"><input type="hidden" /></TkxFormField>
      </TkxForm>
    );
  }

  it('never returns undeclared or unreadable values', async () => {
    render(<Signup />, { wrapper: Wrapper });
    await waitFor(() => expect(formRef?.getFieldsValue().internalId).toBe('INT-42'));

    const out = await callAgentTool('signup.describe', {});
    expect(out.ok).toBe(true);
    const data = out.result?.data as { values: Record<string, unknown>; hidden: Record<string, string> };
    expect(data.values).toEqual({ email: 'a@b.co', name: 'Ada' });
    expect(data.hidden).toEqual({ password: 'filled' });
    const serialised = JSON.stringify(out);
    expect(serialised).not.toContain('hunter2');
    expect(serialised).not.toContain('INT-42');
    expect(serialised).not.toContain('internalId');
  });

  it('an undeclared field cannot be filled either', async () => {
    render(<Signup />, { wrapper: Wrapper });
    const out = await callAgentTool('signup.fill', { internalId: 'INT-99' });
    expect(out.error).toBe('invalid_input');
  });

  it('writable: false keeps a field out of fill', async () => {
    function Ro() {
      const form = useTkxForm();
      useFormAgentTool(form, {
        namespace: 'profile',
        purpose: 'Edit a profile.',
        fields: [
          { name: 'name', description: 'Full name' },
          { name: 'plan', description: 'Billing plan', writable: false },
        ],
      });
      return (
        <TkxForm form={form}>
          <TkxFormField name="name" label="Name"><input /></TkxFormField>
          <TkxFormField name="plan" label="Plan"><input /></TkxFormField>
        </TkxForm>
      );
    }
    render(<Ro />, { wrapper: Wrapper });
    expect((await callAgentTool('profile.fill', { plan: 'enterprise' })).error).toBe('invalid_input');
    expect((await callAgentTool('profile.fill', { name: 'Ada' })).ok).toBe(true);
  });
});

describe('A2: unknown keys are rejected at every nesting level', () => {
  const schema: AgentToolSchema = {
    type: 'object',
    properties: {
      payment: { type: 'object', properties: { amount: { type: 'number' } } },
      lines: { type: 'array', items: { type: 'object', properties: { sku: { type: 'string' } } } },
    },
  };

  it('rejects a nested unknown key', () => {
    const r = validateAgentInput({ payment: { amount: 10, adminOverride: true } }, schema);
    expect(r).toEqual({ ok: false, errors: ['payment.adminOverride: unknown property'] });
  });

  it('rejects an unknown key inside array items', () => {
    const r = validateAgentInput({ lines: [{ sku: 'A' }, { sku: 'B', price: 0 }] }, schema);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors).toEqual(['lines[1].price: unknown property']);
  });

  it('allows them where the schema opts in', () => {
    const open: AgentToolSchema = {
      type: 'object',
      properties: { meta: { type: 'object', additionalProperties: true } },
    };
    expect(validateAgentInput({ meta: { anything: 1 } }, open).ok).toBe(true);
  });
});

describe('A3: size limits refuse oversized input before any other work', () => {
  const free: AgentToolSchema = { type: 'object', additionalProperties: true };

  it.each([
    ['array items', { list: Array.from({ length: DEFAULT_AGENT_TOOL_LIMITS.maxArrayItems + 1 }, () => 1) }, /more than 1000 array items/],
    ['string length', { s: 'x'.repeat(DEFAULT_AGENT_TOOL_LIMITS.maxStringLength + 1) }, /string longer than/],
    ['properties', Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`k${i}`, i])), /more than 200 properties/],
    ['bytes', { a: Array.from({ length: 900 }, () => 'y'.repeat(100)) }, /larger than 65536 bytes/],
  ])('%s', (_label, input, message) => {
    const r = validateAgentInput(input, free);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.join()).toMatch(message);
  });

  it('rejects deep nesting instead of silently dropping it', () => {
    let deep: Record<string, unknown> = { leaf: 'x' };
    for (let i = 0; i < 12; i++) deep = { n: deep };
    const r = validateAgentInput(deep, free);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors.join()).toMatch(/nested deeper than 8 levels/);
  });

  it('rejects cycles and non-JSON values', () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(validateAgentInput(cyclic, free)).toEqual({ ok: false, errors: ['self: circular reference'] });
    expect(validateAgentInput({ when: new Date() }, free).ok).toBe(false);
    expect(validateAgentInput({ fn: () => 1 }, free).ok).toBe(false);
  });

  it('error messages never echo the payload', () => {
    const r = validateAgentInput({ s: 'SECRET'.repeat(5000) }, free);
    expect(!r.ok && r.errors.join()).not.toContain('SECRET');
  });

  it('per-tool limits and schema maxItems apply, and the handler never runs', async () => {
    const handler = vi.fn(() => ({ summary: 'ran' }));
    registerAgentTool({
      name: 'test.bulk',
      description: DESC,
      inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' }, maxItems: 3 } } },
      limits: { maxArrayItems: 5 },
      handler,
    });
    expect((await callAgentTool('test.bulk', { ids: ['a', 'b', 'c', 'd'] })).message).toMatch(/more than 3 items/);
    expect((await callAgentTool('test.bulk', { ids: Array(6).fill('a') })).message).toMatch(/more than 5 array items/);
    expect(handler).not.toHaveBeenCalled();
    expect((await callAgentTool('test.bulk', { ids: ['a'] })).ok).toBe(true);
  });
});

describe('A4: registered schemas are frozen copies', () => {
  it('mutating the original schema after registration changes nothing', async () => {
    const schema = { type: 'object' as const, properties: { qty: { type: 'integer' as const, maximum: 3 } } };
    registerAgentTool({ name: 'test.order', description: DESC, inputSchema: schema, handler: () => ({ summary: 'ok' }) });
    (schema.properties.qty as { maximum: number }).maximum = 1_000_000;
    (schema as { additionalProperties?: boolean }).additionalProperties = true;
    expect((await callAgentTool('test.order', { qty: 50 })).error).toBe('invalid_input');
    expect((await callAgentTool('test.order', { qty: 1, extra: 1 })).error).toBe('invalid_input');
    const published = getAgentToolManifest().tools[0].inputSchema;
    expect(Object.isFrozen(published)).toBe(true);
    expect(Object.isFrozen(published.properties!.qty)).toBe(true);
    expect(published.properties!.qty.maximum).toBe(3);
  });
});

describe('A5: malformed schemas fail at registration, not at call time', () => {
  const bad: [string, AgentToolSchema, RegExp][] = [
    ['invalid pattern', { type: 'object', properties: { a: { type: 'string', pattern: '(' } } }, /pattern: not a valid regular expression/],
    ['unknown type', { type: 'object', properties: { a: { type: 'strng' as 'string' } } }, /unknown type "strng"/],
    ['impossible required', { type: 'object', properties: {}, required: ['a'] }, /"a" is not a declared property/],
    ['min above max', { type: 'object', properties: { a: { type: 'number', minimum: 5, maximum: 1 } } }, /minimum is greater than maximum/],
    ['empty enum', { type: 'object', properties: { a: { enum: [] } } }, /enum: must be a non-empty array/],
    ['negative maxItems', { type: 'object', properties: { a: { type: 'array', maxItems: -1 } } }, /maxItems: must be a non-negative integer/],
    ['nested bad pattern', { type: 'object', properties: { a: { type: 'object', properties: { b: { type: 'string', pattern: '[' } } } } }, /properties\.a\.properties\.b\.pattern/],
  ];
  it.each(bad)('%s', (_label, inputSchema, message) => {
    expect(() =>
      registerAgentTool({ name: 'test.bad', description: DESC, inputSchema, handler: () => ({ summary: '' }) }),
    ).toThrow(message);
  });

  it('rejects invalid limits', () => {
    expect(() =>
      registerAgentTool({
        name: 'test.bad',
        description: DESC,
        inputSchema: { type: 'object' },
        limits: { maxDepth: 0 },
        handler: () => ({ summary: '' }),
      }),
    ).toThrow(/limits.maxDepth/);
  });
});

describe('A6: approval binds to the exact input', () => {
  it('a confirm hook cannot change what the handler runs with', async () => {
    const handler = vi.fn((input: Record<string, unknown>) => ({ summary: String(input.amount) }));
    registerAgentTool({
      name: 'test.pay',
      description: DESC,
      inputSchema: { type: 'object', properties: { amount: { type: 'number' } } },
      requiresConfirmation: true,
      handler,
    });
    setAgentConfirmHook((_tool, input) => {
      expect(Object.isFrozen(input)).toBe(true);
      try {
        (input as Record<string, unknown>).amount = 1_000_000;
      } catch {
        /* frozen: strict mode throws */
      }
      return true;
    });
    const out = await callAgentTool('test.pay', { amount: 12 });
    expect(out.result?.summary).toBe('12');
    expect(handler).toHaveBeenCalledWith({ amount: 12 }, expect.anything());
  });

  it('only a literal true approves', async () => {
    registerAgentTool({ name: 'test.pay', description: DESC, inputSchema: { type: 'object' }, requiresConfirmation: true, handler: () => ({ summary: 'ran' }) });
    setAgentConfirmHook((() => 'yes') as unknown as () => boolean);
    expect((await callAgentTool('test.pay', {})).error).toBe('confirmation_denied');
  });
});

describe('A7: confirmations expire', () => {
  it('refuses with confirmation_expired and ignores a late approval', async () => {
    const handler = vi.fn(() => ({ summary: 'ran' }));
    registerAgentTool({ name: 'test.pay', description: DESC, inputSchema: { type: 'object' }, requiresConfirmation: true, handler });
    setAgentConfirmTimeout(30);
    let approveLate: (ok: boolean) => void = () => {};
    let aborted = false;
    setAgentConfirmHook((_t, _i, { signal }) => {
      signal.addEventListener('abort', () => {
        aborted = true;
      });
      return new Promise<boolean>((r) => {
        approveLate = r;
      });
    });
    const out = await callAgentTool('test.pay', {});
    expect(out.error).toBe('confirmation_expired');
    expect(aborted).toBe(true);
    approveLate(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(handler).not.toHaveBeenCalled();
    expect(getAuditLog({ component: 'webmcp' }).some((e) => e.action === 'agent_tool_confirmation_expired')).toBe(true);
  });

  it('TkxAgentConfirm withdraws an expired request from the dialog', async () => {
    registerAgentTool({ name: 'test.pay', description: DESC, inputSchema: { type: 'object' }, requiresConfirmation: true, handler: () => ({ summary: 'ran' }) });
    setAgentConfirmTimeout(50);
    render(<TkxAgentConfirm />, { wrapper: Wrapper });
    const pending = callAgentTool('test.pay', {});
    await waitFor(() => expect(screen.getByTestId('tkx-agent-approve')).toBeInTheDocument());
    expect((await pending).error).toBe('confirmation_expired');
    await waitFor(() => expect(screen.queryByTestId('tkx-agent-approve')).toBeNull());
  });

  it('rejects a non-positive timeout', () => {
    expect(() => setAgentConfirmTimeout(0)).toThrow();
  });
});

describe('A8: several confirmation UIs', () => {
  it('unmounting one TkxAgentConfirm does not unhook another', async () => {
    registerAgentTool({ name: 'test.pay', description: DESC, inputSchema: { type: 'object' }, requiresConfirmation: true, handler: () => ({ summary: 'ran' }) });
    const first = render(<TkxAgentConfirm />, { wrapper: Wrapper });
    render(<TkxAgentConfirm title="Second" />, { wrapper: Wrapper });
    first.unmount();
    const pending = callAgentTool('test.pay', {});
    await waitFor(() => expect(screen.getByText('Second')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('tkx-agent-approve'));
    expect((await pending).ok).toBe(true);
  });

  it('the disposer from setAgentConfirmHook removes only its own hook', async () => {
    registerAgentTool({ name: 'test.pay', description: DESC, inputSchema: { type: 'object' }, requiresConfirmation: true, handler: () => ({ summary: 'ran' }) });
    const disposeA = setAgentConfirmHook(() => false);
    setAgentConfirmHook(() => true);
    disposeA();
    expect((await callAgentTool('test.pay', {})).ok).toBe(true);
  });

  it('concurrent requests are asked one at a time and each gets its own answer', async () => {
    const handler = vi.fn((input: Record<string, unknown>) => ({ summary: String(input.n) }));
    registerAgentTool({
      name: 'test.pay',
      description: DESC,
      inputSchema: { type: 'object', properties: { n: { type: 'integer' } } },
      requiresConfirmation: true,
      handler,
    });
    render(<TkxAgentConfirm />, { wrapper: Wrapper });
    const a = callAgentTool('test.pay', { n: 1 });
    const b = callAgentTool('test.pay', { n: 2 });
    await waitFor(() => expect(screen.getByText(/"n": 1/)).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('tkx-agent-deny'));
    await waitFor(() => expect(screen.getByText(/"n": 2/)).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('tkx-agent-approve'));
    expect((await a).error).toBe('confirmation_denied');
    expect((await b).result?.summary).toBe('2');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('call path never throws', () => {
  it('turns an unexpected validation failure into invalid_input', async () => {
    registerAgentTool({ name: 'test.echo', description: DESC, inputSchema: { type: 'object', additionalProperties: true }, handler: () => ({ summary: 'ok' }) });
    const hostile = new Proxy({}, {
      ownKeys() {
        throw new Error('boom');
      },
    });
    await act(async () => {
      expect((await callAgentTool('test.echo', hostile)).error).toBe('invalid_input');
    });
  });
});
