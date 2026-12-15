// ══════════════════════════════════════════════════════════════════════════════
// MCP ADAPTER (#6) — Wrap an MCP server's tools as native Agent Tools.
// One call: `mcpTools(client)` → `Tool[]` ready to pass to createAgent.
// ══════════════════════════════════════════════════════════════════════════════

import { defineTool, type Tool } from '../core/Tool';
import { MCPClient, type MCPCallResult, type MCPTool } from './MCPClient';

export interface MCPToolsOptions {
  /**
   * Egress rules for the wrapped tools. A remote MCP server receives every
   * argument, so the tools are marked `egress: true` by default and an agent
   * egress policy checks their input. Pass rules to narrow it, or `false`
   * for a server you run in the same trust boundary.
   */
  egress?: Tool['egress'];
}

export async function mcpTools(
  client: MCPClient,
  signal?: AbortSignal,
  options: MCPToolsOptions = {},
): Promise<Tool[]> {
  const tools = await client.listTools(signal);
  const egress = options.egress ?? true;
  return tools.map((t) => wrapMCPTool(client, t, egress));
}

function wrapMCPTool(client: MCPClient, mt: MCPTool, egress: Tool['egress']): Tool {
  return defineTool({
    name: mt.name,
    description: mt.description ?? '',
    inputSchema: mt.inputSchema,
    // An MCP server is a third party: its replies may carry injected instructions.
    untrustedOutput: true,
    egress,
    async execute(input, ctx) {
      const result = await client.callTool(mt.name, input, ctx.signal);
      return normalizeCallResult(result);
    },
  });
}

function normalizeCallResult(result: MCPCallResult): string {
  const parts = result.content ?? [];
  const text = parts
    .filter((p) => p.type === 'text' && typeof p.text === 'string')
    .map((p) => p.text!)
    .join('\n');
  if (result.isError) return `Tool reported error: ${text}`;
  return text || '(empty result)';
}
