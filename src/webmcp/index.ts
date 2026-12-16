/**
 * tekivex-ui/webmcp — make the UI itself operable by AI agents.
 *
 * Browser agents (WebMCP's `window.toolManager` / `document.modelContext`, computer-use
 * models reading the accessibility tree, in-page copilots) can discover and
 * call tools your components declare, instead of guessing from pixels.
 *
 *   import { useAgentTool, TkxAgentConfirm } from 'tekivex-ui/webmcp';
 *
 * Every call passes through SecurityCore: input limits, schema validation,
 * string sanitisation, per-tool rate limiting, scopes and authorisation,
 * confirmation gates for side effects, optional signed approvals, and the
 * SHA-256 hash-chained audit trail.
 */
export {
  registerAgentTool,
  callAgentTool,
  validateAgentInput,
  getAgentToolManifest,
  onAgentToolsChange,
  setAgentConfirmHook,
  setAgentConfirmTimeout,
  setAgentAuthorizer,
  setAgentGrantedScopes,
  getAgentGrantedScopes,
  setAgentApprovalIssuer,
  isWebMcpSupported,
  getAgentHostKind,
  refreshAgentHost,
  listAgentTools,
  resetAgentTools,
  AGENT_MANIFEST_MIME,
  AGENT_MANIFEST_GLOBAL,
  DEFAULT_AGENT_TOOL_LIMITS,
} from './registry';
export type {
  AgentToolDefinition,
  AgentToolSchema,
  AgentToolSchemaProperty,
  AgentToolContext,
  AgentToolResult,
  AgentToolManifest,
  AgentToolManifestEntry,
  AgentToolCallOutcome,
  AgentToolErrorCode,
  ConfirmHook,
  ConfirmRequestOptions,
  AgentToolLimits,
  AgentToolEffect,
  AgentToolAuthorizer,
  AgentAuthorizeContext,
  AgentAuthorizeDecision,
  AgentApprovalIssuer,
  AgentApprovalRequest,
  AgentHostKind,
  CallAgentToolOptions,
} from './registry';
export { useAgentTool, useFormAgentTool, useAgentToolManifest, TkxAgentConfirm } from './react';
export type { AgentFormField, FormAgentToolOptions, TkxAgentConfirmProps } from './react';
