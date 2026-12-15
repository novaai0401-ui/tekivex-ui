// ══════════════════════════════════════════════════════════════════════════════
// SIGNED APPROVAL TOKENS — proof that a person approved one exact tool call.
//
// An `authorize` callback that returns `{ allowed: true }` proves nothing to
// whoever runs the tool: when the agent runs on a server and approvals come
// from a browser, another service or a queue, any caller that can reach the
// approval channel can claim "approved". A signed token closes that gap:
//
//   approver side (holds the key, knows who the person is):
//     const token = await signer.sign({ toolCallId, toolName, input, approver: user.id });
//   agent side (holds the key or a verify-only copy of it):
//     authorize: signedApprovalAuthorizer({ verifier, getToken: (call) => inbox.wait(call) })
//
// The token is HMAC-SHA-256 (Web Crypto: browsers, Node 18+, Deno, Bun, edge)
// over: the tool-call id, the tool name, a SHA-256 of the exact input
// (canonical JSON), the approver, issue and expiry times, a key id and a
// nonce. The verifier refuses a token that is forged, for another call, tool
// or input, expired, issued too far ahead, too long-lived, or already used.
//
// Limits: HMAC is symmetric, so anything that can verify can also sign — keep
// the key on servers only, never in the browser bundle. The default replay
// store is in memory, per process; pass a shared `nonceStore` when several
// processes verify tokens.
// ══════════════════════════════════════════════════════════════════════════════

import type { ToolAuthorization, ToolAuthorizer, ToolCallRequest } from '../core/Tool';

const PREFIX = 'tkxa1';
const MIN_KEY_BYTES = 32;

export type ApprovalKey = string | Uint8Array | CryptoKey;

/** What a token says. Short field names keep tokens small. */
export interface ApprovalClaims {
  /** Format version. */
  v: 1;
  /** Key id used to sign. */
  kid: string;
  /** The model's tool-call id. */
  tcid: string;
  /** Tool name. */
  tool: string;
  /** base64url SHA-256 of the canonical JSON input. */
  ih: string;
  /** Who approved (user id, email, service name). */
  sub: string;
  /** Issued at, ms since epoch. */
  iat: number;
  /** Expires at, ms since epoch. */
  exp: number;
  /** Random, single-use. */
  nonce: string;
  /** Optional free-form reason shown in audit logs. */
  reason?: string;
}

export interface ApprovalToSign {
  toolCallId: string;
  toolName: string;
  /** The tool input exactly as the agent will run it (after validation, redaction). */
  input: unknown;
  /** Who approved. Required: an approval without an approver is not evidence. */
  approver: string;
  reason?: string;
}

export interface ApprovalSignerOptions {
  /** HMAC key: at least 32 bytes (a string is UTF-8 encoded), or a Web Crypto HMAC key. */
  key: ApprovalKey;
  /** Id written into tokens, for rotation. Default `'default'`. */
  keyId?: string;
  /** Token lifetime in ms. Default 5 minutes. */
  ttlMs?: number;
  /** Clock, for tests. */
  now?: () => number;
}

export interface ApprovalSigner {
  sign(approval: ApprovalToSign): Promise<string>;
}

export interface NonceStore {
  /** Record the nonce; return false if it was already recorded (a replay). */
  claim(nonce: string, expiresAt: number): boolean | Promise<boolean>;
}

export interface ApprovalVerifierOptions {
  /** Verification keys by key id. A single key is registered as `'default'`. */
  keys: ApprovalKey | Record<string, ApprovalKey>;
  /** Allowed clock difference between signer and verifier, ms. Default 30 s. */
  clockSkewMs?: number;
  /** Longest lifetime accepted (exp − iat), ms. Default 15 minutes. */
  maxTtlMs?: number;
  /** Replay protection. Default: an in-memory store (per process). `false` turns it off. */
  nonceStore?: NonceStore | false;
  /** Restrict who may approve. Return false to refuse a valid token. */
  isApprover?(approver: string, claims: ApprovalClaims): boolean | Promise<boolean>;
  now?: () => number;
}

export type ApprovalTokenFailure =
  | 'malformed'
  | 'unknown-key'
  | 'bad-signature'
  | 'expired'
  | 'not-yet-valid'
  | 'ttl-too-long'
  | 'wrong-call'
  | 'wrong-tool'
  | 'wrong-input'
  | 'replayed'
  | 'not-an-approver';

