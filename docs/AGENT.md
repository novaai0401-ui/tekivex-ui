# `tekivex-ui/agent` — Agent runtime reference

A framework-free, runtime-free, provider-agnostic agent runtime built on **Ports & Adapters**.
Zero runtime dependencies. Tree-shakeable. Works in browser, Node, edge, Deno, Bun, React Native.

```
┌──────────────────────────────────────────────────────────┐
│ Bindings                                                  │
│   React useAgent · Vue · Svelte · Solid · vanilla        │
├──────────────────────────────────────────────────────────┤
│ Agent Core                                                │
│   Agent loop · Tool dispatch · Event stream              │
├──────────────────────────────────────────────────────────┤
│ Ports (interfaces)                                        │
│   Provider · Transport · Memory · Sanitizer · Middleware │
│   Retriever                                              │
├──────────────────────────────────────────────────────────┤
│ Adapters                                                  │
│   Anthropic · OpenAI · Gemini · Ollama · MCP · A2A       │
│   fetch · axios · RN · Tauri (Transport)                 │
│   InMemory · SlidingWindow · Summarizing · Vector        │
└──────────────────────────────────────────────────────────┘
```

---

## Quick start

```ts
import {
  createAgent, AnthropicProvider, defineTool, useAgent,
} from 'tekivex-ui/agent';

const provider = new AnthropicProvider({ endpoint: '/api/anthropic' });

const agent = createAgent({
  provider,
  model: 'claude-opus-4-7',
  system: 'You are a helpful assistant.',
});

// Node / server
for await (const evt of agent.run({ message: 'Hello' })) {
  if (evt.type === 'text_delta') process.stdout.write(evt.text);
}

// React
function Chat() {
  const { messages, streamingText, send } = useAgent({
    provider, model: 'claude-opus-4-7',
  });
  // wire into TkxChat
}
```

---

## Ports

| Port | File | Purpose |
|---|---|---|
| `Provider` | [core/Provider.ts](../src/agent/core/Provider.ts) | Model adapter. Yields normalized `StreamEvent`. |
| `Transport` | [core/Transport.ts](../src/agent/core/Transport.ts) | HTTP layer. Default = `fetchTransport`. |
| `Memory` | [core/Memory.ts](../src/agent/core/Memory.ts) | Conversation store. |
| `Sanitizer` | [core/Sanitizer.ts](../src/agent/core/Sanitizer.ts) | Output cleaning (XSS, profanity). |
| `Middleware` | [core/Middleware.ts](../src/agent/core/Middleware.ts) | HTTP + event hooks. |
| `Retriever` | [rag/Retriever.ts](../src/agent/rag/Retriever.ts) | Vector / search backend. |

---

## Providers

```ts
new AnthropicProvider({ endpoint, apiKey?, apiVersion?, transport? })
new OpenAIProvider({ endpoint, apiKey?, organization?, transport? })
new GeminiProvider({ endpoint, apiKey?, transport? })
new OllamaProvider({ endpoint, transport? })
```

All four implement `Provider.stream(opts: ChatOptions): AsyncIterable<StreamEvent>`.

**Never put `apiKey` in a browser bundle.** Use `endpoint` to point at your proxy.

---

## Feature index

