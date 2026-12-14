// ══════════════════════════════════════════════════════════════════════════════
// TOOL INPUT VALIDATION — zero-dependency JSON Schema subset checker.
//
// The agent runs this against a tool's `inputSchema` whenever the tool does not
// supply its own `parse`, so model-generated input never reaches `execute`
// unchecked. It covers the keywords tool schemas use in practice:
//   type, properties, required, additionalProperties, items, enum, const,
//   minLength, maxLength, pattern, minimum, maximum, minItems, maxItems.
// Unknown keywords are ignored. For full JSON Schema support, supply `parse`
// (Zod/Valibot/Ajv) on the tool or pass `validateToolInput` to the agent.
// ══════════════════════════════════════════════════════════════════════════════

import type { JSONSchema } from './types';

export interface ToolInputValidationResult {
  ok: boolean;
  errors: string[];
}

export type ToolInputValidator = (
  schema: JSONSchema,
  input: unknown,
) => ToolInputValidationResult;

export class ToolInputValidationError extends Error {
  constructor(
    public readonly toolName: string,
    public readonly errors: string[],
  ) {
    super(`Invalid input for tool '${toolName}': ${errors.join('; ')}`);
    this.name = 'ToolInputValidationError';
  }
}

const MAX_DEPTH = 32;

function typeOf(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number';
  return typeof value;
}

function matchesType(value: unknown, expected: string): boolean {
  const actual = typeOf(value);
  if (expected === 'number') return actual === 'number' || actual === 'integer';
  return actual === expected;
}

function check(
  schema: JSONSchema,
  value: unknown,
  path: string,
  errors: string[],
  depth: number,
): void {
  if (depth > MAX_DEPTH) {
    errors.push(`${path}: schema nesting too deep`);
    return;
  }
  const s = schema as Record<string, unknown>;

  if (s.type !== undefined) {
    const types = Array.isArray(s.type) ? (s.type as string[]) : [s.type as string];
    if (!types.some((t) => matchesType(value, t))) {
      errors.push(`${path}: expected ${types.join(' | ')}, got ${typeOf(value)}`);
      return;
    }
  }

  if (Array.isArray(s.enum) && !s.enum.some((e) => Object.is(e, value))) {
    errors.push(`${path}: must be one of ${JSON.stringify(s.enum)}`);
  }
  if ('const' in s && !Object.is(s.const, value)) {
    errors.push(`${path}: must equal ${JSON.stringify(s.const)}`);
  }

  if (typeof value === 'string') {
    if (typeof s.minLength === 'number' && value.length < s.minLength) {
      errors.push(`${path}: shorter than ${s.minLength}`);
    }
    if (typeof s.maxLength === 'number' && value.length > s.maxLength) {
      errors.push(`${path}: longer than ${s.maxLength}`);
    }
    if (typeof s.pattern === 'string') {
      let re: RegExp | null = null;
      try {
        re = new RegExp(s.pattern, 'u');
      } catch {
        errors.push(`${path}: schema pattern is not a valid regular expression`);
      }
      if (re && !re.test(value)) errors.push(`${path}: does not match pattern`);
    }
  }

  if (typeof value === 'number') {
    if (typeof s.minimum === 'number' && value < s.minimum) {
      errors.push(`${path}: less than ${s.minimum}`);
    }
    if (typeof s.maximum === 'number' && value > s.maximum) {
      errors.push(`${path}: greater than ${s.maximum}`);
    }
  }

  if (Array.isArray(value)) {
    if (typeof s.minItems === 'number' && value.length < s.minItems) {
      errors.push(`${path}: fewer than ${s.minItems} items`);
    }
    if (typeof s.maxItems === 'number' && value.length > s.maxItems) {
      errors.push(`${path}: more than ${s.maxItems} items`);
    }
    if (s.items && typeof s.items === 'object' && !Array.isArray(s.items)) {
      value.forEach((item, i) =>
        check(s.items as JSONSchema, item, `${path}[${i}]`, errors, depth + 1),
      );
    }
  }

  if (typeOf(value) === 'object') {
    const obj = value as Record<string, unknown>;
    const props = (s.properties ?? {}) as Record<string, JSONSchema>;
    if (Array.isArray(s.required)) {
      for (const key of s.required as string[]) {
        if (!Object.prototype.hasOwnProperty.call(obj, key)) {
          errors.push(`${path}.${key}: is required`);
        }
      }
    }
    for (const [key, v] of Object.entries(obj)) {
      if (Object.prototype.hasOwnProperty.call(props, key)) {
        check(props[key], v, `${path}.${key}`, errors, depth + 1);
      } else if (s.additionalProperties === false) {
        errors.push(`${path}.${key}: is not allowed`);
      } else if (s.additionalProperties && typeof s.additionalProperties === 'object') {
        check(s.additionalProperties as JSONSchema, v, `${path}.${key}`, errors, depth + 1);
      }
    }
  }
}

/** Validate `input` against the supported JSON Schema subset. */
export const validateToolInput: ToolInputValidator = (schema, input) => {
  const errors: string[] = [];
  check(schema, input, '$', errors, 0);
  return { ok: errors.length === 0, errors };
};
