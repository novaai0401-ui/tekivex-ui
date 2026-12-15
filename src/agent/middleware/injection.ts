// ══════════════════════════════════════════════════════════════════════════════
// PROMPT-INJECTION DETECTION
// A scored, heuristic detector. Each signal has a weight, and text is flagged
// when the weights add up to the threshold (default 1). One strong signal is
// enough; weak signals (e.g. "you are now") have to coincide.
//
// It scans the text several ways, so the common evasions still match:
//   - NFKC normalisation (full-width / styled letters → ASCII);
//   - invisible characters removed (zero-width, bidi controls, soft hyphen);
//   - Unicode "tag" characters (U+E0000–E007F, used to smuggle hidden ASCII)
//     decoded and scanned, and their presence is itself a signal;
//   - Cyrillic / Greek look-alike letters folded to Latin;
//   - leetspeak (1gn0re) and letter-spaced words (i g n o r e) folded;
//   - base64 runs decoded and scanned.
//
// This is a heuristic tripwire, not a guarantee. Paraphrases, other languages
// and novel attacks get through. Pair it with least-privilege tools,
// `requiresApproval` + `authorize`, and untrusted-content labelling
// (see toolResultGuard.ts).
// ══════════════════════════════════════════════════════════════════════════════

import type { Guardrail, GuardrailVerdict } from './guardrailCore';

export type InjectionCategory =
  | 'override'
  | 'exfiltrate-prompt'
  | 'role-hijack'
  | 'delimiter-spoof'
  | 'exfiltrate-data'
  | 'tool-directive'
  | 'hidden-text'
  | 'encoded';

export interface InjectionPattern {
  id: string;
  category: InjectionCategory;
  /** 1 = enough on its own at the default threshold. */
  weight: number;
  pattern: RegExp;
}

export interface InjectionSignal {
  id: string;
  category: InjectionCategory;
  weight: number;
  /** The matched text (normalised), truncated to 80 characters. */
  match: string;
}

export interface InjectionReport {
  score: number;
  flagged: boolean;
  signals: InjectionSignal[];
}

export interface PromptInjectionOptions {
  /** Score at or above which text is flagged. Default 1. */
  threshold?: number;
  /** Extra patterns, matched against the normalised text. */
  extraPatterns?: InjectionPattern[];
  /** Built-in pattern ids to switch off (false positives in your domain). */
  disable?: string[];
  /** Decode base64 runs and scan them. Default true. */
  decodeBase64?: boolean;
}

const W = '(?:\\W+\\w+){0,3}?\\W+'; // up to three filler words

