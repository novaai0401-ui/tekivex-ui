# Migrating from tekivex-ui 4.x to 5.0

5.0 has no removed exports and no renamed props or types. It is a major release
because five **defaults** changed: four in the agent runtime and one in URL
sanitising. Each closes a security gap, and each has an opt-out if you need the
4.x behaviour back. If you don't use `tekivex-ui/agent` and your links use only
http, https, mailto or tel URLs, there is nothing to change.

No codemod is provided: each change is a single option, set where you already
configure the agent.

## 1. Agent tool input is validated by default

**Before:** a tool without `parse` received whatever input the model produced.

**Now:** `Agent` checks the input against the tool's `inputSchema` before calling
`execute`. Invalid input becomes a `tool_error` (`ToolInputValidationError`)
that the model sees, and `execute` is not called.

**Who is affected:** tools whose `inputSchema` is stricter than the input they
actually handle (for example, a field marked `required` that `execute` treats as
optional).

**What to do**, in order of preference:

- Fix the schema so it describes what the tool really accepts.
- Give the tool a `parse` function. Tools with `parse` are not schema-checked.
- Use a full JSON Schema validator (e.g. Ajv) in place of the built-in subset
  checker: `new Agent({ …, validateToolInput: myValidator })`.
- Turn validation off (the 4.x behaviour): `new Agent({ …, validateToolInput: false })`.

## 2. `TkxAgentMessage` no longer loads remote images automatically

**Before:** an image block rendered its URL straight into `<img>`, so a model or
injected content could make the user's browser contact any host.

**Now:** inline base64 raster images and relative URLs render. An absolute URL
renders only if its origin is in `imagePolicy.allowedOrigins`. Other `http(s)`
images show a "Load image from host" button by default, and other URL schemes are
blocked. Every image gets `referrerPolicy="no-referrer"`.

**What to do:** list the origins you trust:

```tsx
<TkxAgentMessage
  message={message}
  imagePolicy={{ allowedOrigins: ['https://cdn.example.com'] }}
/>
```

You can also route images through your own proxy with
`imagePolicy.rewrite`, or refuse unlisted images outright with
`remoteImages: 'block'`. Absolute URLs on your own origin must be listed too, so
server and client render the same markup.

**React Server Components:** a message that contains a click-to-load image
renders a stateful component, so render `TkxAgentMessage` inside a client
component in that case.

## 3. `piiRedactor` redacts more, and also redacts model output

**Before:** `piiRedactor` redacted SSNs, emails and any run of 13–16 digits
(labelled `CREDIT_CARD`), in user input only.

**Now:** it also redacts IBANs, Aadhaar numbers, PANs, phone numbers and API keys.
Card numbers need a valid Luhn checksum and a card-network prefix, and SSNs in
never-issued ranges are left alone. It redacts model output too
(`checkGuardrails(text, …, 'output')`), and `guardrailsMiddleware` now checks the
text parts of array-form user messages.

**What to do** if the new categories remove text your app needs: build a
narrower redactor in its place.

```ts
import { createPiiRedactor } from 'tekivex-ui/agent';

// Closest to 4.x: input only, the three original categories.
const pii = createPiiRedactor({
  categories: ['SSN', 'CREDIT_CARD', 'EMAIL'],
  redactOutput: false,
});
```

The narrower redactor still uses the stricter card and SSN checks, so order
ids and timestamps that 4.x redacted as card numbers are no longer redacted.

## 4. `sanitizeHref` is an allow-list

**Before:** `sanitizeHref` blocked a list of known-bad schemes (`javascript:` and
similar) and let everything else through, including `blob:`, `data:image/svg+xml`
and OS protocol handlers such as `ms-msdt:`.

**Now:** it allows only `http:`, `https:`, `mailto:`, `tel:`, relative URLs and
raster `data:image/*` URLs. Anything else returns no URL. `TkxMarkdown`,
`TkxBreadcrumb`, `TkxAnchor` and `TkxMessageThread` render such links as plain text,
and `TkxVideoPlayer` drops the download link.

**Who is affected:** apps that link to other schemes, such as `sms:`, `ftp:` or a
custom app scheme (`myapp://`).

**What to do:** pass the extra schemes you trust:

```ts
import { sanitizeHref, SAFE_URL_SCHEMES } from 'tekivex-ui';

sanitizeHref(url, { schemes: [...SAFE_URL_SCHEMES, 'sms:'] });
```

## 5. MCP and retrieval tool results are guarded

**Before:** whatever an MCP server or a retrieval tool returned went to the
model as is, so instructions hidden in a web page, a document or a tool response
reached it like any other text.

**Now:** tools marked `untrustedOutput` have their results checked by the
prompt-injection detector before the model sees them. `mcpTools()` and
`retrievalTool()` set that flag. A flagged result is withheld: the model gets a
`ToolResultBlockedError` message instead. Clean results are wrapped in
`<untrusted-content source=… id=…>`, and `UNTRUSTED_CONTENT_NOTICE` is added to
the system prompt.

**Who is affected:** agents that use `mcpTools()` or `retrievalTool()`. Prompts
or evaluations that expect the raw tool text, and tools whose legitimate output
trips the detector.

**What to do:** tune or turn it off:

```ts
import { createToolResultGuard } from 'tekivex-ui/agent';

// Quarantine instead of block, or your own guardrails:
new Agent({ …, toolResultGuard: createToolResultGuard({ onViolation: 'quarantine' }) });

// The 4.x behaviour:
new Agent({ …, toolResultGuard: false });
```

## Also in 5.0

The rest of 5.0 is additive: new exports (`resolveAgentImage`,
`createPiiRedactor`, `redactPII`, `PII_PATTERNS`, `onColorVars`),
`Tool.requiresApproval` with the `AgentOptions.authorize` policy hook, new agent
interaction components (`TkxAgentApproval`, `TkxAgentTimeline`, `TkxAgentDiff` and
others), per-tool time limits (`AgentOptions.toolTimeoutMs`), tree-shaking of the root entry, and bug fixes. A tool marked `requiresApproval` is refused unless `authorize` allows the
call, but no existing tool has that flag, so nothing changes until you set it.
`ThemeProvider` without a `theme` prop now switches to the new
`highContrastLight` / `highContrastDark` themes when the OS asks for more
contrast; pass `followContrastPreference={false}` to keep your default theme.
Other additions are opt-in: outbound data rules (`createEgressPolicy`), signed
approval tokens (`createApprovalSigner`) and the rewritten
`promptInjectionDetector`.
See [CHANGELOG.md](../../CHANGELOG.md#500--2026-12-15) for the full list.