export type ApprovalTokenResult =
  | { ok: true; claims: ApprovalClaims }
  | { ok: false; failure: ApprovalTokenFailure; message: string };

export interface ApprovalVerifier {
  /** Check a token against the call it claims to approve. Never throws for a bad token. */
  verify(token: string, call: { id: string; toolName: string; input: unknown }): Promise<ApprovalTokenResult>;
}

// ── Encoding helpers ─────────────────────────────────────────────────────────

const enc = /*#__PURE__*/ new TextEncoder();
const dec = /*#__PURE__*/ new TextDecoder();

function b64url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(text: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) throw new Error('not base64url');
  const pad = text.length % 4 === 0 ? '' : '='.repeat(4 - (text.length % 4));
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function subtle(): SubtleCrypto {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error('Signed approvals need Web Crypto (crypto.subtle), which is not available here');
  return s;
}

/**
 * JSON with object keys sorted, so the same input always hashes the same.
 * `undefined` object fields are dropped (as JSON.stringify does).
 */
export function canonicalJson(value: unknown): string {
  const seen = new Set<unknown>();
  const walk = (v: unknown): string => {
    if (v === null || typeof v !== 'object') {
      if (typeof v === 'bigint') return JSON.stringify(v.toString());
      const s = JSON.stringify(v);
      return s === undefined ? 'null' : s;
    }
    if (seen.has(v)) throw new TypeError('Cannot sign a circular input');
    seen.add(v);
    let out: string;
    if (Array.isArray(v)) {
      out = `[${v.map(walk).join(',')}]`;
    } else if (typeof (v as { toJSON?: unknown }).toJSON === 'function') {
      out = walk((v as { toJSON(): unknown }).toJSON());
    } else {
      const keys = Object.keys(v as object)
        .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
        .sort();
      out = `{${keys.map((k) => `${JSON.stringify(k)}:${walk((v as Record<string, unknown>)[k])}`).join(',')}}`;
    }
    seen.delete(v);
    return out;
  };
  return walk(value);
}

/** base64url SHA-256 of the canonical JSON of `input`. */
export async function hashApprovalInput(input: unknown): Promise<string> {
  const digest = await subtle().digest('SHA-256', enc.encode(canonicalJson(input)));
  return b64url(new Uint8Array(digest));
}

async function importKey(key: ApprovalKey, usage: 'sign' | 'verify'): Promise<CryptoKey> {
  if (typeof key !== 'string' && !(key instanceof Uint8Array)) return key;
  // Copy into a plain ArrayBuffer-backed view (Web Crypto refuses shared buffers).
  const raw = typeof key === 'string' ? enc.encode(key) : new Uint8Array(key);
  if (raw.length < MIN_KEY_BYTES) {
    throw new Error(`Approval signing key must be at least ${MIN_KEY_BYTES} bytes`);
  }
  return subtle().importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);
}

function randomNonce(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  return b64url(bytes);
}

// ── Signer ───────────────────────────────────────────────────────────────────

/** Issue approval tokens. Run it where the approver is authenticated (your server), never in the browser. */
export function createApprovalSigner(options: ApprovalSignerOptions): ApprovalSigner {
  const kid = options.keyId ?? 'default';
  const ttlMs = options.ttlMs ?? 5 * 60_000;
  const now = options.now ?? Date.now;
  if (!(ttlMs > 0)) throw new Error('ttlMs must be positive');
  const keyPromise = importKey(options.key, 'sign');
  // Surface a bad key at sign time, not as an unhandled rejection.
  keyPromise.catch(() => {});

  return {
    async sign(a) {
      if (!a.approver) throw new Error('An approval token needs an approver');
      if (!a.toolCallId || !a.toolName) throw new Error('An approval token needs toolCallId and toolName');
      const iat = now();
      const claims: ApprovalClaims = {
        v: 1,
        kid,
        tcid: a.toolCallId,
        tool: a.toolName,
        ih: await hashApprovalInput(a.input),
        sub: a.approver,
        iat,
        exp: iat + ttlMs,
        nonce: randomNonce(),
        ...(a.reason ? { reason: a.reason } : {}),
      };
      const body = `${PREFIX}.${b64url(enc.encode(JSON.stringify(claims)))}`;
      const sig = await subtle().sign('HMAC', await keyPromise, enc.encode(body));
      return `${body}.${b64url(new Uint8Array(sig))}`;
    },
  };
}

