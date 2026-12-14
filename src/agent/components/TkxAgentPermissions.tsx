// ══════════════════════════════════════════════════════════════════════════════
// TkxAgentPermissions — what the agent can do. Lists the agent's tools, marks
// the ones that ask first (`requiresApproval`), and optionally lets a person
// switch tools on or off (pass the result to the Agent's `tools`).
// ══════════════════════════════════════════════════════════════════════════════

import type { CSSProperties } from 'react';
import type { Tool } from '../core/Tool';

export interface TkxAgentPermissionsProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tools: readonly Tool<any, any>[];
  /** Names of the tools that are on. Default: all of them. */
  enabled?: ReadonlySet<string> | readonly string[];
  /** Given, each tool gets an on/off switch. */
  onToggle?(toolName: string, enabled: boolean): void;
  title?: string;
  className?: string;
  style?: CSSProperties;
}

export function TkxAgentPermissions({
  tools,
  enabled,
  onToggle,
  title = 'What the agent can do',
  className,
  style,
}: TkxAgentPermissionsProps) {
  const isOn = (name: string) =>
    enabled === undefined ? true : 'has' in enabled ? enabled.has(name) : enabled.includes(name);
  return (
    <section className={className} style={style} data-tkx="agent-permissions" aria-label={title}>
      <h3>{title}</h3>
      {tools.length === 0 ? (
        <p>This agent has no tools. It can only reply with text.</p>
      ) : (
        <ul>
          {tools.map((t) => {
            const on = isOn(t.name);
            const access = t.requiresApproval ? 'asks first' : 'automatic';
            return (
              <li key={t.name} data-tool={t.name} data-access={access} data-enabled={on}>
                <strong>{t.name}</strong>
                <span data-role="access">
                  {t.requiresApproval ? 'Asks before running' : 'Runs without asking'}
                </span>
                <p>{t.description}</p>
                {onToggle && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    aria-label={`Allow ${t.name}`}
                    onClick={() => onToggle(t.name, !on)}
                  >
                    {on ? 'On' : 'Off'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
