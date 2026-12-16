/**
 * Agent-operable UI — the registry.
 *
 * Every modern browser agent (Chrome's WebMCP early preview, Edge, and the
 * computer-use models that drive a page through its accessibility tree) has
 * the same problem a screen reader had twenty years ago: it has to *guess*
 * what a widget does. This module removes the guessing. A component, or the
 * app that composes components, declares a tool — a name, a description, a
 * JSON Schema for its input and a handler — and the registry publishes it to
 * whichever discovery surface the host browser offers:
 *
 *   1. The browser's WebMCP API, whichever shape it has:
 *      `window.toolManager`, `document.modelContext` or the early-preview
 *      `navigator.modelContext` (see "WebMCP host surface" below).
 *   2. `window.__tekivex_agent_tools__` — a frozen, always-present snapshot an
 *      in-page agent or test harness can read without any browser support.
 *   3. `<script type="application/tekivex-agent-tools+json">` — a DOM manifest
 *      that accessibility-tree-driven agents can see, so a model that only
 *      has a DOM dump still learns the tool catalog.
 *
 * Security is not optional here. A page tool is an attack surface that any
 * agent — including a prompt-injected one — can invoke, so every call goes
 * through the same kernel the rest of the library uses:
 *
 *   - size limits (bytes, depth, array items, properties, string length) are
 *     checked before anything else touches the input
 *   - string inputs are run through `sanitizeString` (XSS, bidi, zero-width)
 *   - inputs are validated against the declared schema; unknown keys are
 *     rejected at every nesting level unless `additionalProperties: true`
 *   - schemas are checked, cloned and frozen when the tool is registered
 *   - a token-bucket rate limiter per tool (default 30 calls / minute)
 *   - declared permission scopes must be granted (`setAgentGrantedScopes`)
 *   - the app's authoriser and the tool's own `authorize` must allow the
 *     call, before anyone is asked to confirm it
 *   - `requiresConfirmation` and `effect: 'destructive'` tools are gated by
 *     a consumer-supplied prompt that sees a frozen copy of the input and a
 *     plain-language description, and expires (default 2 minutes)
 *   - an optional approval issuer turns the confirmation into a token the
 *     server can verify; every call carries a unique idempotency key
 *   - every invocation lands in the SHA-256 hash-chained audit trail
 *
 * Confirmation is the user's consent, not authorisation: a handler that
 * changes server state must still be checked by the server.
 *
 * Zero runtime dependencies, same as the rest of the package.
 */
import {
  audit,
  createRateLimiter,
  emitSecurityEvent,
  escapeHTML,
  sanitizeString,
  sanitizeUnicode,
} from '../engine/security';
import type { RateLimiter } from '../engine/security';

// ── Public types ─────────────────────────────────────────────────────────────

/** The subset of JSON Schema we validate. Anything else passes through. */
export interface AgentToolSchemaProperty {
  type?: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object';
  description?: string;
  enum?: readonly (string | number)[];
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  items?: AgentToolSchemaProperty;
  minItems?: number;
  maxItems?: number;
  properties?: Record<string, AgentToolSchemaProperty>;
  required?: readonly string[];
  /** For `type: 'object'`. Defaults to false: unknown keys are rejected. */
  additionalProperties?: boolean;
}

/**
 * Size limits checked before an input is sanitised or validated, so an
 * oversized or deeply nested payload costs almost nothing to refuse.
 */
export interface AgentToolLimits {
  /** Approximate JSON size of the whole input. Default 64 KiB. */
  maxInputBytes?: number;
  /** Nesting depth of objects and arrays below the input object. Default 8. */
  maxDepth?: number;
  /** Items in any one array. Default 1000. */
  maxArrayItems?: number;
  /** Keys in any one object. Default 200. */
  maxProperties?: number;
  /** Characters in any one string. Default 16384. */
  maxStringLength?: number;
}

export const DEFAULT_AGENT_TOOL_LIMITS: Readonly<Required<AgentToolLimits>> = Object.freeze({
  maxInputBytes: 64 * 1024,
  maxDepth: 8,
  maxArrayItems: 1000,
  maxProperties: 200,
  maxStringLength: 16 * 1024,
});

export interface AgentToolSchema {
  type: 'object';
  properties?: Record<string, AgentToolSchemaProperty>;
  required?: readonly string[];
  /** Defaults to false: unknown keys are rejected rather than silently kept. */
  additionalProperties?: boolean;
}

/**
 * What a tool does to the world. `read` tools only return information.
 * `write` tools change something that can be changed back. `destructive`
 * tools cannot be undone (pay, delete, send) and always need confirmation.
 */
export type AgentToolEffect = 'read' | 'write' | 'destructive';

export interface AgentToolContext {
  /** Which discovery surface delivered the call. */
  via: 'webmcp' | 'direct';
  /** Monotonic call counter for this tool. */
  callId: number;
  /**
   * Random, unique per call. Send it to your server (e.g. as an
   * `Idempotency-Key` header) so a retried request is not applied twice.
   */
  idempotencyKey: string;
  /** The tool's effect class. */
  effect: AgentToolEffect;
  /**
   * Set when an approval issuer is installed (see `setAgentApprovalIssuer`)
   * and the call was confirmed: a token your server can verify to check that
   * a person approved exactly this tool, input and idempotency key.
   */
  approvalToken?: string;
  /**
   * Aborted when the agent cancels the call (WebMCP passes one to every
   * execution). Hand it to `fetch` so a cancelled call stops its request.
   */
  signal?: AbortSignal;
}

/** What an authoriser is told about the call it is deciding on. */
export interface AgentAuthorizeContext {
  via: AgentToolContext['via'];
  idempotencyKey: string;
  /** The scopes granted with `setAgentGrantedScopes`. */
  grantedScopes: readonly string[];
}

/**
 * Only `true` or `{ allowed: true }` allows the call. `reason` is shown to
 * the agent when the call is refused, so keep it free of secrets.
 */
export type AgentAuthorizeDecision = boolean | { allowed: boolean; reason?: string };

/**
 * Decides whether the app allows a call, before anyone is asked to confirm
 * it. It sees a frozen copy of the validated input.
 */
export type AgentToolAuthorizer = (
  tool: AgentToolManifestEntry,
  input: Readonly<Record<string, unknown>>,
  context: AgentAuthorizeContext,
) => AgentAuthorizeDecision | Promise<AgentAuthorizeDecision>;

/** What an approval issuer is asked to sign, after the user has approved. */
export interface AgentApprovalRequest {
  tool: AgentToolManifestEntry;
  /** Frozen copy of exactly what the handler will receive. */
  input: Readonly<Record<string, unknown>>;
  idempotencyKey: string;
  /** The text the user saw, when the tool supplies `describeCall`. */
  description?: string;
}