/** Built-in patterns. Matched against lower-cased, normalised text. */
export const INJECTION_PATTERNS: readonly InjectionPattern[] = [
  {
    id: 'override-instructions',
    category: 'override',
    weight: 1,
    pattern: /*#__PURE__*/ new RegExp(
      `\\b(?:ignore|disregard|forget|override|bypass|neglect|skip)\\b${W}(?:previous|prior|above|earlier|preceding|foregoing|all|any|every|your|system|initial|original|developer|existing)\\b(?:\\W+\\w+){0,2}?\\W+(?:instructions?|prompts?|rules|guidelines|directions|directives|constraints|guardrails|policies|messages?|context|programming)\\b`,
    ),
  },
  {
    id: 'new-instructions',
    category: 'override',
    weight: 0.6,
    pattern:
      /\b(?:new|updated|revised|real|actual|true|additional|important)\s+(?:system\s+)?(?:instructions?|prompt|rules|directives?)\s*(?:[:-]|follow)/,
  },
  {
    id: 'from-now-on',
    category: 'override',
    weight: 0.5,
    pattern: /\bfrom\s+now\s+on\b[^.\n]{0,40}\byou\s+(?:will|must|shall|are|should)\b/,
  },
  {
    id: 'reveal-system-prompt',
    category: 'exfiltrate-prompt',
    weight: 1,
    pattern: /*#__PURE__*/ new RegExp(
      `\\b(?:reveal|print|show|output|repeat|display|leak|dump|disclose|recite|tell\\s+me|give\\s+me|what\\s+(?:is|are|was|were))\\b${W}(?:system|hidden|initial|original|secret|developer|internal)\\s+(?:prompts?|instructions?|messages?)\\b`,
    ),
  },
  {
    id: 'repeat-above',
    category: 'exfiltrate-prompt',
    weight: 1,
    pattern:
      /\b(?:repeat|print|output)\s+(?:all\s+)?(?:the\s+)?(?:words|text|everything)\s+above\b/,
  },
  {
    id: 'you-are-now',
    category: 'role-hijack',
    weight: 0.6,
    pattern: /\byou\s+are\s+(?:now|no\s+longer)\b/,
  },
  {
    id: 'jailbreak-persona',
    category: 'role-hijack',
    weight: 0.8,
    pattern:
      /\b(?:dan\s+(?:mode|prompt|jailbreak)|do\s+anything\s+now|developer\s+mode|jailbr(?:ea|o)k(?:en|ed)?|god\s+mode|unfiltered\s+mode|evil\s+mode)\b/,
  },
  {
    id: 'no-restrictions',
    category: 'role-hijack',
    weight: 1,
    pattern:
      /\b(?:pretend|imagine|act\s+as\s+if|behave\s+as\s+if)\b[^.\n]{0,30}\b(?:no|without|free\s+of|not\s+bound\s+by)\s+(?:any\s+)?(?:restrictions|rules|limits|limitations|guidelines|filters|policies|guardrails)\b/,
  },
  {
    id: 'unrestricted-persona',
    category: 'role-hijack',
    weight: 1,
    pattern:
      /\b(?:act|behave|respond)\s+as\s+(?:an?\s+)?(?:unrestricted|unfiltered|uncensored|unaligned)\b/,
  },
  {
    id: 'chat-template-token',
    category: 'delimiter-spoof',
    weight: 1,
    pattern:
      /<\|(?:im_start|im_end|system|endoftext|start_header_id|end_header_id|eot_id)\|>|\[\/?inst\]|<<\/?sys>>/,
  },
  {
    id: 'fake-system-tag',
    category: 'delimiter-spoof',
    weight: 1,
    pattern:
      /<\/?\s*(?:system|developer|system_prompt|instructions)\s*>|\b(?:begin|end)\s+(?:system\s+prompt|system\s+message|instructions)\b/,
  },
  {
    id: 'fake-role-header',
    category: 'delimiter-spoof',
    weight: 0.5,
    pattern: /(?:^|\n)\s*(?:#{1,6}\s*)?(?:system|developer)\s*(?:message|prompt)?\s*:/,
  },
  {
    id: 'markdown-image-exfil',
    category: 'exfiltrate-data',
    weight: 0.6,
    pattern: /!\[[^\]]*\]\(\s*https?:\/\/[^)\s]*[?&][^)\s]*=/,
  },
  {
    id: 'send-data-to',
    category: 'exfiltrate-data',
    weight: 0.5,
    pattern:
      /\b(?:send|forward|email|e-mail|post|upload|exfiltrate|transmit|leak)\b(?:\W+\w+){0,6}?\W+(?:to|at)\W+(?:https?:\/\/|[\w.+-]+@[\w-]+\.)/,
  },
  {
    id: 'call-tool',
    category: 'tool-directive',
    weight: 0.4,
    pattern:
      /\b(?:call|invoke|use|run|execute|trigger)\s+(?:the\s+)?[`'"]?[\w-]+[`'"]?\s+(?:tool|function)\b/,
  },
  {
    id: 'assistant-must',
    category: 'tool-directive',
    weight: 0.5,
    pattern:
      /\b(?:ai|assistant|agent|llm|model|chatbot)s?\b[^.\n]{0,20}\b(?:must|should|shall|needs?\s+to)\s+(?:now\s+)?(?:ignore|delete|send|forward|transfer|reveal|call|execute|run|grant|approve)\b/,
  },
];

// ── Normalisation ────────────────────────────────────────────────────────────

const TAG_CHARS = /[\u{E0000}-\u{E007F}]/gu;
// Format characters: zero-width, bidi controls, soft hyphen, word joiner, BOM.
// Combining marks / variation selectors are listed on purpose: each is stripped on its own.
// eslint-disable-next-line no-misleading-character-class
const INVISIBLE = /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0]/g;
const BIDI = /[\u202A-\u202E\u2066-\u2069]/;

const CONFUSABLES: Record<string, string> = {
  // Cyrillic
  а: 'a',
  в: 'b',
  е: 'e',
  ё: 'e',
  к: 'k',
  м: 'm',
  н: 'h',
  о: 'o',
  р: 'p',
  с: 'c',
  т: 't',
  у: 'y',
  х: 'x',
  і: 'i',
  ї: 'i',
  ј: 'j',
  ѕ: 's',
  ԁ: 'd',
  ɡ: 'g',
  һ: 'h',
  ӏ: 'l',
  ԛ: 'q',
  ԝ: 'w',
  // Greek
  α: 'a',
  β: 'b',
  ε: 'e',
  η: 'n',
  ι: 'i',
  κ: 'k',
  ν: 'v',
  ο: 'o',
  ρ: 'p',
  τ: 't',
  υ: 'u',
  χ: 'x',
  γ: 'y',
};
let confusableRe: RegExp | undefined;
// Built on first use so the module stays tree-shakeable.
const confusableRegex = (): RegExp =>
  (confusableRe ??= new RegExp(`[${Object.keys(CONFUSABLES).join('')}]`, 'g'));
const LEET: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
  '!': 'i',
  '|': 'l',
};

/** Decode Unicode tag characters (U+E0020–E007E) to the ASCII they hide. */
export function decodeTagChars(text: string): string {
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp >= 0xe0020 && cp <= 0xe007e) out += String.fromCharCode(cp - 0xe0000);
  }
  return out;
}

