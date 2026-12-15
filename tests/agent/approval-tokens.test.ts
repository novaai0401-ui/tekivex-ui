// Signed approval tokens: an approval-gated tool runs only with an HMAC token
// bound to that exact call (id, tool, input hash), an approver, an expiry and
// a single-use nonce. Forged, altered, expired, replayed or misdirected
// tokens are refused.
import { describe, expect, it, vi } from 'vitest';
import { Agent } from '../../src/agent/core/Agent';
import { defineTool, type Tool, type ToolCallRequest } from '../../src/agent/core/Tool';
import {
  canonicalJson,
  createApprovalInbox,
  createApprovalSigner,
  createApprovalVerifier,
  createMemoryNonceStore,
  hashApprovalInput,
  signedApprovalAuthorizer,
  type ApprovalClaims,
} from '../../src/agent/interaction/approvalTokens';
import * as publicApi from '../../src/agent';
import { delta, scriptedProvider, stop, toolCall } from './_helpers';

const KEY = 'k'.repeat(32);
const OTHER_KEY = 'z'.repeat(32);
const CALL = { id: 'call_1', toolName: 'delete_records', input: { ids: ['a', 'b'], hard: false } };

function signer(opts: Partial<Parameters<typeof createApprovalSigner>[0]> = {}) {
  return createApprovalSigner({ key: KEY, ...opts });
}

function sign(extra: Partial<Parameters<ReturnType<typeof signer>['sign']>[0]> = {}, s = signer()) {
  return s.sign({ toolCallId: CALL.id, toolName: CALL.toolName, input: CALL.input, approver: 'alice', ...extra });
}

function decode(token: string): ApprovalClaims {
  const b64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)));
}

