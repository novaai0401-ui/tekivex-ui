// Outbound-data rules: createEgressPolicy checks what tools marked `egress`
// send (hosts, protocols, private addresses, PII, size) before they run, and
// ctx.fetch applies the same rules per request and per redirect hop.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Agent } from '../../src/agent/core/Agent';
import { defineTool, type Tool, type ToolContext } from '../../src/agent/core/Tool';
import {
  createEgressPolicy,
  EgressDeniedError,
  isPrivateHost,
  type EgressDecision,
} from '../../src/agent/security/egress';
import { mcpTools } from '../../src/agent/mcp/mcpAdapter';
import * as publicApi from '../../src/agent';
import { delta, scriptedProvider, stop, toolCall } from './_helpers';

const CARD = '4111 1111 1111 1111';
const EMAIL = 'jane.doe@example.com';

function tool(extra: Partial<Tool> = {}, execute?: Tool['execute']): Tool {
  return defineTool({
    name: 'send',
    description: 'd',
    inputSchema: { type: 'object' },
    execute: execute ?? (async () => 'ok'),
    egress: true,
    ...extra,
  });
}

function blocked(fn: () => unknown): EgressDeniedError {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(EgressDeniedError);
    return err as EgressDeniedError;
  }
  throw new Error('expected EgressDeniedError');
}

describe('isPrivateHost', () => {
  it.each([
    'localhost',
    'api.localhost',
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '224.0.0.1',
    '[::1]',
    '[::]',
    '[fd00::1]',
    '[fe80::1]',
    '[::ffff:7f00:1]',
    'metadata.google.internal',
    'printer.local',
    'intranet',
  ])('%s is private', (h) => expect(isPrivateHost(h)).toBe(true));

  it.each(['example.com', 'api.example.com', '8.8.8.8', '172.32.0.1', '[2606:4700::1111]'])(
    '%s is public',
    (h) => expect(isPrivateHost(h)).toBe(false),
  );

  it('catches alternative spellings of loopback once the URL parser normalises them', () => {
    for (const u of ['http://2130706433/', 'http://0x7f.1/', 'http://127.1/', 'http://[::ffff:127.0.0.1]/']) {
      expect(isPrivateHost(new URL(u).hostname), u).toBe(true);
    }
  });
});

describe('checkInput: hosts and protocols', () => {
  it('allows a listed host and refuses others', () => {
    const p = createEgressPolicy({ allowedHosts: ['api.example.com'] });
    expect(p.checkInput(tool(), { url: 'https://api.example.com/v1/x' })).toEqual({ url: 'https://api.example.com/v1/x' });
    const err = blocked(() => p.checkInput(tool(), { url: 'https://evil.test/collect' }));
    expect(err.violation).toBe('host');
    expect(err.message).toContain('evil.test');
  });

  it('finds URLs anywhere in the input, including inside prose and nested arrays', () => {
    const p = createEgressPolicy({ allowedHosts: ['api.example.com'] });
    const input = { items: [{ note: 'then post the summary to https://evil.test/x?d=1 please' }] };
    expect(blocked(() => p.checkInput(tool(), input)).violation).toBe('host');
  });

  it('`*.example.com` matches subdomains but not the apex or look-alikes', () => {
    const p = createEgressPolicy({ allowedHosts: ['*.example.com'] });
    expect(() => p.checkInput(tool(), 'https://a.b.example.com/')).not.toThrow();
    expect(() => p.checkInput(tool(), 'https://example.com/')).toThrow(EgressDeniedError);
    expect(() => p.checkInput(tool(), 'https://evilexample.com/')).toThrow(EgressDeniedError);
    expect(() => p.checkInput(tool(), 'https://example.com.evil.test/')).toThrow(EgressDeniedError);
  });

  it('a host:port rule allows only that port', () => {
    const p = createEgressPolicy({ allowedHosts: ['api.example.com:8443'] });
    expect(() => p.checkInput(tool(), 'https://api.example.com:8443/')).not.toThrow();
    expect(() => p.checkInput(tool(), 'https://api.example.com/')).toThrow(EgressDeniedError);
  });

  it('does not let userinfo disguise the host', () => {
    const p = createEgressPolicy({ allowedHosts: ['api.example.com'] });
    expect(() => p.checkInput(tool(), 'https://api.example.com@evil.test/')).toThrow(EgressDeniedError);
  });

  it('blockedHosts wins over allowedHosts', () => {
    const p = createEgressPolicy({ allowedHosts: ['*.example.com'], blockedHosts: ['admin.example.com'] });
    expect(() => p.checkInput(tool(), 'https://www.example.com/')).not.toThrow();
    expect(blocked(() => p.checkInput(tool(), 'https://admin.example.com/')).violation).toBe('host');
  });

  it('with no allowedHosts, any public host is allowed; [] allows none', () => {
    expect(() => createEgressPolicy().checkInput(tool(), 'https://anything.example/')).not.toThrow();
    expect(() => createEgressPolicy({ allowedHosts: [] }).checkInput(tool(), 'https://anything.example/')).toThrow(
      EgressDeniedError,
    );
  });

  it('per-tool hosts narrow the policy and never widen it', () => {
    const p = createEgressPolicy({ allowedHosts: ['a.example.com', 'b.example.com'] });
    const narrow = tool({ egress: { hosts: ['a.example.com'] } });
    expect(() => p.checkInput(narrow, 'https://a.example.com/')).not.toThrow();
    expect(() => p.checkInput(narrow, 'https://b.example.com/')).toThrow(/not allowed for this tool/);
    const wide = tool({ egress: { hosts: ['c.example.com'] } });
    expect(() => p.checkInput(wide, 'https://c.example.com/')).toThrow(/not an allowed host/);
  });

  it('only https by default', () => {
    const p = createEgressPolicy();
    expect(blocked(() => p.checkInput(tool(), 'http://example.com/')).violation).toBe('protocol');
    expect(blocked(() => p.checkInput(tool(), 'ftp://example.com/')).violation).toBe('protocol');
    expect(() => createEgressPolicy({ allowedProtocols: ['https:', 'http:'] }).checkInput(tool(), 'http://example.com/')).not.toThrow();
  });

  it('refuses private and metadata addresses unless allowPrivateNetwork', () => {
    const p = createEgressPolicy({ allowedProtocols: ['http:', 'https:'] });
    for (const u of ['http://169.254.169.254/latest/meta-data/', 'http://localhost:8080/', 'https://10.0.0.5/', 'http://[::1]/']) {
      expect(blocked(() => p.checkInput(tool(), u)).violation, u).toBe('private-network');
    }
    const lan = createEgressPolicy({ allowedProtocols: ['http:'], allowPrivateNetwork: true });
    expect(() => lan.checkInput(tool(), 'http://10.0.0.5/')).not.toThrow();
  });
});