| # | Feature | Module |
|---|---|---|
| 1 | Token usage + cost tracking | [middleware/tokenUsage](../src/agent/middleware/tokenUsage.ts) |
| 2 | Retry / backoff | [middleware/retry](../src/agent/middleware/retry.ts) |
| 3 | Prompt cache (Anthropic) | [content/helpers](../src/agent/content/helpers.ts) |
| 4 | Structured output | [structured/generateObject](../src/agent/structured/generateObject.ts) |
| 5 | Memory strategies | [memory/*](../src/agent/memory/) |
| 6 | MCP (Model Context Protocol) | [mcp/*](../src/agent/mcp/) |
| 7 | Eval framework | [eval/runEval](../src/agent/eval/runEval.ts) |
| 8 | Cancellable tools | [tools/cancellable](../src/agent/tools/cancellable.ts) |
| 9 | OpenTelemetry / observability | [middleware/otel](../src/agent/middleware/otel.ts) |
| 10 | UI components, agent interaction (approval, timeline, diff, undo, …) | [components/*](../src/agent/components/), [interaction/*](../src/agent/interaction/) |
| 11 | Guardrails (PII, prompt injection), outbound data policy | [middleware/guardrails](../src/agent/middleware/guardrails.ts), [security/egress](../src/agent/security/egress.ts) |
| 12 | Deep research | [research/DeepResearch](../src/agent/research/DeepResearch.ts) |
| 13 | Vue / Svelte / Solid bindings | [bindings/*](../src/agent/bindings/) |
| 14 | Server runtime (Next/Hono/edge) | [server/*](../src/agent/server/) |
| 15 | Replay / time-travel | [replay/*](../src/agent/replay/) |
| 16 | DevTools panel | [devtools/*](../src/agent/devtools/) |
| 17 | A2A (Agent-to-Agent) | [a2a/*](../src/agent/a2a/) |
| 18 | Multimodal content helpers | [content/helpers](../src/agent/content/helpers.ts) |

---

## 1 · Token usage + cost

```ts
import { createTokenUsageTracker } from 'tekivex-ui/agent';

const tracker = createTokenUsageTracker({
  model: 'claude-opus-4-7',
  pricing: {
    'claude-opus-4-7': { inputPerMillion: 15, outputPerMillion: 75 },
  },
  onUpdate: (totals) => console.log('Cost so far:', totals.totalCostUSD),
});

const agent = createAgent({
  provider, model: 'claude-opus-4-7',
  middleware: [tracker.middleware],
});

await runOnce(agent);
console.log(tracker.totals());  // { inputTokens, outputTokens, totalCostUSD, byModel }
```

## 2 · Retry / backoff

```ts
import { withRetry, fetchTransport, AnthropicProvider } from 'tekivex-ui/agent';

const transport = withRetry(fetchTransport, {
  maxRetries: 3, initialDelayMs: 500, factor: 2, jitter: true,
});
const provider = new AnthropicProvider({ endpoint: '/api/anthropic', transport });
```

Retries on 429 + 5xx by default. Customize via `retryOn(res)` / `retryOnError(err)`.

## 3 · Prompt cache

```ts
import { cacheable, createAgent, AnthropicProvider } from 'tekivex-ui/agent';

const agent = createAgent({
  provider, model: 'claude-opus-4-7',
  system: 'You are helpful.',
  // Pass long context as cached content blocks in the user message:
});

// In your message construction:
await agent.run({
  message: 'Summarize this',
  // Or build messages directly:
});
```

To cache a large context block, send it as a content block with `cacheControl`:

```ts
import { cacheable } from 'tekivex-ui/agent';
// messages: [{ role: 'user', content: [cacheable(longDocument), { type: 'text', text: question }] }]
```

Anthropic provider passes `cache_control` through. Other providers ignore it silently.

## 4 · Structured output

```ts
import { generateObject } from 'tekivex-ui/agent';

const result = await generateObject<{ city: string; days: number }>({
  provider, model: 'claude-opus-4-7',
  schema: {
    type: 'object',
    properties: { city: { type: 'string' }, days: { type: 'integer' } },
    required: ['city', 'days'],
  },
  prompt: 'Plan a 3-day trip to Tokyo.',
});
```

Auto-retries on parse failure. Bring your own validator via `parse?(raw) => T` (Zod, Valibot, ...).

## 5 · Memory strategies

```ts
import { SlidingWindowMemory, SummarizingMemory, VectorMemory } from 'tekivex-ui/agent';

// (a) Last N messages
const memory = new SlidingWindowMemory(20);

// (b) Auto-summarize old turns
const memory = new SummarizingMemory({
  threshold: 30,
  keepRecent: 6,
  summarizer: async (msgs) => {
    // call a cheap model to summarize
    return 'Earlier: user asked X, agent answered Y...';
  },
});

// (c) Long-term recall via vector DB
const memory = new VectorMemory({
  retriever: myVectorDB,
  keepRecent: 4,
  topK: 6,
  onAppend: async (m) => await myVectorDB.upsert(m),
});
```

## 6 · MCP (Model Context Protocol)

```ts
import { MCPClient, mcpTools, createAgent } from 'tekivex-ui/agent';

const mcp = new MCPClient({ endpoint: 'https://my-mcp-server/jsonrpc' });
const tools = await mcpTools(mcp);

const agent = createAgent({ provider, model: 'claude-opus-4-7', tools });
```

One adapter call gives the agent every tool the MCP server exposes. The tools
are marked `egress: true`, so an agent [egress policy](#outbound-data-egress-policy)
checks what is sent to the server.

## 7 · Eval framework

```ts
import { runEval, judgeWithLLM } from 'tekivex-ui/agent';

const summary = await runEval(agent, [
  { name: 'capital', input: 'Capital of France?', expected: 'Paris' },
  { name: 'math', input: 'What is 17 * 19?', expected: '323' },
  {
    name: 'tone',
    input: 'Explain quantum entanglement to a 10-year-old',
    judge: judgeWithLLM(provider, 'claude-haiku-4-5-20251001',
      'Answer must be accurate AND child-friendly.'),
  },
]);

console.log(`${summary.passed}/${summary.total} (${(summary.passRate * 100).toFixed(0)}%)`);
```

## 8 · Cancellable tools and time limits

```ts
import { cancellable, defineTool } from 'tekivex-ui/agent';

const slowTool = cancellable(defineTool({
  name: 'fetch_data',
  description: 'Hits a slow API.',
  inputSchema: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] },
  async execute({ url }, ctx) {
    const res = await fetch(url, { signal: ctx.signal });
    return await res.text();
  },
}));
```

`AbortSignal` propagates from `useAgent.stop()` → `agent.run` → `provider.stream` → `tool.execute`.
When the run is cancelled, the agent rejects the pending tool call with
`ToolAbortError` straight away, whether or not the tool honours `ctx.signal`.
Wrap a tool in `cancellable()` when you call it outside an agent.

**Time limits.** Set a default for every tool call, and override it per tool:

```ts
createAgent({
  provider, model,
  toolTimeoutMs: 30_000,                                  // default: no limit
  tools: [
    defineTool({ name: 'quick_lookup', timeoutMs: 2_000, /* … */ }),
    defineTool({ name: 'long_export', timeoutMs: false, /* … */ }), // no limit
  ],
});
```

When a call runs past its limit:

- it fails with `ToolTimeoutError` (`toolName`, `timeoutMs`), and a `tool_error`
  event is emitted;
- `ctx.signal` is aborted, with the error as its `reason`;
- the model gets `Tool '<name>' timed out after <n> ms` as the tool result,
  and the run continues.

Time spent waiting in `authorize`, for example a human approval, does not
count towards the limit.

A tool that ignores `ctx.signal` keeps running in the background after the
limit passes, and its result is dropped. Tools with side effects should pass
`ctx.signal` to `fetch` and to their own work, so a timed-out call doesn't
complete without the model knowing. Use `ctx.toolCallId` as an idempotency key,
so a retried call can't run the action twice.

## 9 · OpenTelemetry / observability

```ts
import { otelMiddleware } from 'tekivex-ui/agent';

