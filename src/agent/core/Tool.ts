// ══════════════════════════════════════════════════════════════════════════════
// TOOL — Typed function the agent can call.
// `inputSchema` is universal JSON Schema (sent to the model). When `parse` is
// absent, the agent validates input against `inputSchema` before `execute`.
// `parse` is an optional runtime validator — plug Zod/Valibot/Yup here.
// `requiresApproval` marks side-effecting tools: the agent refuses to run them
// unless an `authorize` policy on the agent explicitly allows the call.
// `untrustedOutput` marks tools whose results carry third-party content; the
// agent's tool-result guard inspects and labels them.
// ══════════════════════════════════════════════════════════════════════════════

import type { JSONSchema, Message } from './types';

export interface ToolContext {
  signal?: AbortSignal;
  messages: Message[];
  /** Id of the model's tool call; stable for idempotency keys and audit logs. */
  toolCallId?: string;
  /**
   * `fetch` bound to the agent's outbound-data policy (`AgentOptions.egress`):
   * it refuses hosts, protocols, private addresses and request bodies the
   * policy does not allow. Present only when the agent has an egress policy.
   * Use it instead of the global `fetch` so the policy applies.
   */
  fetch?: typeof fetch;
}

/** Per-tool narrowing of the agent's outbound-data policy. */
export interface ToolEgressRules {
  /** Hosts this tool may reach. Narrows the policy's `allowedHosts`; never widens it. */
  hosts?: string[];
  /** PII categories (e.g. `'EMAIL'` for a mailer) this tool may send. */
  allowPii?: string[];
}

export interface Tool<TInput = unknown, TOutput = unknown> {
  name: string;
  description: string;
  inputSchema: JSONSchema;
  parse?(raw: unknown): TInput;
  execute(input: TInput, ctx: ToolContext): Promise<TOutput>;
  /**
   * The tool changes something outside the conversation (files, records,
   * messages, permissions). It runs only when the agent's `authorize` policy
   * returns `{ allowed: true }` for the call.
   */
  requiresApproval?: boolean;
  /**
   * The output can contain third-party text (web pages, retrieved documents,
   * emails, MCP servers), so it may carry injected instructions. The agent's
   * tool-result guard inspects and labels these results before the model sees
   * them. `mcpTools()` and `retrievalTool()` set it.
   */
  untrustedOutput?: boolean;
  /**
   * Time limit for one call, in ms. Overrides `AgentOptions.toolTimeoutMs`;
   * `false` means no limit for this tool. When it passes, the call fails with
   * `ToolTimeoutError` and `ctx.signal` is aborted.
   */
  timeoutMs?: number | false;
  /**
   * The tool sends data out of the app (HTTP calls, email, webhooks, a remote
   * MCP server). With an egress policy on the agent, its input is checked
   * before it runs: URLs must point at allowed hosts, PII is blocked or
   * redacted, and the size limit applies. `true` uses the policy as is; an
   * object narrows it for this tool.
   */
  egress?: boolean | ToolEgressRules;
}

/**
 * Enforces an outbound-data policy. Build one with `createEgressPolicy`.
 * The agent calls `checkInput` for tools marked `egress` (after input
 * validation, before `authorize`), and passes `fetchFor(tool)` as `ctx.fetch`.
 */
export interface EgressGuard {
  /** Returns the input to run with (possibly redacted), or throws `EgressDeniedError`. */
  checkInput(tool: Tool, input: unknown, toolCallId?: string): unknown;
  /** A `fetch` that applies the policy, for this tool's `ctx.fetch`. */
  fetchFor(tool: Tool, toolCallId?: string): typeof fetch;
}

/** A pending tool call, as handed to an authorization policy. */
export interface ToolCallRequest {
  id: string;
  tool: Tool;
  /** Input after validation / `parse`. */
  input: unknown;
  messages: Message[];
  signal?: AbortSignal;
}

export interface ToolAuthorization {
  allowed: boolean;
  /** Returned to the model as the tool error when the call is refused. */
  reason?: string;
}

/**
 * Decides whether a tool call may run. It is called for every tool call,
 * independently of anything the model said, and may await a human (e.g. a
 * confirmation dialog). Throwing counts as a denial.
 */
export type ToolAuthorizer = (
  call: ToolCallRequest,
) => ToolAuthorization | Promise<ToolAuthorization>;

export class ToolDeniedError extends Error {
  constructor(
    public readonly toolName: string,
    reason?: string,
  ) {
    super(reason ?? `Tool '${toolName}' was not authorized to run`);
    this.name = 'ToolDeniedError';
  }
}

export function defineTool<TInput, TOutput>(
  tool: Tool<TInput, TOutput>,
): Tool<TInput, TOutput> {
  return tool;
}