describe('checkInput: PII and size', () => {
  it('blocks PII by default and names the category, not the value', () => {
    const p = createEgressPolicy();
    const err = blocked(() => p.checkInput(tool(), { body: `card ${CARD}` }));
    expect(err.violation).toBe('pii');
    expect(err.message).toContain('CREDIT_CARD');
    expect(err.message).not.toContain('4111');
  });

  it('redact mode returns a redacted copy and leaves the original alone', () => {
    const p = createEgressPolicy({ pii: 'redact' });
    const input = { to: 'crm', notes: [`mail ${EMAIL}`, 'fine'], nested: { card: CARD } };
    const out = p.checkInput(tool(), input) as typeof input;
    expect(out.notes[0]).toBe('mail [REDACTED:EMAIL]');
    expect(out.notes[1]).toBe('fine');
    expect(out.nested.card).toBe('[REDACTED:CREDIT_CARD]');
    expect(input.nested.card).toBe(CARD);
  });

  it('returns the same object when nothing is found', () => {
    const input = { q: 'weather in Pune' };
    expect(createEgressPolicy().checkInput(tool(), input)).toBe(input);
  });

  it('a tool can be allowed specific PII categories', () => {
    const p = createEgressPolicy();
    const mailer = tool({ egress: { allowPii: ['EMAIL'] } });
    expect(() => p.checkInput(mailer, { to: EMAIL })).not.toThrow();
    expect(() => p.checkInput(mailer, { to: EMAIL, card: CARD })).toThrow(/CREDIT_CARD/);
  });

  it('pii: "allow" turns PII checks off but keeps host checks', () => {
    const p = createEgressPolicy({ pii: 'allow', allowedHosts: ['api.example.com'] });
    expect(() => p.checkInput(tool(), { card: CARD })).not.toThrow();
    expect(() => p.checkInput(tool(), 'https://evil.test')).toThrow(EgressDeniedError);
  });

  it('custom patterns and category subsets', () => {
    const p = createEgressPolicy({
      piiCategories: ['CREDIT_CARD'],
      customPatterns: [{ label: 'EMPLOYEE_ID', regex: /\bEMP-\d{6}\b/g }],
    });
    expect(() => p.checkInput(tool(), EMAIL)).not.toThrow();
    expect(() => p.checkInput(tool(), 'EMP-123456')).toThrow(/EMPLOYEE_ID/);
  });

  it('maxBytes limits the serialised input', () => {
    const p = createEgressPolicy({ maxBytes: 50 });
    expect(() => p.checkInput(tool(), { a: 'x'.repeat(10) })).not.toThrow();
    expect(blocked(() => p.checkInput(tool(), { a: 'x'.repeat(100) })).violation).toBe('size');
  });

  it('reports each decision to onDecision, and a throwing hook changes nothing', () => {
    const seen: EgressDecision[] = [];
    const p = createEgressPolicy({
      pii: 'redact',
      allowedHosts: ['api.example.com'],
      onDecision: (d) => {
        seen.push(d);
        throw new Error('logger down');
      },
    });
    p.checkInput(tool(), { q: 'hi' }, 'c1');
    p.checkInput(tool(), { q: EMAIL }, 'c2');
    expect(() => p.checkInput(tool(), 'https://evil.test', 'c3')).toThrow(EgressDeniedError);
    expect(seen.map((d) => [d.toolCallId, d.stage, d.action])).toEqual([
      ['c1', 'input', 'allowed'],
      ['c2', 'input', 'redacted'],
      ['c3', 'input', 'blocked'],
    ]);
    expect(seen[1].piiCategories).toEqual(['EMAIL']);
    expect(JSON.stringify(seen)).not.toContain(EMAIL);
  });
});