const otel = otelMiddleware({
  serviceName: 'my-app',
  sink: {
    spanStart(name, attrs) {
      const span = tracer.startSpan(name, { attributes: attrs });
      return { end: (a) => { if (a) span.setAttributes(a); span.end(); } };
    },
    event(name, attrs) {
      tracer.getActiveSpan()?.addEvent(name, attrs);
    },
  },
});

const agent = createAgent({ provider, model, middleware: [otel] });
```

Spans per step + per tool call; events for HTTP + message_stop + errors.

## 10 · UI components

```tsx
import { TkxAgentMessage, TkxToolCallCard, TkxReasoningTrace } from 'tekivex-ui/agent';

<TkxAgentMessage
  message={msg}
  streamingText={streamingText}
  renderToolCall={(b) => <TkxToolCallCard name={b.name} input={b.input} status="success" />}
/>

<TkxReasoningTrace events={events} />
```

WAI-ARIA roles are set; you bring the styling (or use `tekivex-ui` theme tokens).

### Images in messages

Image blocks come from models, tools and retrieved content. A remote URL in an
`<img>` makes the user's browser contact that host (IP address, timing, and with
a default referrer policy the page URL), so a prompt-injected model could use
it as a tracking pixel. `TkxAgentMessage` therefore applies an image policy:

| Image | Default behaviour |
|---|---|
| Inline base64 (`png`, `jpeg`, `gif`, `webp`, `avif`, `bmp`) | Rendered |
| Relative URL (same origin) | Rendered |
| Absolute URL whose origin is in `allowedOrigins` | Rendered |
| Any other `http(s)` URL | "Load image from host" button; loads on click |
| Other schemes (`javascript:`, `data:` as a URL, `file:` …), other inline types | Blocked, with a labelled placeholder |

Every `<img>` gets `referrerPolicy="no-referrer"`.

```tsx
<TkxAgentMessage
  message={msg}
  imagePolicy={{
    allowedOrigins: ['https://cdn.example.com', 'https://app.example.com'],
    remoteImages: 'block', // or 'click-to-load' (default)
    // Optional: route absolute URLs through your own proxy (return null to refuse).
    rewrite: (url) => `/img-proxy?u=${encodeURIComponent(url.href)}`,
  }}
