// ══════════════════════════════════════════════════════════════════════════════
// Classify an agent failure for TkxAgentError: what happened, in words a
// person can act on, and whether trying again can help.
// ══════════════════════════════════════════════════════════════════════════════

export type AgentErrorKind =
  | 'denied'
  | 'invalid-input'
  | 'cancelled'
  | 'rate-limit'
  | 'auth'
  | 'network'
  | 'unknown';

export interface AgentErrorInfo {
  kind: AgentErrorKind;
  title: string;
  hint: string;
  retryable: boolean;
}

const status = (e: Error): number | undefined => {
  const s = (e as { status?: unknown }).status ?? (e as { statusCode?: unknown }).statusCode;
  if (typeof s === 'number') return s;
  const m = /\b(4\d\d|5\d\d)\b/.exec(e.message);
  return m ? Number(m[1]) : undefined;
};

export function describeAgentError(error: Error): AgentErrorInfo {
  if (error.name === 'ToolDeniedError') {
    return {
      kind: 'denied',
      title: 'Action not allowed',
      hint: 'The action was not approved, so it did not run.',
      retryable: false,
    };
  }
  if (error.name === 'ToolInputValidationError') {
    return {
      kind: 'invalid-input',
      title: 'The agent sent invalid input',
      hint: 'A tool rejected the input the model produced. Trying again usually helps.',
      retryable: true,
    };
  }
  if (error.name === 'AbortError' || /\baborted?\b/i.test(error.message)) {
    return {
      kind: 'cancelled',
      title: 'Run cancelled',
      hint: 'The run was stopped before it finished.',
      retryable: true,
    };
  }
  const code = status(error);
  if (code === 429 || /rate.?limit|overloaded/i.test(error.message)) {
    return {
      kind: 'rate-limit',
      title: 'The model is busy',
      hint: 'Too many requests right now. Wait a moment, then try again.',
      retryable: true,
    };
  }
  if (code === 401 || code === 403) {
    return {
      kind: 'auth',
      title: 'Not authorized',
      hint: 'The request was refused. Check the API key or sign in again.',
      retryable: false,
    };
  }
  if (
    (code !== undefined && code >= 500) ||
    (error.name === 'TypeError' && /fetch|network/i.test(error.message)) ||
    /network|ECONN|ETIMEDOUT|timed? ?out/i.test(error.message)
  ) {
    return {
      kind: 'network',
      title: 'Connection problem',
      hint: 'The service could not be reached. Try again.',
      retryable: true,
    };
  }
  return {
    kind: 'unknown',
    title: 'Something went wrong',
    hint: 'The run stopped with an error.',
    retryable: true,
  };
}
