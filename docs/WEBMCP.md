# `tekivex-ui/webmcp` — agent-operable UI

Browser agents are becoming a second user of every web app: the WebMCP
draft gives pages a browser API to publish tools to them, computer-use models drive
pages through the accessibility tree, and in-page copilots call whatever the
page lets them. Today they all do the same thing a screen reader did in 2004:
guess what a widget does from its pixels and labels.

`tekivex-ui/webmcp` removes the guessing. A component, or the app composing
components, declares a **tool** — name, description, JSON Schema, handler —
and the registry publishes it on every discovery surface at once:

| Surface | Who reads it |
|---|---|
| The browser's WebMCP API, whichever shape it has (see [Browser support](#browser-support)) | Agents built into or connected to the browser |
| `window.__tekivex_agent_tools__` | In-page copilots, test harnesses, devtools |
| `<script type="application/tekivex-agent-tools+json">` in `<head>` | Agents that only see a DOM or accessibility dump |

The manifest is identical on all three, so an agent that learns the catalog on
any surface can call the tool through any other.

## Why a component library should own this

Because the dangerous part is not discovery, it is **execution**. A page tool
is an attack surface that any agent — including a prompt-injected one — can
invoke. Shipping the bridge inside the same package as the security kernel
means every call goes through the same gates the rest of the library uses:

