'use client';

// ══════════════════════════════════════════════════════════════════════════════
// TkxAgentDiff — review a change the agent proposes before it is applied.
// Line diff (diffLines), long unchanged runs folded, each changed line labelled
// for screen readers ("added" / "removed"), and Accept / Reject.
// ══════════════════════════════════════════════════════════════════════════════

import { useMemo, useState, type CSSProperties } from 'react';
import { diffLines, diffStats, type DiffLine } from '../interaction/diff';
import { SR_ONLY } from '../interaction/format';

export interface TkxAgentDiffProps {
  before: string;
  after: string;
  /** File name or what is changing. */
  title?: string;
  /** Unchanged lines kept around each change; longer runs fold. Default 3. */
  context?: number;
  onAccept?(): void;
  onReject?(): void;
  /** Disables the actions after a decision. */
  decided?: 'accepted' | 'rejected';
  className?: string;
  style?: CSSProperties;
}

type Row = { kind: 'line'; line: DiffLine } | { kind: 'fold'; start: number; lines: DiffLine[] };

function fold(lines: DiffLine[], context: number): Row[] {
  const keep = new Array<boolean>(lines.length).fill(false);
  lines.forEach((l, i) => {
    if (l.type === 'context') return;
    for (let k = Math.max(0, i - context); k <= Math.min(lines.length - 1, i + context); k++)
      keep[k] = true;
  });
  const rows: Row[] = [];
  for (let i = 0; i < lines.length; ) {
    if (keep[i]) {
      rows.push({ kind: 'line', line: lines[i++] });
      continue;
    }
    const start = i;
    while (i < lines.length && !keep[i]) i++;
    // Folding a single line saves nothing.
    if (i - start === 1) rows.push({ kind: 'line', line: lines[start] });
    else rows.push({ kind: 'fold', start, lines: lines.slice(start, i) });
  }
  return rows;
}

const SIGN = { add: '+', remove: '-', context: ' ' } as const;
const SPOKEN = { add: 'added', remove: 'removed', context: '' } as const;

export function TkxAgentDiff({
  before,
  after,
  title = 'Proposed change',
  context = 3,
  onAccept,
  onReject,
  decided,
  className,
  style,
}: TkxAgentDiffProps) {
  const lines = useMemo(() => diffLines(before, after), [before, after]);
  const stats = diffStats(lines);
  const rows = useMemo(() => fold(lines, context), [lines, context]);
  const [open, setOpen] = useState<ReadonlySet<number>>(() => new Set());

  return (
    <section
      className={className}
      style={style}
      data-tkx="agent-diff"
      data-decided={decided}
      aria-label={title}
    >
      <header>
        <strong>{title}</strong>{' '}
        <span data-role="stats" aria-label={`${stats.added} lines added, ${stats.removed} removed`}>
          +{stats.added} −{stats.removed}
        </span>
      </header>
      {stats.added + stats.removed === 0 ? (
        <p>No changes.</p>
      ) : (
        <table>
          <caption style={SR_ONLY}>{`Changes to ${title}`}</caption>
          <thead style={SR_ONLY}>
            <tr>
              <th scope="col">Old line</th>
              <th scope="col">New line</th>
              <th scope="col">Change</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) =>
              r.kind === 'fold' && !open.has(r.start) ? (
                <tr key={`fold-${r.start}`} data-type="fold">
                  <td colSpan={3}>
                    <button type="button" onClick={() => setOpen((s) => new Set(s).add(r.start))}>
                      Show {r.lines.length} unchanged lines
                    </button>
                  </td>
                </tr>
              ) : (
                (r.kind === 'fold' ? r.lines : [r.line]).map((l) => (
                  <tr key={`${l.oldLine ?? ''}:${l.newLine ?? ''}`} data-type={l.type}>
                    <td data-role="old">{l.oldLine ?? ''}</td>
                    <td data-role="new">{l.newLine ?? ''}</td>
                    <td>
                      {SPOKEN[l.type] && <span style={SR_ONLY}>{SPOKEN[l.type]}: </span>}
                      <code>
                        <span aria-hidden="true" data-role="sign">
                          {SIGN[l.type]}
                        </span>
                        {l.text}
                      </code>
                    </td>
                  </tr>
                ))
              ),
            )}
          </tbody>
        </table>
      )}
      {(onAccept || onReject) && (
        <div data-role="actions">
          {onAccept && (
            <button
              type="button"
              data-action="accept"
              disabled={decided !== undefined}
              onClick={onAccept}
            >
              {decided === 'accepted' ? 'Accepted' : 'Accept change'}
            </button>
          )}
          {onReject && (
            <button
              type="button"
              data-action="reject"
              disabled={decided !== undefined}
              onClick={onReject}
            >
              {decided === 'rejected' ? 'Rejected' : 'Reject'}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