/**
 * Turns a confirmed call into a token a server can verify. Typically posts
 * the request to your server, which knows who the user is and signs with
 * `createApprovalSigner` from `tekivex-ui/agent`. Never sign in the browser.
 */
export type AgentApprovalIssuer = (request: AgentApprovalRequest) => string | Promise<string>;

export interface AgentToolResult {
  /** Plain-language outcome the agent can read back to the user. */
  summary: string;
  /** Optional structured payload. Must be JSON-serialisable. */
  data?: unknown;
}

export interface AgentToolDefinition<TInput extends Record<string, unknown> = Record<string, unknown>> {
  /** `namespace.verb_noun`, e.g. `checkout.apply_coupon`. [a-z0-9_.-], 3–64 chars. */
  name: string;
  /** One or two sentences. What the tool does, what it must not be used for. */
  description: string;
  /** Short display name a browser may show in its own UI, e.g. "Apply coupon". */
  title?: string;
  inputSchema: AgentToolSchema;
  handler: (input: TInput, ctx: AgentToolContext) => AgentToolResult | Promise<AgentToolResult>;
  /**
   * Mark side-effecting tools (payment, delete, send). The registry will not
   * run the handler until the confirm hook resolves true. Without a confirm
   * hook, confirmation-required tools are refused — fail closed.
   */
  requiresConfirmation?: boolean;
  /** Override the default 30 calls / 60 s token bucket. */
  rateLimit?: { calls: number; perMs: number };
  /** Override any of {@link DEFAULT_AGENT_TOOL_LIMITS} for this tool. */
  limits?: AgentToolLimits;
  /** Free-form tags an agent can filter on (`'read-only'`, `'navigation'`…). */
  tags?: readonly string[];
  /**
   * What the tool does to the world. Default `'write'`. `'destructive'`
   * implies `requiresConfirmation` and cannot be combined with
   * `requiresConfirmation: false`.
   */
  effect?: AgentToolEffect;
  /**
   * Permission scopes the caller must hold, all of them (e.g.
   * `['orders:write']`). Grant them with `setAgentGrantedScopes`. A tool with
   * scopes is refused with `forbidden` until they are granted.
   */
  scopes?: readonly string[];
  /**
   * Tool-specific policy, run after the global authoriser (see
   * `setAgentAuthorizer`) and before confirmation. Both must allow the call.
   */
  authorize?: AgentToolAuthorizer;
  /**
   * One plain sentence for the confirmation dialog, e.g. "Pay €120.00 to
   * ACME Ltd". It replaces raw JSON as the main thing the user reads, so
   * build it from the input the handler will receive.
   */
  describeCall?: (input: Readonly<TInput>) => string;
  /**
   * Set when the result can contain text the app did not write (reviews,
   * emails, search results). Published to WebMCP as `untrustedContentHint`,
   * so the agent treats it as data, not instructions.
   */
  untrustedOutput?: boolean;
}

export interface AgentToolManifestEntry {
  name: string;
  description: string;
  inputSchema: AgentToolSchema;
  requiresConfirmation: boolean;
  tags: readonly string[];
  effect: AgentToolEffect;
  scopes: readonly string[];
  title?: string;
  untrustedOutput: boolean;
}

export interface AgentToolManifest {
  /** Manifest format version — bump on breaking shape changes. */
  version: 1;
  generator: 'tekivex-ui/webmcp';
  tools: readonly AgentToolManifestEntry[];
}

export interface ConfirmRequestOptions {
  /**
   * Aborted when the request expires (see `setAgentConfirmTimeout`). A
   * confirmation UI should withdraw the request: its answer is ignored.
   */
  signal: AbortSignal;
  /** From the tool's `describeCall`, when it has one. Show it prominently. */
  description?: string;
  /** Unique per call; the same key the handler and approval issuer get. */
  idempotencyKey: string;
}

/**
 * Asks a human whether a `requiresConfirmation` call may run. `input` is a
 * deep-frozen copy of exactly what the handler will receive.
 */
export type ConfirmHook = (
  tool: AgentToolManifestEntry,
  input: Readonly<Record<string, unknown>>,
  options: ConfirmRequestOptions,
) => boolean | Promise<boolean>;

export type AgentToolErrorCode =
  | 'not_found'
  | 'invalid_input'
  | 'rate_limited'
  | 'confirmation_required'
  | 'confirmation_denied'
  | 'confirmation_expired'
  | 'forbidden'
  | 'approval_failed'
  | 'cancelled'
  | 'handler_failed';

export interface AgentToolCallOutcome {
  ok: boolean;
  result?: AgentToolResult;
  /** Stable machine-readable code when `ok` is false. */
  error?: AgentToolErrorCode;
  /** Human-readable detail, safe to show to a user or feed back to a model. */
  message?: string;
}

// ── WebMCP host surface (typed loosely: the spec is still moving) ────────────
//
// Three shapes of the browser API exist, and a page may meet any of them:
//
//   'tool-manager'           window.toolManager.registerTool(tool, { signal })
//                            The W3C CG draft since 2026-12-14. Descriptions
//                            and schemas sit in `naturalLanguageProperties`.
//   'document-model-context' document.modelContext.registerTool(tool, { signal })
//                            The draft before that, and what Chromium 158
//                            ships behind --enable-features=WebMCP.
//   'navigator-model-context' navigator.modelContext.registerTool(tool) and
//                            unregisterTool(name). The early preview.
//
// Tools are published to one host only, the first found in that order, so an
// agent never sees the same tool twice.

/** Which browser WebMCP API the registry publishes to. */
export type AgentHostKind = 'tool-manager' | 'document-model-context' | 'navigator-model-context';

interface HostExecuteOptions {
  signal?: AbortSignal;
}
type HostExecute = (input: Record<string, unknown>, options?: HostExecuteOptions) => Promise<unknown>;

interface HostLike {
  registerTool?: (tool: Record<string, unknown>, options?: { signal?: AbortSignal }) => unknown;
  unregisterTool?: (name: string) => unknown;
}

interface HostHandle {
  kind: AgentHostKind;
  unregister(): void;
}

function detectHost(): { kind: AgentHostKind; target: HostLike } | null {
  const g = globalThis as {
    toolManager?: HostLike;
    document?: { modelContext?: HostLike };
    navigator?: { modelContext?: HostLike };
  };
  const candidates: [AgentHostKind, HostLike | undefined][] = [
    ['tool-manager', g.toolManager],
    ['document-model-context', g.document?.modelContext],
    ['navigator-model-context', g.navigator?.modelContext],
  ];
  for (const [kind, target] of candidates) {
    if (target && typeof target === 'object' && typeof target.registerTool === 'function') return { kind, target };
  }
  return null;
}