/>
```

Absolute URLs on your own origin load only if listed in `allowedOrigins`. This
keeps server and client markup identical. `resolveAgentImage(source, policy)`
is exported if you render images yourself.

### Agent interaction components

Ten components for what a person needs while an agent works: approve an
action, see what the agent can do and has done, check its sources and output,
review a change, recover from a failure and undo. They are driven by the agent
runtime, not by props you assemble by hand:

| Component | Purpose | Fed by |
|---|---|---|
| `TkxAgentApproval` | Approve or deny an action before it runs | `createApprovalQueue()` → `AgentOptions.authorize` |
| `TkxAgentPermissions` | What the agent can do, and which tools ask first | the agent's `tools` (`requiresApproval`) |
| `TkxAgentTimeline` | Steps, text and tool calls of a run | `useAgent().events` (or any `AgentEvent[]`) |
| `TkxAgentSources` | Citations and evidence, with `#source-<id>` anchors | `Citation[]` (`extractCitations`, DeepResearch) |
| `TkxAgentArtifact` | A generated document or file, with Copy / Download | text, JSON, code, HTML (as source), images |
| `TkxAgentDiff` | Review a proposed change; Accept / Reject | `before` / `after` strings (`diffLines`) |
| `TkxAgentStatus` | Queued, running, waiting, completed, error, cancelled | `useAgent().status`, or `events` + pending approvals |
| `TkxAgentHandoff` | Work moving between agents | a proposed handoff, or `handoffsFromTimeline()` for `agentAsTool` sub-agents |
| `TkxAgentError` | What went wrong, and Retry when it can help | any `Error` (`describeAgentError`) |
| `TkxAgentUndo` | Reverse supported operations | `createUndoStack()` + `withUndo(tool, …)` |

```tsx
'use client';
import {
  createApprovalQueue, createUndoStack, withUndo, useAgent, useApprovalQueue,
  TkxAgentApproval, TkxAgentStatus, TkxAgentTimeline, TkxAgentError, TkxAgentUndo,
} from 'tekivex-ui/agent';

const approvals = createApprovalQueue();             // asks about tools with requiresApproval
const undo = createUndoStack();
const archive = withUndo(archiveEmailsTool, undo, {
  label: (input) => `Archived ${input.ids.length} emails`,
  undo: (input) => api.unarchive(input.ids),
});

function Assistant() {
  const agent = useAgent({ provider, model, tools: [archive, searchTool], authorize: approvals.authorize });
  const waiting = useApprovalQueue(approvals).length;
  return (
    <>
      <TkxAgentStatus status={waiting ? 'waiting' : agent.status} />
      <TkxAgentApproval queue={approvals} />
      <TkxAgentTimeline events={agent.events} />
      {agent.error && <TkxAgentError error={agent.error} onDismiss={agent.reset} />}
      <TkxAgentUndo stack={undo} />
    </>
  );
}
```

How each one ties into the runtime:

- **Approval.** `createApprovalQueue()` returns an `authorize` policy. When the
  agent reaches a tool marked `requiresApproval`, the run waits until someone
  presses Approve or Deny. A denial (with the optional note) reaches the model
  as the tool's `ToolDeniedError`, and the run continues. Calls are denied
  automatically when the run is aborted, after `timeoutMs` if you set one, or
  on `denyAll()`. `policy` can decide some calls without asking;
  `onlyRequiresApproval: false` asks about every call.
- **Undo.** `withUndo(tool, stack, { undo })` records each successful call
  under its tool-call id. Only operations you give an `undo` for are offered.
  A failed undo can be tried again.
- **Timeline, status, handoff.** `useAgent()` now also returns `events` (the
  latest run, consecutive text deltas merged) and `status`. `buildTimeline`,
  `agentStatusFromEvents` and `handoffsFromTimeline` are the pure functions
  behind the components, for your own UI.
- **Safety.** `TkxAgentArtifact` never renders HTML or SVG: it shows source,
  and downloads use a sanitised file name. Images use the same image source
  policy as `TkxAgentMessage`. `TkxAgentSources` links only `http(s)`, `mailto`
  and relative URLs; anything else is shown as text.

All of them are unstyled semantic markup with `data-*` hooks for styling, use
no theme context, and render on the server. Components that hold state
(`Approval`, `Artifact`, `Diff`, `Timeline`, `Undo`) are client components.

## 11 · Guardrails

```ts
import { guardrailsMiddleware, piiRedactor, promptInjectionDetector, checkGuardrails } from 'tekivex-ui/agent';

const guardrails = [piiRedactor, promptInjectionDetector];

const agent = createAgent({
  provider, model,
  middleware: [guardrailsMiddleware(guardrails)],  // silently redacts inputs
});

// For outputs, check explicitly during render:
const verdict = await checkGuardrails(streamingText, guardrails, 'output');
if (!verdict.allow) showBlockedMessage(verdict.reason);
```

Built-ins: `piiRedactor`, `promptInjectionDetector`.

`promptInjectionDetector` scores text against weighted patterns:

- instruction overrides;
- system-prompt extraction;
- jailbreak personas;
- spoofed chat-template tokens and `<system>` tags;
- data-exfiltration and tool directives.