// ── Verifier ─────────────────────────────────────────────────────────────────

/** In-memory replay store: remembers each nonce until its token expires. */
export function createMemoryNonceStore(now: () => number = Date.now): NonceStore {
  const used = new Map<string, number>();
  return {
    claim(nonce, expiresAt) {
      const t = now();
      if (used.size > 1000) for (const [n, exp] of used) if (exp < t) used.delete(n);
      if (used.has(nonce) && (used.get(nonce) as number) >= t) return false;
      used.set(nonce, expiresAt);
      return true;
    },
  };
}

function isKeyMap(k: ApprovalVerifierOptions['keys']): k is Record<string, ApprovalKey> {
  return (
    typeof k === 'object' &&
    !(k instanceof Uint8Array) &&
    !(typeof CryptoKey !== 'undefined' && k instanceof CryptoKey) &&
    !('algorithm' in (k as object))
  );
}

export function createApprovalVerifier(options: ApprovalVerifierOptions): ApprovalVerifier {
  const skew = options.clockSkewMs ?? 30_000;
  const maxTtl = options.maxTtlMs ?? 15 * 60_000;
  const now = options.now ?? Date.now;
  const nonces = options.nonceStore === false ? null : (options.nonceStore ?? createMemoryNonceStore(now));
  const keyMap = isKeyMap(options.keys) ? options.keys : { default: options.keys };
  const imported = new Map<string, Promise<CryptoKey>>();
  const keyFor = (kid: string): Promise<CryptoKey> | undefined => {
    if (!Object.prototype.hasOwnProperty.call(keyMap, kid)) return undefined;
    let p = imported.get(kid);
    if (!p) {
      p = importKey(keyMap[kid], 'verify');
      imported.set(kid, p);
    }
    return p;
  };
  const fail = (failure: ApprovalTokenFailure, message: string): ApprovalTokenResult => ({ ok: false, failure, message });

  return {
    async verify(token, call) {
      if (typeof token !== 'string' || token.length > 8192) return fail('malformed', 'Approval token is malformed');
      const parts = token.split('.');
      if (parts.length !== 3 || parts[0] !== PREFIX) return fail('malformed', 'Approval token is malformed');
      let claims: ApprovalClaims;
      let sig: Uint8Array<ArrayBuffer>;
      try {
        claims = JSON.parse(dec.decode(fromB64url(parts[1])));
        sig = fromB64url(parts[2]);
      } catch {
        return fail('malformed', 'Approval token is malformed');
      }
      if (
        !claims ||
        claims.v !== 1 ||
        typeof claims.kid !== 'string' ||
        typeof claims.tcid !== 'string' ||
        typeof claims.tool !== 'string' ||
        typeof claims.ih !== 'string' ||
        typeof claims.sub !== 'string' ||
        !claims.sub ||
        typeof claims.nonce !== 'string' ||
        !Number.isFinite(claims.iat) ||
        !Number.isFinite(claims.exp)
      ) {
        return fail('malformed', 'Approval token is malformed');
      }
      const keyP = keyFor(claims.kid);
      if (!keyP) return fail('unknown-key', `Approval token was signed with an unknown key '${claims.kid}'`);
      // Signature first: nothing else in the token is trusted until it checks out.
      const valid = await subtle().verify('HMAC', await keyP, sig, enc.encode(`${parts[0]}.${parts[1]}`));
      if (!valid) return fail('bad-signature', 'Approval token signature is invalid');

      const t = now();
      if (claims.exp - claims.iat > maxTtl) return fail('ttl-too-long', 'Approval token lifetime is too long');
      if (claims.iat > t + skew) return fail('not-yet-valid', 'Approval token is not valid yet');
      if (claims.exp < t - skew) return fail('expired', 'Approval token has expired');
      if (claims.tcid !== call.id) return fail('wrong-call', 'Approval token is for a different tool call');
      if (claims.tool !== call.toolName) return fail('wrong-tool', 'Approval token is for a different tool');
      if (claims.ih !== (await hashApprovalInput(call.input))) {
        return fail('wrong-input', 'Approval token was issued for different input');
      }
      if (options.isApprover && !(await options.isApprover(claims.sub, claims))) {
        return fail('not-an-approver', `'${claims.sub}' may not approve this call`);
      }
      // Last, so a token that fails another check is not used up.
      if (nonces && !(await nonces.claim(claims.nonce, claims.exp + skew))) {
        return fail('replayed', 'Approval token has already been used');
      }
      return { ok: true, claims };
    },
  };
}

