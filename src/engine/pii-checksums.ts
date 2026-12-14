// ══════════════════════════════════════════════════════════════════════════════
// Checksum validators for identifiers that look like ordinary digit or letter
// runs. Used to cut false positives when detecting PII (agent guardrails,
// scrubPII) and by the KYC form inputs. No React, no DOM: safe in any bundle.
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Luhn (mod-10) check for payment-card numbers. Returns true if the digit
 * string passes the checksum.
 */
export function luhnValid(digits: string): boolean {
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (n < 0 || n > 9) return false;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum > 0 && sum % 10 === 0;
}

// ── Verhoeff (Aadhaar check digit) ───────────────────────────────────────────
// Reference: https://en.wikipedia.org/wiki/Verhoeff_algorithm

const D: ReadonlyArray<ReadonlyArray<number>> = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

const P: ReadonlyArray<ReadonlyArray<number>> = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

/** Aadhaar: 12 digits whose last digit is a valid Verhoeff check digit. */
export function isValidAadhaar(input: string): boolean {
  const digits = input.replace(/\D+/g, '');
  if (digits.length !== 12) return false;
  let c = 0;
  const reversed = digits.split('').reverse();
  for (let i = 0; i < reversed.length; i++) {
    c = D[c][P[i % 8][parseInt(reversed[i], 10)]];
  }
  return c === 0;
}

// ── PAN (Indian Permanent Account Number) ────────────────────────────────────

const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
// 4th character indicates entity type:
//   P=Individual, F=Firm, C=Company, H=HUF, A=AOP, T=Trust, B=BOI, L=Local,
//   J=Artificial Juridical, G=Government
const PAN_ENTITY_CHARS = 'PFCHATBLJG';

export function isValidPan(input: string): boolean {
  const s = input.toUpperCase().trim();
  if (!PAN_PATTERN.test(s)) return false;
  // The 4th character must be one of the entity codes.
  return PAN_ENTITY_CHARS.includes(s[3]);
}

// ── IBAN (ISO 13616 mod-97) ──────────────────────────────────────────────────

export function isValidIban(input: string): boolean {
  const s = input.replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
  const rearranged = s.slice(4) + s.slice(0, 4);
  let rem = 0;
  for (const ch of rearranged) {
    const v = ch >= 'A' ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of v) rem = (rem * 10 + (d.charCodeAt(0) - 48)) % 97;
  }
  return rem === 1;
}