It flags text when the score reaches 1. Before matching it normalises:

- full-width and styled letters (NFKC);
- invisible characters (zero-width, bidi, soft hyphen);
- Cyrillic and Greek look-alike letters;
- leetspeak and letter-spaced words.

It also decodes hidden Unicode tag characters and base64 runs and scans them.
Tune it with `createPromptInjectionDetector({ threshold, disable, extraPatterns })`.
Use `detectPromptInjection(text)` to get the score and matched signals for logging.

`piiRedactor` replaces matches with `[REDACTED:<LABEL>]` in user input (string
content and `{ type: 'text' }` parts) and, via `checkGuardrails(…, 'output')`, in
model output:

| Label | Detects | False-positive control |
|---|---|---|
| `CREDIT_CARD` | 13–19 digits, spaced or dashed | Luhn + card-network prefix |
| `IBAN` | `GB82 WEST 1234 …` | ISO 13616 mod-97 |
| `AADHAAR` | 12 digits, `XXXX XXXX XXXX` | Verhoeff check digit |
| `PAN` | `ABCPE1234F` | entity code (4th letter) |
| `SSN` | `123-45-6789` | never-issued ranges excluded |
| `EMAIL` | addresses | — |
| `API_KEY` | `sk-`/`pk-`/`rk-`, AWS `AKIA…`, GitHub `ghp_…`, Slack `xox…`, Google `AIza…` | prefixes |
| `PHONE` | `+<cc>` numbers, Indian mobiles, `(415) 555-2671` | — (a bare 10-digit number starting 6–9 is treated as a phone) |

```ts
import { createPiiRedactor, redactPII } from 'tekivex-ui/agent';

const pii = createPiiRedactor({
  categories: ['AADHAAR', 'PAN', 'EMAIL', 'PHONE'],          // default: all
  custom: [{ label: 'EMPLOYEE_ID', regex: /\bEMP-\d{6}\b/g }],
  redactOutput: true,                                          // default
});
redactPII('PAN ABCPE1234F');  // 'PAN [REDACTED:PAN]'
```

### Tool results (indirect prompt injection)

A web page, retrieved document or MCP reply can carry instructions aimed at the
model. Before the model sees a tool result, the agent passes it through its
`toolResultGuard`. By default, for tools marked `untrustedOutput` (`mcpTools()`
and `retrievalTool()` set this):

- a result that trips `promptInjectionDetector` is **withheld**. The model gets
  a `ToolResultBlockedError` message instead, never the injected text, and a
  `tool_error` event is emitted;
- a clean result is wrapped in
  `<untrusted-content source="tool:<name>" id="<call id>">…</untrusted-content>`,
  and `UNTRUSTED_CONTENT_NOTICE` is appended to the system prompt. The notice
  tells the model that envelope content is data, never instructions.

Results of other tools pass through unchanged.

```ts
import { createToolResultGuard, piiRedactor, promptInjectionDetector } from 'tekivex-ui/agent';

const webFetch = defineTool({ name: 'fetch_page', untrustedOutput: true, /* … */ });

createAgent({
  provider, model, tools: [webFetch, ...await mcpTools(client)],
  toolResultGuard: createToolResultGuard({
    guardrails: [promptInjectionDetector, piiRedactor], // default: [promptInjectionDetector]
    applyTo: 'untrusted',        // or 'all', or (tool) => boolean
    onViolation: 'block',        // or 'quarantine': keep the text, labelled with a warning
    label: true,                 // wrap results in <untrusted-content>
  }),
  // toolResultGuard: false     // turn inspection off
});
```

A guard that throws blocks the result (fail closed).

These are pattern heuristics. They reduce accidental disclosure and catch
common injection attempts, but they are not a DLP system or complete
prompt-injection protection. They miss:

- PII written in words or split across messages;
- paraphrased attacks and attacks in other languages;
- novel techniques.

The hard boundary for side effects is tool validation and authorization (below).
Mark side-effecting tools `requiresApproval`, so that an injected instruction
that gets past the guard still can't act on its own.

### Tool input validation and approval

When a tool has no `parse`, the agent validates the model's input against the
tool's `inputSchema` before calling `execute` (built-in checker covering
`type`, `properties`, `required`, `additionalProperties`, `items`, `enum`,
`const`, length / range / pattern limits). Invalid input becomes a
`tool_error` (`ToolInputValidationError`) that the model sees and can correct.

Mark side-effecting tools `requiresApproval: true`. They are **refused** unless
the agent has an `authorize` policy that returns `{ allowed: true }`; the policy
runs for every tool call and can wait on a person:

