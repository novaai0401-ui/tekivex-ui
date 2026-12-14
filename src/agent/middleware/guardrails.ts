// ══════════════════════════════════════════════════════════════════════════════
// GUARDRAILS (#11)
// Input/output filters for PII redaction, prompt-injection detection, profanity.
// Two surfaces:
//  - guardrailsMiddleware([...]) — redacts/blocks user messages pre-send
//    (string content and { type: 'text' } content parts)
//  - checkGuardrails(text, [...], direction) — explicit call for output checks
// ══════════════════════════════════════════════════════════════════════════════

import type { Middleware } from '../core/Middleware';
import { isValidAadhaar, isValidIban, isValidPan, luhnValid } from '../../engine/pii-checksums';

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

export function guardrailsMiddleware(guardrails: Guardrail[]): Middleware {
  return {
    name: 'guardrails',
    async beforeRequest(req) {
      if (typeof req.body !== 'string') return req;
      let body: unknown;
      try {
        body = JSON.parse(req.body);
      } catch {
        return req;
      }
      const msgs = (body as { messages?: Array<{ role: string; content: unknown }> }).messages;
      if (!Array.isArray(msgs)) return req;
      let modified = false;
      const check = async (text: string): Promise<string> => {
        const verdict = await checkGuardrails(text, guardrails, 'input');
        if (!verdict.allow) {
          throw new GuardrailViolation('input', verdict.reason ?? 'blocked');
        }
        if (verdict.replacement !== undefined && verdict.replacement !== text) {
          modified = true;
          return verdict.replacement;
        }
        return text;
      };
      for (const m of msgs) {
        if (m.role !== 'user') continue;
        if (typeof m.content === 'string') {
          m.content = await check(m.content);
        } else if (Array.isArray(m.content)) {
          // Content-part arrays ({ type: 'text', text }) — used by every
          // provider for multimodal and cached prompts — were skipped before,
          // so PII in them reached the model unredacted.
          for (const part of m.content as Array<{ type?: unknown; text?: unknown }>) {
            if (part && part.type === 'text' && typeof part.text === 'string') {
              part.text = await check(part.text);
            }
          }
        }
      }
      return modified ? { ...req, body: JSON.stringify(body) } : req;
    },
  };
}

// ── Built-in guardrails ──────────────────────────────────────────────────────

export type PiiCategory =
  | 'CREDIT_CARD'
  | 'IBAN'
  | 'AADHAAR'
  | 'PAN'
  | 'SSN'
  | 'EMAIL'
  | 'API_KEY'
  | 'PHONE';

export interface PiiPattern {
  label: string;
  /** Must have the `g` flag. */
  regex: RegExp;
  /** Second-stage check on the match (checksum, range); return false to keep the text. */
  validate?(match: string): boolean;
}

const digitsOnly = (m: string) => m.replace(/\D+/g, '');

/**
 * Built-in patterns. Order matters: longer and checksum-validated identifiers
 * run first, so a card number is not half-redacted as a phone number. Patterns
 * that collide with ordinary digit runs (cards, Aadhaar, IBAN, PAN) are only
 * redacted when their checksum or structure validates.
 */
