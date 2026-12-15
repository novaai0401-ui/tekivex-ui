// ══════════════════════════════════════════════════════════════════════════════
// AGENT — Provider-agnostic loop:
//   stream provider → forward deltas → on tool_use: execute → append → loop
// All external concerns (model, transport, memory, observability) are injected
// as ports. Core has zero runtime dependencies.
// ══════════════════════════════════════════════════════════════════════════════

import type { AgentEvent } from './events';
import { InMemoryStore, type Memory } from './Memory';
import type { Middleware } from './Middleware';
import type { ChatOptions, Provider, ToolDefinition } from './Provider';
import { ToolDeniedError, type EgressGuard, type Tool, type ToolAuthorizer } from './Tool';
import { effectiveTimeout, runToolWithLimits } from './runTool';
import {
  ToolInputValidationError,
  validateToolInput,
  type ToolInputValidator,
} from './validateInput';
import type { ContentBlock, StopReason } from './types';
import {
  defaultToolResultGuard,
  ToolResultBlockedError,
  type ToolResultGuard,
} from '../middleware/toolResultGuard';

export interface AgentOptions {
  provider: Provider;
  model: string;
  system?: string;
  tools?: Tool[];
  memory?: Memory;
  middleware?: Middleware[];
  maxSteps?: number;
  maxTokens?: number;
  temperature?: number;
  /**
   * Validates tool input against the tool's `inputSchema` when the tool has no
   * `parse`. Defaults to a built-in JSON Schema subset checker; pass your own
   * (e.g. Ajv) for full JSON Schema, or `false` to turn validation off.
   */
  validateToolInput?: ToolInputValidator | false;
  /**
   * Policy consulted before every tool call. Tools marked `requiresApproval`
   * are refused when no policy is given.
   */
  authorize?: ToolAuthorizer;
  /**
   * Inspects every tool result before the model sees it. The default guard
   * runs the prompt-injection detector over results of tools marked
   * `untrustedOutput` (MCP tools, retrievalTool), withholds flagged results,
   * and wraps the rest in an <untrusted-content> envelope, adding a notice to
   * the system prompt. Build your own with `createToolResultGuard`, or pass
   * `false` to turn inspection off.
   */
  toolResultGuard?: ToolResultGuard | false;
  /**
   * Default time limit for each tool call, in ms (a tool's own `timeoutMs`
   * wins). When it passes, the call fails with `ToolTimeoutError`, the tool's
   * `ctx.signal` is aborted, and the model gets the error as the tool result.
   * Approval time (`authorize`) is not counted. Default: no limit.
   */
  toolTimeoutMs?: number;
  /**
   * Outbound-data policy (`createEgressPolicy`). Input to tools marked
   * `egress` is checked before they run (allowed hosts, private addresses,
   * PII, size), and every tool gets `ctx.fetch` bound to the policy.
   * Default: none.
   */
  egress?: EgressGuard;
}

export interface AgentRunInput {
  message: string;
  signal?: AbortSignal;
}

export class Agent {
  private readonly memory: Memory;
  private readonly toolByName: Map<string, Tool>;
  private readonly toolDefs: ToolDefinition[];
  private readonly resultGuard: ToolResultGuard | undefined;
  private readonly system: string | undefined;

