import { describe, expect, it } from 'vitest';
import {
  checkGuardrails,
  createPiiRedactor,
  guardrailsMiddleware,
  piiRedactor,
  redactPII,
} from '../../src/agent/middleware/guardrails';
import { isValidAadhaar } from '../../src/engine/pii-checksums';

/** Append the Verhoeff check digit to an 11-digit stem. */
function aadhaar(stem: string): string {
  for (let d = 0; d <= 9; d++) if (isValidAadhaar(stem + d)) return stem + d;
  throw new Error('no check digit');
}

describe('redactPII — detects', () => {
  const cases: Array<[string, string]> = [
    ['Card 4111 1111 1111 1111 please', 'CREDIT_CARD'],
    ['Amex 3782-822463-10005', 'CREDIT_CARD'],
    ['IBAN GB82 WEST 1234 5698 7654 32', 'IBAN'],
    ['iban DE89370400440532013000', 'IBAN'],
    [`Aadhaar ${aadhaar('23412341234')}`, 'AADHAAR'],
    [`Aadhaar ${aadhaar('83541122000').replace(/(\d{4})(\d{4})(\d{4})/, '$1 $2 $3')}`, 'AADHAAR'],
    ['PAN ABCPE1234F', 'PAN'],
    ['SSN 123-45-6789', 'SSN'],
    ['mail a.b+c@example.co.in now', 'EMAIL'],
    ['key sk-proj-abcdefghijklmnopqrstuvwx', 'API_KEY'],
    ['aws AKIAIOSFODNN7EXAMPLE', 'API_KEY'],
    [`gh ghp_${'a'.repeat(36)}`, 'API_KEY'],
    ['call +91 98765 43210', 'PHONE'],
    ['call 9876543210', 'PHONE'],
    ['call (415) 555-2671', 'PHONE'],
    ['call +44 20 7946 0958', 'PHONE'],
  ];
  for (const [text, label] of cases) {
    it(`${label}: ${text}`, () => {
      expect(redactPII(text)).toContain(`[REDACTED:${label}]`);
    });
  }
});

describe('redactPII — leaves alone', () => {
  const clean = [
    'Luhn-invalid 4111 1111 1111 1112',
    'timestamp 1702540800000',
    'order 1234567890123',
    'invoice 123456789012',
    'not a PAN: ABCDE1234F',
    'never-issued SSN 000-12-3456 or 666-12-3456 or 912-34-5678',
    'IBAN typo GB82WEST12345698765431',
    'version 4.7.1 released 2026-12-14',
    'price ₹1,23,456 for 3 items',
  ];
  for (const text of clean) {
    it(text, () => {
      expect(redactPII(text)).toBe(text);
    });
  }
});

describe('createPiiRedactor', () => {
  it('redacts model output too by default', async () => {
    const v = await checkGuardrails('reach me at a@b.io', [piiRedactor], 'output');
    expect(v.replacement).toBe('reach me at [REDACTED:EMAIL]');
  });

  it('can skip output, limit categories and add custom patterns', async () => {
    const g = createPiiRedactor({
      categories: ['EMAIL'],
      custom: [{ label: 'EMPLOYEE_ID', regex: /\bEMP-\d{6}\b/g }],
      redactOutput: false,
    });
    expect(g.checkOutput).toBeUndefined();
    const v = await checkGuardrails('a@b.io EMP-123456 SSN 123-45-6789', [g], 'input');
    expect(v.replacement).toBe('[REDACTED:EMAIL] [REDACTED:EMPLOYEE_ID] SSN 123-45-6789');
  });
});

describe('guardrailsMiddleware', () => {
  it('redacts text parts of array content, not just string content', async () => {
    const mw = guardrailsMiddleware([piiRedactor]);
    const body = {
      messages: [
        { role: 'user', content: [{ type: 'text', text: 'my email is a@b.io' }, { type: 'image', source: {} }] },
        { role: 'user', content: 'SSN 123-45-6789' },
        { role: 'assistant', content: 'untouched a@b.io' },
      ],
    };
    const out = await mw.beforeRequest!({ url: 'x', headers: {}, body: JSON.stringify(body) } as never);
    const parsed = JSON.parse((out as { body: string }).body);
    expect(parsed.messages[0].content[0].text).toBe('my email is [REDACTED:EMAIL]');
    expect(parsed.messages[0].content[1]).toEqual({ type: 'image', source: {} });
    expect(parsed.messages[1].content).toBe('SSN [REDACTED:SSN]');
    expect(parsed.messages[2].content).toBe('untouched a@b.io');
  });
});
