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
 *   1. `navigator.modelContext.registerTool()` when the WebMCP API exists.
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
 *   - `requiresConfirmation` tools are gated by a consumer-supplied prompt
 *     that sees a frozen copy of the input and expires (default 2 minutes)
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

export interface AgentToolContext {
  /** Which discovery surface delivered the call. */
  via: 'webmcp' | 'direct';
  /** Monotonic call counter for this tool, useful for idempotency keys. */
  callId: number;
}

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
}

export interface AgentToolManifestEntry {
  name: string;
  description: string;
  inputSchema: AgentToolSchema;
  requiresConfirmation: boolean;
  tags: readonly string[];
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

interface WebMcpToolDescriptor {
  name: string;
  description: string;
  inputSchema: AgentToolSchema;
  execute: (input: Record<string, unknown>) => Promise<unknown>;
}

interface ModelContextLike {
  registerTool?: (tool: WebMcpToolDescriptor) => unknown;
  unregisterTool?: (name: string) => unknown;
  provideContext?: (ctx: { tools: WebMcpToolDescriptor[] }) => unknown;
}

function hostModelContext(): ModelContextLike | null {
  const nav = (globalThis as { navigator?: { modelContext?: ModelContextLike } }).navigator;
  const mc = nav?.modelContext;
  return mc && typeof mc === 'object' ? mc : null;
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
  publishedToHost: boolean;
}

const MANIFEST_MIME = 'application/tekivex-agent-tools+json';
const GLOBAL_KEY = '__tekivex_agent_tools__';

const tools = new Map<string, Registered>();
let confirmHook: ConfirmHook | null = null;
const DEFAULT_CONFIRM_TIMEOUT_MS = 120_000;
let confirmTimeoutMs = DEFAULT_CONFIRM_TIMEOUT_MS;
const listeners = new Set<(manifest: AgentToolManifest) => void>();

function toManifestEntry(def: AgentToolDefinition): AgentToolManifestEntry {
  return Object.freeze({
    name: def.name,
    description: def.description,
    inputSchema: def.inputSchema,
    requiresConfirmation: def.requiresConfirmation === true,
    tags: Object.freeze([...(def.tags ?? [])]),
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

type ConfirmDecision = 'approved' | 'denied' | 'expired';

function askConfirmation(
  hook: ConfirmHook,
  entry: AgentToolManifestEntry,
  input: Readonly<Record<string, unknown>>,
): Promise<ConfirmDecision> {
  const controller = new AbortController();
  return new Promise<ConfirmDecision>((resolve) => {
    let settled = false;
    const finish = (d: ConfirmDecision) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(d);
    };
    const timer = setTimeout(() => {
      controller.abort();
      finish('expired');
    }, confirmTimeoutMs);
    let answer: boolean | Promise<boolean>;
    try {
      answer = hook(entry, input, { signal: controller.signal });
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

/** Call a registered tool. This is what the host-browser bridge calls too. */
export async function callAgentTool(
  name: string,
  rawInput: unknown,
  via: AgentToolContext['via'] = 'direct',
): Promise<AgentToolCallOutcome> {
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
  if (reg.def.requiresConfirmation) {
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
    const decision = await askConfirmation(confirmHook, entry, cloneFrozen(validated.value));
    if (decision === 'expired') {
      audit('agent_tool_confirmation_expired', 'webmcp', { tool: name, via });
      return {
        ok: false,
        error: 'confirmation_expired',
        message: 'Nobody answered the confirmation in time; ask again if it is still wanted.',
      };
    }
    if (decision !== 'approved') {
      audit('agent_tool_denied', 'webmcp', { tool: name, via });
      return { ok: false, error: 'confirmation_denied', message: 'The user declined this action.' };
    }
  }
  reg.calls += 1;
  const ctx: AgentToolContext = { via, callId: reg.calls };
  try {
    const result = await reg.def.handler(validated.value, ctx);
    audit('agent_tool_called', 'webmcp', {
      tool: name,
      via,
      callId: ctx.callId,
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
  // Keep a frozen copy: changing the caller's schema object after
  // registration must not change what is validated or published.
  const inputSchema = cloneFrozen(def.inputSchema);
  const limits = resolveLimits(def.limits);
  const limit = def.rateLimit ?? { calls: 30, perMs: 60_000 };
  const reg: Registered = {
    def: { ...(def as unknown as AgentToolDefinition), inputSchema },
    limits,
    limiter: createRateLimiter(limit.calls, Math.max(1, Math.floor(limit.perMs / limit.calls))),
    calls: 0,
    publishedToHost: false,
  };
  const previous = tools.get(def.name);
  tools.set(def.name, reg);

  const host = hostModelContext();
  if (host?.registerTool) {
    try {
      if (previous?.publishedToHost && host.unregisterTool) host.unregisterTool(def.name);
      host.registerTool({
        name: def.name,
        description: def.description,
        inputSchema,
        execute: async (input) => {
          const outcome = await callAgentTool(def.name, input, 'webmcp');
          // WebMCP expects a thrown error for failure so the agent sees it.
          if (!outcome.ok) throw new Error(`${outcome.error}: ${outcome.message ?? ''}`.trim());
          return outcome.result;
        },
      });
      reg.publishedToHost = true;
    } catch (err) {
      emitSecurityEvent('audit', 'navigator.modelContext.registerTool threw', 'warning', {
        tool: def.name,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  audit('agent_tool_registered', 'webmcp', {
    tool: def.name,
    requiresConfirmation: def.requiresConfirmation === true,
  });
  publishSnapshot();

  return () => {
    const current = tools.get(def.name);
    if (current !== reg) return; // already replaced — leave the newer one alone
    tools.delete(def.name);
    if (reg.publishedToHost) {
      try {
        hostModelContext()?.unregisterTool?.(def.name);
      } catch {
        /* host already dropped it */
      }
    }
    audit('agent_tool_unregistered', 'webmcp', { tool: def.name });
    publishSnapshot();
  };
}

/** True when the host browser exposes the WebMCP API. */
export function isWebMcpSupported(): boolean {
  return typeof hostModelContext()?.registerTool === 'function';
}

/** Names currently registered — handy for tests and devtools. */
export function listAgentTools(): readonly string[] {
  return Object.freeze([...tools.keys()]);
}

/** Test/devtools helper: drop every tool, the confirm hook and the DOM manifest. */
export function resetAgentTools(): void {
  for (const name of [...tools.keys()]) {
    const reg = tools.get(name);
    tools.delete(name);
    if (reg?.publishedToHost) {
      try {
        hostModelContext()?.unregisterTool?.(name);
      } catch {
        /* ignore */
      }
    }
  }
  confirmHook = null;
  confirmTimeoutMs = DEFAULT_CONFIRM_TIMEOUT_MS;
  publishSnapshot();
}

export const AGENT_MANIFEST_MIME = MANIFEST_MIME;
export const AGENT_MANIFEST_GLOBAL = GLOBAL_KEY;
