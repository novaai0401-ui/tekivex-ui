// ══════════════════════════════════════════════════════════════════════════════
// EGRESS POLICY — Rules for what agent tools may send out of the app.
//
// A model that has read untrusted text (a web page, an email, a tool result)
// can be steered into calling a tool with an attacker's URL, or with the
// user's personal data in the arguments. The policy checks that at two points:
//
//  1. Tool input. For tools marked `egress`, every URL found in the input must
//     point at an allowed host over an allowed protocol, and not at a private
//     or loopback address; PII is blocked or redacted; the serialised input
//     must fit `maxBytes`. Runs before `authorize`, so an approver sees what
//     will really be sent.
//  2. Requests. Every tool gets `ctx.fetch`, which applies the same rules to
//     the request URL, query and body, and re-checks each redirect hop.
//
// Limits (say them to users): host checks are by name and literal address,
// with no DNS lookup, so a public name that resolves to a private address
// (DNS rebinding) is not caught: pair this with network rules on the server.
// A tool that calls the global `fetch`, or another client, bypasses `ctx.fetch`.
// PII detection is pattern-based (see `PII_PATTERNS`); it is not a DLP system.
// ══════════════════════════════════════════════════════════════════════════════

import type { EgressGuard, Tool, ToolEgressRules } from '../core/Tool';
import { PII_PATTERNS, type PiiCategory, type PiiPattern } from '../middleware/guardrails';

export type EgressPiiMode = 'block' | 'redact' | 'allow';

export interface EgressPolicyOptions {
  /**
   * Hosts tools may reach: `'api.example.com'`, `'*.example.com'` (subdomains,
   * not the apex) or `'api.example.com:8443'` (that port only). When omitted,
   * any public host is allowed; `[]` allows none.
   */
  allowedHosts?: string[];
  /** Hosts always refused, same syntax. Wins over `allowedHosts`. */
  blockedHosts?: string[];
  /** URL schemes allowed, with the colon. Default `['https:']`. */
  allowedProtocols?: string[];
  /**
   * Allow loopback, private, link-local and cloud-metadata addresses, and
   * internal names (`localhost`, `*.internal`, `*.local`, single-label
   * names). Default false.
   */
  allowPrivateNetwork?: boolean;
  /** What to do with PII in outbound data. Default `'block'`. */
  pii?: EgressPiiMode;
  /** PII categories to look for. Default: every built-in category. */
  piiCategories?: PiiCategory[];
  /** Extra patterns (e.g. employee ids), checked after the built-ins. */
  customPatterns?: PiiPattern[];
  /** Largest outbound payload (tool input or request body), in UTF-8 bytes. Default: no limit. */
  maxBytes?: number;
  /**
   * Request bodies that cannot be read as text (Blob, ArrayBuffer, streams)
   * cannot be checked for PII. `'block'` (default when `pii` is not `'allow'`)
   * refuses them; `'allow'` sends them unchecked.
   */
  opaqueBodies?: 'block' | 'allow';
  /** Redirect hops `ctx.fetch` will follow, each re-checked. Default 5; 0 refuses redirects. */
  maxRedirects?: number;
  /** Called for every decision, for audit logs. Errors it throws are ignored. */
  onDecision?(decision: EgressDecision): void;
}

export interface EgressDecision {
  tool: string;
  toolCallId?: string;
  stage: 'input' | 'fetch';
  action: 'allowed' | 'redacted' | 'blocked';
  /** The URL concerned, when there is one. */
  url?: string;
  /** Why it was blocked, or which PII categories were redacted. */
  reason?: string;
  piiCategories?: string[];
}

export type EgressViolation = 'host' | 'protocol' | 'private-network' | 'pii' | 'size' | 'opaque-body' | 'redirect';

export class EgressDeniedError extends Error {
  constructor(
    public readonly toolName: string,
    public readonly violation: EgressViolation,
    detail: string,
  ) {
    super(`Outbound data blocked for tool '${toolName}': ${detail}`);
    this.name = 'EgressDeniedError';
  }
}

