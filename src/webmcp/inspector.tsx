'use client';

/**
 * <TkxAgentToolInspector /> — a development panel for agent tools.
 *
 * Lists every registered tool with its effect, scopes and schema, calls one
 * with editable sample input, and shows each step of every call (validation,
 * policy, confirmation, handler) from the trace stream. Calls are real: they
 * pass every gate and run the handler, so mount it in development builds
 * only, e.g. `{import.meta.env.DEV && <TkxAgentToolInspector />}`, next to
 * the agent `DevToolsPanel` if you use one.
 */
import { useEffect, useId, useMemo, useState } from 'react';
import { TkxButton } from '../components/TkxButton';
import { callAgentTool, onAgentToolTrace, type AgentToolCallOutcome, type AgentTraceEvent } from './registry';
import { sampleAgentInput } from './docs';
import { useAgentToolManifest } from './react';

export interface TkxAgentToolInspectorProps {
  /** Calls kept in the trace list. Default 20. */
  maxCalls?: number;
  /** Accessible name of the panel. Default "Agent tool inspector". */
  label?: string;
}

interface TracedCall {
  traceId: string;
  tool: string;
  events: AgentTraceEvent[];
}

const box = {
  margin: 0,
  padding: 8,
  fontSize: 12,
  overflowX: 'auto',
  borderRadius: 6,
  background: 'rgba(127,127,127,0.12)',
  whiteSpace: 'pre-wrap',
} as const;

const field = { display: 'grid', gap: 4 } as const;
const control = { font: 'inherit', padding: 6, borderRadius: 6, border: '1px solid rgba(127,127,127,0.5)' } as const;

export function TkxAgentToolInspector({ maxCalls = 20, label = 'Agent tool inspector' }: TkxAgentToolInspectorProps) {
  const manifest = useAgentToolManifest();
  const id = useId();
  const [selected, setSelected] = useState('');
  const tool = manifest.tools.find((t) => t.name === selected) ?? manifest.tools[0];
  const sample = useMemo(() => (tool ? JSON.stringify(sampleAgentInput(tool.inputSchema), null, 2) : '{}'), [tool]);
  const [input, setInput] = useState(sample);
  const [parseError, setParseError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<AgentToolCallOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [calls, setCalls] = useState<TracedCall[]>([]);

  // A new tool starts from its own sample input. Both deps are strings, so
  // a manifest refresh for another tool does not wipe what was typed.
  const toolName = tool?.name ?? '';
  useEffect(() => {
    setInput(sample);
    setParseError(null);
    setOutcome(null);
  }, [sample, toolName]);

  useEffect(
    () =>
      onAgentToolTrace((event) => {
        setCalls((prev) => {
          const i = prev.findIndex((c) => c.traceId === event.traceId);
          if (i === -1) {
            return [{ traceId: event.traceId, tool: event.tool, events: [event] }, ...prev].slice(0, Math.max(1, maxCalls));
          }
          const next = [...prev];
          next[i] = { ...next[i], events: [...next[i].events, event] };
          return next;
        });
      }),
    [maxCalls],
  );

  const run = async () => {
    if (!tool) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(input);
    } catch {
      setParseError('The input is not valid JSON.');
      return;
    }
    setParseError(null);
    setBusy(true);
    try {
      setOutcome(await callAgentTool(tool.name, parsed, 'direct'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={label} data-testid="tkx-agent-inspector" style={{ display: 'grid', gap: 12, fontSize: 14 }}>
      {manifest.tools.length === 0 ? (
        <p style={{ margin: 0 }}>No agent tools are registered.</p>
      ) : (
        <>
          <div style={field}>
            <label htmlFor={`${id}-tool`}>Tool</label>
            <select
              id={`${id}-tool`}
              value={tool?.name ?? ''}
              onChange={(e) => setSelected(e.target.value)}
              style={control}
            >
              {manifest.tools.map((t) => (
                <option key={t.name} value={t.name}>
                  {t.title ? `${t.title} (${t.name})` : t.name}
                </option>
              ))}
            </select>
          </div>
          {tool && (
            <>
              <p style={{ margin: 0 }}>{tool.description}</p>
              <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '2px 12px' }}>
                <dt>Effect</dt>
                <dd style={{ margin: 0 }}>{tool.effect}</dd>
                <dt>Confirmation</dt>
                <dd style={{ margin: 0 }}>{tool.requiresConfirmation ? 'required' : 'not required'}</dd>
                <dt>Scopes</dt>
                <dd style={{ margin: 0 }}>{tool.scopes.length ? tool.scopes.join(', ') : 'none'}</dd>
              </dl>
              <details>
                <summary>Input schema</summary>
                <pre style={box}>{JSON.stringify(tool.inputSchema, null, 2)}</pre>
              </details>
              <div style={field}>
                <label htmlFor={`${id}-input`}>Input (JSON)</label>
                <textarea
                  id={`${id}-input`}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  rows={6}
                  spellCheck={false}
                  aria-invalid={parseError ? true : undefined}
                  aria-describedby={parseError ? `${id}-error` : undefined}
                  style={{ ...control, fontFamily: 'ui-monospace, monospace', fontSize: 12 }}
                />
                {parseError && (
                  <p id={`${id}-error`} role="alert" style={{ margin: 0 }}>
                    {parseError}
                  </p>
                )}
              </div>
              <div>
                <TkxButton onClick={run} disabled={busy} data-testid="tkx-agent-inspector-call">
                  {busy ? 'Calling…' : 'Call tool'}
                </TkxButton>
              </div>
            </>
          )}
          <div role="status" aria-live="polite" data-testid="tkx-agent-inspector-outcome">
            {outcome && (
              <>
                <p style={{ margin: 0, fontWeight: 600 }}>
                  {outcome.ok ? 'Succeeded' : `Refused: ${outcome.error}`}
                </p>
                <pre style={box}>
                  {outcome.ok ? JSON.stringify(outcome.result, null, 2) : outcome.message}
                </pre>
              </>
            )}
          </div>
        </>
      )}
      <section aria-labelledby={`${id}-calls`}>
        <h3 id={`${id}-calls`} style={{ margin: '0 0 4px', fontSize: 14 }}>
          Recent calls
        </h3>
        {calls.length === 0 ? (
          <p style={{ margin: 0 }}>No calls yet.</p>
        ) : (
          <ol style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 6 }} data-testid="tkx-agent-inspector-calls">
            {calls.map((c) => {
              const done = c.events.find((e) => e.step === 'completed');
              return (
                <li key={c.traceId}>
                  <span style={{ fontWeight: 600 }}>{c.tool}</span>{' '}
                  {done ? (done.ok ? 'ok' : done.error) : 'in progress'}
                  <ol style={{ margin: 0, paddingLeft: 20, fontSize: 12 }} aria-label={`Steps of ${c.tool}`}>
                    {c.events.map((e, i) => (
                      <li key={i}>
                        {e.step} <span style={{ opacity: 0.7 }}>+{e.elapsedMs.toFixed(1)} ms</span>
                      </li>
                    ))}
                  </ol>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </section>
  );
}
