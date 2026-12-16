# WebMCP hardening plan

Status of `tekivex-ui/webmcp` against the source audit of v5.1.0, and the
order in which it is being fixed. WebMCP is not to be described as an
enterprise-ready or production-hardened agent layer until Sprints 1 and 2
are complete.

Each sprint is one pull request, with its own regression tests, and CI must
be green before the next one starts.

## Sprint 1: security and correctness (this PR)

Make the existing surface dependable. Nothing new for agents to call.

| # | Problem | Fix | Test |
|---|---|---|---|
| A1 | `<ns>.describe` returned every value in the form (`getFieldsValue()`), not only the declared fields. Undeclared fields such as passwords or internal IDs reached the agent and its model provider. | Return only declared fields. New `AgentFormField.readable: false` reports whether a field is filled without returning its value. New `writable: false` keeps a field out of `fill`. | Undeclared and unreadable values never appear in `describe` output. |
| A2 | Nested objects accepted unknown keys whatever the schema said: `payment.adminOverride` passed. | `additionalProperties` applies at every level and defaults to `false`. | Nested unknown key rejected; `additionalProperties: true` allows it. |
| A3 | No size limits. Huge arrays, deep nesting and long strings were walked before validation, and input nested deeper than 8 levels was dropped silently instead of rejected. | Bounded pre-check before any other work: input bytes, depth, array items, object properties, string length, cycles. Per-tool `limits` overrides. New `minItems` / `maxItems`. | Each limit rejects with `invalid_input` before the handler or sanitiser runs. |
| A4 | The registry kept the caller's schema object: mutating it after registration changed validation. | Validate, deep-clone and deep-freeze the schema at registration. | Mutating the original schema changes nothing. |
| A5 | A malformed schema (bad `pattern`, unknown `type`, `required` naming an undeclared property) threw while an agent was calling the tool, outside the registry's error handling. | Check schemas at registration and throw a clear error to the developer. Validation errors during a call become `invalid_input`, never an unhandled rejection. | Each malformed schema throws at registration. |
| A6 | The confirm hook received the same input object the handler ran with, so a hook could change what ran after approval. | The hook gets a deep-frozen copy; the handler runs with what was shown. | Mutation attempt in the hook has no effect. |
| A7 | A confirmation could wait forever, so an approval might come long after the agent asked. | Confirmations expire (default 2 minutes, `setAgentConfirmTimeout`) with the new `confirmation_expired` code. The hook gets an `AbortSignal`, and `TkxAgentConfirm` withdraws the expired request. | Expired request is refused and leaves the dialog. |
| A8 | With two `TkxAgentConfirm` mounted, unmounting either cleared the hook for both. | `setAgentConfirmHook` returns a disposer that clears only its own hook. | Unmounting the older dialog keeps the newer one working. |
| A9 | Docs did not say that confirmation is consent, not authorisation. | `docs/WEBMCP.md` "Confirmation is not authorisation" section with a server-side example; threat-model entry. | — |

## Sprint 2: authorisation

Separate "the user agreed" from "the app allows it". Status: in review.

| # | Item | Done as |
|---|---|---|
| B1 | An authorisation policy that runs before confirmation, refuses with `forbidden`, and cannot be bypassed by a confirmation | `setAgentAuthorizer()` (global) and `authorize` (per tool); only `true` / `{ allowed: true }` allows; throwing, rejecting or a 30 s silence refuses |
| B2 | Effect classes on every tool | `effect: 'read' \| 'write' \| 'destructive'`, default `write`. `destructive` always needs confirmation; `requiresConfirmation: false` on it is refused. Read tools need no confirmation unless they ask for it |
| B3 | Permission scopes per tool | `scopes` on the tool, `setAgentGrantedScopes()` for the session; nothing is granted by default |
| B4 | Confirmation details per call | `describeCall(input)`; `TkxAgentConfirm` shows it first, warns on destructive tools, keeps the raw input under "Technical details" |
| B5 | Idempotency keys | `ctx.idempotencyKey`, random per call, the same in the authoriser, confirm hook, issuer, handler and audit trail |
| B6 | Signed approvals | `setAgentApprovalIssuer()`: after approval the server signs with `createApprovalSigner`, the handler forwards `ctx.approvalToken`, the server verifies with `createApprovalVerifier` |
| B7 | Worked server-side example | `docs/WEBMCP.md`, "Signed approvals: proof for the server"; the same flow runs in `tests/webmcp-authz.test.tsx` |