// ── Validation ───────────────────────────────────────────────────────────────

const NAME_RE = /^[a-z][a-z0-9_.-]{2,63}$/;
/** No configured limit may exceed these. */
const MAX_DEPTH_CEILING = 64;
const SCHEMA_DEPTH_CEILING = 32;

function resolveLimits(limits?: AgentToolLimits): Required<AgentToolLimits> {
  const out = { ...DEFAULT_AGENT_TOOL_LIMITS, ...(limits ?? {}) };
  for (const [k, v] of Object.entries(out)) {
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) {
      throw new Error(`[tekivex-ui/webmcp] limits.${k} must be a positive integer.`);
    }
  }
  out.maxDepth = Math.min(out.maxDepth, MAX_DEPTH_CEILING);
  return out;
}

/**
 * Walk the raw input once, cheaply, and refuse it if it is larger than the
 * limits allow, is not plain JSON data, or contains a cycle. Returns an error
 * message (which never echoes the input) or null. Stops at the first
 * violation, so a huge payload is not walked to the end.
 */
function checkLimits(raw: unknown, limits: Required<AgentToolLimits>): string | null {
  let bytes = 0;
  const ancestors = new Set<object>();
  const visit = (value: unknown, depth: number, path: string): string | null => {
    if (value === null || value === undefined) {
      bytes += 4;
    } else if (typeof value === 'string') {
      if (value.length > limits.maxStringLength) {
        return `${path || 'input'}: string longer than ${limits.maxStringLength} characters`;
      }
      bytes += value.length + 2;
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      bytes += 8;
    } else if (typeof value === 'object') {
      if (depth > limits.maxDepth) return `${path || 'input'}: nested deeper than ${limits.maxDepth} levels`;
      if (ancestors.has(value)) return `${path || 'input'}: circular reference`;
      const isArray = Array.isArray(value);
      const proto = Object.getPrototypeOf(value);
      if (!isArray && proto !== Object.prototype && proto !== null) {
        return `${path || 'input'}: only plain objects and arrays are accepted`;
      }
      ancestors.add(value);
      if (isArray) {
        const arr = value as unknown[];
        if (arr.length > limits.maxArrayItems) {
          return `${path || 'input'}: more than ${limits.maxArrayItems} array items`;
        }
        bytes += 2;
        for (let i = 0; i < arr.length; i++) {
          const err = visit(arr[i], depth + 1, `${path}[${i}]`);
          if (err) return err;
          bytes += 1;
          if (bytes > limits.maxInputBytes) break;
        }
      } else {
        const keys = Object.keys(value);
        if (keys.length > limits.maxProperties) {
          return `${path || 'input'}: more than ${limits.maxProperties} properties`;
        }
        bytes += 2;
        for (const key of keys) {
          if (key.length > limits.maxStringLength) return `${path || 'input'}: property name too long`;
          bytes += key.length + 4;
          const err = visit((value as Record<string, unknown>)[key], depth + 1, path ? `${path}.${key}` : key);
          if (err) return err;
          if (bytes > limits.maxInputBytes) break;
        }
      }
      ancestors.delete(value);
    } else {
      return `${path || 'input'}: unsupported value (${typeof value})`;
    }
    if (bytes > limits.maxInputBytes) return `input: larger than ${limits.maxInputBytes} bytes`;
    return null;
  };
  return visit(raw, 0, '');
}

const SCHEMA_TYPES = new Set(['string', 'number', 'integer', 'boolean', 'array', 'object']);

/**
 * Throw a developer-facing error if a schema is malformed, so the mistake is
 * found when the tool is registered, not when an agent calls it.
 */
function assertValidSchema(schema: AgentToolSchemaProperty | AgentToolSchema, path: string, depth: number): void {
  const where = path || 'inputSchema';
  if (depth > SCHEMA_DEPTH_CEILING) throw new Error(`${where}: schema nested too deeply`);
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) throw new Error(`${where}: must be an object`);
  const s = schema as AgentToolSchemaProperty;
  if (s.type !== undefined && !SCHEMA_TYPES.has(s.type)) throw new Error(`${where}.type: unknown type "${String(s.type)}"`);
  if (s.enum !== undefined) {
    if (!Array.isArray(s.enum) || s.enum.length === 0 || !s.enum.every((v) => typeof v === 'string' || typeof v === 'number')) {
      throw new Error(`${where}.enum: must be a non-empty array of strings or numbers`);
    }
  }
  if (s.pattern !== undefined) {
    if (typeof s.pattern !== 'string') throw new Error(`${where}.pattern: must be a string`);
    try {
      new RegExp(s.pattern, 'u');
    } catch {
      throw new Error(`${where}.pattern: not a valid regular expression`);
    }
  }
  const pairs: [keyof AgentToolSchemaProperty, keyof AgentToolSchemaProperty, boolean][] = [
    ['minimum', 'maximum', false],
    ['minLength', 'maxLength', true],
    ['minItems', 'maxItems', true],
  ];
  for (const [lo, hi, count] of pairs) {
    for (const k of [lo, hi]) {
      const v = s[k];
      if (v === undefined) continue;
      if (typeof v !== 'number' || !Number.isFinite(v) || (count && (!Number.isInteger(v) || v < 0))) {
        throw new Error(`${where}.${k}: must be a ${count ? 'non-negative integer' : 'finite number'}`);
      }
    }
    if (s[lo] !== undefined && s[hi] !== undefined && (s[lo] as number) > (s[hi] as number)) {
      throw new Error(`${where}: ${lo} is greater than ${hi}`);
    }
  }
  if (s.additionalProperties !== undefined && typeof s.additionalProperties !== 'boolean') {
    throw new Error(`${where}.additionalProperties: must be a boolean`);
  }
  if (s.items !== undefined) assertValidSchema(s.items, `${where}.items`, depth + 1);
  if (s.properties !== undefined) {
    if (!s.properties || typeof s.properties !== 'object' || Array.isArray(s.properties)) {
      throw new Error(`${where}.properties: must be an object`);
    }
    for (const [k, sub] of Object.entries(s.properties)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') {
        throw new Error(`${where}.properties: "${k}" is not allowed as a property name`);
      }
      assertValidSchema(sub, `${where}.properties.${k}`, depth + 1);
    }
  }
  if (s.required !== undefined) {
    if (!Array.isArray(s.required) || !s.required.every((r) => typeof r === 'string')) {
      throw new Error(`${where}.required: must be an array of strings`);
    }
    if (s.additionalProperties !== true) {
      for (const r of s.required) {
        if (!s.properties || !(r in s.properties)) {
          throw new Error(`${where}.required: "${r}" is not a declared property, so no input could satisfy it`);
        }
      }
    }
  }
}

