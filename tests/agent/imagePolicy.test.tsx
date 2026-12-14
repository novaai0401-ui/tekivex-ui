import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TkxAgentMessage } from '../../src/agent/components/TkxAgentMessage';
import { resolveAgentImage } from '../../src/agent/components/imagePolicy';
import type { ImageSource, Message } from '../../src/agent/core/types';

const url = (data: string): ImageSource => ({ kind: 'url', data });
const PNG = 'iVBORw0KGgo=';

describe('resolveAgentImage', () => {
  it('allows inline raster images and rejects other inline types or bad data', () => {
    expect(resolveAgentImage({ kind: 'base64', data: PNG, mediaType: 'image/png' })).toEqual({
      status: 'allowed',
      src: `data:image/png;base64,${PNG}`,
    });
    expect(resolveAgentImage({ kind: 'base64', data: PNG, mediaType: 'text/html' }).status).toBe('blocked');
    expect(resolveAgentImage({ kind: 'base64', data: PNG, mediaType: 'image/svg+xml' }).status).toBe('blocked');
    expect(resolveAgentImage({ kind: 'base64', data: 'abc";onerror=x' }).status).toBe('blocked');
  });

  it('loads relative (same-origin) URLs without asking', () => {
    expect(resolveAgentImage(url('/uploads/a.png?x=1'))).toEqual({ status: 'allowed', src: '/uploads/a.png?x=1' });
  });

  it('holds remote URLs for a click by default, and blocks them on request', () => {
    expect(resolveAgentImage(url('https://tracker.example/p.gif?u=1'))).toEqual({
      status: 'remote',
      src: 'https://tracker.example/p.gif?u=1',
      host: 'tracker.example',
    });
    expect(resolveAgentImage(url('//tracker.example/p.gif')).status).toBe('remote');
    expect(resolveAgentImage(url('https://tracker.example/p.gif'), { remoteImages: 'block' }).status).toBe('blocked');
  });

  it('loads allowed origins, compared by exact origin', () => {
    const policy = { allowedOrigins: ['https://cdn.example.com/'] };
    expect(resolveAgentImage(url('https://cdn.example.com/a.png'), policy).status).toBe('allowed');
    expect(resolveAgentImage(url('https://cdn.example.com.evil.io/a.png'), policy).status).toBe('remote');
    expect(resolveAgentImage(url('http://cdn.example.com/a.png'), policy).status).toBe('remote');
  });

  it('rejects non-http(s) schemes', () => {
    for (const bad of ['javascript:alert(1)', 'data:text/html,<b>x</b>', 'file:///etc/passwd', 'ftp://x/y.png']) {
      expect(resolveAgentImage(url(bad)).status).toBe('blocked');
    }
  });

  it('routes absolute URLs through rewrite (proxy), which may refuse', () => {
    const rewrite = (u: URL) => (u.host === 'bad.example' ? null : `/img-proxy?u=${encodeURIComponent(u.href)}`);
    expect(resolveAgentImage(url('https://pics.example/a.png'), { rewrite })).toEqual({
      status: 'remote',
      src: '/img-proxy?u=https%3A%2F%2Fpics.example%2Fa.png',
      host: 'pics.example',
    });
    expect(resolveAgentImage(url('https://bad.example/a.png'), { rewrite }).status).toBe('blocked');
    expect(resolveAgentImage(url('/local.png'), { rewrite })).toEqual({ status: 'allowed', src: '/local.png' });
  });
});

describe('TkxAgentMessage images', () => {
  const msg = (source: ImageSource): Message => ({ role: 'assistant', content: [{ type: 'image', source }] });

  it('does not request a remote image until the user asks', () => {
    const { container } = render(<TkxAgentMessage message={msg(url('https://tracker.example/p.gif'))} />);
    expect(container.querySelector('img')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Load image from tracker.example' }));
    const img = container.querySelector('img')!;
    expect(img.getAttribute('src')).toBe('https://tracker.example/p.gif');
    expect(img.getAttribute('referrerpolicy')).toBe('no-referrer');
  });

  it('renders allowed images immediately with no-referrer', () => {
    const { container } = render(
      <TkxAgentMessage
        message={msg(url('https://cdn.example.com/a.png'))}
        imagePolicy={{ allowedOrigins: ['https://cdn.example.com'] }}
      />,
    );
    const img = container.querySelector('img')!;
    expect(img.getAttribute('src')).toBe('https://cdn.example.com/a.png');
    expect(img.getAttribute('referrerpolicy')).toBe('no-referrer');
  });

  it('shows a labelled placeholder for blocked images', () => {
    const { container } = render(<TkxAgentMessage message={msg(url('javascript:alert(1)'))} />);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByRole('img', { name: /Image blocked/ })).toBeInTheDocument();
  });
});