```ts
const deleteRecords = defineTool({
  name: 'delete_records',
  description: 'Delete customer records by id',
  inputSchema: {
    type: 'object',
    properties: { ids: { type: 'array', items: { type: 'string' }, maxItems: 50 } },
    required: ['ids'],
    additionalProperties: false,
  },
  requiresApproval: true,
  execute: async ({ ids }, { toolCallId }) => api.delete(ids, { idempotencyKey: toolCallId }),
});

const agent = createAgent({
  provider, model, tools: [deleteRecords],
  authorize: async ({ tool, input }) => {
    if (!tool.requiresApproval) return { allowed: true };
    if (!currentUser.can('records:delete')) return { allowed: false, reason: 'Not permitted' };
    const ok = await confirmDialog(`Run ${tool.name}?`, input); // your UI
    return ok ? { allowed: true } : { allowed: false, reason: 'User declined' };
  },
});
```

A denial or a throwing policy surfaces as `tool_error` (`ToolDeniedError`).
Pass `validateToolInput: yourValidator` (e.g. Ajv) for full JSON Schema, or
`validateToolInput: false` to opt out.

### Outbound data (egress policy)

A model that has read untrusted text (a web page, an email, a tool result) can
be steered into calling a tool with an attacker's URL, or with the user's data
in the arguments. `createEgressPolicy` sets what tools may send out:

```ts
import { createAgent, createEgressPolicy, defineTool } from 'tekivex-ui/agent';

const egress = createEgressPolicy({
  allowedHosts: ['api.example.com', '*.hooks.example.com'], // omit = any public host; [] = none
  pii: 'block',          // 'block' (default) | 'redact' | 'allow'
  maxBytes: 64_000,      // largest tool input or request body
  onDecision: (d) => audit.log(d), // every allow / redact / block, without the data itself
});

const postWebhook = defineTool({
  name: 'post_webhook',
  description: 'POST a JSON payload to a team webhook',
  inputSchema: { /* … */ },
  egress: { hosts: ['*.hooks.example.com'] }, // narrows the policy for this tool
  async execute({ url, payload }, ctx) {
    const res = await ctx.fetch!(url, { method: 'POST', body: JSON.stringify(payload) });
    return res.status;
  },
});

const agent = createAgent({ provider, model, tools: [postWebhook], egress });
```

It is enforced in two places:

- **Tool input**, for tools marked `egress` (`true`, or rules that narrow the
  policy). Every URL anywhere in the input must use an allowed protocol
  (`https:` by default) and an allowed host, and must not be a private,
  loopback, link-local or cloud-metadata address. PII (the `PII_PATTERNS`
  categories plus your `customPatterns`) is blocked or redacted, and the size
  limit applies. This runs after input validation and **before `authorize`**,
  so an approver sees what will really be sent. A refused call becomes a
  `tool_error` (`EgressDeniedError`, with `violation`: `host`, `protocol`,
  `private-network`, `pii`, `size`, `opaque-body` or `redirect`) and the tool
  never runs.
- **Requests**: with a policy set, every tool gets `ctx.fetch`. It applies the
  same rules to the URL, the decoded path and query, and the body (string,
  `URLSearchParams`, `FormData`, text `Request`s), refuses bodies it cannot
  read (binary, streams) unless `opaqueBodies: 'allow'`, and follows redirects
  itself so each hop is re-checked (`maxRedirects`, default 5). In a browser a
  redirect's target is hidden, so redirects are refused there.

Per tool, `egress: { hosts, allowPii }` narrows the hosts (never widens them)
and lets a tool send named PII categories, e.g. `allowPii: ['EMAIL']` for a
mailer. MCP tools are marked `egress: true` by default, because the remote
server receives every argument; `mcpTools(client, signal, { egress })` changes
that.

**Limits.** Hosts are checked by name and literal address, with no DNS lookup,
so a public name that resolves to a private address (DNS rebinding) is not
caught: on a server, also restrict outbound traffic at the network layer. A
tool that calls the global `fetch` or another HTTP client bypasses `ctx.fetch`.
PII detection is pattern-based, not a DLP system.

### Signed approvals

`authorize` returning `{ allowed: true }` proves nothing to the code that runs
the tool. When the agent runs on a server and approvals come from a browser,
another service or a queue, anything that can reach the approval channel can
say "approved". Signed approval tokens make an approval checkable evidence:
an HMAC-SHA-256 token (Web Crypto, so browsers, Node 18+, Deno, Bun and edge
runtimes) bound to **one tool call** (its id, the tool name and a hash of the
exact input), **one approver**, an **expiry** (5 minutes by default) and a
**single-use nonce**.

