# TekiVex UI — Security Threat Model

**Version:** v5.0 — reviewed against `tekivex-ui@5.0.0`
**Last updated:** 2026-12-14

> **Review status:** T1–T17, the control map and the component matrix were
> re-reviewed against the v5.0.0 source on 2026-12-14. Every control below
> names the file and export that implements it and the tests that cover it;
> `tests/security-threat-model.test.ts` fails if one of them goes missing.
> The review found and fixed seven defects (see [Review log](#review-log-v50)).
**Audience:** Security engineers, enterprise architects, procurement teams, auditors.

---

## TL;DR

TekiVex UI ships a **security kernel (`SecurityCore`)** as part of its public API. Components that render URLs, rich HTML or uploaded files route that input through it by default; plain text relies on React's own escaping (see T1). This document explains which threats are in scope, how each is defended against, and what is **not** covered (so you know what to compensate for at the application layer).

No other major React UI library (MUI, Ant Design, Chakra, Mantine, Radix, HeroUI, shadcn/ui) ships equivalent defenses as part of its component contract. If you are building a product where a component vulnerability becomes a CVE against *your* brand, this is the wedge.

---

## Threats in scope

| # | Threat | Category | OWASP / CWE | Defense |
|---|---|---|---|---|
| T1 | Reflected / stored XSS via component props | Injection | OWASP A03, CWE-79 | React text escaping + `sanitizeString` (control chars), `sanitizeHTML` (allow-list DOMParser), `escapeHTML` for HTML sinks |
| T2 | `javascript:` / `vbscript:` / `data:text/html` / OS-handler URL injection | Injection | CWE-601, CWE-79 | `sanitizeHref` scheme allow-list on every rendered `href` |
| T3 | CSS-based injection (`expression()`, `url(javascript:)`, `@import`, `-moz-binding`) | Injection | CWE-79 | `sanitizeCSS` |
| T4 | Prototype pollution via `JSON.parse` | Injection | CWE-1321 | `sanitizeJSON` with `__proto__` / `constructor` / `prototype` reviver scrub |
| T5 | DOM clobbering via user-controlled `name`/`id` | Injection | CWE-913 | `isSafeAttrName` blocklist (form/document property names, case-insensitive) |
| T6 | Trojan Source / homograph attacks (zero-width + bidi-override Unicode) | Deception | CVE-2021-42574 | `sanitizeUnicode` strips U+200B–U+200F, U+202A–U+202E, U+2060–U+206F, U+FEFF, U+00AD |
| T7 | Clickjacking (component embedded in hostile iframe) | UI Redress | CWE-1021 | `isFramed()` detection + `tkx:framed-*` events + CSP `frame-ancestors 'none'` |
| T8 | File upload smuggling (content-type spoofing) | Injection | CWE-434 | `sniffMimeType` magic-byte detection in TkxFileUpload and TkxMessageThread |
| T9 | Path traversal in uploaded filenames | Injection | CWE-22 | TkxFileUpload regex guard on `../`, `..\`, control chars |
| T10 | Client-side DoS via unbounded user actions | DoS | CWE-400 | `createRateLimiter` token-bucket |
| T11 | PII leakage to third-party services (LLMs, analytics) | Data Exposure | GDPR Art. 32 | `scrubPII` (SSN, Luhn-valid cards, email, phone, API keys); `createPiiRedactor` for agents |
| T12 | Missing / weak CSP | Misconfig | CWE-16 | `buildTkxCSP` opinionated strict builder |
| T13 | `innerHTML` assignment bypassing sanitization | Injection | CWE-79 | `installTrustedTypes` registers a "tkx" policy; `buildTkxCSP({ requireTrustedTypes })` enforces it |
| T14 | Stale / tampered client config | Integrity | CWE-1104 | `deepFreeze` (opt-in) |
| T15 | Source-code theft / IP leakage via npm tarball | IP | — | No `src/` in tarball, terser toplevel + `_`-property mangle, no sourcemaps, no `.d.ts` comments, no chunk files |
| T16 | Model-generated tool input reaching side-effecting tools unchecked (prompt injection → unintended action) | Injection / Excessive agency | OWASP LLM01, LLM06; CWE-20 | `Agent` validates input against each tool's `inputSchema` when the tool has no `parse` (`validateToolInput`); tools marked `requiresApproval` are refused unless the agent's `authorize` policy allows the call. Each call runs under a time limit (`toolTimeoutMs` / `Tool.timeoutMs`) and the run's abort signal (`runToolWithLimits`). Where approvals cross a trust boundary, `signedApprovalAuthorizer` runs gated tools only with an HMAC-signed token bound to the call id, tool, input hash, approver, expiry and a single-use nonce (`createApprovalSigner` / `createApprovalVerifier`) |
| T17 | Sensitive data or injected instructions passing through agent messages | Data Exposure / Injection | OWASP LLM01, LLM02 | `guardrails` middleware: PII redaction and a scored, normalising injection detector on user text. The agent's `toolResultGuard` inspects results of `untrustedOutput` tools (MCP, retrieval): it withholds flagged results and wraps the rest in an `<untrusted-content>` envelope, with a system-prompt notice. **Heuristic only**: paraphrased or novel attacks get through, so `requiresApproval` + `authorize` (T16) stay the hard boundary |
| T18 | Data exfiltration through agent tools: an injected instruction makes a tool send user data to an attacker's host, or reach internal services (SSRF, cloud metadata) | Data Exposure / SSRF | OWASP LLM02, LLM06; CWE-918, CWE-200 | Opt-in `createEgressPolicy` (`AgentOptions.egress`): tools marked `egress` (MCP tools by default) have URLs in their input checked against allowed hosts and protocols, private and metadata addresses refused, PII blocked or redacted and size capped, before `authorize`; `ctx.fetch` applies the same rules per request and re-checks each redirect. **No DNS resolution** (DNS rebinding is not caught) and tools that use the global `fetch` bypass it, so pair with network egress rules on servers |
| T19 | A browser agent (WebMCP, or an in-page copilot) calls the page's own tools: oversized or malformed input, reading form data the app never exposed, or an approval that is stale or no longer matches the input | Injection / Data Exposure / Excessive agency | OWASP LLM02, LLM06, CWE-400, CWE-200 | `tekivex-ui/webmcp`: size limits before any processing, schema checked and frozen at registration, unknown keys rejected at every level, form tools that return only declared readable fields, confirmation on a frozen copy that expires. Scopes and authorisers refuse a call before anyone is asked to confirm it; destructive tools always confirm; confirmed calls can carry a server-signed approval token bound to the input and a per-call idempotency key. A central policy (`setAgentPolicy`) can only tighten tools. Registry events can be exported to the app's server through audit sinks without input values, and every call carries one trace id through its trace events, audit records and approval token. Confirmation is consent, not authorisation: server-side checks stay the app's job. An external penetration test is scoped in `docs/webmcp-pentest-scope.md` and not yet done |

---

## Control map

Where each control lives and what tests it. `tests/security-threat-model.test.ts`
checks that every file and export named here exists and every test file is
present.

| Threat | Control | Source | Tests |
|---|---|---|---|
| T1 | `sanitizeString` | `src/engine/security.ts` | `tests/security.test.ts` |
| T1 | `escapeHTML` | `src/engine/security.ts` | `tests/security.test.ts` |
| T1 | `sanitizeHTML` | `src/engine/security.ts` | `tests/security.test.ts`, `tests/security-threat-model-review.test.tsx` |
| T1 | `TkxRichEditor` (own sanitiser, inert parse) | `src/components/TkxRichEditor.tsx` | `tests/security-threat-model-review.test.tsx` |
| T2 | `sanitizeHref` | `src/engine/security.ts` | `tests/security.test.ts`, `tests/security-threat-model-review.test.tsx` |
| T3 | `sanitizeCSS` | `src/engine/security.ts` | `tests/security.test.ts` |
| T4 | `sanitizeJSON` | `src/engine/security.ts` | `tests/security.test.ts` |
| T5 | `isSafeAttrName` | `src/engine/security.ts` | `tests/security.test.ts`, `tests/security-threat-model-review.test.tsx` |
| T6 | `sanitizeUnicode` | `src/engine/security.ts` | `tests/security.test.ts` |
| T7 | `isFramed` | `src/engine/security.ts` | `tests/security.test.ts`, `tests/security-threat-model-review.test.tsx` |
| T7 | `installFrameBuster` | `src/engine/security.ts` | `tests/security-threat-model-review.test.tsx` |
| T8 | `sniffMimeType` | `src/engine/security.ts` | `tests/security.test.ts`, `tests/security-threat-model-review.test.tsx` |
| T9 | `TkxFileUpload` (file-name guard) | `src/components/TkxFileUpload.tsx` | `tests/security-threat-model-review.test.tsx` |
| T10 | `createRateLimiter` | `src/engine/security.ts` | `tests/security.test.ts` |
| T11 | `scrubPII` | `src/engine/security.ts` | `tests/security.test.ts` |
| T11 | `createPiiRedactor` | `src/agent/middleware/guardrails.ts` | `tests/agent/guardrails-pii.test.ts` |
| T12 | `buildTkxCSP` | `src/engine/security.ts` | `tests/security.test.ts`, `tests/security-threat-model-review.test.tsx` |
| T13 | `installTrustedTypes` | `src/engine/security.ts` | `tests/security-threat-model-review.test.tsx` |
| T14 | `deepFreeze` | `src/engine/security.ts` | `tests/security.test.ts` |
| T15 | `verify-zero-deps` / build config | `scripts/verify-zero-deps.mjs` | `npm run verify:zero-deps` (CI) |
| T16 | `validateToolInput` | `src/agent/core/validateInput.ts` | `tests/agent/toolPolicy.test.ts` |
| T16 | `createApprovalQueue` | `src/agent/interaction/approvalQueue.ts` | `tests/agent/interaction/runtime.test.ts` |
| T16 | `runToolWithLimits` | `src/agent/core/runTool.ts` | `tests/agent/tool-timeout.test.ts` |
| T16 | `createApprovalVerifier` | `src/agent/interaction/approvalTokens.ts` | `tests/agent/approval-tokens.test.ts` |
| T17 | `promptInjectionDetector` | `src/agent/middleware/injection.ts` | `tests/agent/prompt-injection.test.ts`, `tests/agent/guardrails.test.ts` |
| T17 | `createToolResultGuard` | `src/agent/middleware/toolResultGuard.ts` | `tests/agent/tool-result-guard.test.ts` |
| T18 | `createEgressPolicy` | `src/agent/security/egress.ts` | `tests/agent/egress.test.ts` |
| T19 | `validateAgentInput` | `src/webmcp/registry.ts` | `tests/webmcp.test.tsx`, `tests/webmcp-hardening.test.tsx` |
| T19 | `setAgentConfirmTimeout` | `src/webmcp/registry.ts` | `tests/webmcp-hardening.test.tsx` |
| T19 | `useFormAgentTool` | `src/webmcp/react.tsx` | `tests/webmcp-hardening.test.tsx` |
| T19 | `setAgentAuthorizer` | `src/webmcp/registry.ts` | `tests/webmcp-authz.test.tsx` |
| T19 | `setAgentGrantedScopes` | `src/webmcp/registry.ts` | `tests/webmcp-authz.test.tsx` |
| T19 | `setAgentApprovalIssuer` | `src/webmcp/registry.ts` | `tests/webmcp-authz.test.tsx` |
| T19 | `refreshAgentHost` | `src/webmcp/registry.ts` | `tests/webmcp-interop.test.tsx`, `tests/browser-webmcp/native.spec.ts` |
| T19 | `setAgentPolicy` | `src/webmcp/registry.ts` | `tests/webmcp-governance.test.tsx` |
| T19 | `addAgentAuditSink` | `src/webmcp/registry.ts` | `tests/webmcp-governance.test.tsx` |
| T19 | `onAgentToolTrace` | `src/webmcp/registry.ts` | `tests/webmcp-governance.test.tsx` |
| Audit | `verifyAuditIntegrity` | `src/engine/security.ts` | `tests/security.test.ts` |

---

## Threats explicitly **out of scope**

Honest scope matters. These are the application layer's responsibility — TekiVex does not solve them:

- **Server-side SSRF, SQL injection, auth bypass** — server problems, not UI problems
- **Supply-chain compromise of `tekivex-ui` itself** — mitigated by our build discipline, but you should still pin versions + use `npm audit` / Snyk / Socket
- **CSRF token generation** — your backend's job; TekiVex forms don't inject tokens
- **Secrets management** — never put secrets in component props; that's your bundler's problem
- **Cookie security (HttpOnly, SameSite, Secure flags)** — server-set headers
- **DDoS against your origin** — use Cloudflare/Fastly; our rate limiter is client-side only
- **Browser-level memory attacks (Spectre, Meltdown)** — out of any lib's scope

If you need a defense for one of the above, reach for a purpose-built tool. We don't pretend.

---

## Defense catalogue

### `SecurityCore` — the public surface

Every defense below is exported from `tekivex-ui` and reachable via `import { SecurityCore } from 'tekivex-ui'`. The aggregate is `Object.freeze`d; individual tree-shake-friendly named exports exist too.

```ts
import {
  sanitizeString, sanitizeHref, sanitizeHTML, sanitizeCSS, sanitizeJSON,
  sanitizeUnicode, isSafeAttrName, buildTkxCSP, installTrustedTypes,
  isFramed, installFrameBuster, createRateLimiter, sniffMimeType,
  scrubPII, deepFreeze, SecurityCore,
} from 'tekivex-ui';
```

### Per-threat detail

#### T1 — XSS (Cross-Site Scripting)

**Attack:** `<TkxInput label="<script>alert(1)</script>" />` → script executes.

**Defense:** Text props never reach an HTML parser. They are rendered as React
text children/attributes, which React escapes on output (client and server
renderers alike) — a `<script>` string becomes an inert text node, never an
element. `sanitizeString` runs on every such prop to strip NUL and C0 control
characters, which can smuggle payloads past naïve downstream filters.

> **v4.0.0 correction.** Before v4, `sanitizeString` *also* HTML-entity-escaped
> `< > & ' " \``. Because React escapes independently, that was a second pass:
> it produced visible `&amp;` / `&quot;` in the UI ("Review & ATS" rendering as
> "Review &amp; ATS") and corrupted form values on their way to consumer
> servers. It added no protection React was not already providing. Escaping now
> lives in the explicit `escapeHTML()`, for actual HTML sinks only.

**Rich content.** TkxMarkdown and TkxRichTextDisplay never produce HTML: they
parse their input into React elements, so the escaping above applies to every
text run and their links go through `sanitizeHref`. TkxRichEditor is the one
component that reads and writes HTML (a `contentEditable` surface); it uses its
own allow-list sanitiser, parsing untrusted HTML in an inert `DOMParser`
document (nothing loads or runs) and routing every link through
`sanitizeHref`.

`sanitizeHTML` is the exported allow-list sanitiser for consumers who have an
HTML sink of their own. It:
1. Parses through `DOMParser` (inert: no requests, no handlers)
2. Walks the tree, dropping any tag not on the allow-list (42 tags)
3. Strips every `on*` event handler attribute and every attribute not allow-listed
4. Re-validates every `href`/`src` through `sanitizeHref`, and adds
   `rel="noopener noreferrer"` to links with a `target`
5. Removes DOM-clobbering `id` values (the same list as `isSafeAttrName`)

Without a DOM (SSR) it falls back to `escapeHTML`.

**Coverage.** 72 of the 128 components call `sanitizeString` on the text they
render; the rest render text only through React, which escapes it. No
component uses `dangerouslySetInnerHTML`; TkxRichEditor's `innerHTML` writes
only ever receive sanitised markup.

#### T2 — Dangerous URL schemes

**Attack:** `<TkxBreadcrumb items={[{ label: 'Home', href: 'javascript:alert(document.cookie)' }]} />`,
or an attachment URL in a chat thread written by another participant.

**Defense:** `sanitizeHref(url, { schemes?, allowDataImages? })` is a scheme allow-list:
- Accepts relative URLs (`/path`, `./x`, `../x`, `?q`, `#frag`, `//host/…`),
  `http:`, `https:`, `mailto:`, `tel:` (override with `schemes`, default
  `SAFE_URL_SCHEMES`), and raster `data:image/(png|jpeg|gif|webp|avif|bmp)`.
- Rejects every other scheme: `javascript:`, `vbscript:`, `data:text/html`,
  `data:image/svg+xml`, `file:`, `blob:`, and OS protocol handlers such as
  `ms-msdt:` or `search-ms:`.
- Removes C0 control characters and DEL *before* checking, as browsers do
  (`java\tscript:` and `\x01 javascript:` are both caught), and matches
  case-insensitively.

Every `href` a component renders goes through it: TkxMarkdown links,
TkxBreadcrumb, TkxAnchor, TkxMessageThread attachments, the TkxVideoPlayer
download link, TkxAgentSources, and TkxRichEditor. An unsafe URL renders as
text with no link. Image `src` props (TkxAvatar, TkxImage, TkxRichTextDisplay,
TkxOrgChart avatars) are not script sinks in browsers; they are passed through
`sanitizeString`, and TkxOrgChart additionally rejects non-image `data:` URLs.
TkxButton has no `href` prop.

#### T3 — CSS injection

**Attack:** `style="background: url(javascript:alert(1))"` or `behavior: url(xss.htc)`.

**Defense:** `sanitizeCSS` strips:
- `expression(...)` (legacy IE XSS vector)
- `url(javascript:...)`, `url(vbscript:...)`, `url(data:...)`
- `@import` rules
- `behavior:` (IE)
- `-moz-binding:` (Firefox legacy XBL)
- `<` and `>` characters (HTML-escape prevention)
- Control characters

Used by `sanitizeHTML` on `style` attributes. The atomic CSS engine
(`src/engine/tkx.ts`) validates arbitrary values with its own stricter
property/value checks rather than `sanitizeCSS`. `expression()`, `behavior:`
and `-moz-binding` only matter to legacy browsers; on current browsers the
residual CSS risk is data exfiltration through `url(https://…)`, which
`sanitizeCSS` does not block — do not apply untrusted CSS to pages holding secrets.

#### T4 — Prototype pollution

**Attack:** `JSON.parse('{"__proto__": {"isAdmin": true}}')` → pollutes `Object.prototype`.

**Defense:** `sanitizeJSON`:
1. Uses `JSON.parse` reviver to reject `__proto__`, `constructor`, `prototype` keys
2. Recursively scrubs the parsed object tree for the same keys (catches nested pollution)
3. Returns `null` on malformed input (never throws silently)

```ts
sanitizeJSON<{ x: number }>('{"__proto__":{"x":1}}')
// => {} — a plain object with the __proto__ key removed (prototype untouched)
```

#### T5 — DOM clobbering

**Attack:** User-controlled `<input name="submit">` inside a form clobbers `form.submit()` → app breaks or is exploited.

**Defense:** `isSafeAttrName` rejects any name that:
- Collides with `HTMLFormElement` properties: `submit`, `reset`, `action`, `method`, `enctype`, `target`, `elements`
- Collides with `HTMLDocument` properties: `cookie`, `domain`, `location`, `body`, `head`, `title`, `documentElement`
- Collides with traversal properties: `children`, `firstChild`, `nextSibling`, `parentNode`, `ownerDocument`, `documentElement`, `contentWindow`, `contentDocument`, `defaultView`
- Collides with document collections and lookups: `forms`, `images`, `links`, `anchors`, `getElementById`, `querySelector`
- Is `__proto__`, `constructor`, `prototype`
- Contains control characters, `<`, `>`, `"`

Matching is case-insensitive, as HTML `id`/`name` lookups are. (Before v5.0
the camelCase entries never matched, because the input was lower-cased and the
list was not.) The same list filters `id` values inside `sanitizeHTML`.

#### T6 — Trojan Source

**Attack:** Hidden bidi-override character in a username (`"admin\u202Eexploit"`) flips rendering to hide malicious content from reviewers (CVE-2021-42574).

**Defense:** `sanitizeUnicode` strips the 28 characters in the dangerous set:
- U+200B–U+200F (zero-width space, joiner, non-joiner, LRM, RLM)
- U+202A–U+202E (LRE, RLE, PDF, LRO, RLO — bidi overrides)
- U+2060–U+206F (word joiner, invisible separators, deprecated formatting)
- U+FEFF (byte-order mark / zero-width no-break space)
- U+00AD (soft hyphen)

TkxInput applies this by default (`unicodeSafe={true}`), as do TkxTextarea, TkxAutocomplete, TkxComboBox, TkxMentions, TkxOTP, TkxNumberInput, TkxAutoForm, TkxFormulaBar and TkxRichEditor text nodes. Opt out explicitly for translation / i18n editing UIs.

#### T7 — Clickjacking

**Attack:** Your app is iframed by `evil.com` with 0% opacity; victim thinks they're clicking "Like" but actually clicks "Transfer funds" in your app.

**Defense:** Four layers:
1. **Detection:** `isFramed()` returns `true` if `window.top !== window.self` (or cross-origin access throws). It cannot tell a same-origin parent from a hostile one: any framing counts.
2. **Component-level:** TkxModal and TkxDrawer dispatch `tkx:framed-modal` / `tkx:framed-drawer` CustomEvents when opened inside a hostile frame. Consumers subscribe and can refuse interactions.
3. **Navigation-level:** `installFrameBuster(onDetect?)` breaks out of the frame (or invokes your callback for a softer handling)
4. **Network-level:** `buildTkxCSP()` emits `frame-ancestors 'none'` — the modern, authoritative clickjacking defense (supersedes `X-Frame-Options`)

#### T8 — File upload content-type spoofing

**Attack:** Attacker renames `evil.exe` → `photo.png`, uploads via your file picker. Your backend trusts `file.type = "image/png"`.

**Defense:** `sniffMimeType(file)` reads the first 12 bytes and matches against magic-byte signatures:

| Bytes | Type |
|---|---|
| `89 50 4E 47` | `image/png` |
| `FF D8 FF` | `image/jpeg` |
| `47 49 46 38` | `image/gif` |
| `42 4D` | `image/bmp` |
| `52 49 46 46 … 57 45 42 50` | `image/webp` |
| `25 50 44 46` | `application/pdf` |
| `50 4B 03 04` | `application/zip` |
| `7B` or `5B` | `application/json` |
| no `00` byte in the first 12 | `text/plain` (heuristic) |

Anything else returns `null` (unknown).

TkxFileUpload runs this check after every file is added. A file that claims
one of the types with a signature above (PNG, JPEG, GIF, BMP, WebP, PDF, ZIP)
must carry exactly that signature, so `evil.exe` renamed to `photo.png`
(signature `4D 5A`, sniffed as unknown) is rejected with "file content does not
match its type" through `onError`. Before v5.0 an unknown sniff was treated as
a pass, so that exact case got through. Other claimed types (MP4, DOCX, …) are
rejected only on an obvious mismatch, because `sniffMimeType` cannot recognise
them. TkxMessageThread is stricter: it refuses any attachment it cannot sniff.
HTML and SVG files sniff as `text/plain`; **never serve uploads inline from your
origin** — validate and set `Content-Type`/`Content-Disposition` on the server.

#### T9 — Path traversal

**Attack:** Filename `../../../etc/passwd` uploaded; naive server concatenates into a filesystem path.

**Defense:** TkxFileUpload rejects filenames matching `/[\u0000-\u001F\u007F]|\.\.\/|\.\.\\/`. Component-side first line of defense; **you still must sanitize on the server** (this is out of scope for a browser library, flagged for clarity).

#### T10 — Client-side DoS

**Attack:** User clicks "Submit" 1000 times/sec via devtools; your optimistic UI melts.

**Defense:** `createRateLimiter(n, intervalMs)` returns a token-bucket limiter:

`n` is the bucket size (burst) and one token refills every `intervalMs`:

```ts
const rl = createRateLimiter(5, 1000);  // bursts of 5, then 1 action/sec
if (rl.check()) submit();
```

Client-side only: anyone with devtools can bypass it. Rate-limit on the server too.

#### T11 — PII leakage to third parties

**Attack:** User types their SSN into a chat component that sends transcripts to an LLM provider.

**Defense:** `scrubPII(text)` redacts:
- SSN: `123-45-6789` → `[redacted-ssn]`
- Credit card: 13–19 digit sequences that pass the Luhn check → `[redacted-card]`
- Email addresses → `[redacted-email]`
- Phone numbers (with/without country code) → `[redacted-phone]`
- API keys matching `sk-*`, `pk-*`, `rk-*` patterns → `[redacted-key]`

Use before forwarding user-typed data to any third-party endpoint. Not a GDPR compliance substitute, but a compliance-assistance tool. For agent traffic, `createPiiRedactor` (in `tekivex-ui/agent`) covers more categories (Aadhaar, PAN, IBAN, international phones, more key formats) and model output too.

#### T12 — Content Security Policy

**Attack:** Missing or weak CSP lets a single XSS hole turn into account takeover.

**Defense:** `buildTkxCSP(opts)` emits a strict, TekiVex-compatible CSP header value:

```
default-src 'self';
script-src 'self' 'nonce-...';
style-src 'self' 'unsafe-inline';
img-src 'self' data: https:;
font-src 'self' https: data:;
connect-src 'self';
frame-ancestors 'none';
form-action 'self';
base-uri 'self';
object-src 'none';
upgrade-insecure-requests;
```

Options: `scriptNonce`, `reportUri`, extra `imgHosts`/`connectHosts`/`fontHosts`,
`allowInlineStyles`, and `requireTrustedTypes` (adds
`require-trusted-types-for 'script'; trusted-types tkx …`, see T13).
Report-only is chosen by the header name, not the value: send the result as
`Content-Security-Policy-Report-Only`. (The `reportOnly` option never changed
the output and is now marked deprecated.)

#### T13 — Trusted Types

**Attack:** Any `innerHTML = userInput` assignment anywhere in the bundle (including third-party code) bypasses your sanitizer.

**Defense:** `installTrustedTypes()` registers a Trusted Types policy named `"tkx"`:
- `createHTML` routes through `sanitizeHTML`
- `createScriptURL` routes through `sanitizeHref`
- `createScript` throws unconditionally (inline scripts forbidden)

Combined with CSP `require-trusted-types-for 'script'` (`buildTkxCSP({ requireTrustedTypes: true })`),
a plain string assigned to `innerHTML` or another DOM XSS sink throws; code has
to pass the value through a policy such as `tkx` first. This is the strongest
XSS defense available to browser apps today. Note that the policy is named
`tkx`, not `default`, so third-party code is not silently sanitised: it fails
loudly until it uses a policy. Check your dependencies before enforcing.

#### T14 — Config integrity

**Attack:** Runtime code mutates your theme/config objects, breaking security invariants.

**Defense:** `deepFreeze(obj)` recursively freezes objects (including nested arrays). It is opt-in: call it on your own config. `SecurityCore` is `Object.freeze`d (its members are functions). The built-in theme objects (`quantumDark`, `auroraLight`) are **not** frozen; treat them as read-only and use `createTheme` to derive new ones.

#### T15 — IP / source-code protection

**Attack:** Attacker `npm i tekivex-ui`, extracts the tarball, reads your internal architecture and algorithms.

**Defense (v2.5.16+):**
- Published tarball contains `dist/` only (no `src/`)
- Terser with `toplevel: true`, property mangle regex `/^_[a-zA-Z0-9]/`, 3-pass compression, `drop_console: true`
- Sourcemaps disabled
- `.d.ts` files stripped of comments (`removeComments: true`)
- Declaration sourcemaps disabled (`declarationMap: false`)
- No chunk files: each entry is built as a single file (`inlineDynamicImports`), which Next.js RSC needs
- `/*#__PURE__*/` annotations kept (`format.preserve_annotations`) so consumer bundlers can tree-shake
- `sideEffects` limited to CSS only → enables aggressive tree-shaking on consumer builds

Verification (v5.0.0): `npm pack --dry-run` lists 317 files, 1.07 MB packed
(5.4 MB unpacked), with no `src/`, no `.tsx`, and no sourcemaps. Minification is
a speed bump for casual reading, not protection: anything shipped to a browser
can be reverse-engineered.

---

## Threat-to-component matrix

Verified against the v5.0.0 source. "Text" means the component renders the prop
as React text (escaped by React) after `sanitizeString`.

| Component | Relevant threats | Status |
|---|---|---|
| TkxInput, TkxTextarea | T1, T6 | Text: label/hint/error; `sanitizeUnicode` on value (`unicodeSafe`, default on) |
| TkxAutocomplete, TkxComboBox, TkxMentions, TkxOTP, TkxNumberInput | T1, T6 | Text; `sanitizeUnicode` on typed value |
| TkxButton | T1 | Text: label and loading text (no `href` prop) |
| TkxModal | T1, T7 | Text: title; `isFramed()` → `tkx:framed-modal` event |
| TkxDrawer | T1, T7 | Text: title; `isFramed()` → `tkx:framed-drawer` event |
| TkxFileUpload | T8, T9 | `sniffMimeType` (exact match for signed types); file-name guard for `../`, `..\`, control chars |
| TkxMessageThread | T1, T2, T8 | Text; attachment links through `sanitizeHref`; attachments `sniffMimeType`-checked (fail closed) |
| TkxMarkdown | T1, T2 | Parsed to React elements (no HTML); links through `sanitizeHref` |
| TkxRichTextDisplay | T1 | Block model rendered as React text; image `src` via `sanitizeString` |
| TkxRichEditor | T1, T2, T6 | Own allow-list sanitiser on an inert `DOMParser` document; links through `sanitizeHref`; images http(s)/raster `data:` only; `sanitizeUnicode` on text |
| TkxBreadcrumb, TkxAnchor | T1, T2 | Text; `href` through `sanitizeHref`, unsafe → no link |
| TkxVideoPlayer | T1, T2 | Text: title/chapters; download link through `sanitizeHref`, unsafe → no link |
| TkxAvatar, TkxImage | T1 | Text: alt/caption; `src` via `sanitizeString` (image `src` is not a script sink) |
| TkxOrgChart | T1, T2 | Text: labels; `safeAvatarHref` rejects `javascript:`/`vbscript:`/non-image `data:` |
| TkxTable, TkxToast, TkxMenu, TkxDropdown, TkxForm | T1 | Text |
| TkxAgentMessage, TkxAgentSources, TkxAgentArtifact | T1, T2, T17 | Agent output rendered as text; links through an http(s)/mailto/relative allow-list; images through the agent image source policy |
| All others | T1 | Text rendered through React (72 of 128 components also call `sanitizeString`) |

---

## Audit trail

TekiVex exports `audit(action, component, props?)`, `getAuditLog({ component?, action?, limit? })`
and `verifyAuditIntegrity()`. Entries are frozen and hash-chained (SHA-256).

What records to it today: the WebMCP tool registry (`src/webmcp/registry.ts`)
logs every agent tool registration, call, denial, validation failure and rate
limit. **Components do not write audit entries**; call `audit()` from your own
handlers for the transitions you care about. Components do report security
events (control characters stripped, Unicode stripped, uploads rejected, rate
limits, PII redacted) through `onSecurityEvent`.

```ts
import { audit, getAuditLog, verifyAuditIntegrity } from 'tekivex-ui';

audit('payment_confirmed', 'Checkout', { amount });
const recent = getAuditLog({ component: 'webmcp', limit: 50 });
if (!verifyAuditIntegrity()) reportTampering();
```

The hash chain detects accidental or partial modification. It does not stop
code running in the same page, which can rebuild the chain; ship entries to a
server you control if you need tamper evidence.

---

## Dependency surface

TekiVex UI has **zero runtime dependencies** other than `react` / `react-dom` (peer). This is a security decision:

- No transitive supply-chain to worry about
- No `event-stream`-style compromises (see CVE-2018-1000620)
- Every line of code shipped is authored by this project and auditable

The npm tarball is 1.07 MB (317 files) because it carries every entry point
in ESM and CJS. What reaches users is much smaller: the root entry tree-shakes,
so an app that imports only `TkxButton` ships about 10–11 KB gzip
(`docs/bundle-size-report.md`; per-entry budgets in `bundle-budgets.json`).
`npm run verify:zero-deps` enforces the no-dependency rule in CI.

The SBOM states the same facts in CycloneDX 1.5 and is checked against the
package, not written by hand. `scripts/verify-sbom.mjs` fails CI if the hosted
SBOM lists a package the tarball does not install or differs from
`package.json` on version, licence or peers. Each release's SBOM is made from
the tarball npm serves, with its hashes and every file's SHA-256, and verified
against that tarball before it is attached to the GitHub release. Anyone can
repeat the check with `node scripts/verify-sbom.mjs sbom.cdx.json --registry
tekivex-ui@<version>`.

---

## Responsible disclosure

Found a security issue? Please do **not** open a public GitHub issue. Instead:

1. Report privately through GitHub: <https://github.com/novaai0401-ui/tekivex-ui/security/advisories/new> (preferred), or email `novaai0401@gmail.com`. No PGP key is published yet; see [SECURITY.md](https://github.com/novaai0401-ui/tekivex-ui/blob/master/SECURITY.md#reporting-a-vulnerability)
2. Include: version, reproduction steps, impact assessment
3. Expected response SLA: 72 hours for acknowledgment, 30 days for patch + advisory
4. CVE coordination: we will file CVEs for any confirmed vulnerability via GitHub Security Advisories

Coordinated disclosure is the only path. We do not pay bounties yet but we will credit reporters in release notes.

---

## What this document is not

- **Not a compliance certification.** SOC 2, ISO 27001, FedRAMP, PCI-DSS are attestations about *organizations and processes*, not libraries. TekiVex UI can be a building block inside a compliant system.
- **Not a penetration test report.** This is the vendor's threat model. You should commission your own pen test for your deployment.
- **Not a warranty.** See LICENSE. No software is bug-free.

---

## Review log (v5.0)

Re-review of T1–T15 and the component matrix against `tekivex-ui@5.0.0`
(2026-12-14). Each code fix has a regression test in
`tests/security-threat-model-review.test.tsx` that fails on the v5.0.0 source.

**Defects fixed**

1. **T2 — `sanitizeHref` was a blocklist, not an allow-list.** It passed every
   scheme except four, including `blob:`, `data:image/svg+xml` and OS protocol
   handlers (`ms-msdt:`, `search-ms:`). It also trimmed *before* removing
   control characters, so `"\x01 javascript:…"` passed and became a live
   `javascript:` URL. Now a scheme allow-list (`SAFE_URL_SCHEMES`, configurable).
2. **T2 — four components rendered `href` unchecked:** TkxBreadcrumb,
   TkxAnchor, TkxMessageThread attachments (URLs written by other chat
   participants) and the TkxVideoPlayer download link. All now use `sanitizeHref`.
3. **T1/T2 — TkxRichEditor's private sanitiser.** Its link check did not remove
   control characters, so `<a href="java&#9;script:…">` survived and ran on
   click. It also parsed untrusted HTML into a live-document `<div>`, where
   `<img src>` starts loading before the sanitiser runs. It now uses
   `sanitizeHref` and an inert `DOMParser` document.
4. **T5 — DOM-clobbering list never matched camelCase names.** Input was
   lower-cased but the list held `firstChild`, `ownerDocument`, …, so
   `isSafeAttrName('firstChild')` returned true. List lower-cased and extended.
5. **T1 — `sanitizeHTML` removed the allowed `title` and `target` attributes**
   because their names were on the clobbering list. Fixed; links with a
   `target` get `rel="noopener noreferrer"`.
6. **T8 — TkxFileUpload accepted a renamed executable.** An unknown sniff
   counted as a pass, so `evil.exe` → `photo.png` (this document's own example)
   was accepted. Signed types now need an exact signature match.
7. **T12/T13 — no way to enforce Trusted Types from `buildTkxCSP`,** and the
   `reportOnly` option silently did nothing. Added `requireTrustedTypes`;
   `reportOnly` documented as header-name-only and deprecated.

**Document corrections**

- T1: TkxMarkdown/TkxRichTextDisplay do not use `sanitizeHTML` (they never
  produce HTML); allow-list is 42 tags, not 47; 72 of 128 components call
  `sanitizeString`, not "all 80+".
- T2: TkxButton has no `href`; listed the components that do.
- T3: `sanitizeCSS` is used by `sanitizeHTML`, not by theme entry points.
- T4: `sanitizeJSON` returns a plain object, not a null-prototype one.
- T6: 28 characters, not 32.
- T8: documented the `text/plain` heuristic and the inline-serving risk.
- T10: `createRateLimiter(5, 1000)` is a burst of 5 then 1/sec, not 5/sec.
- T11: card matching is Luhn-checked.
- T14: themes are not frozen.
- T15 and dependency surface: sizes and file counts for v5.0.0; no chunk files.
- Audit trail: components do not write audit entries; `getAuditLog` has no
  `since` filter; the hash chain's limits stated.

## Changelog

- **Unreleased**: T17 strengthened.
  - `promptInjectionDetector` is now a scored detector. It normalises full-width letters, invisible characters, look-alike letters, leetspeak and letter spacing, and decodes Unicode tag smuggling and base64.
  - New `toolResultGuard`, on by default for `untrustedOutput` tools such as MCP and retrieval. It inspects tool results, withholds injected ones, and labels the rest as untrusted.
- **v5.0 (2026-12-14)** — Full re-review of T1–T15 and the component matrix against v5.0.0; seven defects fixed (see Review log). Control map with source files and tests added, checked by `tests/security-threat-model.test.ts`.

- **v4.7 (2026-12-14)** — Added T16 (agent tool-call validation + authorization: `validateToolInput`, `Tool.requiresApproval`, `AgentOptions.authorize`) and T17 (scope of agent guardrails). Supported-versions table in SECURITY.md brought in line with the 4.x release train.
- **v2.6.0 (2026-04-22)** — Expanded SecurityCore: added `sanitizeHTML`, `sanitizeCSS`, `sanitizeJSON`, `sanitizeUnicode`, `sanitizeHref`, `isSafeAttrName`, `buildTkxCSP`, `installTrustedTypes`, `isFramed`, `installFrameBuster`, `createRateLimiter`, `sniffMimeType`, `scrubPII`, `deepFreeze`. Clickjacking defense wired into TkxModal and TkxDrawer. TkxFileUpload magic-byte verification. TkxInput Unicode sanitization. 87 new test cases.
- **v2.5.16 (2026-04-22)** — IP protection hardening: removed `src/` from tarball, terser mangling, no sourcemaps.
- **v2.5.x** — Base `sanitizeString`, `sanitizeProps`, `validateProps`, audit trail.

---

© 2026 TekiVex / 007krcs — Licensed under the project LICENSE.
