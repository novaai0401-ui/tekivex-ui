// ══════════════════════════════════════════════════════════════════════════════
// TkxAgentError — recover from execution failures. Says what went wrong in
// plain words (see describeAgentError), offers Retry when that can help, and
// keeps the raw error behind a disclosure for whoever has to debug it.
// ══════════════════════════════════════════════════════════════════════════════

import type { CSSProperties } from 'react';
import { describeAgentError } from '../interaction/errors';

export interface TkxAgentErrorProps {
  error: Error;
  onRetry?(): void;
  onDismiss?(): void;
  /** Show name and message in a disclosure. Default true. */
  showDetails?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function TkxAgentError({
  error,
  onRetry,
  onDismiss,
  showDetails = true,
  className,
  style,
}: TkxAgentErrorProps) {
  const info = describeAgentError(error);
  return (
    <div
      className={className}
      style={style}
      data-tkx="agent-error"
      data-kind={info.kind}
      role="alert"
    >
      <strong>{info.title}</strong>
      <p>{info.hint}</p>
      {showDetails && (
        <details>
          <summary>Details</summary>
          <pre>
            {error.name}: {error.message}
          </pre>
        </details>
      )}
      {(onRetry || onDismiss) && (
        <div data-role="actions">
          {onRetry && info.retryable && (
            <button type="button" data-action="retry" onClick={onRetry}>
              Try again
            </button>
          )}
          {onDismiss && (
            <button type="button" data-action="dismiss" onClick={onDismiss}>
              Dismiss
            </button>
          )}
        </div>
      )}
    </div>
  );
}
