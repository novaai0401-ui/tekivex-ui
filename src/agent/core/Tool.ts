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