Found while doing this sprint, for Sprint 4: the audit trail stores only a
hash of each entry's details, so an exported trail cannot show which scope
was missing or which idempotency key a call had. The export sink needs the
details themselves, redacted.

## Sprint 3: browser interoperability

Status: in review.

| # | Item | Done as |
|---|---|---|
| C1 | Track the current draft and adapt the bridge | The draft moved registration twice: `navigator.modelContext` (early preview) → `document.modelContext` → `window.toolManager` (2026-12-14). Chromium 158 ships `document.modelContext` behind `--enable-features=WebMCP`, so the old bridge reached no real browser. The bridge now handles all three shapes, publishes to one, unregisters with an `AbortSignal`, sends annotations, `title` and an `outputSchema`, and returns refusals as values |
| C2 | Cancellation | The browser's `execute` signal cancels the call: an open confirmation is withdrawn, the call returns `cancelled`, and the handler gets `ctx.signal`. `callAgentTool` takes `{ signal }` too |
| C3 | Lifecycle | Publish on `load` and through `refreshAgentHost()` when the API appears late, moving to a newer shape; withdraw on `pagehide`, publish again on `pageshow`; withdraw before re-registering a name |
| C4 | Strict Mode, concurrent rendering, SSR and hydration | `tests/webmcp-interop.test.tsx` (Strict Mode, transitions, Suspense, hydration with no warnings), `tests/webmcp-ssr.test.tsx` (plain Node), and the consumer smoke test, now in a real Next.js App Router build and Vite with React 18 and 19 |
| C5 | Real-browser keyboard and screen-reader tests for `TkxAgentConfirm` | `tests/browser-webmcp/confirm.spec.ts` in Chromium, Firefox and WebKit: accessibility tree, axe, focus trap and return, keyboard approve, details disclosure, queue, expiry, cancel. No screen reader is driven; the tree check reads what browsers give assistive technology |
| C6 | Real browser WebMCP | `tests/browser-webmcp/native.spec.ts` lists and calls the tools through Chromium's own API, as an agent would. Passes on Chromium 158; CI's Chromium 147 (Playwright 1.59) has only the early-preview API and no agent side, so it skips there until Playwright ships a newer Chromium |
| C7 | Generated compatibility table | `scripts/webmcp-compat.mjs` writes the table in `docs/WEBMCP.md` from the Playwright results; CI job 3c fails when it is stale |

## Sprint 4: governance and developer tools

Status: in review.

| # | Item | Done as |
|---|---|---|
| D1 | Audit export and retention | `addAgentAuditSink()` receives every registry event as `{ seq, time, action, details, propsHash, chainHash }`. Details name the tool, the trace id and what was decided, never input values (the gap noted under Sprint 2). `createAgentAuditBatcher()` batches by size and time, retries refused batches, bounds its buffer and counts drops, and flushes on `pagehide`. Retention is the receiving server's job |
| D2 | Central policy | `setAgentPolicy()` takes one JSON-compatible object for every tool, matched by name, `"namespace.*"` or `"*"`. It adds scopes, raises effects, forces confirmation, lowers limits and rate limits, and disables tools; it can never loosen one. `validateAgentPolicy()` rejects unknown keys, so a typo fails loudly |
| D3 | Tracing | `onAgentToolTrace()` reports each step of each call, from `received` to `completed` with the outcome. The trace id is the call's idempotency key, shared by its audit records and approval token. A W3C `traceparent` passed to `callAgentTool` reaches the handler as `ctx.traceparent` |
| D4 | Inspector and simulator | `TkxAgentToolInspector`: lists tools with effect, scopes and schema, calls one with sample input through every real gate, and shows the steps of every call, an agent's included. It lives in `tekivex-ui/webmcp` rather than inside the agent `DevToolsPanel`, so `tekivex-ui/agent` does not depend on the webmcp entry; the two sit side by side |
| D5 | Tool documentation from the manifest | `agentToolsToMarkdown()` and `sampleAgentInput()` |
| D6 | External penetration test | Scoped in [webmcp-pentest-scope.md](webmcp-pentest-scope.md). Not done: it needs an outside firm. WebMCP is not to be described as enterprise-ready until its report is published and its findings are fixed |