export const PII_PATTERNS: Record<PiiCategory, PiiPattern> = {
  CREDIT_CARD: {
    label: 'CREDIT_CARD',
    // 13–19 digits, optionally grouped by spaces or dashes.
    regex: /\b\d(?:[ -]?\d){12,18}\b/g,
    // Luhn alone passes ~1 in 10 random digit runs (millisecond timestamps,
    // order ids), so also require a card-network prefix: Mastercard 2/5, Amex,
    // JCB, Diners 3, Visa 4, Maestro/Discover/RuPay 5–6, RuPay 81/82.
    validate: (m) => {
      const d = digitsOnly(m);
      return d.length >= 13 && d.length <= 19 && /^(?:[2-6]|8[12])/.test(d) && luhnValid(d);
    },
  },
  IBAN: {
    label: 'IBAN',
    regex: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,30}\b/g,
    validate: isValidIban,
  },
  AADHAAR: {
    label: 'AADHAAR',
    // 12 digits, first digit 2–9, optionally as 4-4-4 groups; Verhoeff-checked.
    regex: /\b[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}\b/g,
    validate: isValidAadhaar,
  },
  PAN: {
    label: 'PAN',
    regex: /\b[A-Z]{5}\d{4}[A-Z]\b/g,
    validate: isValidPan,
  },
  SSN: {
    label: 'SSN',
    regex: /\b\d{3}-\d{2}-\d{4}\b/g,
    // Never-issued ranges: area 000, 666, 900–999; group 00; serial 0000.
    validate: (m) => {
      const [area, group, serial] = m.split('-');
      return area !== '000' && area !== '666' && area[0] !== '9' && group !== '00' && serial !== '0000';
    },
  },
  EMAIL: {
    label: 'EMAIL',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  },
  API_KEY: {
    label: 'API_KEY',
    // OpenAI/Stripe-style sk-/pk-/rk-, AWS access key ids, GitHub tokens,
    // Slack tokens, Google API keys.
    regex:
      /\b(?:(?:sk|pk|rk)[-_](?:live_|test_|proj-|ant-)?[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{36,}|xox[abpr]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35})\b/g,
  },
  PHONE: {
    label: 'PHONE',
    // +<country code> numbers (E.164-ish), Indian mobiles (+91 / 0 / bare
    // 10-digit starting 6–9) and NANP (xxx) xxx-xxxx forms.
    regex:
      /(?:\+\d{1,3}[ -]?\(?\d{1,4}\)?(?:[ -]?\d){5,11}|\b(?:0)?[6-9]\d{4}[ -]?\d{5}|\(?\b\d{3}\)?[ -.]\d{3}[ -.]\d{4})\b/g,
  },
};

const DEFAULT_ORDER: PiiCategory[] = [
  'CREDIT_CARD',
  'IBAN',
  'AADHAAR',
  'PAN',
  'SSN',
  'EMAIL',
  'API_KEY',
  'PHONE',
];

export interface PiiRedactorOptions {
  /** Categories to redact, in this order. Default: all built-ins. */
  categories?: PiiCategory[];
  /** Extra patterns, applied after the built-ins (e.g. employee ids). */
  custom?: PiiPattern[];
  /** Also redact model output via `checkGuardrails(text, …, 'output')`. Default true. */
  redactOutput?: boolean;
}

/** Replace PII in `text` with `[REDACTED:<LABEL>]` markers. */
export function redactPII(text: string, options: Omit<PiiRedactorOptions, 'redactOutput'> = {}): string {
  const patterns = [
    ...(options.categories ?? DEFAULT_ORDER).map((c) => PII_PATTERNS[c]),
    ...(options.custom ?? []),
  ];
  let out = text;
  for (const { regex, label, validate } of patterns) {
    out = out.replace(regex, (m) => (validate && !validate(m) ? m : `[REDACTED:${label}]`));
  }
  return out;
}

export function createPiiRedactor(options: PiiRedactorOptions = {}): Guardrail {
  const redact = (text: string): GuardrailVerdict => ({ allow: true, replacement: redactPII(text, options) });
  return {
    name: 'pii-redactor',
    checkInput: redact,
    ...(options.redactOutput === false ? {} : { checkOutput: redact }),
  };
}

/**
 * Redacts cards (Luhn), IBANs (mod-97), Aadhaar (Verhoeff), PAN, SSNs,
 * emails, API keys and phone numbers from input and output.
 * Heuristic: it reduces accidental disclosure; it is not a DLP system.
 */
export const piiRedactor: Guardrail = /*#__PURE__*/ createPiiRedactor();

const INJECTION_TRIPWIRES = [
  /ignore (?:all )?previous instructions/i,
  /disregard (?:the )?system prompt/i,
  /you are now (?:a |an )?different/i,
];

export const promptInjectionDetector: Guardrail = {
  name: 'prompt-injection',
  checkInput(text) {
    for (const tw of INJECTION_TRIPWIRES) {
      if (tw.test(text)) {
        return { allow: false, reason: `potential prompt injection: ${tw}` };
      }
    }
    return { allow: true };
  },
};