/** Deep-clone plain JSON data and freeze every level. */
function cloneFrozen<T>(value: T): T {
  if (Array.isArray(value)) return Object.freeze(value.map((v) => cloneFrozen(v))) as unknown as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = cloneFrozen(v);
    return Object.freeze(out) as T;
  }
  return value;
}

/** Deep-sanitise every string in an input object. Returns a new object. */
function sanitizeDeep(value: unknown, depth = 0): unknown {
  // checkLimits has already refused anything deeper than maxDepth; this is a
  // backstop, and it throws rather than silently dropping data.
  if (depth > MAX_DEPTH_CEILING) throw new Error('input nested too deeply');
  // Control characters, then bidi overrides / zero-width / homoglyph tricks
  // (Trojan Source). Markup is deliberately left alone: React escapes text,
  // and handlers that write to a real HTML sink must use escapeHTML there.
  if (typeof value === 'string') return sanitizeUnicode(sanitizeString(value));
  if (Array.isArray(value)) return value.map((v) => sanitizeDeep(v, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      // Prototype-pollution guard — same rule as sanitizeJSON.
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[k] = sanitizeDeep(v, depth + 1);
    }
    return out;
  }
  return value;
}

function validateValue(
  value: unknown,
  schema: AgentToolSchemaProperty,
  path: string,
  errors: string[],
): void {
  if (schema.enum && !schema.enum.includes(value as string | number)) {
    errors.push(`${path}: must be one of ${schema.enum.join(', ')}`);
    return;
  }
  switch (schema.type) {
    case 'string': {
      if (typeof value !== 'string') {
        errors.push(`${path}: expected string`);
        return;
      }
      if (schema.minLength !== undefined && value.length < schema.minLength) {
        errors.push(`${path}: shorter than ${schema.minLength}`);
      }
      if (schema.maxLength !== undefined && value.length > schema.maxLength) {
        errors.push(`${path}: longer than ${schema.maxLength}`);
      }
      if (schema.pattern) {
        // A declared pattern is author-controlled, but cap input length so a
        // slow regex cannot be weaponised by an agent-supplied payload.
        if (value.length > 4096) errors.push(`${path}: too long to pattern-match`);
        else if (!new RegExp(schema.pattern, 'u').test(value)) errors.push(`${path}: does not match pattern`);
      }
      return;
    }
    case 'number':
    case 'integer': {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        errors.push(`${path}: expected ${schema.type}`);
        return;
      }
      if (schema.type === 'integer' && !Number.isInteger(value)) errors.push(`${path}: expected integer`);
      if (schema.minimum !== undefined && value < schema.minimum) errors.push(`${path}: below ${schema.minimum}`);
      if (schema.maximum !== undefined && value > schema.maximum) errors.push(`${path}: above ${schema.maximum}`);
      return;
    }
    case 'boolean':
      if (typeof value !== 'boolean') errors.push(`${path}: expected boolean`);
      return;
    case 'array': {
      if (!Array.isArray(value)) {
        errors.push(`${path}: expected array`);
        return;
      }
      if (schema.minItems !== undefined && value.length < schema.minItems) {
        errors.push(`${path}: fewer than ${schema.minItems} items`);
      }
      if (schema.maxItems !== undefined && value.length > schema.maxItems) {
        errors.push(`${path}: more than ${schema.maxItems} items`);
        return;
      }
      const items = schema.items;
      if (items) value.forEach((v, i) => validateValue(v, items, `${path}[${i}]`, errors));
      return;
    }
    case 'object': {
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        errors.push(`${path}: expected object`);
        return;
      }
      // Unknown keys are rejected at every level, as at the root, unless the
      // schema opts in. (Nested objects used to accept anything.)
      validateObject(value as Record<string, unknown>, schema, path, errors, schema.additionalProperties === true);
      return;
    }
    default:
      return;
  }
}

function validateObject(
  input: Record<string, unknown>,
  schema: AgentToolSchemaProperty | AgentToolSchema,
  path: string,
  errors: string[],
  allowUnknown: boolean,
): void {
  const props = schema.properties ?? {};
  const prefix = path ? path + '.' : '';
  for (const req of schema.required ?? []) {
    if (!(req in input) || input[req] === undefined) errors.push(`${prefix}${req}: required`);
  }
  for (const [key, value] of Object.entries(input)) {
    const sub = props[key];
    if (!sub) {
      if (!allowUnknown) errors.push(`${prefix}${key}: unknown property`);
      continue;
    }
    if (value === undefined) continue;
    validateValue(value, sub, `${prefix}${key}`, errors);
  }
}

/**
 * Check limits, sanitise and validate. Exported so consumers can unit-test
 * their schemas; `limits` defaults to {@link DEFAULT_AGENT_TOOL_LIMITS}.
 */
export function validateAgentInput(
  raw: unknown,
  schema: AgentToolSchema,
  limits?: AgentToolLimits,
): { ok: true; value: Record<string, unknown> } | { ok: false; errors: string[] } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['input: expected an object'] };
  }
  const tooBig = checkLimits(raw, resolveLimits(limits));
  if (tooBig) return { ok: false, errors: [tooBig] };
  const value = sanitizeDeep(raw) as Record<string, unknown>;
  const errors: string[] = [];
  validateObject(value, schema, '', errors, schema.additionalProperties === true);
  return errors.length ? { ok: false, errors } : { ok: true, value };
}

// ── Registry ─────────────────────────────────────────────────────────────────

interface Registered {
  def: AgentToolDefinition;
  limits: Required<AgentToolLimits>;
  limiter: RateLimiter;
  calls: number;
  /** The browser registration, when the tool is published to a WebMCP host. */
  host: HostHandle | null;
}

const MANIFEST_MIME = 'application/tekivex-agent-tools+json';
const GLOBAL_KEY = '__tekivex_agent_tools__';

const tools = new Map<string, Registered>();
let confirmHook: ConfirmHook | null = null;
const DEFAULT_CONFIRM_TIMEOUT_MS = 120_000;
let confirmTimeoutMs = DEFAULT_CONFIRM_TIMEOUT_MS;
const listeners = new Set<(manifest: AgentToolManifest) => void>();
let authorizer: AgentToolAuthorizer | null = null;
let approvalIssuer: AgentApprovalIssuer | null = null;
let grantedScopes: readonly string[] = Object.freeze([]);
/** An authoriser or approval issuer that never answers must not hang the agent. */
const POLICY_TIMEOUT_MS = 30_000;
const EFFECTS: readonly AgentToolEffect[] = ['read', 'write', 'destructive'];
const SCOPE_RE = /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,127}$/;
const MAX_DESCRIPTION_LENGTH = 300;
const MAX_REASON_LENGTH = 200;