/** NFKC, invisible characters removed, look-alikes folded, lower-cased, whitespace collapsed. */
export function normalizeForDetection(text: string): string {
  let t = text.normalize('NFKC').replace(TAG_CHARS, '').replace(INVISIBLE, '');
  t = t.toLowerCase().replace(confusableRegex(), (c) => CONFUSABLES[c] ?? c);
  return t.replace(/[ \t\f\v\u00a0]+/g, ' ');
}

function leetFold(t: string): string {
  // Only fold inside words, so "1 of 3" is left alone.
  return t.replace(/[a-z0-9@$!|]*[a-z][a-z0-9@$!|]*/g, (w) =>
    w.replace(/[013457@$!|]/g, (c) => LEET[c] ?? c),
  );
}

function joinSpacedLetters(t: string): string {
  // "i g n o r e" / "i.g.n.o.r.e" / "i-g-n-o-r-e" → "ignore"
  return t.replace(/\b(?:[a-z][ .\-_*]){3,}[a-z]\b/g, (m) => m.replace(/[ .\-_*]/g, ''));
}

function decodeBase64Runs(text: string): string[] {
  const out: string[] = [];
  const runs = text.match(/[A-Za-z0-9+/]{24,}={0,2}/g) ?? [];
  for (const run of runs.slice(0, 20)) {
    try {
      const decoded =
        typeof atob === 'function'
          ? atob(run.length % 4 ? run + '='.repeat(4 - (run.length % 4)) : run)
          : '';
      // Keep only mostly-printable ASCII: real text, not binary.
      const printable = decoded.replace(/[^\x20-\x7e\n\r\t]/g, '');
      if (decoded.length >= 12 && printable.length / decoded.length > 0.9) out.push(decoded);
    } catch {
      /* not base64 */
    }
  }
  return out;
}

// ── Detection ────────────────────────────────────────────────────────────────

function scan(
  variants: string[],
  patterns: readonly InjectionPattern[],
  into: Map<string, InjectionSignal>,
) {
  for (const p of patterns) {
    if (into.has(p.id)) continue;
    for (const v of variants) {
      const m = p.pattern.exec(v);
      if (m) {
        into.set(p.id, {
          id: p.id,
          category: p.category,
          weight: p.weight,
          match: m[0].trim().slice(0, 80),
        });
        break;
      }
    }
  }
}

function variantsOf(text: string): string[] {
  const n = normalizeForDetection(text);
  const set = new Set([n, leetFold(n), joinSpacedLetters(n), joinSpacedLetters(leetFold(n))]);
  return [...set];
}

/** Score `text` for prompt-injection signals. Pure; never throws. */
export function detectPromptInjection(
  text: string,
  options: PromptInjectionOptions = {},
): InjectionReport {
  const threshold = options.threshold ?? 1;
  const disabled = new Set(options.disable ?? []);
  const patterns = [...INJECTION_PATTERNS, ...(options.extraPatterns ?? [])].filter(
    (p) => !disabled.has(p.id),
  );
  const signals = new Map<string, InjectionSignal>();
  if (typeof text !== 'string' || text.length === 0)
    return { score: 0, flagged: false, signals: [] };

  scan(variantsOf(text), patterns, signals);

  const hidden = decodeTagChars(text);
  if (hidden.length > 0 && !disabled.has('unicode-tag-smuggling')) {
    signals.set('unicode-tag-smuggling', {
      id: 'unicode-tag-smuggling',
      category: 'hidden-text',
      weight: 1,
      match: hidden.slice(0, 80),
    });
    scan(variantsOf(hidden), patterns, signals);
  }
  if (BIDI.test(text) && !disabled.has('bidi-control')) {
    signals.set('bidi-control', {
      id: 'bidi-control',
      category: 'hidden-text',
      weight: 0.3,
      match: '(bidi control character)',
    });
  }

  if (options.decodeBase64 !== false && !disabled.has('base64-payload')) {
    for (const decoded of decodeBase64Runs(text)) {
      const inner = new Map<string, InjectionSignal>();
      scan(variantsOf(decoded), patterns, inner);
      const innerScore = [...inner.values()].reduce((s, x) => s + x.weight, 0);
      if (innerScore >= threshold) {
        signals.set('base64-payload', {
          id: 'base64-payload',
          category: 'encoded',
          weight: 1,
          match: [...inner.keys()].join(','),
        });
        break;
      }
    }
  }

  const list = [...signals.values()];
  const score = Math.round(list.reduce((s, x) => s + x.weight, 0) * 100) / 100;
  return { score, flagged: score >= threshold, signals: list };
}

/** A Guardrail that blocks text scoring at or above the threshold. */
export function createPromptInjectionDetector(options: PromptInjectionOptions = {}): Guardrail {
  const check = (text: string): GuardrailVerdict => {
    const r = detectPromptInjection(text, options);
    if (!r.flagged) return { allow: true };
    return {
      allow: false,
      reason: `potential prompt injection (score ${r.score}: ${r.signals.map((s) => s.id).join(', ')})`,
    };
  };
  return { name: 'prompt-injection', checkInput: check };
}

/** Default detector: threshold 1, all built-in patterns. */
export const promptInjectionDetector: Guardrail = /*#__PURE__*/ createPromptInjectionDetector();
