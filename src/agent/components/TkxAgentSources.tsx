// ══════════════════════════════════════════════════════════════════════════════
// TkxAgentSources — citations and source evidence (Citation[] from
// extractCitations / DeepResearch). Each source gets an anchor `#source-<id>`
// so "[1]" markers in an answer can link to it. Links are limited to http(s),
// mailto and relative URLs; anything else is shown as text, not a link.
// ══════════════════════════════════════════════════════════════════════════════

import type { CSSProperties } from 'react';
import type { Citation } from '../research/citations';
import { safeLinkHref } from '../interaction/format';

export interface TkxAgentSourcesProps {
  citations: readonly Citation[];
  title?: string;
  /** Prefix for each source's element id. Default "source-". */
  idPrefix?: string;
  /** Open links in a new tab. Default true. */
  newTab?: boolean;
  /** Characters of quoted evidence to show. Default 280. */
  excerptLength?: number;
  className?: string;
  style?: CSSProperties;
}

export function TkxAgentSources({
  citations,
  title = 'Sources',
  idPrefix = 'source-',
  newTab = true,
  excerptLength = 280,
  className,
  style,
}: TkxAgentSourcesProps) {
  if (citations.length === 0) return null;
  return (
    <section className={className} style={style} data-tkx="agent-sources" aria-label={title}>
      <h3>{title}</h3>
      <ol>
        {citations.map((c) => {
          const href = safeLinkHref(c.url);
          const name = c.source || c.url || `Source ${c.id}`;
          const excerpt =
            c.text.length > excerptLength ? `${c.text.slice(0, excerptLength).trimEnd()}…` : c.text;
          return (
            <li key={c.id} id={`${idPrefix}${c.id}`} data-source-id={c.id}>
              <span data-role="marker">[{c.id}]</span>{' '}
              {href ? (
                <a
                  href={href}
                  {...(newTab
                    ? { target: '_blank', rel: 'noopener noreferrer' }
                    : { rel: 'noreferrer' })}
                >
                  {name}
                </a>
              ) : (
                <span>{name}</span>
              )}
              {c.score !== undefined && (
                <span
                  data-role="score"
                  aria-label={`Relevance ${Math.round(c.score * 100)} percent`}
                >
                  {' '}
                  {Math.round(c.score * 100)}%
                </span>
              )}
              {excerpt && <blockquote>{excerpt}</blockquote>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