const URL_IN_TEXT = /\b[a-z][a-z0-9+.-]*:\/\/[^\s"'<>`]+/gi;
const PRIVATE_SUFFIXES = ['.localhost', '.local', '.internal', '.lan', '.home.arpa', '.intranet', '.corp'];

// ── Host rules ───────────────────────────────────────────────────────────────

interface HostRule {
  host: string;
  wildcard: boolean;
  port?: string;
}

function parseHostRule(rule: string): HostRule {
  let r = rule.trim().toLowerCase();
  let port: string | undefined;
  const m = /^(.*?):(\d+)$/.exec(r);
  if (m && !r.includes(']') && m[1].indexOf(':') === -1) {
    r = m[1];
    port = m[2];
  }
  const wildcard = r.startsWith('*.');
  return { host: (wildcard ? r.slice(2) : r).replace(/\.$/, ''), wildcard, port };
}

function matchesRule(url: URL, rule: HostRule): boolean {
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (rule.port !== undefined && effectivePort(url) !== rule.port) return false;
  return rule.wildcard ? host.endsWith(`.${rule.host}`) : host === rule.host;
}

function effectivePort(url: URL): string {
  if (url.port) return url.port;
  return url.protocol === 'https:' ? '443' : url.protocol === 'http:' ? '80' : '';
}

// ── Private / internal addresses ─────────────────────────────────────────────

function ipv4Parts(host: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  return parts.every((n) => n <= 255) ? parts : null;
}

function isPrivateIPv4([a, b]: number[]): boolean {
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local, cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224 // multicast and reserved
  );
}

function isPrivateIPv6(host: string): boolean {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === '::' || h === '::1') return true;
  // IPv4-mapped (::ffff:7f00:1 as the URL parser writes it) and IPv4-compatible.
  const mapped = /^::(?:ffff:)?([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(h);
  if (mapped) {
    const hi = parseInt(mapped[1], 16);
    const lo = parseInt(mapped[2], 16);
    return isPrivateIPv4([hi >> 8, hi & 255, lo >> 8, lo & 255]);
  }
  const first = parseInt(h.split(':')[0] || '0', 16);
  return (
    (first & 0xfe00) === 0xfc00 || // unique local fc00::/7
    (first & 0xffc0) === 0xfe80 || // link-local fe80::/10
    (first & 0xff00) === 0xff00 // multicast
  );
}

/** True for loopback, private, link-local and internal-only hosts (by name or literal address; no DNS). */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (host.startsWith('[')) return isPrivateIPv6(host);
  const v4 = ipv4Parts(host);
  if (v4) return isPrivateIPv4(v4);
  if (host === 'localhost' || !host.includes('.')) return true;
  return PRIVATE_SUFFIXES.some((s) => host.endsWith(s));
}

// ── Policy ───────────────────────────────────────────────────────────────────

interface Resolved {
  allowed?: HostRule[];
  blocked: HostRule[];
  protocols: string[];
  allowPrivate: boolean;
  pii: EgressPiiMode;
  patterns: PiiPattern[];
  maxBytes?: number;
  opaque: 'block' | 'allow';
  maxRedirects: number;
}

function utf8Length(text: string): number {
  return typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(text).length : text.length;
}

/**
 * Build an outbound-data policy for `createAgent({ egress })`, or call its
 * `fetchFor` / `checkInput` yourself outside the agent loop.
 *
 * ```ts
 * const egress = createEgressPolicy({
 *   allowedHosts: ['api.example.com', '*.hooks.example.com'],
 *   pii: 'block',
 * });
 * const sendWebhook = defineTool({
 *   name: 'send_webhook',
 *   egress: { hosts: ['*.hooks.example.com'] },
 *   async execute({ url, body }, ctx) {
 *     return (await ctx.fetch!(url, { method: 'POST', body })).status;
 *   },
 *   // …
 * });
 * createAgent({ provider, model, tools: [sendWebhook], egress });
 * ```
 */
