import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { StrictMode, Suspense, lazy, startTransition, useState } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import {
  registerAgentTool,
  callAgentTool,
  getAgentHostKind,
  isWebMcpSupported,
  refreshAgentHost,
  resetAgentTools,
  setAgentConfirmHook,
  listAgentTools,
  useAgentTool,
  useFormAgentTool,
  TkxAgentConfirm,
  type AgentToolDefinition,
} from '../src/webmcp';
import { TkxForm, TkxFormField, useTkxForm } from '../src/components/TkxForm';
import { ThemeProvider, quantumDark } from '../src/themes';
import { onSecurityEvent } from '../src/engine/security';

// Sprint 3 of docs/webmcp-hardening-plan.md: the browser bridge for every
// shape of the WebMCP API, its lifecycle, and the React hooks under Strict
// Mode, concurrent rendering and hydration. The host mocks follow the W3C
// CG draft's registerTool() algorithm: duplicate names reject with
// InvalidStateError, aborting the signal removes the tool, and execute()
// results are JSON-serialised for the agent. tests/browser-webmcp runs the
// same bridge against Chromium's real implementation.

type HostKind = 'tool-manager' | 'document-model-context';
interface HostTool {
  name: string;
  execute: (input: Record<string, unknown>, options: { signal: AbortSignal }) => Promise<unknown>;
  [key: string]: unknown;
}

function makeHost(kind: HostKind) {
  const tools = new Map<string, HostTool>();
  const registerTool = vi.fn((tool: HostTool, options: { signal?: AbortSignal } = {}) => {
    if (tools.has(tool.name)) return Promise.reject(new DOMException('duplicate', 'InvalidStateError'));
    if (!/^[A-Za-z0-9_.-]{1,128}$/.test(tool.name)) return Promise.reject(new DOMException('name', 'InvalidStateError'));
    const nlp = (kind === 'tool-manager' ? tool.naturalLanguageProperties : tool) as Record<string, unknown>;
    if (!nlp?.description) return Promise.reject(new DOMException('description', 'InvalidStateError'));
    JSON.stringify(nlp.inputSchema);
    JSON.stringify(nlp.outputSchema);
    if (options.signal?.aborted) return Promise.reject(options.signal.reason);
    options.signal?.addEventListener('abort', () => {
      if (tools.get(tool.name) === tool) tools.delete(tool.name);
    });
    tools.set(tool.name, tool);
    return Promise.resolve();
  });
  return {
    registerTool,
    tools,
    /** The agent's side: what executeTool() would return. */
    async execute(name: string, input: Record<string, unknown>, signal = new AbortController().signal) {
      const t = tools.get(name);
      if (!t) throw new DOMException('no such tool', 'NotFoundError');
      return JSON.stringify(await t.execute(input, { signal }));
    },
    props(name: string) {
      const t = tools.get(name)!;
      return (kind === 'tool-manager' ? t.naturalLanguageProperties : t) as Record<string, unknown>;
    },
  };
}

const g = globalThis as Record<string, unknown>;
function installHost(kind: HostKind) {
  const host = makeHost(kind);
  if (kind === 'tool-manager') g.toolManager = host;
  else (document as unknown as Record<string, unknown>).modelContext = host;
  return host;
}
function removeHosts() {
  delete g.toolManager;
  delete (document as unknown as Record<string, unknown>).modelContext;
  delete (navigator as unknown as Record<string, unknown>).modelContext;
}

function Wrapper({ children }: { children: React.ReactNode }) {
  return <ThemeProvider theme={quantumDark}>{children}</ThemeProvider>;
}

const DESC = 'A test tool used by the WebMCP interoperability tests.';
function tool(over: Partial<AgentToolDefinition> = {}): AgentToolDefinition {
  return {
    name: 'test.echo',
    description: DESC,
    inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
    handler: (input) => ({ summary: `echo: ${input.text as string}`, data: { text: input.text } }),
    ...over,
  };
}

beforeEach(() => {
  removeHosts();
  resetAgentTools();
});
afterEach(() => {
  resetAgentTools();
  removeHosts();
});