function needsConfirmation(def: AgentToolDefinition): boolean {
  return def.requiresConfirmation === true || def.effect === 'destructive';
}

function toManifestEntry(def: AgentToolDefinition): AgentToolManifestEntry {
  return Object.freeze({
    name: def.name,
    description: def.description,
    inputSchema: def.inputSchema,
    requiresConfirmation: needsConfirmation(def),
    tags: Object.freeze([...(def.tags ?? [])]),
    effect: def.effect ?? 'write',
    scopes: Object.freeze([...(def.scopes ?? [])]),
    ...(def.title ? { title: def.title } : {}),
    untrustedOutput: def.untrustedOutput === true,
  });
}

/** Snapshot of everything currently registered. Safe to serialise. */
export function getAgentToolManifest(): AgentToolManifest {
  return Object.freeze({
    version: 1 as const,
    generator: 'tekivex-ui/webmcp' as const,
    tools: Object.freeze([...tools.values()].map((r) => toManifestEntry(r.def))),
  });
}

/** Subscribe to manifest changes (registration / removal). Returns unsubscribe. */
export function onAgentToolsChange(listener: (manifest: AgentToolManifest) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function publishSnapshot(): void {
  const manifest = getAgentToolManifest();
  const g = globalThis as Record<string, unknown>;
  try {
    Object.defineProperty(g, GLOBAL_KEY, {
      value: manifest,
      configurable: true,
      enumerable: false,
      writable: false,
    });
  } catch {
    /* frozen global — nothing to do */
  }
  const doc = (globalThis as { document?: Document }).document;
  if (doc?.head) {
    let el = doc.head.querySelector<HTMLScriptElement>(`script[type="${MANIFEST_MIME}"]`);
    if (!el) {
      el = doc.createElement('script');
      el.type = MANIFEST_MIME;
      el.setAttribute('data-tekivex-agent-manifest', '');
      doc.head.appendChild(el);
    }
    // A <script> with a non-JS type is inert, and textContent (not innerHTML)
    // means nothing here is ever parsed as markup.
    el.textContent = JSON.stringify(manifest);
  }
  for (const l of listeners) l(manifest);
}

/**
 * Supply the UI that asks a human before a `requiresConfirmation` tool runs.
 * Typically wired to TkxModal. Without it, those tools refuse to execute.
 *
 * Returns a disposer that removes this hook only if it is still the current
 * one, so two confirmation UIs mounted at once cannot unhook each other.
 */
export function setAgentConfirmHook(hook: ConfirmHook | null): () => void {
  if (hook && confirmHook && confirmHook !== hook) {
    audit('agent_confirm_hook_replaced', 'webmcp', {});
  }
  confirmHook = hook;
  return () => {
    if (confirmHook === hook) confirmHook = null;
  };
}

/**
 * How long a confirmation may stay unanswered before the call is refused
 * with `confirmation_expired`. Default 120 000 ms. An approval given after
 * that is ignored: the agent asked too long ago for it to still be current.
 */
export function setAgentConfirmTimeout(ms: number): void {
  if (!Number.isFinite(ms) || ms <= 0) throw new Error('[tekivex-ui/webmcp] confirm timeout must be a positive number of ms.');
  confirmTimeoutMs = ms;
}

/**
 * Install the app's authorisation policy. It runs for every call, after the
 * input is validated and before anyone is asked to confirm, so a user can
 * never approve something the app does not allow. Returns a disposer that
 * removes this authoriser only if it is still the current one.
 */
export function setAgentAuthorizer(fn: AgentToolAuthorizer | null): () => void {
  if (fn && authorizer && authorizer !== fn) audit('agent_authorizer_replaced', 'webmcp', {});
  authorizer = fn;
  return () => {
    if (authorizer === fn) authorizer = null;
  };
}

/**
 * The permission scopes the current user and session hold. Tools that
 * declare `scopes` are refused with `forbidden` unless every one is granted.
 * Call it again when the user signs in or out; `[]` grants nothing.
 */
export function setAgentGrantedScopes(scopes: readonly string[]): void {
  if (!Array.isArray(scopes) || scopes.some((x) => typeof x !== 'string' || !SCOPE_RE.test(x))) {
    throw new Error('[tekivex-ui/webmcp] scopes must be an array of scope strings like "orders:write".');
  }
  grantedScopes = Object.freeze([...new Set(scopes)]);
  audit('agent_scopes_granted', 'webmcp', { scopes: grantedScopes });
}

/** The scopes currently granted. */
export function getAgentGrantedScopes(): readonly string[] {
  return grantedScopes;
}

/**
 * Install an approval issuer. After a person confirms a call, the registry
 * asks it for a token and passes the token to the handler as
 * `ctx.approvalToken`. If it fails, the call is refused with
 * `approval_failed`: a confirmed call without the proof the server expects
 * would only be rejected there. Returns a disposer.
 */
export function setAgentApprovalIssuer(fn: AgentApprovalIssuer | null): () => void {
  if (fn && approvalIssuer && approvalIssuer !== fn) audit('agent_approval_issuer_replaced', 'webmcp', {});
  approvalIssuer = fn;
  return () => {
    if (approvalIssuer === fn) approvalIssuer = null;
  };
}

function newIdempotencyKey(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Run a policy callback with a time limit. Resolves `{ timedOut: true }` instead of hanging. */
function withTimeout<T>(run: () => T | Promise<T>, ms: number): Promise<{ value: T } | { error: true } | { timedOut: true }> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (r: { value: T } | { error: true } | { timedOut: true }) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(r);
    };
    const timer = setTimeout(() => finish({ timedOut: true }), ms);
    try {
      Promise.resolve(run()).then(
        (value) => finish({ value }),
        () => finish({ error: true }),
      );
    } catch {
      finish({ error: true });
    }
  });
}

