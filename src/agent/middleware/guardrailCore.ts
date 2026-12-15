// Guardrail types and the chain runner, kept apart from the built-in
// guardrails so the Agent's tool-result guard can use them without pulling the
// PII patterns into every agent bundle.

export interface GuardrailVerdict {
  allow: boolean;
  replacement?: string;
  reason?: string;
}

export interface Guardrail {
  name: string;
  checkInput?(text: string): GuardrailVerdict | Promise<GuardrailVerdict>;
  checkOutput?(text: string): GuardrailVerdict | Promise<GuardrailVerdict>;
}

export class GuardrailViolation extends Error {
  constructor(public readonly guardrailName: string, public readonly reason: string) {
    super(`Guardrail violation [${guardrailName}]: ${reason}`);
    this.name = 'GuardrailViolation';
  }
}

export async function checkGuardrails(
  text: string,
  guardrails: Guardrail[],
  direction: 'input' | 'output',
): Promise<GuardrailVerdict> {
  let current = text;
  for (const g of guardrails) {
    const fn = direction === 'input' ? g.checkInput : g.checkOutput;
    if (!fn) continue;
    const v = await fn(current);
    if (!v.allow) return { allow: false, reason: v.reason, replacement: current };
    if (v.replacement) current = v.replacement;
  }
  return { allow: true, replacement: current };
}