describe('C1: every shape of the WebMCP API', () => {
  it('current draft: window.toolManager with naturalLanguageProperties', async () => {
    const host = installHost('tool-manager');
    registerAgentTool(tool({ title: 'Echo', effect: 'read' }));
    expect(getAgentHostKind()).toBe('tool-manager');
    expect(isWebMcpSupported()).toBe(true);
    const registered = host.registerTool.mock.calls[0];
    expect(registered[0].name).toBe('test.echo');
    expect(registered[1]?.signal).toBeInstanceOf(AbortSignal);
    const p = host.props('test.echo');
    expect(p).toMatchObject({ title: 'Echo', description: DESC, annotations: { readOnlyHint: true, consequentialHint: false } });
    expect((p.inputSchema as { required: string[] }).required).toEqual(['text']);
    expect((p.outputSchema as { required: string[] }).required).toEqual(['ok']);
    expect(JSON.parse(await host.execute('test.echo', { text: 'hi' }))).toEqual({ ok: true, summary: 'echo: hi', data: { text: 'hi' } });
  });

  it('Chromium 158 behind the flag: document.modelContext with a flat tool', async () => {
    const host = installHost('document-model-context');
    registerAgentTool(tool());
    expect(getAgentHostKind()).toBe('document-model-context');
    expect(host.props('test.echo')).toMatchObject({ description: DESC, annotations: { readOnlyHint: false } });
    expect(JSON.parse(await host.execute('test.echo', { text: 'x' })).ok).toBe(true);
  });

  it('publishes to one host only, preferring the newest API', () => {
    const tm = installHost('tool-manager');
    const dmc = installHost('document-model-context');
    registerAgentTool(tool());
    expect(tm.tools.size).toBe(1);
    expect(dmc.tools.size).toBe(0);
  });

  it('annotations follow the effect class and untrustedOutput', () => {
    const host = installHost('tool-manager');
    registerAgentTool(tool({ name: 'test.read', effect: 'read' }));
    registerAgentTool(tool({ name: 'test.write' }));
    registerAgentTool(tool({ name: 'test.confirm', requiresConfirmation: true }));
    registerAgentTool(tool({ name: 'test.delete', effect: 'destructive' }));
    registerAgentTool(tool({ name: 'test.reviews', effect: 'read', untrustedOutput: true }));
    const a = (n: string) => host.props(n).annotations;
    expect(a('test.read')).toEqual({ readOnlyHint: true, consequentialHint: false, untrustedContentHint: false });
    expect(a('test.write')).toEqual({ readOnlyHint: false, consequentialHint: false, untrustedContentHint: false });
    expect(a('test.confirm')).toMatchObject({ consequentialHint: true });
    expect(a('test.delete')).toMatchObject({ consequentialHint: true });
    expect(a('test.reviews')).toMatchObject({ readOnlyHint: true, untrustedContentHint: true });
  });

  it('refusals reach the agent as values, not as an opaque failure', async () => {
    const host = installHost('tool-manager');
    registerAgentTool(tool());
    registerAgentTool(tool({ name: 'test.pay', requiresConfirmation: true }));
    expect(JSON.parse(await host.execute('test.echo', {}))).toMatchObject({ ok: false, error: 'invalid_input' });
    expect(JSON.parse(await host.execute('test.pay', { text: 'x' }))).toMatchObject({
      ok: false,
      error: 'confirmation_required',
      message: expect.stringContaining('confirmation'),
    });
  });

  it('re-registering a name unregisters the old tool first, so the host never sees a duplicate', async () => {
    const host = installHost('tool-manager');
    registerAgentTool(tool());
    const off = registerAgentTool(tool({ handler: () => ({ summary: 'second' }) }));
    await Promise.resolve();
    expect(host.registerTool).toHaveBeenCalledTimes(2);
    expect(host.tools.size).toBe(1);
    expect(JSON.parse(await host.execute('test.echo', { text: 'x' })).summary).toBe('second');
    off();
    expect(host.tools.size).toBe(0);
  });

  it('a host that refuses a tool is reported, the tool stays callable in the page, and refresh retries', async () => {
    const host = installHost('tool-manager');
    const events: string[] = [];
    const stop = onSecurityEvent((e) => events.push(e.message));
    host.registerTool.mockImplementationOnce(() => Promise.reject(new DOMException('not allowed', 'NotAllowedError')));
    registerAgentTool(tool());
    await new Promise((r) => setTimeout(r, 0));
    stop();
    expect(events.some((m) => m.includes('refused tool registration'))).toBe(true);
    expect(host.tools.size).toBe(0);
    expect(listAgentTools()).toEqual(['test.echo']);
    expect((await callAgentTool('test.echo', { text: 'x' })).ok).toBe(true);
    expect(refreshAgentHost()).toBe('tool-manager');
    expect(host.tools.size).toBe(1);
  });

  it('a registerTool that throws synchronously does not break registration', () => {
    g.toolManager = {
      registerTool: () => {
        throw new TypeError('bad schema');
      },
    };
    expect(() => registerAgentTool(tool())).not.toThrow();
    expect(listAgentTools()).toEqual(['test.echo']);
  });
});