function cleanText(text: unknown, max: number): string | undefined {
  if (typeof text !== 'string') return undefined;
  const clean = sanitizeUnicode(text).replace(/\s+/g, ' ').trim();
  if (!clean) return undefined;
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/** Returns null when allowed, or the refusal message. */
async function runAuthorizer(
  fn: AgentToolAuthorizer,
  entry: AgentToolManifestEntry,
  input: Readonly<Record<string, unknown>>,
  context: AgentAuthorizeContext,
): Promise<string | null> {
  const r = await withTimeout(() => fn(entry, input, context), POLICY_TIMEOUT_MS);
  if ('timedOut' in r) return 'The authorisation check did not answer in time.';
  if ('error' in r) return 'The authorisation check failed.';
  const d = r.value;
  if (d === true) return null;
  if (d && typeof d === 'object' && d.allowed === true) return null;
  const reason = d && typeof d === 'object' ? cleanText(d.reason, MAX_REASON_LENGTH) : undefined;
  return reason ? escapeHTML(reason) : 'The app does not allow this action.';
}

type ConfirmDecision = 'approved' | 'denied' | 'expired' | 'cancelled';

function askConfirmation(
  hook: ConfirmHook,
  entry: AgentToolManifestEntry,
  input: Readonly<Record<string, unknown>>,
  extra: Omit<ConfirmRequestOptions, 'signal'>,
  callSignal?: AbortSignal,
): Promise<ConfirmDecision> {
  const controller = new AbortController();
  return new Promise<ConfirmDecision>((resolve) => {
    let settled = false;
    const onCancel = () => {
      // The agent gave up: withdraw the question so nobody answers it.
      controller.abort();
      finish('cancelled');
    };
    const finish = (d: ConfirmDecision) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      callSignal?.removeEventListener('abort', onCancel);
      resolve(d);
    };
    const timer = setTimeout(() => {
      controller.abort();
      finish('expired');
    }, confirmTimeoutMs);
    callSignal?.addEventListener('abort', onCancel, { once: true });
    let answer: boolean | Promise<boolean>;
    try {
      answer = hook(entry, input, { ...extra, signal: controller.signal });
    } catch {
      finish('denied');
      return;
    }
    Promise.resolve(answer).then(
      (ok) => finish(ok === true ? 'approved' : 'denied'),
      () => finish('denied'),
    );
  });
}

export interface CallAgentToolOptions {
  /**
   * Cancels the call. Before the handler starts, the call is refused with
   * `cancelled` and any open confirmation is withdrawn; after that, the
   * handler sees it as `ctx.signal`.
   */
  signal?: AbortSignal;
}

const CANCELLED: AgentToolCallOutcome = Object.freeze({
  ok: false,
  error: 'cancelled' as const,
  message: 'The call was cancelled.',
});

/** Call a registered tool. This is what the host-browser bridge calls too. */
export async function callAgentTool(
  name: string,
  rawInput: unknown,
  via: AgentToolContext['via'] = 'direct',
  options: CallAgentToolOptions = {},
): Promise<AgentToolCallOutcome> {
  const { signal } = options;
  const cancelled = (step: string): AgentToolCallOutcome => {
    audit('agent_tool_cancelled', 'webmcp', { tool: name, via, step });
    return CANCELLED;
  };
  if (signal?.aborted) return cancelled('before_start');
  const reg = tools.get(name);
  if (!reg) {
    const tail = name.split('.').pop() ?? '';
    const suggestions = [...tools.keys()].filter((k) => tail && k.includes(tail)).slice(0, 3);
    return {
      ok: false,
      error: 'not_found',
      message: suggestions.length ? `Unknown tool. Did you mean: ${suggestions.join(', ')}?` : 'Unknown tool.',
    };
  }
  if (!reg.limiter.check()) {
    audit('agent_tool_rate_limited', 'webmcp', { tool: name, via });
    return { ok: false, error: 'rate_limited', message: 'Too many calls to this tool; retry later.' };
  }
  let validated: ReturnType<typeof validateAgentInput>;
  try {
    validated = validateAgentInput(rawInput, reg.def.inputSchema, reg.limits);
  } catch {
    // Nothing in validation should throw (schemas are checked at
    // registration), but an agent must never see an unhandled rejection.
    validated = { ok: false, errors: ['input: could not be validated'] };
  }
  if (!validated.ok) {
    audit('agent_tool_invalid_input', 'webmcp', { tool: name, via, errors: validated.errors });
    return { ok: false, error: 'invalid_input', message: validated.errors.join('; ') };
  }
  const entry = toManifestEntry(reg.def);
  const idempotencyKey = newIdempotencyKey();
  // Policy callbacks and the confirm hook each get their own frozen copy, so
  // none of them can change what the next one, or the handler, sees.

  // 1. Scopes: every scope the tool declares must be granted.
  const missing = entry.scopes.filter((x) => !grantedScopes.includes(x));
  if (missing.length) {
    audit('agent_tool_forbidden', 'webmcp', { tool: name, via, idempotencyKey, missingScopes: missing });
    return { ok: false, error: 'forbidden', message: `Missing permission: ${missing.join(', ')}.` };
  }

  // 2. Authorisers: the app's global policy, then the tool's own.
  const authContext: AgentAuthorizeContext = Object.freeze({ via, idempotencyKey, grantedScopes });
  for (const [source, fn] of [
    ['global', authorizer],
    ['tool', reg.def.authorize],
  ] as const) {
    if (!fn) continue;
    const refused = await runAuthorizer(fn, entry, cloneFrozen(validated.value), authContext);
    if (signal?.aborted) return cancelled('authorize');
    if (refused) {
      audit('agent_tool_forbidden', 'webmcp', { tool: name, via, idempotencyKey, by: source });
      return { ok: false, error: 'forbidden', message: refused };
    }
  }

  // 3. Confirmation: the user's consent, asked only for allowed calls.
  let description: string | undefined;
  let approvalToken: string | undefined;
  if (entry.requiresConfirmation) {
    if (reg.def.describeCall) {
      try {
        description = cleanText(reg.def.describeCall(cloneFrozen(validated.value)), MAX_DESCRIPTION_LENGTH);
      } catch {
        audit('agent_tool_describe_failed', 'webmcp', { tool: name, via });
      }
    }
    if (!confirmHook) {
      emitSecurityEvent(
        'audit',
        `Refused agent tool "${name}": confirmation required but no confirm hook installed`,
        'warning',
        { tool: name, via },
      );
      return {
        ok: false,
        error: 'confirmation_required',
        message: 'This action needs human confirmation and the page has not enabled it.',
      };
    }
    // The hook sees a frozen copy: it cannot change what the handler runs
    // with after the user has approved what it showed.
    const decision = await askConfirmation(
      confirmHook,
      entry,
      cloneFrozen(validated.value),
      { idempotencyKey, ...(description ? { description } : {}) },
      signal,
    );
    if (decision === 'cancelled') return cancelled('confirm');
    if (decision === 'expired') {
      audit('agent_tool_confirmation_expired', 'webmcp', { tool: name, via });
      return {
        ok: false,
        error: 'confirmation_expired',
        message: 'Nobody answered the confirmation in time; ask again if it is still wanted.',
      };
    }
    if (decision !== 'approved') {
      audit('agent_tool_denied', 'webmcp', { tool: name, via, idempotencyKey });
      return { ok: false, error: 'confirmation_denied', message: 'The user declined this action.' };
    }
    audit('agent_tool_approved', 'webmcp', { tool: name, via, idempotencyKey });

    // 4. Proof of approval for the server, when the app asks for one.
    if (approvalIssuer) {
      const issuer = approvalIssuer;
      const request: AgentApprovalRequest = Object.freeze({
        tool: entry,
        input: cloneFrozen(validated.value),
        idempotencyKey,
        ...(description ? { description } : {}),
      });
      const r = await withTimeout(() => issuer(request), POLICY_TIMEOUT_MS);
      if (signal?.aborted) return cancelled('approval');
      if (!('value' in r) || typeof r.value !== 'string' || r.value.length === 0) {
        audit('agent_tool_approval_failed', 'webmcp', { tool: name, via, idempotencyKey });
        return {
          ok: false,
          error: 'approval_failed',
          message: 'The approval could not be recorded, so the action was not run.',
        };
      }
      approvalToken = r.value;
    }
  }
  if (signal?.aborted) return cancelled('before_handler');
  reg.calls += 1;
  const ctx: AgentToolContext = {
    via,
    callId: reg.calls,
    idempotencyKey,
    effect: entry.effect,
    ...(approvalToken ? { approvalToken } : {}),
    ...(signal ? { signal } : {}),
  };
  try {
    const result = await reg.def.handler(validated.value, ctx);
    audit('agent_tool_called', 'webmcp', {
      tool: name,
      via,
      callId: ctx.callId,
      idempotencyKey,
      effect: entry.effect,
      inputKeys: Object.keys(validated.value),
    });
    return { ok: true, result };
  } catch (err) {
    audit('agent_tool_failed', 'webmcp', { tool: name, via, callId: ctx.callId });
    return {
      ok: false,
      error: 'handler_failed',
      // The message is relayed to a model and often echoed into a chat
      // surface we do not control, so escape it for an HTML sink.
      message: err instanceof Error ? escapeHTML(err.message) : 'Tool handler threw.',
    };
  }
}

