'use client';

// ══════════════════════════════════════════════════════════════════════════════
// TkxAgentArtifact — a document or file the agent produced, with Copy and
// Download. Content is always shown as text: HTML and SVG appear as source,
// never rendered, so a generated artifact cannot run script in the page.
// Images go through the same image source policy as TkxAgentMessage.
// ══════════════════════════════════════════════════════════════════════════════

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { ImageSource } from '../core/types';
import { resolveAgentImage, type AgentImagePolicy } from './imagePolicy';
import { formatValue, safeFilename } from '../interaction/format';

export type AgentArtifactKind = 'text' | 'markdown' | 'code' | 'json' | 'html' | 'csv' | 'image';

export interface TkxAgentArtifactProps {
  title: string;
  kind: AgentArtifactKind;
  /** Text content (every kind but image). JSON may also be a value. */
  content?: unknown;
  /** For kind "image". */
  image?: ImageSource;
  imagePolicy?: AgentImagePolicy;
  /** Code language, shown and set as data-language. */
  language?: string;
  /** Download name. Default: from the title. */
  filename?: string;
  /** Show Copy / Download. Default true. */
  actions?: boolean;
  className?: string;
  style?: CSSProperties;
}

const EXT: Record<Exclude<AgentArtifactKind, 'image'>, string> = {
  text: 'txt',
  markdown: 'md',
  code: 'txt',
  json: 'json',
  html: 'html',
  csv: 'csv',
};
const MIME: Record<Exclude<AgentArtifactKind, 'image'>, string> = {
  text: 'text/plain',
  markdown: 'text/markdown',
  code: 'text/plain',
  json: 'application/json',
  // Downloaded, not opened: still served as text so a browser that opens it shows source.
  html: 'text/plain',
  csv: 'text/csv',
};

function asText(kind: AgentArtifactKind, content: unknown): string {
  if (kind === 'json' && typeof content === 'string') {
    try {
      return JSON.stringify(JSON.parse(content), null, 2);
    } catch {
      return content;
    }
  }
  return formatValue(content);
}

export function TkxAgentArtifact({
  title,
  kind,
  content,
  image,
  imagePolicy,
  language,
  filename,
  actions = true,
  className,
  style,
}: TkxAgentArtifactProps) {
  const [notice, setNotice] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const say = (msg: string) => {
    setNotice(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(''), 2000);
  };

  const text = kind === 'image' ? '' : asText(kind, content);
  const name = safeFilename(
    filename,
    `${
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'artifact'
    }.${kind === 'image' ? 'txt' : EXT[kind]}`,
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      say('Copied');
    } catch {
      say('Could not copy');
    }
  };
  const download = () => {
    if (kind === 'image') return;
    const url = URL.createObjectURL(new Blob([text], { type: `${MIME[kind]};charset=utf-8` }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    say('Downloaded');
  };

  return (
    <figure
      className={className}
      style={style}
      data-tkx="agent-artifact"
      data-kind={kind}
      data-language={language}
    >
      <figcaption>
        <strong>{title}</strong>
        {language && <span data-role="language"> {language}</span>}
      </figcaption>
      {kind === 'image' ? (
        <ArtifactImage source={image} policy={imagePolicy} alt={title} />
      ) : (
        <pre tabIndex={0} aria-label={`${title} content`}>
          <code>{text}</code>
        </pre>
      )}
      {actions && kind !== 'image' && (
        <div data-role="actions">
          <button type="button" data-action="copy" onClick={() => void copy()}>
            Copy
          </button>
          <button type="button" data-action="download" onClick={download}>
            Download {name}
          </button>
          <span role="status" data-role="notice">
            {notice}
          </span>
        </div>
      )}
    </figure>
  );
}

function ArtifactImage({
  source,
  policy,
  alt,
}: {
  source?: ImageSource;
  policy?: AgentImagePolicy;
  alt: string;
}) {
  const [revealed, setRevealed] = useState(false);
  if (!source) return <p data-role="blocked">No image.</p>;
  const r = resolveAgentImage(source, policy);
  if (r.status === 'blocked') return <p data-role="blocked">Image not shown ({r.reason}).</p>;
  if (r.status === 'remote' && !revealed) {
    return (
      <button type="button" data-action="load-image" onClick={() => setRevealed(true)}>
        Load image from {r.host}
      </button>
    );
  }
  return <img src={r.src} alt={alt} referrerPolicy="no-referrer" />;
}