// ── Authorizer ───────────────────────────────────────────────────────────────

export interface SignedApprovalAuthorizerOptions {
  verifier: ApprovalVerifier;
  /**
   * Find the token for this call: read it from a request, a database, or wait
   * for it (`createApprovalInbox().wait`). Return undefined when there is none.
   */
  getToken(call: ToolCallRequest): string | undefined | Promise<string | undefined>;
  /** Only require tokens for tools marked `requiresApproval` (default). */
  onlyRequiresApproval?: boolean;
  /** Called with the verified claims, for audit logs. */
  onApproved?(claims: ApprovalClaims, call: ToolCallRequest): void | Promise<void>;
  /** Called when a token is missing or refused. */
  onRejected?(result: Extract<ApprovalTokenResult, { ok: false }> | { failure: 'missing'; message: string }, call: ToolCallRequest): void;
}

/** An `AgentOptions.authorize` policy that runs approval-gated tools only with a valid signed token. */
export function signedApprovalAuthorizer(options: SignedApprovalAuthorizerOptions): ToolAuthorizer {
  const only = options.onlyRequiresApproval ?? true;
  return async (call): Promise<ToolAuthorization> => {
    if (only && !call.tool.requiresApproval) return { allowed: true };
    const token = await options.getToken(call);
    if (!token) {
      const message = 'No approval token for this call';
      options.onRejected?.({ failure: 'missing', message }, call);
      return { allowed: false, reason: message };
    }
    const result = await options.verifier.verify(token, { id: call.id, toolName: call.tool.name, input: call.input });
    if (!result.ok) {
      options.onRejected?.(result, call);
      return { allowed: false, reason: result.message };
    }
    await options.onApproved?.(result.claims, call);
    return { allowed: true, reason: `Approved by ${result.claims.sub}` };
  };
}

// ── Inbox ────────────────────────────────────────────────────────────────────

export interface ApprovalInboxOptions {
  /** Give up waiting after this many ms (the call is then denied). Default: wait until the run is aborted. */
  timeoutMs?: number;
}

export interface ApprovalInbox {
  /** Hand a token to the run waiting on `toolCallId` (or keep it until one asks). */
  deliver(toolCallId: string, token: string): void;
  /** Wait for the token of this call. Resolves undefined on timeout or abort. */
  wait(call: Pick<ToolCallRequest, 'id' | 'signal'>): Promise<string | undefined>;
  /** Tool-call ids currently waiting for a token. */
  waiting(): string[];
}

/**
 * Connects an approval endpoint to a paused run in the same process: the run
 * waits in `getToken: (call) => inbox.wait(call)`; your approval route checks
 * the person's session, signs, and calls `inbox.deliver(id, token)`. The token
 * is still verified, so a bad delivery is refused, not trusted.
 */
export function createApprovalInbox(options: ApprovalInboxOptions = {}): ApprovalInbox {
  const early = new Map<string, string>();
  const waiters = new Map<string, (token: string | undefined) => void>();
  return {
    deliver(id, token) {
      const w = waiters.get(id);
      if (w) w(token);
      else {
        early.set(id, token);
        // Bound memory if tokens arrive for calls that never ask.
        if (early.size > 1000) early.delete(early.keys().next().value as string);
      }
    },
    wait(call) {
      const ready = early.get(call.id);
      if (ready !== undefined) {
        early.delete(call.id);
        return Promise.resolve(ready);
      }
      if (call.signal?.aborted) return Promise.resolve(undefined);
      waiters.get(call.id)?.(undefined);
      return new Promise((resolve) => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const finish = (token: string | undefined) => {
          if (timer) clearTimeout(timer);
          call.signal?.removeEventListener('abort', onAbort);
          if (waiters.get(call.id) === finish) waiters.delete(call.id);
          resolve(token);
        };
        const onAbort = () => finish(undefined);
        waiters.set(call.id, finish);
        call.signal?.addEventListener('abort', onAbort, { once: true });
        if (options.timeoutMs !== undefined) timer = setTimeout(() => finish(undefined), options.timeoutMs);
      });
    },
    waiting: () => Array.from(waiters.keys()),
  };
}