export function createEgressPolicy(options: EgressPolicyOptions = {}): EgressGuard {
  const base: Resolved = {
    allowed: options.allowedHosts?.map(parseHostRule),
    blocked: (options.blockedHosts ?? []).map(parseHostRule),
    protocols: (options.allowedProtocols ?? ['https:']).map((p) => p.toLowerCase()),
    allowPrivate: options.allowPrivateNetwork === true,
    pii: options.pii ?? 'block',
    patterns: [
      ...(options.piiCategories ?? (Object.keys(PII_PATTERNS) as PiiCategory[])).map((c) => PII_PATTERNS[c]),
      ...(options.customPatterns ?? []),
    ],
    maxBytes: options.maxBytes,
    opaque: options.opaqueBodies ?? (options.pii === 'allow' ? 'allow' : 'block'),
    maxRedirects: options.maxRedirects ?? 5,
  };

  const report = (d: EgressDecision) => {
    try {
      options.onDecision?.(d);
    } catch {
      /* audit hooks never change the decision */
    }
  };

  function forTool(tool: Tool): { rules: Resolved; toolHosts?: HostRule[] } {
    const t: ToolEgressRules = typeof tool.egress === 'object' ? tool.egress : {};
    const allowPii = new Set((t.allowPii ?? []).map((c) => c.toUpperCase()));
    const rules = allowPii.size
      ? { ...base, patterns: base.patterns.filter((p) => !allowPii.has(p.label.toUpperCase())) }
      : base;
    return { rules, toolHosts: t.hosts?.map(parseHostRule) };
  }

  function checkUrl(tool: Tool, raw: string, rules: Resolved, toolHosts?: HostRule[], baseUrl?: string): URL {
    let url: URL;
    try {
      url = new URL(raw, baseUrl);
    } catch {
      throw new EgressDeniedError(tool.name, 'host', `not a valid URL: ${raw.slice(0, 100)}`);
    }
    const shown = `${url.protocol}//${url.host}`;
    if (!rules.protocols.includes(url.protocol)) {
      throw new EgressDeniedError(tool.name, 'protocol', `${url.protocol} is not allowed (${shown})`);
    }
    if (rules.blocked.some((r) => matchesRule(url, r))) {
      throw new EgressDeniedError(tool.name, 'host', `${url.host} is blocked`);
    }
    if (rules.allowed && !rules.allowed.some((r) => matchesRule(url, r))) {
      throw new EgressDeniedError(tool.name, 'host', `${url.host} is not an allowed host`);
    }
    if (toolHosts && !toolHosts.some((r) => matchesRule(url, r))) {
      throw new EgressDeniedError(tool.name, 'host', `${url.host} is not allowed for this tool`);
    }
    if (!rules.allowPrivate && isPrivateHost(url.hostname)) {
      throw new EgressDeniedError(tool.name, 'private-network', `${url.host} is a private or internal address`);
    }
    return url;
  }

  /** Returns the text with PII handled per the mode, plus the categories found. */
  function scanText(tool: Tool, text: string, rules: Resolved): { text: string; found: string[] } {
    if (rules.pii === 'allow') return { text, found: [] };
    const found: string[] = [];
    let out = text;
    for (const { regex, label, validate } of rules.patterns) {
      out = out.replace(regex, (m) => {
        if (validate && !validate(m)) return m;
        if (!found.includes(label)) found.push(label);
        return `[REDACTED:${label}]`;
      });
    }
    if (found.length && rules.pii === 'block') {
      throw new EgressDeniedError(tool.name, 'pii', `contains ${found.join(', ')}`);
    }
    return { text: out, found };
  }

  function checkSize(tool: Tool, text: string, rules: Resolved): void {
    if (rules.maxBytes !== undefined && utf8Length(text) > rules.maxBytes) {
      throw new EgressDeniedError(tool.name, 'size', `payload is larger than ${rules.maxBytes} bytes`);
    }
  }

  /** Check a request body; returns it (redacted when needed) and the PII found. */
  function checkBody(tool: Tool, body: BodyInit, rules: Resolved): { body: BodyInit; found: string[] } {
    const found: string[] = [];
    const scan = (text: string) => {
      const r = scanText(tool, text, rules);
      r.found.forEach((c) => found.includes(c) || found.push(c));
      return r.text;
    };
    const opaque = () => {
      if (rules.opaque === 'block') {
        throw new EgressDeniedError(tool.name, 'opaque-body', 'request body cannot be inspected (binary or stream)');
      }
    };
    if (typeof body === 'string') {
      checkSize(tool, body, rules);
      return { body: scan(body), found };
    }
    if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) {
      checkSize(tool, body.toString(), rules);
      const out = new URLSearchParams();
      body.forEach((v, k) => out.append(scan(k), scan(v)));
      return { body: found.length ? out : body, found };
    }
    if (typeof FormData !== 'undefined' && body instanceof FormData) {
      const out = new FormData();
      let size = 0;
      for (const [k, v] of body.entries()) {
        if (typeof v === 'string') {
          size += utf8Length(k) + utf8Length(v);
          out.append(scan(k), scan(v));
        } else {
          opaque();
          size += v.size;
          out.append(scan(k), v);
        }
      }
      if (rules.maxBytes !== undefined && size > rules.maxBytes) {
        throw new EgressDeniedError(tool.name, 'size', `payload is larger than ${rules.maxBytes} bytes`);
      }
      return { body: found.length ? out : body, found };
    }
    opaque();
    return { body, found };
  }

  /** Check the decoded path, query and fragment of a URL for PII. */
  function scanUrl(tool: Tool, url: URL, rules: Resolved): { url: URL; found: string[] } {
    if (rules.pii === 'allow') return { url, found: [] };
    const found: string[] = [];
    const scan = (text: string) => {
      const r = scanText(tool, text, rules);
      r.found.forEach((c) => found.includes(c) || found.push(c));
      return r.text;
    };
    const decode = (t: string) => {
      try {
        return decodeURIComponent(t);
      } catch {
        return t;
      }
    };
    const out = new URL(url.href);
    out.pathname = url.pathname
      .split('/')
      .map((seg) => {
        const d = decode(seg);
        const r = scan(d);
        return r === d ? seg : encodeURIComponent(r);
      })
      .join('/');
    const params = new URLSearchParams();
    url.searchParams.forEach((v, k) => params.append(scan(k), scan(v)));
    if (url.search) out.search = params.toString();
    if (url.hash) out.hash = encodeURIComponent(scan(decode(url.hash.slice(1))));
    return { url: found.length ? out : url, found };
  }

  function checkInput(tool: Tool, input: unknown, toolCallId?: string): unknown {
    const { rules, toolHosts } = forTool(tool);
    const found = new Set<string>();
    const urls: string[] = [];
    // Walk the input, checking every string; rebuild it when redacting.
    const walk = (value: unknown, depth: number): unknown => {
      if (depth > 64) throw new EgressDeniedError(tool.name, 'size', 'input is nested too deeply');
      if (typeof value === 'string') {
        for (const m of value.match(URL_IN_TEXT) ?? []) {
          checkUrl(tool, m, rules, toolHosts);
          urls.push(m);
        }
        const r = scanText(tool, value, rules);
        r.found.forEach((c) => found.add(c));
        return r.text;
      }
      if (Array.isArray(value)) return value.map((v) => walk(v, depth + 1));
      if (value && typeof value === 'object') {
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(value)) out[walk(k, depth + 1) as string] = walk(v, depth + 1);
        return out;
      }
      return value;
    };
    try {
      checkSize(tool, safeStringify(input), rules);
      const result = walk(input, 0);
      report({
        tool: tool.name,
        toolCallId,
        stage: 'input',
        action: found.size ? 'redacted' : 'allowed',
        url: urls[0],
        ...(found.size ? { piiCategories: [...found], reason: `redacted ${[...found].join(', ')}` } : {}),
      });
      return found.size ? result : input;
    } catch (err) {
      if (err instanceof EgressDeniedError) {
        report({ tool: tool.name, toolCallId, stage: 'input', action: 'blocked', reason: err.message });
      }
      throw err;
    }
  }

  function fetchFor(tool: Tool, toolCallId?: string): typeof fetch {
    const { rules, toolHosts } = forTool(tool);
    const guarded = async (resource: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const baseFetch = globalThis.fetch;
      if (typeof baseFetch !== 'function') throw new Error('fetch is not available in this environment');
      const isRequest = typeof Request !== 'undefined' && resource instanceof Request;
      let target = isRequest ? (resource as Request).url : String(resource);
      let method = (init?.method ?? (isRequest ? (resource as Request).method : 'GET')).toUpperCase();
      let body = init?.body;
      if (isRequest && init?.body === undefined && (resource as Request).body !== null) {
        // A Request's body is a stream: read it so it can be checked. Text
        // types become a string; anything else stays binary (an opaque body).
        const req = (resource as Request).clone();
        const type = req.headers.get('content-type') ?? '';
        body = /^(?:text\/|application\/(?:json|x-www-form-urlencoded|xml|[a-z.+-]*\+json|[a-z.+-]*\+xml))/i.test(type)
          ? await req.text()
          : await req.arrayBuffer();
      }
      const signal = init?.signal ?? (isRequest ? (resource as Request).signal : undefined);
      const headers = new Headers(isRequest ? (resource as Request).headers : undefined);
      new Headers(init?.headers).forEach((v, k) => headers.set(k, v));
      let found: string[] = [];
      try {
        if (body !== undefined && body !== null) {
          const r = checkBody(tool, body, rules);
          body = r.body;
          found = r.found;
        }
        let redirects = 0;
        for (;;) {
          const checked = checkUrl(tool, target, rules, toolHosts);
          const r = scanUrl(tool, checked, rules);
          r.found.forEach((c) => found.includes(c) || found.push(c));
          const url = r.url;
          target = url.href;
          report({
            tool: tool.name,
            toolCallId,
            stage: 'fetch',
            action: found.length ? 'redacted' : 'allowed',
            url: `${url.protocol}//${url.host}${url.pathname}`,
            ...(found.length ? { piiCategories: found, reason: `redacted ${found.join(', ')}` } : {}),
          });
          const res = await baseFetch(target, {
            ...init,
            signal,
            method,
            headers,
            body: body as BodyInit | null | undefined,
            redirect: 'manual',
          });
          if (res.type === 'opaqueredirect') {
            throw new EgressDeniedError(tool.name, 'redirect', 'redirect target cannot be checked in this environment');
          }
          const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
          if (!location) return res;
          if (++redirects > rules.maxRedirects) {
            throw new EgressDeniedError(tool.name, 'redirect', `more than ${rules.maxRedirects} redirects`);
          }
          target = new URL(location, target).href;
          if (res.status === 303 || ((res.status === 301 || res.status === 302) && method === 'POST')) {
            method = 'GET';
            body = undefined;
            headers.delete('content-type');
            headers.delete('content-length');
          }
          found = [];
        }
      } catch (err) {
        if (err instanceof EgressDeniedError) {
          report({ tool: tool.name, toolCallId, stage: 'fetch', action: 'blocked', url: target.slice(0, 200), reason: err.message });
        }
        throw err;
      }
    };
    return guarded as typeof fetch;
  }

  return { checkInput, fetchFor };
}

function safeStringify(value: unknown): string {
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value) ?? '';
  } catch {
    return String(value);
  }
}