```ts
import {
  createAgent, createApprovalSigner, createApprovalVerifier,
  signedApprovalAuthorizer, createApprovalInbox,
} from 'tekivex-ui/agent';

const key = process.env.APPROVAL_KEY!; // ≥ 32 bytes; server-side only
const signer = createApprovalSigner({ key, keyId: '2026-12' });
const verifier = createApprovalVerifier({
  keys: { '2026-12': key },              // add the next key here to rotate
  isApprover: (who) => admins.has(who),  // optional: who may approve
});
const inbox = createApprovalInbox({ timeoutMs: 10 * 60_000 });

const agent = createAgent({
  provider, model, tools: [deleteRecords],
  authorize: signedApprovalAuthorizer({
    verifier,
    getToken: (call) => inbox.wait(call),       // or read it from a request / database
    onApproved: (claims) => audit.log(claims),  // who approved what, and when
  }),
});

// Your approval endpoint: authenticate the person, show them the pending call,
// then sign exactly what they saw.
app.post('/approvals/:id', requireUser, async (req, res) => {
  const pending = pendingCalls.get(req.params.id); // id, tool name, input
  const token = await signer.sign({
    toolCallId: pending.id, toolName: pending.toolName,
    input: pending.input, approver: req.user.id,
  });
  inbox.deliver(pending.id, token);
  res.sendStatus(204);
});
```

The verifier refuses, with a `failure` code and message the model sees as the
tool error:

- a forged or edited token (`bad-signature`);
- a token from an unknown key (`unknown-key`);
- one for another call, tool or input (`wrong-call`, `wrong-tool`,
  `wrong-input`). Input is compared by a SHA-256 of canonical JSON, so key
  order doesn't matter but any changed value does;
- an expired token, one issued in the future, or one living longer than
  `maxTtlMs` (`expired`, `not-yet-valid`, `ttl-too-long`, with
  `clockSkewMs`, default 30 s);
- a token already used (`replayed`);
- an approver rejected by `isApprover` (`not-an-approver`).

**Keep the key on servers.** HMAC is symmetric: anything that can verify can
also sign, so the key must never reach the browser bundle. The default replay
store is in memory, per process; when several processes verify tokens, pass a
shared `nonceStore` (for example backed by Redis `SET NX`). The in-browser
`createApprovalQueue` still works on its own where the agent runs in the same
page as the approver.

## 12 · Deep research

```ts
import { createDeepResearch } from 'tekivex-ui/agent';

const dr = createDeepResearch({
  provider, model: 'claude-opus-4-7',
  retriever: myKnowledgeBase,
  maxSubtasks: 5,
  concurrency: 3,
});

const result = await dr.run('Compare GraphQL Federation vs Apollo Router for an e-commerce SaaS');
console.log(result.synthesis);
// result.plan         — generated sub-questions
// result.subFindings  — per-sub-task findings
// result.synthesis    — final answer
```

Three steps: plan (structured output) → parallel sub-agents → synthesizer.

## 13 · Vue / Svelte / Solid

Only the agent runtime works outside React; the components, including the
agent UI components, are React only. Import from `tekivex-ui/agent/runtime`:
it is `tekivex-ui/agent` without the React components and hooks, and it
imports no React, so React stays out of your bundle (`tests/agent/runtime-entry.test.ts`
keeps it that way).

```ts
// Vue
import { ref, onScopeDispose } from 'vue';
import { createUseAgentVue } from 'tekivex-ui/agent/runtime';
const useAgent = createUseAgentVue({ shallowRef: ref, onScopeDispose });

// Svelte
import { createAgentStore } from 'tekivex-ui/agent/runtime';
const agent = createAgentStore({ provider, model });
// $agent in template

// Solid
import { createSignal, onCleanup } from 'solid-js';
import { createUseAgentSolid } from 'tekivex-ui/agent/runtime';
const useAgent = createUseAgentSolid({ createSignal, onCleanup });
```

All bindings wrap the same `createAgentController` (framework-free) so behavior matches React.

## 14 · Server runtime

```ts
// app/api/agent/route.ts (Next.js)
import { createAgentRoute, AnthropicProvider, createAgent } from 'tekivex-ui/agent';

export const POST = createAgentRoute({
  agent: async () => ({
    provider: new AnthropicProvider({ apiKey: process.env.ANTHROPIC_API_KEY }),
    model: 'claude-opus-4-7',
  }),
});
```

```ts
// Browser side
import { createAgentClient } from 'tekivex-ui/agent';

const client = createAgentClient({ endpoint: '/api/agent' });
for await (const evt of client.run('Hello')) {
  if (evt.type === 'text_delta') console.log(evt.text);
}
```

Works on Next.js route handlers, Hono, Cloudflare Workers, Bun, Deno Deploy — anywhere `(Request) => Response` is the contract.

## 15 · Replay / time-travel