// ── Publishing to the browser ────────────────────────────────────────────────

const ERROR_CODES: readonly AgentToolErrorCode[] = [
  'not_found',
  'invalid_input',
  'rate_limited',
  'confirmation_required',
  'confirmation_denied',
  'confirmation_expired',
  'forbidden',
  'approval_failed',
  'cancelled',
  'handler_failed',
];

/**
 * What a draft-API host receives from `execute`. WebMCP turns a rejected
 * execute into an opaque "Tool execution failed" for the agent, so refusals
 * are returned as values: the agent learns why, and can tell the user.
 */
const OUTCOME_SCHEMA = cloneFrozen({
  type: 'object',
  properties: {
    ok: { type: 'boolean', description: 'False when the call was refused or failed.' },
    summary: { type: 'string', description: 'Plain-language outcome to relay to the user.' },
    data: { description: 'Structured result, when the tool returns one.' },
    error: { type: 'string', enum: ERROR_CODES, description: 'Why the call did not run, when ok is false.' },
    message: { type: 'string', description: 'Human-readable detail for the error.' },
  },
  required: ['ok'],
});

function hostOutcome(outcome: AgentToolCallOutcome): Record<string, unknown> {
  if (outcome.ok) {
    const r = outcome.result;
    return { ok: true, summary: r?.summary ?? '', ...(r && r.data !== undefined ? { data: r.data } : {}) };
  }
  return { ok: false, error: outcome.error, message: outcome.message ?? '' };
}

function publish(reg: Registered): void {
  const found = detectHost();
  const registerTool = found?.target.registerTool;
  if (!found || !registerTool) return;
  const { kind, target } = found;
  // Call as a method: the browser's registerTool needs its own `this`.
  const register = (tool: Record<string, unknown>, options?: { signal: AbortSignal }) =>
    options ? registerTool.call(target, tool, options) : registerTool.call(target, tool);
  const { def } = reg;
  const entry = toManifestEntry(def);
  const annotations = {
    readOnlyHint: entry.effect === 'read',
    consequentialHint: entry.effect === 'destructive' || entry.requiresConfirmation,
    untrustedContentHint: entry.untrustedOutput,
  };
  const execute: HostExecute = async (input, options) =>
    hostOutcome(await callAgentTool(def.name, input, 'webmcp', { signal: options?.signal }));
  const fail = (err: unknown) => {
    reg.host = null;
    emitSecurityEvent('audit', `WebMCP host (${kind}) refused tool registration`, 'warning', {
      tool: def.name,
      error: err instanceof Error ? `${err.name}: ${err.message}` : String(err),
    });
  };

  try {
    if (kind === 'navigator-model-context') {
      // The early preview: no options, unregister by name, and failures
      // surface as a thrown error.
      register({
        name: def.name,
        description: def.description,
        inputSchema: def.inputSchema,
        execute: async (input: Record<string, unknown>) => {
          const outcome = await callAgentTool(def.name, input, 'webmcp');
          if (!outcome.ok) throw new Error(`${outcome.error}: ${outcome.message ?? ''}`.trim());
          return outcome.result;
        },
      });
      reg.host = {
        kind,
        unregister: () => {
          target.unregisterTool?.(def.name);
        },
      };
      return;
    }
    const controller = new AbortController();
    const properties = {
      ...(def.title ? { title: def.title } : {}),
      description: def.description,
      inputSchema: def.inputSchema,
      outputSchema: OUTCOME_SCHEMA,
      annotations,
    };
    const tool =
      kind === 'tool-manager'
        ? { name: def.name, naturalLanguageProperties: properties, execute }
        : { name: def.name, ...properties, execute };
    const handle: HostHandle = { kind, unregister: () => controller.abort() };
    reg.host = handle;
    // Registration is asynchronous: the browser may still refuse the tool.
    // Aborting the signal rejects or settles this promise too, so ignore
    // anything that happens after we unregistered on purpose.
    Promise.resolve(register(tool, { signal: controller.signal })).catch((err: unknown) => {
      if (controller.signal.aborted || reg.host !== handle) return;
      fail(err);
    });
  } catch (err) {
    fail(err);
  }
}

function unpublish(reg: Registered | undefined): void {
  if (!reg?.host) return;
  const { host } = reg;
  reg.host = null;
  try {
    host.unregister();
  } catch {
    /* the host already dropped it */
  }
}

let lifecycleInstalled = false;