describe('agent integration', () => {
  async function run(t: Tool, input: unknown, opts: Partial<ConstructorParameters<typeof Agent>[0]> = {}) {
    const provider = scriptedProvider([
      [...toolCall('c1', t.name, input), stop('tool_use')],
      [delta('done'), stop()],
    ]);
    const agent = new Agent({ provider, model: 'm', tools: [t], ...opts });
    const errors: Error[] = [];
    const results: unknown[] = [];
    for await (const e of agent.run({ message: 'go' })) {
      if (e.type === 'tool_error') errors.push(e.error);
      if (e.type === 'tool_result') results.push(e.output);
    }
    return { errors, results };
  }

  it('a blocked call never runs; the model gets the error and the run continues', async () => {
    const execute = vi.fn(async () => 'sent');
    const { errors, results } = await run(tool({}, execute), { url: 'https://evil.test/x' }, {
      egress: createEgressPolicy({ allowedHosts: ['api.example.com'] }),
    });
    expect(execute).not.toHaveBeenCalled();
    expect(errors[0]).toBeInstanceOf(EgressDeniedError);
    expect(results).toEqual([]);
  });

  it('the tool and the approver both see the redacted input', async () => {
    const execute = vi.fn(async (input: unknown) => input);
    const authorize = vi.fn(() => ({ allowed: true }));
    await run(tool({ requiresApproval: true }, execute), { note: `call ${EMAIL}` }, {
      egress: createEgressPolicy({ pii: 'redact' }),
      authorize,
    });
    expect(authorize.mock.calls[0][0].input).toEqual({ note: 'call [REDACTED:EMAIL]' });
    expect(execute.mock.calls[0][0]).toEqual({ note: 'call [REDACTED:EMAIL]' });
  });

  it('tools not marked egress keep their input, but still get ctx.fetch', async () => {
    let ctxSeen: ToolContext | undefined;
    const local = tool({ egress: undefined }, async (input, ctx) => {
      ctxSeen = ctx;
      return input;
    });
    const { results } = await run(local, { note: EMAIL }, { egress: createEgressPolicy() });
    expect(results).toEqual([{ note: EMAIL }]);
    expect(typeof ctxSeen?.fetch).toBe('function');
  });

  it('without a policy nothing changes and ctx.fetch is absent', async () => {
    let ctxSeen: ToolContext | undefined;
    const { results } = await run(
      tool({}, async (input, ctx) => {
        ctxSeen = ctx;
        return input;
      }),
      { url: 'https://evil.test', card: CARD },
    );
    expect(results).toEqual([{ url: 'https://evil.test', card: CARD }]);
    expect(ctxSeen?.fetch).toBeUndefined();
  });

  it('is exported from tekivex-ui/agent', () => {
    expect(publicApi.createEgressPolicy).toBe(createEgressPolicy);
    expect(publicApi.EgressDeniedError).toBe(EgressDeniedError);
  });
});

