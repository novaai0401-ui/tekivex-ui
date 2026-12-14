'use client';

// ══════════════════════════════════════════════════════════════════════════════
// TkxAgentMessage (#10) — Renders one Message with text + tool_use + tool_result.
// Image blocks go through an image source policy (see ./imagePolicy): images
// from origins the app hasn't allowed don't load until the user asks.
// ══════════════════════════════════════════════════════════════════════════════

import { useState, type CSSProperties, type ReactNode } from 'react';
import type { ContentBlock, ImageSource, Message } from '../core/types';
import { resolveAgentImage, type AgentImagePolicy } from './imagePolicy';

export interface TkxAgentMessageProps {
  message: Message;
  streamingText?: string;
  renderToolCall?(block: Extract<ContentBlock, { type: 'tool_use' }>): ReactNode;
  renderToolResult?(block: Extract<ContentBlock, { type: 'tool_result' }>): ReactNode;
  /**
   * Which image URLs may load. By default only inline (base64) raster images
   * and relative URLs load; images from any other origin wait for a click.
   */
  imagePolicy?: AgentImagePolicy;
  className?: string;
  style?: CSSProperties;
}

export function TkxAgentMessage({
  message,
  streamingText,
  renderToolCall,
  renderToolResult,
  imagePolicy,
  className,
  style,
}: TkxAgentMessageProps) {
  const blocks: ContentBlock[] =
    typeof message.content === 'string'
      ? [{ type: 'text', text: message.content }]
      : message.content;

  return (
    <div
      className={className}
      style={style}
      data-role={message.role}
      role="article"
      aria-label={`${message.role} message`}
    >
      {blocks.map((b, i) => {
        if (b.type === 'text') {
          return (
            <div key={i} data-block="text">
              {b.text}
            </div>
          );
        }
        if (b.type === 'tool_use') {
          return (
            <div key={i} data-block="tool_use">
              {renderToolCall ? (
                renderToolCall(b)
              ) : (
                <code>
                  {b.name}({JSON.stringify(b.input)})
                </code>
              )}
            </div>
          );
        }
        if (b.type === 'tool_result') {
          return (
            <div key={i} data-block="tool_result">
              {renderToolResult ? (
                renderToolResult(b)
              ) : (
                <pre>
                  {typeof b.output === 'string'
                    ? b.output
                    : JSON.stringify(b.output, null, 2)}
                </pre>
              )}
            </div>
          );
        }
        if (b.type === 'image') {
          return <AgentImage key={i} source={b.source} policy={imagePolicy} />;
        }
        return null;
      })}
      {streamingText ? <div data-block="streaming">{streamingText}</div> : null}
    </div>
  );
}

function PolicyImage({ src }: { src: string }) {
  // no-referrer: the image host must not learn which page showed the message.
  return (
    <img src={src} alt="" data-block="image" referrerPolicy="no-referrer" loading="lazy" decoding="async" />
  );
}

function AgentImage({ source, policy }: { source: ImageSource; policy?: AgentImagePolicy }) {
  const [revealed, setRevealed] = useState(false);
  const resolved = resolveAgentImage(source, policy);

  if (resolved.status === 'allowed') return <PolicyImage src={resolved.src} />;

  if (resolved.status === 'remote') {
    if (revealed) return <PolicyImage src={resolved.src} />;
    return (
      <button
        type="button"
        data-block="image-remote"
        onClick={() => setRevealed(true)}
        aria-label={`Load image from ${resolved.host}`}
      >
        Load image from {resolved.host}
      </button>
    );
  }

  return (
    <span data-block="image-blocked" role="img" aria-label={`Image blocked: ${resolved.reason}`}>
      Image blocked
    </span>
  );
}