  constructor(private readonly opts: AgentOptions) {
    this.memory = opts.memory ?? new InMemoryStore();
    this.resultGuard =
      opts.toolResultGuard === false ? undefined : (opts.toolResultGuard ?? defaultToolResultGuard);
    const notice = this.resultGuard?.systemNotice?.(opts.tools ?? []);
    this.system = notice ? (opts.system ? `${opts.system}\n\n${notice}` : notice) : opts.system;
    this.toolByName = new Map((opts.tools ?? []).map((t) => [t.name, t]));
    this.toolDefs = (opts.tools ?? []).map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
    }));
  }

  async *run(runInput: AgentRunInput): AsyncGenerator<AgentEvent> {
    const middleware = this.opts.middleware ?? [];
    const maxSteps = this.opts.maxSteps ?? 10;

    await Promise.resolve(
      this.memory.append({ role: 'user', content: runInput.message }),
    );

    for (let step = 0; step < maxSteps; step++) {
      const stepEvent: AgentEvent = { type: 'step_start', step };
      yield stepEvent;
      await emit(middleware, stepEvent);

      const messages = await Promise.resolve(this.memory.all());
      const assistantBlocks: ContentBlock[] = [];
      const toolCalls = new Map<string, { name: string; input: unknown }>();
      let currentText = '';
      let stopReason: StopReason = 'end_turn';

      const streamOpts: ChatOptions = {
        model: this.opts.model,
        messages,
        system: this.system,
        tools: this.toolDefs.length ? this.toolDefs : undefined,
        maxTokens: this.opts.maxTokens,
        temperature: this.opts.temperature,
        signal: runInput.signal,
      };

      try {
        for await (const evt of this.opts.provider.stream(streamOpts)) {
          if (evt.type === 'text_delta') {
            currentText += evt.text;
            yield evt;
            await emit(middleware, evt);
          } else if (evt.type === 'tool_call_start') {
            if (currentText) {
              assistantBlocks.push({ type: 'text', text: currentText });
              currentText = '';
            }
            toolCalls.set(evt.id, { name: evt.name, input: undefined });
            yield evt;
            await emit(middleware, evt);
          } else if (evt.type === 'tool_call_delta') {
            yield evt;
            await emit(middleware, evt);
          } else if (evt.type === 'tool_call_end') {
            const tc = toolCalls.get(evt.id);
            if (tc) {
              tc.input = evt.input;
              assistantBlocks.push({
                type: 'tool_use',
                id: evt.id,
                name: tc.name,
                input: evt.input,
              });
            }
            yield evt;
            await emit(middleware, evt);
          } else if (evt.type === 'message_stop') {
            if (currentText) {
              assistantBlocks.push({ type: 'text', text: currentText });
              currentText = '';
            }
            stopReason = evt.reason;
            yield evt;
            await emit(middleware, evt);
          } else if (evt.type === 'error') {
            yield evt;
            await emit(middleware, evt);
            await emitError(middleware, evt.error);
            yield { type: 'done', reason: 'error' };
            return;
          }
        }
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        const errEvent: AgentEvent = { type: 'error', error };
        yield errEvent;
        await emit(middleware, errEvent);
        await emitError(middleware, error);
        yield { type: 'done', reason: 'error' };
        return;
      }

      if (assistantBlocks.length > 0) {
        await Promise.resolve(
          this.memory.append({ role: 'assistant', content: assistantBlocks }),
        );
      }

      if (stopReason !== 'tool_use' || toolCalls.size === 0) {
        yield { type: 'done', reason: stopReason };
        return;
      }

      const toolResults: ContentBlock[] = [];
      for (const [id, { name, input }] of toolCalls) {
        const tool = this.toolByName.get(name);
        if (!tool) {
          const error = new Error(`Tool not registered: ${name}`);
          const errEvent: AgentEvent = { type: 'tool_error', id, name, error };
          yield errEvent;
          await emit(middleware, errEvent);
          toolResults.push({
            type: 'tool_result',
            toolUseId: id,
            output: `Error: tool '${name}' is not registered`,
            isError: true,
          });
          continue;
        }
        try {
          const egress = this.opts.egress;
          let parsed = this.prepareInput(tool, input);
          // Before authorize, so an approver sees what will actually be sent.
          if (egress && tool.egress) parsed = egress.checkInput(tool, parsed, id);
          const messages = await Promise.resolve(this.memory.all());
          await this.authorizeCall({
            id,
            tool,
            input: parsed,
            messages,
            signal: runInput.signal,
          });
          const raw = await runToolWithLimits(
            tool,
            parsed,
            egress
              ? { messages, toolCallId: id, fetch: egress.fetchFor(tool, id) }
              : { messages, toolCallId: id },
            {
              timeoutMs: effectiveTimeout(tool.timeoutMs, this.opts.toolTimeoutMs),
              signal: runInput.signal,
            },
          );
          const output = await this.inspectResult(tool, id, parsed, raw);
          const resultEvent: AgentEvent = { type: 'tool_result', id, name, output };
          yield resultEvent;
          await emit(middleware, resultEvent);
          toolResults.push({ type: 'tool_result', toolUseId: id, name, output });
        } catch (err) {
          const error = err instanceof Error ? err : new Error(String(err));
          const errEvent: AgentEvent = { type: 'tool_error', id, name, error };
          yield errEvent;
          await emit(middleware, errEvent);
          await emitError(middleware, error);
          toolResults.push({
            type: 'tool_result',
            toolUseId: id,
            output: error.message,
            isError: true,
          });
        }
      }

      await Promise.resolve(
        this.memory.append({ role: 'tool', content: toolResults }),
      );
    }

    yield { type: 'done', reason: 'max_tokens' };
  }

  private prepareInput(tool: Tool, input: unknown): unknown {
    if (tool.parse) return tool.parse(input);
    const validator =
      this.opts.validateToolInput === undefined
        ? validateToolInput
        : this.opts.validateToolInput;
    if (validator) {
      const result = validator(tool.inputSchema, input);
      if (!result.ok) throw new ToolInputValidationError(tool.name, result.errors);
    }
    return input;
  }

  /** Run the tool-result guard. Fails closed: a guard error blocks the result. */
  private async inspectResult(tool: Tool, id: string, input: unknown, output: unknown): Promise<unknown> {
    const guard = this.resultGuard;
    if (!guard) return output;
    let decision;
    try {
      decision = await guard.inspect({ tool, toolCallId: id, input, output });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new ToolResultBlockedError(tool.name, `tool-result guard failed: ${msg}`);
    }
    if (decision.action === 'block') throw new ToolResultBlockedError(tool.name, decision.reason);
    if (decision.action === 'replace') return decision.output;
    return output;
  }

  private async authorizeCall(
    call: Parameters<ToolAuthorizer>[0],
  ): Promise<void> {
    const { authorize } = this.opts;
    if (!authorize) {
      if (call.tool.requiresApproval) {
        throw new ToolDeniedError(
          call.tool.name,
          `Tool '${call.tool.name}' requires approval and no authorize policy is configured`,
        );
      }
      return;
    }
    let decision;
    try {
      decision = await authorize(call);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new ToolDeniedError(call.tool.name, `Authorization failed: ${msg}`);
    }
    if (!decision || decision.allowed !== true) {
      throw new ToolDeniedError(call.tool.name, decision?.reason);
    }
  }
}

export function createAgent(opts: AgentOptions): Agent {
  return new Agent(opts);
}

async function emit(middleware: Middleware[], event: AgentEvent): Promise<void> {
  for (const m of middleware) {
    if (!m.onEvent) continue;
    try {
      await m.onEvent(event);
    } catch {
      /* observer errors don't break the loop */
    }
  }
}

async function emitError(middleware: Middleware[], error: Error): Promise<void> {
  for (const m of middleware) {
    if (!m.onError) continue;
    try {
      await m.onError(error);
    } catch {
      /* observer errors don't break the loop */
    }
  }
}