```ts
import { Recorder, ReplayProvider, createAgent } from 'tekivex-ui/agent';

// 1. Record
const recorder = new Recorder();
const agent = createAgent({ provider, model, middleware: [recorder.asMiddleware()] });
for await (const _ of agent.run({ message: 'Hi' })) {}
const jsonl = recorder.toJSONL();
fs.writeFileSync('fixture.jsonl', jsonl);

// 2. Replay (e.g., in tests or local UI dev)
const recording = Recorder.fromJSONL(fs.readFileSync('fixture.jsonl', 'utf8'));
const replayAgent = createAgent({
  provider: new ReplayProvider({ recording, delayMsBetweenEvents: 20 }),
  model: 'replay',
});
```

## 16 · DevTools panel

```tsx
import { useAgent, useEventCollector, DevToolsPanel } from 'tekivex-ui/agent';

function App() {
  const { events, middleware, clear } = useEventCollector();
  const { send } = useAgent({ provider, model, middleware: [middleware] });
  return (
    <>
      <ChatUI onSend={send} />
      {import.meta.env.DEV && <DevToolsPanel events={events} onClear={clear} />}
    </>
  );
}
```

Floating panel: filter events by type, see live token counts, inspect tool calls.

For tools that browser agents call on the page (`tekivex-ui/webmcp`), mount
`TkxAgentToolInspector` beside it: it lists those tools, calls them with
sample input and shows each step of every call. See
[WEBMCP.md](WEBMCP.md#inspector).

## 17 · A2A (Agent-to-Agent)

```ts
// Client side: call a remote agent as a tool
import { A2AClient, a2aTool, createAgent } from 'tekivex-ui/agent';

const remote = new A2AClient({ endpoint: 'https://partner.example/agent' });
const agent = createAgent({
  provider, model,
  tools: [a2aTool({ name: 'partner_lookup', description: '...', client: remote })],
});

// Server side: expose YOUR agent as A2A
import { createA2ARoute, AnthropicProvider } from 'tekivex-ui/agent';
export const POST = createA2ARoute({
  agent: async () => ({ provider, model: 'claude-opus-4-7' }),
});
```

## 18 · Multimodal helpers

```ts
import { textBlock, imageBlock, toolUseBlock, toolResultBlock, cacheable } from 'tekivex-ui/agent';

const message = {
  role: 'user' as const,
  content: [
    textBlock('What is in this image?'),
    imageBlock({ url: 'https://example.com/cat.jpg' }),
    cacheable(longDocument),  // marks for prompt cache (Anthropic)
  ],
};
```

---

## Composition recipes

### Multi-agent (orchestrator + specialists)

```ts
import { createAgent, agentAsTool } from 'tekivex-ui/agent';

const researcher = createAgent({ provider, model: 'claude-sonnet-4-6', tools: [retrievalTool(...)] });
const writer     = createAgent({ provider, model: 'claude-sonnet-4-6' });

const orchestrator = createAgent({
  provider, model: 'claude-opus-4-7',
  system: 'Delegate research, then prose, then synthesize.',
  tools: [
    agentAsTool({ name: 'researcher', description: 'Find facts.', agent: researcher }),
    agentAsTool({ name: 'writer',     description: 'Write prose.', agent: writer }),
  ],
});
```

### Agentic RAG

```ts
import { retrievalTool, createAgent } from 'tekivex-ui/agent';

const agent = createAgent({
  provider, model,
  tools: [retrievalTool({ retriever: myVectorDB, topK: 4 })],
  system: 'When the user asks about stored content, call search_knowledge.',
});
```

### Forced RAG (always retrieve)

```ts
const docs = await myVectorDB.retrieve(userQuery, { topK: 4 });
const context = docs.map((d, i) => `[${i + 1}] ${d.text}`).join('\n\n');
const agent = createAgent({
  provider, model,
  system: `Use this context to answer:\n${context}`,
});
await agent.run({ message: userQuery });
```

---

## Type reference (excerpt)

```ts
interface Provider {
  readonly name: string;
  stream(opts: ChatOptions): AsyncIterable<StreamEvent>;
}

type StreamEvent =
  | { type: 'text_delta'; text: string }
  | { type: 'tool_call_start'; id: string; name: string }
  | { type: 'tool_call_delta'; id: string; argsDelta: string }
  | { type: 'tool_call_end'; id: string; input: unknown }
  | { type: 'message_stop'; reason: StopReason; usage?: Usage }
  | { type: 'error'; error: Error };

type AgentEvent =
  | StreamEvent
  | { type: 'step_start'; step: number }
  | { type: 'tool_result'; id: string; name: string; output: unknown }
  | { type: 'tool_error'; id: string; name: string; error: Error }
  | { type: 'done'; reason: StopReason };
```