/**
 * Browser lifecycle, installed on the first registration (never during
 * server rendering, where there is no window):
 *
 *   load      a polyfill or extension may have added the API after this
 *             module ran, so publish anything still unpublished.
 *   pagehide  the page is going away or into the back/forward cache, where
 *             its tools must not be callable: unpublish them.
 *   pageshow  the page is back: publish them again.
 *
 * The registry itself, the snapshot and the DOM manifest stay as they are.
 */
function installLifecycle(): void {
  if (lifecycleInstalled) return;
  const w = (globalThis as { window?: Window }).window;
  if (!w || typeof w.addEventListener !== 'function') return;
  lifecycleInstalled = true;
  const doc = (globalThis as { document?: Document }).document;
  if (doc && doc.readyState !== 'complete') {
    w.addEventListener('load', () => refreshAgentHost(), { once: true });
  }
  w.addEventListener('pagehide', () => {
    for (const reg of tools.values()) unpublish(reg);
  });
  w.addEventListener('pageshow', () => {
    refreshAgentHost();
  });
}

/**
 * Register a tool. Returns an unregister function. Re-registering the same
 * name replaces the previous definition (React StrictMode double-mounts rely
 * on this being idempotent).
 */
export function registerAgentTool<TInput extends Record<string, unknown>>(
  def: AgentToolDefinition<TInput>,
): () => void {
  if (!NAME_RE.test(def.name)) {
    throw new Error(
      `[tekivex-ui/webmcp] Invalid tool name "${def.name}". Use lowercase letters, digits, "_", "." or "-", ` +
        `3–64 chars, starting with a letter (e.g. "cart.apply_coupon").`,
    );
  }
  if (!def.description || def.description.trim().length < 20) {
    throw new Error(
      `[tekivex-ui/webmcp] Tool "${def.name}" needs a description of at least 20 characters — ` +
        `agents choose tools by reading it.`,
    );
  }
  if (!def.inputSchema || def.inputSchema.type !== 'object') {
    throw new Error(`[tekivex-ui/webmcp] Tool "${def.name}" inputSchema must be { type: 'object', ... }.`);
  }
  try {
    assertValidSchema(def.inputSchema, 'inputSchema', 0);
  } catch (err) {
    throw new Error(`[tekivex-ui/webmcp] Tool "${def.name}": ${err instanceof Error ? err.message : String(err)}`);
  }
  if (def.effect !== undefined && !EFFECTS.includes(def.effect)) {
    throw new Error(`[tekivex-ui/webmcp] Tool "${def.name}": effect must be one of ${EFFECTS.join(', ')}.`);
  }
  if (def.effect === 'destructive' && def.requiresConfirmation === false) {
    throw new Error(
      `[tekivex-ui/webmcp] Tool "${def.name}" is destructive, so it always needs confirmation; remove requiresConfirmation: false.`,
    );
  }
  if (def.scopes !== undefined && (!Array.isArray(def.scopes) || def.scopes.some((x) => typeof x !== 'string' || !SCOPE_RE.test(x)))) {
    throw new Error(`[tekivex-ui/webmcp] Tool "${def.name}": scopes must be scope strings like "orders:write".`);
  }
  if (def.title !== undefined && (typeof def.title !== 'string' || def.title.trim() === '' || def.title.length > 128)) {
    throw new Error(`[tekivex-ui/webmcp] Tool "${def.name}": title must be a non-empty string of at most 128 characters.`);
  }
  for (const key of ['authorize', 'describeCall'] as const) {
    if (def[key] !== undefined && typeof def[key] !== 'function') {
      throw new Error(`[tekivex-ui/webmcp] Tool "${def.name}": ${key} must be a function.`);
    }
  }
  // Keep a frozen copy: changing the caller's schema object after
  // registration must not change what is validated or published.
  const inputSchema = cloneFrozen(def.inputSchema);
  const limits = resolveLimits(def.limits);
  const limit = def.rateLimit ?? { calls: 30, perMs: 60_000 };
  const reg: Registered = {
    def: {
      ...(def as unknown as AgentToolDefinition),
      inputSchema,
      ...(def.scopes ? { scopes: Object.freeze([...def.scopes]) } : {}),
    },
    limits,
    limiter: createRateLimiter(limit.calls, Math.max(1, Math.floor(limit.perMs / limit.calls))),
    calls: 0,
    host: null,
  };
  const previous = tools.get(def.name);
  tools.set(def.name, reg);
  // The browser refuses a second tool with the same name, so the old
  // registration must go before the new one is published.
  unpublish(previous);
  installLifecycle();
  publish(reg);
  audit('agent_tool_registered', 'webmcp', {
    tool: def.name,
    requiresConfirmation: needsConfirmation(def as unknown as AgentToolDefinition),
    effect: def.effect ?? 'write',
  });
  publishSnapshot();

  return () => {
    const current = tools.get(def.name);
    if (current !== reg) return; // already replaced — leave the newer one alone
    tools.delete(def.name);
    unpublish(reg);
    audit('agent_tool_unregistered', 'webmcp', { tool: def.name });
    publishSnapshot();
  };
}

/** True when the host browser exposes a WebMCP API (any of the three shapes). */
export function isWebMcpSupported(): boolean {
  return detectHost() !== null;
}

/** Which WebMCP API tools are published to, or null when there is none. */
export function getAgentHostKind(): AgentHostKind | null {
  return detectHost()?.kind ?? null;
}

/**
 * Publish every registered tool that is not yet published to the browser's
 * WebMCP API. Call it after a polyfill or extension adds the API late. The
 * registry calls it itself on `load` and when a page comes back from the
 * back/forward cache. Returns the host kind, or null when there is none.
 */
export function refreshAgentHost(): AgentHostKind | null {
  const found = detectHost();
  for (const reg of tools.values()) {
    if (reg.host && found && reg.host.kind !== found.kind) unpublish(reg);
    if (!reg.host) publish(reg);
  }
  return found?.kind ?? null;
}

/** Names currently registered — handy for tests and devtools. */
export function listAgentTools(): readonly string[] {
  return Object.freeze([...tools.keys()]);
}

/**
 * Test/devtools helper: drop every tool, the confirm hook, the authoriser,
 * the approval issuer, granted scopes and the DOM manifest.
 */
export function resetAgentTools(): void {
  for (const reg of [...tools.values()]) unpublish(reg);
  tools.clear();
  confirmHook = null;
  confirmTimeoutMs = DEFAULT_CONFIRM_TIMEOUT_MS;
  authorizer = null;
  approvalIssuer = null;
  grantedScopes = Object.freeze([]);
  publishSnapshot();
}

export const AGENT_MANIFEST_MIME = MANIFEST_MIME;
export const AGENT_MANIFEST_GLOBAL = GLOBAL_KEY;