function encodeClaims(c: object): string {
  return btoa(JSON.stringify(c)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

describe('canonical input hash', () => {
  it('ignores key order and undefined fields', async () => {
    expect(canonicalJson({ b: 1, a: { d: [1, { y: 2, x: 1 }], c: undefined } })).toBe('{"a":{"d":[1,{"x":1,"y":2}]},"b":1}');
    expect(await hashApprovalInput({ a: 1, b: 2 })).toBe(await hashApprovalInput({ b: 2, a: 1 }));
  });

  it('changes when any value changes', async () => {
    expect(await hashApprovalInput({ ids: ['a'] })).not.toBe(await hashApprovalInput({ ids: ['a', 'b'] }));
    expect(await hashApprovalInput({ n: 1 })).not.toBe(await hashApprovalInput({ n: '1' }));
  });

  it('refuses circular input', () => {
    const a: Record<string, unknown> = {};
    a.self = a;
    expect(() => canonicalJson(a)).toThrow(/circular/);
  });
});

describe('signer', () => {
  it('writes the claims the verifier needs', async () => {
    const token = await sign({ reason: 'cleanup' }, signer({ keyId: 'k2026', ttlMs: 60_000, now: () => 1_000 }));
    expect(token.startsWith('tkxa1.')).toBe(true);
    const c = decode(token);
    expect(c).toMatchObject({ v: 1, kid: 'k2026', tcid: 'call_1', tool: 'delete_records', sub: 'alice', iat: 1_000, exp: 61_000, reason: 'cleanup' });
    expect(c.ih).toBe(await hashApprovalInput(CALL.input));
    expect(c.nonce).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });

  it('uses a fresh nonce each time', async () => {
    expect(decode(await sign()).nonce).not.toBe(decode(await sign()).nonce);
  });

  it('refuses short keys, a missing approver and a missing call id', async () => {
    await expect(createApprovalSigner({ key: 'short' }).sign({ ...CALL, toolCallId: 'x', approver: 'a' })).rejects.toThrow(/at least 32 bytes/);
    await expect(sign({ approver: '' })).rejects.toThrow(/needs an approver/);
    await expect(sign({ toolCallId: '' })).rejects.toThrow(/toolCallId/);
    expect(() => createApprovalSigner({ key: KEY, ttlMs: 0 })).toThrow(/positive/);
  });

  it('accepts a Uint8Array or a Web Crypto key', async () => {
    const bytes = new Uint8Array(32).fill(7);
    const v = createApprovalVerifier({ keys: bytes });
    expect((await v.verify(await sign({}, createApprovalSigner({ key: bytes })), CALL)).ok).toBe(true);

    const ck = await crypto.subtle.importKey('raw', new Uint8Array(32).fill(9), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
    const v2 = createApprovalVerifier({ keys: ck });
    expect((await v2.verify(await sign({}, createApprovalSigner({ key: ck })), CALL)).ok).toBe(true);
  });
});

describe('verifier', () => {
  const verifier = (opts: Partial<Parameters<typeof createApprovalVerifier>[0]> = {}) =>
    createApprovalVerifier({ keys: KEY, ...opts });

  it('accepts a valid token and returns its claims', async () => {
    const r = await verifier().verify(await sign(), CALL);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.claims.sub).toBe('alice');
  });

  it('accepts the same input with keys in another order', async () => {
    const r = await verifier().verify(await sign(), { ...CALL, input: { hard: false, ids: ['a', 'b'] } });
    expect(r.ok).toBe(true);
  });

  it.each([
    ['another call', { id: 'call_2' }, 'wrong-call'],
    ['another tool', { toolName: 'drop_table' }, 'wrong-tool'],
    ['changed input', { input: { ids: ['a', 'b', 'c'], hard: false } }, 'wrong-input'],
    ['escalated flag', { input: { ids: ['a', 'b'], hard: true } }, 'wrong-input'],
  ])('refuses a token used for %s', async (_name, change, failure) => {
    const r = await verifier().verify(await sign(), { ...CALL, ...change });
    expect(r).toMatchObject({ ok: false, failure });
  });

  it('refuses a token signed with another key', async () => {
    const forged = await sign({}, createApprovalSigner({ key: OTHER_KEY }));
    expect(await verifier().verify(forged, CALL)).toMatchObject({ ok: false, failure: 'bad-signature' });
  });

  it('refuses edited claims even when the signature part is kept', async () => {
    const token = await sign();
    const [p, , s] = token.split('.');
    const claims = { ...decode(token), sub: 'mallory', exp: decode(token).exp + 10_000 };
    expect(await verifier().verify(`${p}.${encodeClaims(claims)}.${s}`, CALL)).toMatchObject({ ok: false, failure: 'bad-signature' });
  });

  it('refuses a token re-pointed at another call', async () => {
    const token = await sign();
    const [p, , s] = token.split('.');
    const moved = `${p}.${encodeClaims({ ...decode(token), tcid: 'call_9' })}.${s}`;
    expect(await verifier().verify(moved, { ...CALL, id: 'call_9' })).toMatchObject({ ok: false, failure: 'bad-signature' });
  });

  it.each([
    ['', 'empty'],
    ['tkxa1.abc', 'two parts'],
    ['jwt.eyJ9.sig', 'wrong prefix'],
    ['tkxa1.!!!.sig', 'bad base64'],
    [`tkxa1.${btoa('not json')}.c2ln`, 'bad json'],
    [`tkxa1.${encodeClaims({ v: 2 })}.c2ln`, 'wrong version'],
    ['tkxa1.' + 'a'.repeat(9000) + '.b', 'oversized'],
  ])('refuses a malformed token (%s: %s)', async (token) => {
    expect(await verifier().verify(token, CALL)).toMatchObject({ ok: false, failure: 'malformed' });
  });

  it('refuses an unknown key id and supports rotation', async () => {
    const newSigner = signer({ key: OTHER_KEY, keyId: 'k2' });
    expect(await verifier().verify(await sign({}, newSigner), CALL)).toMatchObject({ ok: false, failure: 'unknown-key' });
    const rotating = createApprovalVerifier({ keys: { default: KEY, k2: OTHER_KEY } });
    expect((await rotating.verify(await sign({}, newSigner), CALL)).ok).toBe(true);
    expect((await rotating.verify(await sign(), CALL)).ok).toBe(true);
  });

  it('does not treat inherited properties as key ids', async () => {
    const token = await sign({}, signer({ keyId: 'constructor' }));
    expect(await verifier().verify(token, CALL)).toMatchObject({ ok: false, failure: 'unknown-key' });
  });

  it('refuses an expired token, allowing for clock skew', async () => {
    let t = 0;
    const token = await sign({}, signer({ ttlMs: 60_000, now: () => 0 }));
    const v = verifier({ now: () => t, nonceStore: false });
    t = 60_000 + 29_000;
    expect((await v.verify(token, CALL)).ok).toBe(true);
    t = 60_000 + 31_000;
    expect(await v.verify(token, CALL)).toMatchObject({ ok: false, failure: 'expired' });
  });

  it('refuses a token issued in the future', async () => {
    const token = await sign({}, signer({ now: () => 120_000 }));
    expect(await verifier({ now: () => 0 }).verify(token, CALL)).toMatchObject({ ok: false, failure: 'not-yet-valid' });
  });

  it('refuses a token that lives longer than maxTtlMs', async () => {
    const token = await sign({}, signer({ ttlMs: 24 * 3_600_000 }));
    expect(await verifier().verify(token, CALL)).toMatchObject({ ok: false, failure: 'ttl-too-long' });
  });

  it('refuses a replayed token, but not one that failed another check first', async () => {
    const v = verifier();
    const token = await sign();
    expect(await v.verify(token, { ...CALL, input: { other: 1 } })).toMatchObject({ failure: 'wrong-input' });
    expect((await v.verify(token, CALL)).ok).toBe(true);
    expect(await v.verify(token, CALL)).toMatchObject({ ok: false, failure: 'replayed' });
  });

  it('uses a shared nonce store when given one', async () => {
    const store = createMemoryNonceStore();
    const a = verifier({ nonceStore: store });
    const b = verifier({ nonceStore: store });
    const token = await sign();
    expect((await a.verify(token, CALL)).ok).toBe(true);
    expect(await b.verify(token, CALL)).toMatchObject({ failure: 'replayed' });
  });

  it('can restrict who may approve', async () => {
    const v = verifier({ isApprover: (who) => who === 'alice' });
    expect((await v.verify(await sign(), CALL)).ok).toBe(true);
    expect(await v.verify(await sign({ approver: 'bob' }), CALL)).toMatchObject({ ok: false, failure: 'not-an-approver' });
  });
});

describe('signedApprovalAuthorizer in the agent', () => {
  function gated(execute = vi.fn(async () => 'deleted')): Tool {
    return defineTool({
      name: 'delete_records',
      description: 'd',
      inputSchema: { type: 'object' },
      requiresApproval: true,
      execute,
    });
  }

  async function run(tool: Tool, authorize: ConstructorParameters<typeof Agent>[0]['authorize'], input: unknown = CALL.input) {
    const provider = scriptedProvider([
      [...toolCall(CALL.id, tool.name, input), stop('tool_use')],
      [delta('ok'), stop()],
    ]);
    const agent = new Agent({ provider, model: 'm', tools: [tool], authorize });
    const errors: Error[] = [];
    const results: unknown[] = [];
    for await (const e of agent.run({ message: 'go' })) {
      if (e.type === 'tool_error') errors.push(e.error);
      if (e.type === 'tool_result') results.push(e.output);
    }
    return { errors, results };
  }

  it('runs the tool with a valid token and reports the approver', async () => {
    const execute = vi.fn(async () => 'deleted');
    const token = await sign();
    const onApproved = vi.fn();
    const { results } = await run(
      gated(execute),
      signedApprovalAuthorizer({ verifier: createApprovalVerifier({ keys: KEY }), getToken: () => token, onApproved }),
    );
    expect(results).toEqual(['deleted']);
    expect(onApproved.mock.calls[0][0]).toMatchObject({ sub: 'alice', tcid: CALL.id });
  });

  it('refuses without a token, and with a token for other input', async () => {
    const execute = vi.fn(async () => 'deleted');
    const onRejected = vi.fn();
    const verifier = createApprovalVerifier({ keys: KEY });
    const none = await run(gated(execute), signedApprovalAuthorizer({ verifier, getToken: () => undefined, onRejected }));
    expect(none.errors[0].message).toContain('No approval token');

    // Approved deleting a and b; the model then asks to delete everything.
    const token = await sign();
    const swapped = await run(
      gated(execute),
      signedApprovalAuthorizer({ verifier, getToken: () => token, onRejected }),
      { ids: ['*'], hard: true },
    );
    expect(swapped.errors[0].message).toContain('different input');
    expect(execute).not.toHaveBeenCalled();
    expect(onRejected.mock.calls.map((c) => c[0].failure)).toEqual(['missing', 'wrong-input']);
  });

  it('lets tools without requiresApproval through unless told otherwise', async () => {
    const plain = defineTool({ name: 'read', description: 'd', inputSchema: { type: 'object' }, execute: async () => 'r' });
    const verifier = createApprovalVerifier({ keys: KEY });
    const call = { id: 'c', tool: plain, input: {}, messages: [] } as ToolCallRequest;
    expect(await signedApprovalAuthorizer({ verifier, getToken: () => undefined })(call)).toEqual({ allowed: true });
    expect(
      (await signedApprovalAuthorizer({ verifier, getToken: () => undefined, onlyRequiresApproval: false })(call)).allowed,
    ).toBe(false);
  });
});

describe('approval inbox', () => {
  it('delivers a token to the waiting run, end to end', async () => {
    const inbox = createApprovalInbox();
    const s = signer();
    const verifier = createApprovalVerifier({ keys: KEY });
    const execute = vi.fn(async () => 'deleted');
    const tool = defineTool({ name: 'delete_records', description: 'd', inputSchema: { type: 'object' }, requiresApproval: true, execute });
    const provider = scriptedProvider([
      [...toolCall(CALL.id, tool.name, CALL.input), stop('tool_use')],
      [delta('ok'), stop()],
    ]);
    const agent = new Agent({
      provider,
      model: 'm',
      tools: [tool],
      authorize: signedApprovalAuthorizer({ verifier, getToken: (call) => inbox.wait(call) }),
    });
    const results: unknown[] = [];
    const running = (async () => {
      for await (const e of agent.run({ message: 'go' })) if (e.type === 'tool_result') results.push(e.output);
    })();
    await vi.waitFor(() => expect(inbox.waiting()).toEqual([CALL.id]));
    // Your approval route: check the session, then sign what the person saw.
    inbox.deliver(CALL.id, await s.sign({ toolCallId: CALL.id, toolName: tool.name, input: CALL.input, approver: 'alice' }));
    await running;
    expect(results).toEqual(['deleted']);
    expect(inbox.waiting()).toEqual([]);
  });

  it('keeps a token that arrives before the run asks', async () => {
    const inbox = createApprovalInbox();
    inbox.deliver('c1', 'tok');
    expect(await inbox.wait({ id: 'c1' })).toBe('tok');
  });

  it('resolves undefined on abort and on timeout', async () => {
    const inbox = createApprovalInbox({ timeoutMs: 10 });
    const ctl = new AbortController();
    const p = inbox.wait({ id: 'a', signal: ctl.signal });
    ctl.abort();
    expect(await p).toBeUndefined();
    expect(await inbox.wait({ id: 'b' })).toBeUndefined();
    expect(inbox.waiting()).toEqual([]);
  });

  it('a second wait for the same id ends the first', async () => {
    const inbox = createApprovalInbox();
    const first = inbox.wait({ id: 'x' });
    const second = inbox.wait({ id: 'x' });
    expect(await first).toBeUndefined();
    inbox.deliver('x', 't');
    expect(await second).toBe('t');
  });
});

it('is exported from tekivex-ui/agent', () => {
  expect(publicApi.createApprovalSigner).toBe(createApprovalSigner);
  expect(publicApi.createApprovalVerifier).toBe(createApprovalVerifier);
  expect(publicApi.signedApprovalAuthorizer).toBe(signedApprovalAuthorizer);
  expect(publicApi.createApprovalInbox).toBe(createApprovalInbox);
});
