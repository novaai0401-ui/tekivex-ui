// ══════════════════════════════════════════════════════════════════════════════
// Line diff for TkxAgentDiff. LCS over lines, O(n·m) memory, with a size cap
// so a huge proposal degrades to "replace everything" instead of hanging the
// tab. Common prefix/suffix are trimmed first, so typical edits are cheap.
// ══════════════════════════════════════════════════════════════════════════════

export interface DiffLine {
  type: 'context' | 'add' | 'remove';
  text: string;
  /** 1-based line number in `before` (context / remove). */
  oldLine?: number;
  /** 1-based line number in `after` (context / add). */
  newLine?: number;
}

/** Above this many cells (changed-region lines before × after) the diff is not minimised. */
const MAX_CELLS = 1_000_000;

const splitLines = (s: string) => (s === '' ? [] : s.replace(/\r\n?/g, '\n').split('\n'));

export function diffLines(before: string, after: string): DiffLine[] {
  const a = splitLines(before);
  const b = splitLines(after);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }

  const out: DiffLine[] = [];
  for (let i = 0; i < start; i++)
    out.push({ type: 'context', text: a[i], oldLine: i + 1, newLine: i + 1 });

  const n = endA - start;
  const m = endB - start;
  if (n * m > MAX_CELLS) {
    for (let i = start; i < endA; i++) out.push({ type: 'remove', text: a[i], oldLine: i + 1 });
    for (let j = start; j < endB; j++) out.push({ type: 'add', text: b[j], newLine: j + 1 });
  } else {
    // lcs[i][j] = LCS length of a[start+i..endA) and b[start+j..endB)
    const lcs = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        lcs[i][j] =
          a[start + i] === b[start + j]
            ? lcs[i + 1][j + 1] + 1
            : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && a[start + i] === b[start + j]) {
        out.push({
          type: 'context',
          text: a[start + i],
          oldLine: start + i + 1,
          newLine: start + j + 1,
        });
        i++;
        j++;
      } else if (i < n && (j === m || lcs[i + 1][j] >= lcs[i][j + 1])) {
        // Removals before additions, as in unified diffs.
        out.push({ type: 'remove', text: a[start + i], oldLine: start + i + 1 });
        i++;
      } else {
        out.push({ type: 'add', text: b[start + j], newLine: start + j + 1 });
        j++;
      }
    }
  }

  for (let k = 0; endA + k < a.length; k++) {
    out.push({ type: 'context', text: a[endA + k], oldLine: endA + k + 1, newLine: endB + k + 1 });
  }
  return out;
}

/** Counts for a summary line ("+3 −1"). */
export function diffStats(lines: readonly DiffLine[]): { added: number; removed: number } {
  let added = 0;
  let removed = 0;
  for (const l of lines) {
    if (l.type === 'add') added++;
    else if (l.type === 'remove') removed++;
  }
  return { added, removed };
}
