/**
 * Tool documentation and sample inputs, generated from the manifest, so the
 * docs a team reads and the catalog an agent sees cannot drift apart.
 */
import { getAgentToolManifest } from './registry';
import type { AgentToolManifest, AgentToolSchema, AgentToolSchemaProperty } from './registry';

/** Escape text for a Markdown table cell or paragraph: no markup, no HTML. */
function md(text: unknown): string {
  return String(text ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/([\\`*_[\]|#])/g, '\\$1')
    .trim();
}

/**
 * A code span. Markdown and HTML are not interpreted inside one, so only
 * what could end it or the table cell is changed: backticks, pipes, newlines.
 */
function code(text: string): string {
  return '`' + text.replace(/`/g, '').replace(/[\r\n]+/g, ' ').replace(/\|/g, '\\|') + '`';
}

/** Already Markdown-safe: numbers and code spans only. */
function constraints(p: AgentToolSchemaProperty): string {
  const out: string[] = [];
  if (p.enum) out.push(`one of ${p.enum.map((v) => code(String(v))).join(', ')}`);
  if (p.minimum !== undefined) out.push(`≥ ${p.minimum}`);
  if (p.maximum !== undefined) out.push(`≤ ${p.maximum}`);
  if (p.minLength !== undefined) out.push(`min length ${p.minLength}`);
  if (p.maxLength !== undefined) out.push(`max length ${p.maxLength}`);
  if (p.pattern !== undefined) out.push(`pattern ${code(p.pattern)}`);
  if (p.minItems !== undefined) out.push(`min items ${p.minItems}`);
  if (p.maxItems !== undefined) out.push(`max items ${p.maxItems}`);
  return out.join(', ');
}

function rows(
  schema: AgentToolSchema | AgentToolSchemaProperty,
  prefix: string,
  out: string[],
  depth: number,
): void {
  if (depth > 8) return;
  const required = new Set(schema.required ?? []);
  for (const [key, p] of Object.entries(schema.properties ?? {})) {
    const path = prefix + key;
    const type = p.type === 'array' && p.items?.type ? `${p.items.type}[]` : (p.type ?? 'any');
    out.push(
      `| ${code(path)} | ${type} | ${required.has(key) ? 'yes' : 'no'} | ${constraints(p)} | ${md(p.description)} |`,
    );
    if (p.type === 'object') rows(p, `${path}.`, out, depth + 1);
    if (p.type === 'array' && p.items?.type === 'object') rows(p.items, `${path}[].`, out, depth + 1);
  }
}

export interface AgentToolsMarkdownOptions {
  /** Document heading. Default "Agent tools". */
  title?: string;
}

/**
 * Markdown reference for every tool in a manifest (default: the tools
 * registered now). Text from tool definitions is escaped, so a description
 * cannot inject markup or HTML into the generated page.
 */
export function agentToolsToMarkdown(
  manifest: AgentToolManifest = getAgentToolManifest(),
  options: AgentToolsMarkdownOptions = {},
): string {
  const lines: string[] = [`# ${md(options.title ?? 'Agent tools')}`, ''];
  const sorted = [...manifest.tools].sort((a, b) => a.name.localeCompare(b.name));
  if (!sorted.length) return [...lines, 'No tools are registered.', ''].join('\n');
  lines.push(`${sorted.length} tool${sorted.length === 1 ? '' : 's'}. Generated from the agent tool manifest.`, '');
  for (const t of sorted) {
    lines.push(`## ${code(t.name)}${t.title ? ` — ${md(t.title)}` : ''}`, '', md(t.description), '');
    lines.push('| Effect | Confirmation | Scopes | Output |', '|---|---|---|---|');
    lines.push(
      `| ${t.effect} | ${t.requiresConfirmation ? 'required' : 'no'} | ${
        t.scopes.length ? t.scopes.map(code).join(', ') : 'none'
      } | ${t.untrustedOutput ? 'may contain untrusted text' : 'app-written'} |`,
      '',
    );
    if (t.tags.length) lines.push(`Tags: ${t.tags.map(code).join(', ')}`, '');
    const props: string[] = [];
    rows(t.inputSchema, '', props, 0);
    if (props.length) {
      lines.push('| Input | Type | Required | Constraints | Description |', '|---|---|---|---|---|', ...props, '');
    } else {
      lines.push('No input.', '');
    }
  }
  return lines.join('\n');
}

function sampleValue(p: AgentToolSchemaProperty, depth: number): unknown {
  if (p.enum && p.enum.length) return p.enum[0];
  switch (p.type) {
    case 'string': {
      const min = p.minLength ?? 0;
      const max = p.maxLength ?? Infinity;
      let s = 'example';
      if (s.length < min) s = s.padEnd(min, 'x');
      if (s.length > max) s = s.slice(0, max);
      return s;
    }
    case 'number':
    case 'integer': {
      let n = p.minimum ?? 0;
      if (p.maximum !== undefined && n > p.maximum) n = p.maximum;
      return p.type === 'integer' ? Math.ceil(n) : n;
    }
    case 'boolean':
      return false;
    case 'array':
      return depth > 8 || !p.items
        ? []
        : Array.from({ length: p.minItems ?? 0 }, () => sampleValue(p.items as AgentToolSchemaProperty, depth + 1));
    case 'object':
      return depth > 8 ? {} : sampleObject(p, depth + 1);
    default:
      return null;
  }
}

function sampleObject(schema: AgentToolSchema | AgentToolSchemaProperty, depth: number): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of schema.required ?? []) {
    const p = schema.properties?.[key];
    if (p) out[key] = sampleValue(p, depth);
  }
  return out;
}

/**
 * A starting input for a tool: its required properties filled with values
 * that fit their type, enum and bounds. Patterns are not solved, so a
 * patterned string may still need editing.
 */
export function sampleAgentInput(schema: AgentToolSchema): Record<string, unknown> {
  return sampleObject(schema, 0);
}