describe('C2: cancellation from the agent', () => {
  it('an already-cancelled call never runs', async () => {
    const handler = vi.fn(() => ({ summary: 'ran' }));
    registerAgentTool(tool({ handler }));
    const ac = new AbortController();
    ac.abort();
    expect(await callAgentTool('test.echo', { text: 'x' }, 'direct', { signal: ac.signal })).toMatchObject({ ok: false, error: 'cancelled' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('cancelling while the user is asked withdraws the dialog and refuses the call', async () => {
    const host = installHost('tool-manager');
    const handler = vi.fn(() => ({ summary: 'ran' }));
    registerAgentTool(tool({ name: 'test.pay', requiresConfirmation: true, handler }));
    render(<TkxAgentConfirm />, { wrapper: Wrapper });
    const ac = new AbortController();
    const pending = host.execute('test.pay', { text: 'x' }, ac.signal);
    await waitFor(() => expect(screen.getByTestId('tkx-agent-approve')).toBeInTheDocument());
    ac.abort();
    expect(JSON.parse(await pending)).toMatchObject({ ok: false, error: 'cancelled' });
    await waitFor(() => expect(screen.queryByTestId('tkx-agent-approve')).toBeNull());
    expect(handler).not.toHaveBeenCalled();
  });

  it('the handler gets the agent’s signal', async () => {
    const host = installHost('document-model-context');
    let seen: AbortSignal | undefined;
    registerAgentTool(tool({ handler: (_i, ctx) => ((seen = ctx.signal), { summary: 'ok' }) }));
    const ac = new AbortController();
    await host.execute('test.echo', { text: 'x' }, ac.signal);
    expect(seen).toBe(ac.signal);
  });
});

describe('C3: lifecycle', () => {
  it('a host that appears after registration gets the tools on refresh', () => {
    registerAgentTool(tool());
    registerAgentTool(tool({ name: 'test.two' }));
    expect(getAgentHostKind()).toBeNull();
    const host = installHost('tool-manager');
    expect(host.tools.size).toBe(0);
    expect(refreshAgentHost()).toBe('tool-manager');
    expect([...host.tools.keys()].sort()).toEqual(['test.echo', 'test.two']);
    // Idempotent: nothing is registered twice.
    refreshAgentHost();
    expect(host.registerTool).toHaveBeenCalledTimes(2);
  });

  it('moves to a newer API when one appears', () => {
    const old = installHost('document-model-context');
    registerAgentTool(tool());
    const host = installHost('tool-manager');
    refreshAgentHost();
    expect(old.tools.size).toBe(0);
    expect(host.tools.size).toBe(1);
  });

  it('pagehide unpublishes every tool and pageshow publishes them again', () => {
    const host = installHost('tool-manager');
    registerAgentTool(tool());
    window.dispatchEvent(new Event('pagehide'));
    expect(host.tools.size).toBe(0);
    // The page keeps its own registry and manifest while hidden.
    expect(listAgentTools()).toEqual(['test.echo']);
    window.dispatchEvent(new Event('pageshow'));
    expect(host.tools.size).toBe(1);
  });

  it('the early-preview navigator.modelContext still works', async () => {
    const registered: HostTool[] = [];
    const unregisterTool = vi.fn();
    (navigator as unknown as Record<string, unknown>).modelContext = {
      registerTool: (t: HostTool) => registered.push(t),
      unregisterTool,
    };
    const off = registerAgentTool(tool());
    expect(getAgentHostKind()).toBe('navigator-model-context');
    await expect(registered[0].execute({ text: 'a' }, { signal: new AbortController().signal })).resolves.toMatchObject({ summary: 'echo: a' });
    off();
    expect(unregisterTool).toHaveBeenCalledWith('test.echo');
  });
});

describe('C4: React Strict Mode and concurrent rendering', () => {
  it('Strict Mode double-mounting leaves exactly one host registration', async () => {
    const host = installHost('tool-manager');
    function C() {
      useAgentTool(tool());
      return null;
    }
    const r = render(
      <StrictMode>
        <C />
      </StrictMode>,
    );
    await Promise.resolve();
    // mount, unmount, mount: two registrations, the first aborted.
    expect(host.registerTool).toHaveBeenCalledTimes(2);
    expect(host.tools.size).toBe(1);
    expect(JSON.parse(await host.execute('test.echo', { text: 'x' })).ok).toBe(true);
    r.unmount();
    expect(host.tools.size).toBe(0);
  });

  it('Strict Mode: the confirmation dialog and form tools still work end to end', async () => {
    const host = installHost('tool-manager');
    const onSubmit = vi.fn(() => 'Sent.');
    function F() {
      const form = useTkxForm();
      useFormAgentTool(form, {
        namespace: 'contact',
        purpose: 'Send a message to support.',
        fields: [{ name: 'message', description: 'The message', required: true }],
        onSubmit,
      });
      return (
        <TkxForm form={form}>
          <TkxFormField name="message" label="Message" rules={[{ required: true, message: 'Required' }]}>
            <input />
          </TkxFormField>
        </TkxForm>
      );
    }
    render(
      <StrictMode>
        <TkxAgentConfirm />
        <F />
      </StrictMode>,
      { wrapper: Wrapper },
    );
    expect([...host.tools.keys()].sort()).toEqual(['contact.describe', 'contact.fill', 'contact.submit']);
    expect(JSON.parse(await host.execute('contact.fill', { message: 'Hello' })).ok).toBe(true);
    const submitted = host.execute('contact.submit', {});
    await waitFor(() => expect(screen.getByTestId('tkx-agent-approve')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('tkx-agent-approve'));
    expect(JSON.parse(await submitted)).toMatchObject({ ok: true, summary: 'Sent.' });
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ message: 'Hello' }));
  });

  it('a transition that changes the tool re-registers once with the final shape', async () => {
    const host = installHost('tool-manager');
    let setLabel: (s: string) => void = () => {};
    function C() {
      const [label, set] = useState('first');
      setLabel = set;
      useAgentTool(tool({ description: `${DESC} Version: ${label}.` }));
      return <p>{label}</p>;
    }
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(<C />));
    await act(async () => {
      startTransition(() => setLabel('second'));
      startTransition(() => setLabel('third'));
    });
    expect(host.tools.size).toBe(1);
    expect(host.props('test.echo').description).toBe(`${DESC} Version: third.`);
    await act(async () => root.unmount());
    expect(host.tools.size).toBe(0);
    container.remove();
  });

  it('a suspended component registers its tool only once it commits', async () => {
    const host = installHost('tool-manager');
    let resolve: () => void = () => {};
    const gate = new Promise<void>((r) => (resolve = r));
    function Inner() {
      useAgentTool(tool());
      return <p>ready</p>;
    }
    const Lazy = lazy(async () => {
      await gate;
      return { default: Inner };
    });
    render(
      <Suspense fallback={<p>loading</p>}>
        <Lazy />
      </Suspense>,
    );
    expect(screen.getByText('loading')).toBeInTheDocument();
    expect(host.tools.size).toBe(0);
    await act(async () => resolve());
    await waitFor(() => expect(screen.getByText('ready')).toBeInTheDocument());
    expect(host.tools.size).toBe(1);
  });
});

describe('C5: server rendering and hydration', () => {
  function App() {
    const form = useTkxForm();
    useAgentTool(tool());
    useFormAgentTool(form, {
      namespace: 'signup',
      purpose: 'Create an account.',
      fields: [{ name: 'email', description: 'Email address' }],
    });
    return (
      <ThemeProvider theme={quantumDark}>
        <TkxAgentConfirm />
        <TkxForm form={form}>
          <TkxFormField name="email" label="Email">
            <input />
          </TkxFormField>
        </TkxForm>
      </ThemeProvider>
    );
  }

  it('renderToString registers nothing (effects do not run on the server)', () => {
    const host = installHost('tool-manager');
    const html = renderToString(<App />);
    expect(html).toContain('Email');
    expect(listAgentTools()).toEqual([]);
    expect(host.registerTool).not.toHaveBeenCalled();
  });

  it('hydrating server HTML gives no mismatch warnings and registers each tool once', async () => {
    const host = installHost('tool-manager');
    const html = renderToString(<App />);
    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.appendChild(container);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(container, <App />, { onRecoverableError: (e) => console.error(e) });
    });
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
    expect([...host.tools.keys()].sort()).toEqual(['signup.describe', 'signup.fill', 'test.echo']);
    expect(host.registerTool).toHaveBeenCalledTimes(3);
    expect(document.head.querySelector('script[type="application/tekivex-agent-tools+json"]')?.textContent).toContain('test.echo');
    await act(async () => root!.unmount());
    container.remove();
  });
});

describe('C6: the confirm hook still sees a cancel signal when installed directly', () => {
  it('options.signal aborts when the agent cancels', async () => {
    registerAgentTool(tool({ requiresConfirmation: true }));
    let hookSignal: AbortSignal | undefined;
    setAgentConfirmHook((_t, _i, o) => {
      hookSignal = o.signal;
      return new Promise(() => {});
    });
    const ac = new AbortController();
    const pending = callAgentTool('test.echo', { text: 'x' }, 'direct', { signal: ac.signal });
    await new Promise((r) => setTimeout(r, 0));
    expect(hookSignal?.aborted).toBe(false);
    ac.abort();
    expect((await pending).error).toBe('cancelled');
    expect(hookSignal?.aborted).toBe(true);
  });
});