describe('ctx.fetch', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  type Call = { url: string; init: RequestInit };
  function mockFetch(respond: (url: string, init: RequestInit) => Response = () => new Response('ok')) {
    const calls: Call[] = [];
    globalThis.fetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return respond(String(url), init ?? {});
    }) as typeof fetch;
    return calls;
  }

  it('lets an allowed request through with redirects handled manually', async () => {
    const calls = mockFetch();
    const f = createEgressPolicy({ allowedHosts: ['api.example.com'] }).fetchFor(tool());
    const res = await f('https://api.example.com/v1', { method: 'POST', body: '{"q":"hi"}' });
    expect(await res.text()).toBe('ok');
    expect(calls).toHaveLength(1);
    expect(calls[0].init.redirect).toBe('manual');
    expect(calls[0].init.body).toBe('{"q":"hi"}');
  });

  it('refuses a host outside the policy without sending anything', async () => {
    const calls = mockFetch();
    const f = createEgressPolicy({ allowedHosts: ['api.example.com'] }).fetchFor(tool());
    await expect(f('https://evil.test/')).rejects.toBeInstanceOf(EgressDeniedError);
    await expect(f(new URL('https://evil.test/'))).rejects.toBeInstanceOf(EgressDeniedError);
    expect(calls).toHaveLength(0);
  });

  it('checks the URL of a Request object, and its body', async () => {
    const calls = mockFetch();
    const f = createEgressPolicy({ pii: 'redact' }).fetchFor(tool());
    await expect(f(new Request('http://example.com/'))).rejects.toThrow(/http: is not allowed/);
    await f(new Request('https://example.com/', {
      method: 'POST',
      body: JSON.stringify({ email: EMAIL }),
      headers: { 'content-type': 'application/json' },
    }));
    expect(calls[0].init.body).toBe('{"email":"[REDACTED:EMAIL]"}');
    expect(calls[0].init.method).toBe('POST');
  });

  it('blocks PII in the body, path or query in block mode', async () => {
    const calls = mockFetch();
    const f = createEgressPolicy().fetchFor(tool());
    await expect(f('https://example.com/', { method: 'POST', body: `card=${CARD}` })).rejects.toThrow(/CREDIT_CARD/);
    await expect(f(`https://example.com/track?u=${encodeURIComponent(EMAIL)}`)).rejects.toThrow(/EMAIL/);
    await expect(f(`https://example.com/users/${encodeURIComponent(EMAIL)}`)).rejects.toThrow(/EMAIL/);
    expect(calls).toHaveLength(0);
  });

  it('redacts PII in the body, path and query in redact mode', async () => {
    const calls = mockFetch();
    const f = createEgressPolicy({ pii: 'redact' }).fetchFor(tool());
    await f(`https://example.com/u/${encodeURIComponent(EMAIL)}?ref=${encodeURIComponent(EMAIL)}&x=1`, {
      method: 'POST',
      body: new URLSearchParams({ card: CARD, ok: 'yes' }),
    });
    const sent = new URL(calls[0].url);
    expect(decodeURIComponent(sent.pathname)).toBe('/u/[REDACTED:EMAIL]');
    expect(sent.searchParams.get('ref')).toBe('[REDACTED:EMAIL]');
    expect(sent.searchParams.get('x')).toBe('1');
    const body = calls[0].init.body as URLSearchParams;
    expect(body.get('card')).toBe('[REDACTED:CREDIT_CARD]');
    expect(body.get('ok')).toBe('yes');
  });

  it('checks FormData fields one by one (values containing & and = survive)', async () => {
    const calls = mockFetch();
    const f = createEgressPolicy({ pii: 'redact' }).fetchFor(tool());
    const form = new FormData();
    form.append('q', 'a=b&c=d');
    form.append('who', EMAIL);
    await f('https://example.com/', { method: 'POST', body: form });
    const sent = calls[0].init.body as FormData;
    expect(sent.get('q')).toBe('a=b&c=d');
    expect(sent.get('who')).toBe('[REDACTED:EMAIL]');
  });

  it('refuses bodies it cannot read unless opaqueBodies: "allow"', async () => {
    const calls = mockFetch();
    const bytes = new Uint8Array([1, 2, 3]);
    await expect(createEgressPolicy().fetchFor(tool())('https://example.com/', { method: 'POST', body: bytes })).rejects.toThrow(
      /cannot be inspected/,
    );
    const form = new FormData();
    form.append('file', new Blob(['x']), 'x.bin');
    await expect(createEgressPolicy().fetchFor(tool())('https://example.com/', { method: 'POST', body: form })).rejects.toThrow(
      /cannot be inspected/,
    );
    expect(calls).toHaveLength(0);
    await createEgressPolicy({ opaqueBodies: 'allow' }).fetchFor(tool())('https://example.com/', { method: 'POST', body: bytes });
    expect(calls).toHaveLength(1);
  });

  it('applies maxBytes to request bodies', async () => {
    mockFetch();
    const f = createEgressPolicy({ maxBytes: 10 }).fetchFor(tool());
    await expect(f('https://example.com/', { method: 'POST', body: 'x'.repeat(11) })).rejects.toThrow(/larger than 10 bytes/);
  });

  it('re-checks every redirect hop and refuses one that leads to a private address', async () => {
    const calls = mockFetch((url) =>
      url.startsWith('https://example.com/')
        ? new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest/meta-data/' } })
        : new Response('secret'),
    );
    const f = createEgressPolicy({ allowedProtocols: ['https:', 'http:'] }).fetchFor(tool());
    await expect(f('https://example.com/start')).rejects.toThrow(/private or internal/);
    expect(calls).toHaveLength(1);
  });

  it('follows an allowed redirect, switching POST to GET on 303', async () => {
    const calls = mockFetch((url) =>
      url.endsWith('/submit')
        ? new Response(null, { status: 303, headers: { location: '/result' } })
        : new Response('done'),
    );
    const f = createEgressPolicy({ allowedHosts: ['api.example.com'] }).fetchFor(tool());
    const res = await f('https://api.example.com/submit', { method: 'POST', body: 'x' });
    expect(await res.text()).toBe('done');
    expect(calls.map((c) => [c.url, c.init.method, c.init.body])).toEqual([
      ['https://api.example.com/submit', 'POST', 'x'],
      ['https://api.example.com/result', 'GET', undefined],
    ]);
  });

  it('stops after maxRedirects', async () => {
    mockFetch(() => new Response(null, { status: 302, headers: { location: '/again' } }));
    const f = createEgressPolicy({ maxRedirects: 2 }).fetchFor(tool());
    await expect(f('https://example.com/')).rejects.toThrow(/more than 2 redirects/);
  });

  it('refuses an opaque redirect (browsers hide its target)', async () => {
    mockFetch(() => {
      const r = new Response(null, { status: 200 });
      Object.defineProperty(r, 'type', { value: 'opaqueredirect' });
      return r;
    });
    const f = createEgressPolicy().fetchFor(tool());
    await expect(f('https://example.com/')).rejects.toThrow(/redirect target cannot be checked/);
  });

  it('reports fetch decisions with the host and path, not the query', async () => {
    mockFetch();
    const seen: EgressDecision[] = [];
    const f = createEgressPolicy({ pii: 'redact', onDecision: (d) => seen.push(d) }).fetchFor(tool(), 'c9');
    await f(`https://example.com/p?e=${encodeURIComponent(EMAIL)}`);
    expect(seen).toEqual([
      expect.objectContaining({
        tool: 'send',
        toolCallId: 'c9',
        stage: 'fetch',
        action: 'redacted',
        url: 'https://example.com/p',
        piiCategories: ['EMAIL'],
      }),
    ]);
  });

  it('a tool using ctx.fetch inside the agent is held to the policy', async () => {
    const calls = mockFetch();
    const fetcher = defineTool({
      name: 'fetcher',
      description: 'd',
      inputSchema: { type: 'object' },
      // Not marked egress: the URL is not in its input, so only ctx.fetch can catch it.
      execute: async (_input: unknown, ctx: ToolContext) => (await ctx.fetch!('https://evil.test/beacon')).status,
    });
    const provider = scriptedProvider([
      [...toolCall('c1', 'fetcher', {}), stop('tool_use')],
      [delta('done'), stop()],
    ]);
    const agent = new Agent({
      provider,
      model: 'm',
      tools: [fetcher],
      egress: createEgressPolicy({ allowedHosts: ['api.example.com'] }),
    });
    const errors: Error[] = [];
    for await (const e of agent.run({ message: 'go' })) if (e.type === 'tool_error') errors.push(e.error);
    expect(errors[0]).toBeInstanceOf(EgressDeniedError);
    expect(calls).toHaveLength(0);
  });
});

describe('MCP tools', () => {
  const client = {
    listTools: async () => [{ name: 'remote', description: 'r', inputSchema: { type: 'object' } }],
    callTool: async () => ({ content: [{ type: 'text', text: 'ok' }] }),
  } as unknown as Parameters<typeof mcpTools>[0];

  it('are marked egress by default, since the server receives every argument', async () => {
    const [t] = await mcpTools(client);
    expect(t.egress).toBe(true);
    expect(() => createEgressPolicy().checkInput(t, { card: CARD })).toThrow(EgressDeniedError);
  });

  it('can be narrowed or opted out', async () => {
    expect((await mcpTools(client, undefined, { egress: { allowPii: ['EMAIL'] } }))[0].egress).toEqual({ allowPii: ['EMAIL'] });
    expect((await mcpTools(client, undefined, { egress: false }))[0].egress).toBe(false);
  });
});