1. **Size limits**: input bytes, nesting depth, array items, object
   properties and string length are checked before anything else touches the
   input, so an oversized payload costs almost nothing to refuse. Cycles and
   non-JSON values are refused too. See [Limits](#limits).
2. **Schema validation**: required keys enforced, unknown keys rejected at
   every nesting level, and enums, bounds, patterns and array sizes checked.
   `__proto__` and friends are stripped. Schemas are checked, cloned and
   frozen when the tool is registered.
3. **String sanitisation**: control characters, bidi overrides, zero-width
   and soft-hyphen characters removed (Trojan Source, CVE-2021-42574).
4. **Per-tool rate limiting**: token bucket, default 30 calls / minute.
5. **Scopes and authorisation**: tools can require permission scopes, and
   an app-wide authoriser plus a per-tool `authorize` decide whether a call
   is allowed, before anyone is asked to confirm it. Refusals return
   `forbidden`. See [Confirmation is not authorisation](#confirmation-is-not-authorisation).
6. **Confirmation gates**: `requiresConfirmation: true` and
   `effect: 'destructive'` tools do not run until a human approves through
   `TkxAgentConfirm`. No confirm UI mounted → the tool refuses. Fail closed.
   The confirmation shows a plain-language description when the tool has
   one, plus a frozen copy of exactly the input the handler will get, and
   expires after 2 minutes.
7. **Proof for the server**: every call has an idempotency key, and an
   optional approval issuer gives confirmed calls a token the server can
   verify with `createApprovalVerifier`.
8. **Audit trail**: registration, every call, every refusal is appended to
   the SHA-256 hash-chained log (`getAuditLog({ component: 'webmcp' })`).

These checks protect the page; your server must still authorise every
request it receives. See
[Confirmation is not authorisation](#confirmation-is-not-authorisation).
The remaining work before WebMCP is enterprise-ready is tracked in
[webmcp-hardening-plan.md](webmcp-hardening-plan.md).

## Install

Already in the package:

```ts
import { useAgentTool, useFormAgentTool, TkxAgentConfirm } from 'tekivex-ui/webmcp';
```

Zero runtime dependencies. Works without WebMCP — the global and DOM surfaces
are always populated, the browser API is used when present.

## Declare a tool

```tsx
import { useAgentTool } from 'tekivex-ui/webmcp';

function ThemeSwitch() {
  const [mode, setMode] = useState<'light' | 'dark'>('light');

  useAgentTool({
    name: 'ui.set_theme',
    description: 'Switch the application colour scheme between light and dark.',
    inputSchema: {
      type: 'object',
      properties: { mode: { type: 'string', enum: ['light', 'dark'] } },
      required: ['mode'],
    },
    tags: ['read-write', 'preferences'],
    handler: ({ mode }) => {
      setMode(mode as 'light' | 'dark');
      return { summary: `Theme set to ${mode}.` };
    },
  });

  return <TkxToggle checked={mode === 'dark'} onChange={(v) => setMode(v ? 'dark' : 'light')} />;
}
```

Rules enforced at registration (they throw, so you find out in development):

- `name` is `[a-z][a-z0-9_.-]{2,63}` — use `namespace.verb_noun`.
- `description` is at least 20 characters. Agents choose tools by reading it.
- `inputSchema.type` is `'object'`.
- The schema is well formed: known `type`s, `pattern`s that compile,
  non-empty `enum`s, `minimum ≤ maximum` (and the same for lengths and item
  counts), and every `required` name declared unless
  `additionalProperties: true`.

Unknown properties are rejected at every level, including inside nested
objects and array items. Set `additionalProperties: true` on the object that
should accept free-form keys.

The registry keeps a frozen copy of the schema, so changing your schema
object after registration has no effect: register the tool again instead.

### Limits

Every input is measured before it is sanitised or validated:

| Limit | Default |
|---|---|
| `maxInputBytes` (approximate JSON size) | 65 536 |
| `maxDepth` (objects and arrays below the input) | 8 |
| `maxArrayItems` (any one array) | 1 000 |
| `maxProperties` (any one object) | 200 |
| `maxStringLength` (any one string) | 16 384 |

Override per tool with `limits: { maxArrayItems: 50 }`; the defaults are
exported as `DEFAULT_AGENT_TOOL_LIMITS`. For a tighter bound on one array,
use `minItems` / `maxItems` in its schema.

The latest `handler` is always used, so you do not need `useCallback`; the
tool is re-registered only when its shape (name, description, schema, flags)
changes. Unmount unregisters.

## Expose a form

```tsx
import { TkxForm, TkxFormField, useTkxForm } from 'tekivex-ui';
import { useFormAgentTool } from 'tekivex-ui/webmcp';

function Checkout() {
  const form = useTkxForm();

  useFormAgentTool(form, {
    namespace: 'checkout',
    purpose: 'Complete the checkout form for the current cart.',
    fields: [
      { name: 'email', description: 'Receipt email address', required: true, pattern: '^[^@\\s]+@[^@\\s]+$' },
      { name: 'coupon', description: 'Promo code, if the user has one', maxLength: 16 },
      { name: 'qty', description: 'Number of items', type: 'integer', minimum: 1, maximum: 10 },
    ],
    onSubmit: async (values) => {
      await placeOrder(values);
      return 'Order placed.';
    },
    // confirmSubmit defaults to true — submit asks the human first.
  });

  return (
    <TkxForm form={form} onSubmit={placeOrder}>
      <TkxFormField name="email" label="Email" rules={[{ required: true }]}><TkxInput /></TkxFormField>
      …
    </TkxForm>
  );
}
```

Three tools appear:

| Tool | Behaviour |
|---|---|
| `checkout.describe` | Read-only. Current values, validation errors, required list. |
| `checkout.fill` | Partial update. Runs the form's own `rules`; reports per-field failures. |
| `checkout.submit` | Validates everything, then `onSubmit`. Confirmation-gated by default. Absent when `onSubmit` is omitted. |

The agent cannot bypass validation: the field schema rejects out-of-range
input before it touches the form, and `TkxFormField` rules run after.

The agent sees only the fields you list. `describe` never returns other
values in the same form, and `fill` rejects them. Two per-field options
narrow it further:

| Option | Effect |
|---|---|
| `readable: false` | `describe` reports the field as `filled` or `empty`, never its value. Use it for passwords, card numbers and internal IDs. |
| `writable: false` | `fill` cannot set the field. |

## Human-in-the-loop

Mount once near the root:

```tsx
import { TkxAgentConfirm } from 'tekivex-ui/webmcp';

<ThemeProvider theme={auroraLight}>
  <App />
  <TkxAgentConfirm />
</ThemeProvider>
```

When an agent calls a `requiresConfirmation` tool, a `TkxModal` shows the tool
name, its description and the **sanitised** input, with Allow / Deny.
Requests queue and are asked one at a time; unmounting denies anything
pending. Customise with `renderDetails`, `title`, `approveLabel`,
`denyLabel`, or replace the UI entirely with
`setAgentConfirmHook(async (tool, input, { signal }) => boolean)`.

- The hook gets a deep-frozen copy of the input, and the handler runs with
  exactly that input. A hook cannot change what is run after the user
  approved what it showed. Only a literal `true` approves.
- A request nobody answers expires after 2 minutes
  (`setAgentConfirmTimeout(ms)` changes it). The call fails with
  `confirmation_expired`, `signal` is aborted, and `TkxAgentConfirm` takes
  the request off screen. An approval given later is ignored.
- `setAgentConfirmHook` returns a disposer that removes only its own hook,
  so two confirmation UIs mounted at once cannot unhook each other.

## Confirmation is not authorisation

Confirmation proves that a person at this browser agreed. It does not prove
that they are allowed to do it, that the amount or destination is what your
server expects, or that the request is not a duplicate. A page tool runs in
the browser, where the user, an extension or an injected script can call the
handler directly. Treat every handler that changes server state as an
untrusted client request, and use the browser-side checks below to refuse
early and to show the user what they are agreeing to.

Every call goes through these steps in order. A refusal at any step stops it:

| Step | Refuses with | Set up with |
|---|---|---|
| Rate limit, input limits, schema | `rate_limited`, `invalid_input` | the tool definition |
| Scopes | `forbidden` | `scopes` on the tool, `setAgentGrantedScopes()` |
| Authorisers | `forbidden` | `setAgentAuthorizer()`, then the tool's `authorize` |
| Confirmation | `confirmation_required`, `_denied`, `_expired` | `requiresConfirmation` or `effect: 'destructive'`, `<TkxAgentConfirm />` |
| Approval token | `approval_failed` | `setAgentApprovalIssuer()` |
| Handler | `handler_failed` | your server's own checks |

### Effect classes

| `effect` | Meaning | Confirmation |
|---|---|---|
| `'read'` | Returns information only | Only if `requiresConfirmation: true` |
| `'write'` (default) | Changes something that can be changed back | Only if `requiresConfirmation: true` |
| `'destructive'` | Cannot be undone: pay, delete, send | Always. `requiresConfirmation: false` is refused at registration |

The effect is published in the manifest, passed to authorisers, and given
to the handler as `ctx.effect`. The form tools are classed for you:
`describe` is `read`, `fill` is `write`, and `submit` is `write` unless you
pass `submitEffect: 'destructive'`.

### Scopes and authorisers

```ts
// When the user signs in (or their role changes):
setAgentGrantedScopes(session.scopes); // e.g. ['orders:read', 'orders:write']

// App-wide policy, run before anyone is asked to confirm:
setAgentAuthorizer((tool, input, ctx) => {
  if (tool.effect === 'destructive' && !session.mfaRecent) {
    return { allowed: false, reason: 'Confirm your identity first.' };
  }
  return true;
});

useAgentTool({
  name: 'orders.refund',
  description: 'Refund an order to the original payment method.',
  inputSchema: {
    type: 'object',
    properties: { orderId: { type: 'string' }, amount: { type: 'number', minimum: 0.01 } },
    required: ['orderId', 'amount'],
  },
  effect: 'destructive',
  scopes: ['orders:write'],
  // Tool-specific policy, run after the global one. Both must allow.
  authorize: (_tool, input) => (input.amount as number) <= session.refundLimit,
  describeCall: (input) => `Refund €${(input.amount as number).toFixed(2)} on order ${input.orderId}`,
  handler: refundOrder,
});
```

- A tool with `scopes` is refused until **every** scope is granted. Nothing
  is granted by default.
- An authoriser allows a call only by returning `true` or
  `{ allowed: true }`. Anything else refuses it, and so does throwing,
  rejecting, or not answering within 30 seconds. `reason` is cleaned,
  escaped and shown to the agent, so keep secrets out of it.
- Authorisers get a frozen copy of the validated input, so they cannot
  change what runs.
- `setAgentAuthorizer` returns a disposer, as `setAgentConfirmHook` does.

These checks run in the browser. They stop a prompt-injected agent and give
the user a clear refusal, but they do not replace the same checks on your
server.

### What the user is asked

`describeCall(input)` returns one sentence for the confirmation dialog, such
as "Refund €120.00 on order A-1042". `TkxAgentConfirm` shows it first, warns
that a destructive action cannot be undone, and moves the raw input into a
"Technical details" disclosure. The description is cleaned of invisible and
bidi characters and capped at 300 characters. If `describeCall` throws, the
dialog falls back to the raw input and the failure is audited.

### Idempotency keys

Every call gets a random key, `ctx.idempotencyKey`. The authoriser, the
confirm hook, the approval issuer and the handler all see the same key, and
it is written to the audit trail. Send it to your server so a retried
request is applied once. A new call from the agent gets a new key, so the
key stops duplicate requests within one call, not an agent deciding to call
twice.

### Signed approvals: proof for the server

An approval issuer turns the user's confirmation into a token your server
can check. The browser never holds the signing key: the issuer asks your
server to sign, and the server signs only for the user it has
authenticated.

```ts
// Browser: after the user approves, ask the server for a token.
setAgentApprovalIssuer(async ({ tool, input, idempotencyKey }) => {
  const res = await fetch('/api/agent-approvals', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tool: tool.name, input, idempotencyKey }),
  });
  if (!res.ok) throw new Error('approval refused');
  return (await res.json()).token;
});

// The handler sends the token and the key with the real request.
handler: async (input, ctx) => {
  const res = await fetch('/api/refunds', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': ctx.idempotencyKey,
      'X-Agent-Approval': ctx.approvalToken ?? '',
    },
    body: JSON.stringify(input),
  });
  return { summary: res.ok ? 'Refund issued.' : 'The refund was refused.' };
},
```

```ts
// Server (Node 18+, edge, Deno): sign for the signed-in user…
import { createApprovalSigner, createApprovalVerifier } from 'tekivex-ui/agent';

const signer = createApprovalSigner({ key: process.env.APPROVAL_KEY! });
app.post('/api/agent-approvals', requireSession, async (req, res) => {
  const { tool, input, idempotencyKey } = req.body;
  const token = await signer.sign({ toolCallId: idempotencyKey, toolName: tool, input, approver: req.user.id });
  res.json({ token });
});

// …and verify before acting. Every check here is the server's own.
const verifier = createApprovalVerifier({
  keys: process.env.APPROVAL_KEY!,
  nonceStore: sharedNonceStore, // e.g. Redis, when several processes verify
});
app.post('/api/refunds', requireSession, async (req, res) => {
  const key = req.get('Idempotency-Key');
  const v = await verifier.verify(req.get('X-Agent-Approval') ?? '', {
    id: key, toolName: 'orders.refund', input: req.body,
  });
  if (!v.ok || v.claims.sub !== req.user.id) return res.status(403).end(); // forged, replayed, other input or user
  if (!(await canRefund(req.user, req.body.orderId, req.body.amount))) return res.status(403).end();
  if (await refunds.seen(key)) return res.status(409).end();             // duplicate
  await refunds.issue(req.body.orderId, req.body.amount, { idempotencyKey: key });
  res.status(201).end();
});
```

The token binds the tool name, a hash of the exact input, the idempotency
key, the approver and a short expiry, and can be used once. A body changed
after approval fails with `wrong-input`, and a replay fails with `replayed`.
If the issuer throws, returns nothing, or does not answer within 30
seconds, the call is refused with `approval_failed` before the handler
runs. Only confirmed calls get a token. `tests/webmcp-authz.test.tsx` runs
this whole flow against the real signer and verifier.

## Central policy

Tools are declared by the components that own them, so their gates are
spread across the code. A central policy puts one set of rules on top of
all of them, written as JSON so it can come from configuration:

```ts
import { setAgentPolicy, validateAgentPolicy } from 'tekivex-ui/webmcp';

setAgentPolicy({
  version: 1,
  requireConfirmationFor: ['write', 'destructive'],
  tools: {
    '*':             { limits: { maxInputBytes: 16384 } },
    'billing.*':     { scopes: ['billing:write'], rateLimit: { calls: 5, perMs: 60_000 } },
    'orders.cancel': { effect: 'destructive' },
    'debug.*':       { disabled: true },
  },
});

// Or from a file or an endpoint, checked first:
const checked = validateAgentPolicy(await (await fetch('/agent-policy.json')).text());
if (!checked.ok) console.error(checked.errors);
else setAgentPolicy(checked.policy);
```

A policy can only make tools stricter than they declare themselves:

| Rule | Effect on matching tools |
|---|---|
| `disabled: true` | Not published to the browser, not in the manifest, calls get `not_found` |
| `scopes` | Added to the tool's own scopes |
| `effect` | Used when it is higher (`read` < `write` < `destructive`); never lowers it |
| `requiresConfirmation: true` | Forces confirmation; `false` is rejected by validation |
| `rateLimit` | Used when it allows fewer calls per millisecond than the tool's own |
| `limits` | Each limit is used when it is lower than the tool's own |
| `requireConfirmationFor` (top level) | Tools with any listed effect need confirmation |

Keys of `tools` are an exact tool name, `"namespace.*"` or `"*"`. Every
matching rule applies, so their order does not matter. Unknown keys are
errors: a misspelt rule fails loudly instead of being ignored. The policy
applies to tools registered before and after it is set; tools are
published again with their new annotations, and rate-limit buckets start
afresh. `setAgentPolicy(null)` removes it. Setting or clearing a policy is
recorded in the audit trail.

The policy runs in the page, so it is a guard against mistakes and stale
tool definitions, not against the page itself: the server still decides
what a user may do.

## Calling tools yourself

The same entry point the browser uses:

```ts
import { callAgentTool } from 'tekivex-ui/webmcp';

const out = await callAgentTool('checkout.fill', { email: 'a@b.co' });
// { ok: true, result: { summary: 'Filled 1 field(s); all valid.', data: { errors: [] } } }
// or { ok: false, error: 'invalid_input' | 'rate_limited' | 'not_found' | 'confirmation_required'
//                     | 'confirmation_denied' | 'confirmation_expired' | 'forbidden'
//                     | 'approval_failed' | 'cancelled' | 'handler_failed', message }

// Cancel it, or join it to a trace that started elsewhere:
await callAgentTool('checkout.fill', input, 'direct', {
  signal: controller.signal,
  traceparent: '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
});
```

`not_found` includes ranked suggestions, mirroring the MCP server's behaviour:
the registry never invents a tool.

## Observability

```ts
import { getAgentToolManifest, onAgentToolsChange, useAgentToolManifest } from 'tekivex-ui/webmcp';
import { getAuditLog, verifyAuditIntegrity } from 'tekivex-ui/headless';

getAgentToolManifest();                        // { version: 1, generator, tools: [...] }
onAgentToolsChange((m) => console.log(m));     // subscribe
getAuditLog({ component: 'webmcp' });          // every registration / call / refusal
verifyAuditIntegrity();                        // true unless the chain was tampered with
```

### Audit export

The in-memory trail keeps the last 500 entries of the whole library and
disappears with the page. To keep the registry's records, add a sink and
ship them to your server, where retention is decided:

```ts
import { addAgentAuditSink, createAgentAuditBatcher } from 'tekivex-ui/webmcp';

const batcher = createAgentAuditBatcher({
  send: (records) =>
    fetch('/api/agent-audit', { method: 'POST', body: JSON.stringify(records), keepalive: true }).then((r) => {
      if (!r.ok) throw new Error(String(r.status)); // kept and retried
    }),
  maxBatch: 50,   // send when this many are waiting
  flushMs: 5000,  // or after this long
  maxBuffer: 1000 // kept while offline; the oldest are dropped first
});
const removeSink = addAgentAuditSink(batcher.sink);
```

Each record is
`{ seq, time, action, details, propsHash, chainHash }`. `details` names the
tool, the call's `idempotencyKey`, and what was decided (missing scopes,
which authoriser refused, validation errors); it never contains input
values. `seq` goes up by one per record on the page, so a gap shows records
were lost, and `batcher.dropped` counts records dropped from a full buffer.
`propsHash` is `sha256(JSON.stringify(details))` and `chainHash` the entry's
link in the page's hash chain, so the server can check the details are the
ones the trail recorded. The batcher sends what is left when the page is
hidden; use `keepalive` or `navigator.sendBeacon` so that last request
survives. A sink that throws is ignored and never breaks a call.

### Tracing

Every call can be followed step by step:

```ts
import { onAgentToolTrace } from 'tekivex-ui/webmcp';

onAgentToolTrace((e) => {
  // e: { traceId, tool, via, step, elapsedMs, traceparent?, ok?, error? }
});
```

Steps, in order: `received`, `validated`, `authorized`,
`confirm_requested`, `confirmed`, `approval_issued`, `handler_started`,
`completed`. A refused call goes straight from where it stopped to
`completed`, which carries `ok` and the error code. `traceId` is the call's
idempotency key, so a trace, its audit records, the approval token and your
server's log line for the request all share one id. Pass a W3C
`traceparent` in `callAgentTool`'s options to join an existing trace; the
handler gets it as `ctx.traceparent` to forward to the server. Trace events
carry no input values.

## Developer tools

### Inspector

`TkxAgentToolInspector` lists the registered tools with their effect,
scopes and schema, calls one with editable sample input, and shows each
step of every call, including calls made by an agent:

```tsx
import { TkxAgentToolInspector } from 'tekivex-ui/webmcp';

export function AgentDevTools() {
  if (!import.meta.env.DEV) return null;
  return (
    <aside aria-label="Developer tools">
      <TkxAgentToolInspector maxCalls={50} />
    </aside>
  );
}
```

Calls from the inspector are real: they pass every gate (scopes,
authorisers, confirmation) and run the handler. Mount it in development
builds only. It sits well next to the `DevToolsPanel` from
`tekivex-ui/agent`, which shows the agent's own event stream. It is in the
webmcp entry, but an app that does not import it does not ship it.

### Generated documentation

`agentToolsToMarkdown()` writes a Markdown reference of every registered
tool: name, title, description, effect, confirmation, scopes, whether its
output may contain untrusted text, and a table of inputs with types,
constraints and nested properties. Text from tool definitions is escaped,
so a description cannot inject markup into the page it is published on.

```ts
import { agentToolsToMarkdown, getAgentToolManifest } from 'tekivex-ui/webmcp';

const markdown = agentToolsToMarkdown();                     // tools registered now
const fromFile = agentToolsToMarkdown(savedManifest, { title: 'Checkout tools' });
```

A good place for it is a test that mounts the app's tool providers and
compares the result with a committed file, so the reference cannot drift
from what agents actually see. `sampleAgentInput(schema)` builds a minimal
valid input for a tool, as the inspector does.

## Testing your tools

`validateAgentInput(raw, schema, limits?)` is exported so a unit test can
assert a schema rejects what it should. `resetAgentTools()` clears the
registry between tests.

The library's own tests run in CI on every change:

- `tests/webmcp.test.tsx` covers registration, every error code, both
  confirmation outcomes, the host bridge and the form tools end to end.
- `tests/webmcp-hardening.test.tsx` has adversarial cases for each finding
  of the source audit: undeclared and unreadable form values, nested unknown
  keys, each size limit, cycles, mutated and malformed schemas, tampered,
  late and concurrent confirmations, and several confirmation UIs.
- `tests/webmcp-authz.test.tsx` covers authorisers, effect classes, scopes,
  call descriptions, idempotency keys, and signed approvals verified by the
  real `createApprovalVerifier`, including tampered bodies and replays.
- `tests/webmcp-governance.test.tsx` covers audit export and batching,
  the central policy (validation, and that it never loosens a tool),
  tracing, the generated docs and the inspector.
- `tests/webmcp-interop.test.tsx` runs the bridge against mocks of each API
  shape that follow the draft's registration rules, plus the lifecycle,
  cancellation, React Strict Mode, transitions, Suspense, and hydration of
  server-rendered HTML. `tests/webmcp-ssr.test.tsx` server-renders every
  binding in plain Node, with no DOM.
- `tests/browser-webmcp/` runs in real browsers: the confirmation dialog in
  Chromium, Firefox and WebKit, and the bridge against Chromium's own
  WebMCP implementation. Its results are the [Browser support](#browser-support) table.
- `scripts/consumer-smoke.mjs` installs the packed package into fresh
  Vite (React 18 and 19) and Next.js App Router apps, and checks that a tool
  registers once after hydration, with no hydration warnings, and can be
  called through the browser's API where the browser has one.

## Browser support

The WebMCP API is a W3C Community Group draft and has changed shape more than
once. The registry publishes to whichever of these the page has, in this
order, and to one only, so an agent never sees a tool twice:

| Shape | Where it comes from | How tools are registered and removed |
|---|---|---|
| `window.toolManager` | The CG draft since 2026-12-14 | `registerTool({ name, naturalLanguageProperties, execute }, { signal })`; abort the signal |
| `document.modelContext` | The draft before that; Chromium 158 behind `--enable-features=WebMCP` | `registerTool({ name, title, description, inputSchema, outputSchema, annotations, execute }, { signal })`; abort the signal |
| `navigator.modelContext` | The early preview | `registerTool(tool)`; `unregisterTool(name)` |

What the bridge sends, for the two draft shapes:

- `annotations.readOnlyHint` for `effect: 'read'`, `consequentialHint` for
  destructive or confirmation-gated tools, and `untrustedContentHint` for
  tools declared with `untrustedOutput: true`; `title` when the tool has one.
- `execute` resolves with `{ ok, summary, data }` or
  `{ ok: false, error, message }`, described by `outputSchema`. A refusal is
  a value, not a rejection, because the browser turns a rejected `execute`
  into an opaque "Tool execution failed" and the agent would never learn
  why. The early-preview shape keeps throwing, as before.
- The `AbortSignal` the browser passes to `execute` cancels the call: an
  open confirmation is withdrawn, the call returns `cancelled`, and a
  running handler sees it as `ctx.signal`.

Lifecycle:

- **API added late.** A polyfill or extension may add the API after the page
  loaded. The registry checks again on `load`, and `refreshAgentHost()`
  publishes anything unpublished on demand. When a newer shape appears, the
  tools move to it.
- **Back/forward cache.** On `pagehide` every tool is withdrawn from the
  browser; on `pageshow` they are published again. The in-page registry and
  manifests are kept.
- **Re-registration.** The browser refuses a second tool with the same name,
  so a re-registered tool (React Strict Mode does this on every mount) is
  withdrawn before the new one is published.
- **Refused registration.** If the browser refuses a tool, a security event
  is emitted, the tool stays callable in the page, and `refreshAgentHost()`
  tries again.

`getAgentHostKind()` says which shape is in use, or `null` when there is none.
Server rendering is safe: the module touches no browser global until a tool
is registered, and hooks register in effects, which do not run on the server.

### Compatibility, from the latest test run

This table is generated from the real-browser suite by
`scripts/webmcp-compat.mjs`; CI fails if it does not match the results.

<!-- webmcp-compat:start -->
<!-- Generated by scripts/webmcp-compat.mjs from playwright.webmcp.config.ts results. Do not edit. -->

| | Chromium | Firefox | WebKit | Chromium, WebMCP flag |
|---|:---:|:---:|:---:|:---:|
| **Confirmation dialog** |  |  |  |  |
| Named modal dialog; the call is described in text | ✅ | ✅ | ✅ | — |
| No serious or critical axe violations | ✅ | ✅ | ✅ | — |
| Focus moves in, is trapped, and returns on Escape | ✅ | ✅ | ✅ | — |
| Allow works from the keyboard | ✅ | ✅ | ✅ | — |
| Technical details open from the keyboard | ✅ | ✅ | ✅ | — |
| Requests are asked one at a time | ✅ | ✅ | ✅ | — |
| Unanswered requests expire and close | ✅ | ✅ | ✅ | — |
| A cancelled call is withdrawn | ✅ | ✅ | ✅ | — |
| **The browser's own WebMCP API** |  |  |  |  |
| Tools are listed, with annotations | — | — | — | skipped [1] |
| A call through the browser runs the handler | — | — | — | skipped [1] |
| A refusal reaches the agent with its reason | — | — | — | skipped [1] |
| A destructive call waits for the person | — | — | — | skipped [1] |
| The agent cancelling withdraws the confirmation | — | — | — | skipped [1] |
| Unmounting removes the tools | — | — | — | skipped [1] |

✅ passed · ❌ failed · — not applicable to this column

- **Chromium:** chromium 147.0.7727.15
- **Firefox:** firefox 148.0.2
- **WebKit:** webkit 26.4
- **Chromium, WebMCP flag:** chromium 147.0.7727.15; page API navigator-model-context, agent API none
- [1] Chromium 147.0.7727.15 has no agent-side API (getTools / listTools) to drive
<!-- webmcp-compat:end -->

The Chromium that CI installs (Playwright 1.59) has only the early-preview
`navigator.modelContext` and no agent-side API, so the native tests skip
there. They passed against Chromium 158 (Chrome for Testing), which has
`document.modelContext`, when this suite was written; that run is not part
of CI, so it is not in the table.

What these tests do not cover: no screen reader is driven. The
accessibility-tree check reads what browsers give assistive technology, and
the dialog's screen-reader behaviour comes from `TkxModal`, whose manual
results are in [component-a11y.md](component-a11y.md). Agents themselves
are not tested; the native tests call the browser API the way an agent
would.

## Relationship to `tekivex-ui/mcp` and `tekivex-ui/agent`

| Entry | Direction | Audience |
|---|---|---|
| `tekivex-ui/mcp` | Assistant → **this library's source** | Developers building with tekivex-ui in Claude / Cursor |
| `tekivex-ui/agent` | Your app → **model providers** | Apps that embed an LLM agent |
| `tekivex-ui/webmcp` | Browser agent → **your running UI** | End users whose assistant operates your product |

## Spec status

WebMCP is a W3C Web Machine Learning Community Group draft, not a standard,
and has changed shape more than once (see [Browser support](#browser-support)).
This module feature-detects each shape at call time and never depends on it
for correctness: the global and DOM manifests work in every browser shipped
since 2017. When the API moves again, the change is confined to the bridge in
`src/webmcp/registry.ts`.
