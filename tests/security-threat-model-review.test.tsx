// Regression tests for the defects found in the v5 threat-model review
// (docs/SECURITY-THREAT-MODEL.md, "Review log").

import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ThemeProvider, quantumDark } from '../src/themes';
import { buildTkxCSP, installFrameBuster, installTrustedTypes, isSafeAttrName, sanitizeHTML, sanitizeHref } from '../src/engine/security';
import { TkxModal } from '../src/components/TkxModal';
import { TkxBreadcrumb } from '../src/components/TkxBreadcrumb';
import { TkxAnchor } from '../src/components/TkxAnchor';
import { TkxVideoPlayer } from '../src/components/TkxVideoPlayer';
import { TkxMessageThread } from '../src/components/TkxMessageThread';
import { TkxRichEditor } from '../src/components/TkxRichEditor';
import { TkxFileUpload } from '../src/components/TkxFileUpload';

const W = ({ children }: { children: React.ReactNode }) => <ThemeProvider theme={quantumDark}>{children}</ThemeProvider>;

const UNSAFE = [
  'javascript:alert(1)',
  'java\tscript:alert(1)',
  '\u0001 javascript:alert(1)',
  ' JavaScript:alert(1)',
  'vbscript:msgbox',
  'data:text/html,<script>alert(1)</script>',
  'data:image/svg+xml,<svg onload=alert(1)>',
  'file:///etc/passwd',
  'blob:https://example.com/uuid',
  'ms-msdt:/id PCWDiagnostic',
  'search-ms:query=x',
];

describe('T2: sanitizeHref is an allow-list', () => {
  it.each(UNSAFE)('rejects %j', (url) => expect(sanitizeHref(url)).toBeNull());

  it.each(['https://a.example/x', 'http://a.example', 'mailto:a@b.co', 'tel:+15551234', '/p', './p', '../p', '?q=1', '#f', '//cdn.example/x.png', 'page.html', 'data:image/png;base64,iVBORw0KGgo='])(
    'accepts %j',
    (url) => expect(sanitizeHref(url)).toBe(url),
  );

  it('takes custom schemes and can refuse data images', () => {
    expect(sanitizeHref('sms:+1555', { schemes: ['sms:'] })).toBe('sms:+1555');
    expect(sanitizeHref('https://x', { schemes: ['sms:'] })).toBeNull();
    expect(sanitizeHref('data:image/png;base64,AA', { allowDataImages: false })).toBeNull();
  });
});

describe('T2: components with href props sanitise them', () => {
  it('TkxBreadcrumb renders an unsafe href as text', () => {
    render(<TkxBreadcrumb items={[{ label: 'Bad', href: 'javascript:alert(1)' }, { label: 'Ok', href: '/ok' }, { label: 'Here' }]} />, { wrapper: W });
    expect(screen.getByText('Bad').closest('a')?.getAttribute('href') ?? null).toBeNull();
    expect(screen.getByText('Ok').closest('a')).toHaveAttribute('href', '/ok');
  });

  it('TkxAnchor drops an unsafe href', () => {
    const { container } = render(<TkxAnchor items={[{ title: 'Bad', href: 'javascript:alert(1)' }, { title: 'Ok', href: '#ok' }]} />, { wrapper: W });
    expect(container.querySelector('a[href^="javascript"]')).toBeNull();
    expect(container.querySelector('a[href="#ok"]')).not.toBeNull();
  });

  it('TkxVideoPlayer offers no download link for an unsafe src', () => {
    const { container } = render(<TkxVideoPlayer src="javascript:alert(1)" allowDownload />, { wrapper: W });
    expect(container.querySelector('a[download]')).toBeNull();
    const ok = render(<TkxVideoPlayer src="https://cdn.example/v.mp4" allowDownload />, { wrapper: W });
    expect(ok.container.querySelector('a[download]')).toHaveAttribute('href', 'https://cdn.example/v.mp4');
  });

  it('TkxMessageThread attachment links drop unsafe URLs', () => {
    const { container } = render(
      <TkxMessageThread
        currentUserId="me"
        senders={{ me: { id: 'me', name: 'Me' }, x: { id: 'x', name: 'X' } }}
        messages={[
          {
            id: 'm1',
            senderId: 'x',
            timestamp: new Date(),
            attachments: [
              { id: 'a1', kind: 'file', name: 'report.pdf', url: 'javascript:alert(document.cookie)', mimeType: 'application/pdf' },
              { id: 'a2', kind: 'file', name: 'ok.pdf', url: 'https://files.example/ok.pdf', mimeType: 'application/pdf' },
            ],
          },
        ]}
      />,
      { wrapper: W },
    );
    expect(container.querySelector('a[href^="javascript"]')).toBeNull();
    expect(container.querySelector('a[href="https://files.example/ok.pdf"]')).not.toBeNull();
  });
});

describe('T1: TkxRichEditor sanitiser', () => {
  it('rejects links whose scheme hides a tab (java&#9;script:)', () => {
    render(<TkxRichEditor initialValue={'<a href="java&#9;script:alert(1)">x</a><a href="https://ok.example">y</a>'} />, { wrapper: W });
    const editor = screen.getByRole('textbox');
    const links = editor.querySelectorAll('a');
    expect(links[0].hasAttribute('href')).toBe(false);
    expect(links[1]).toHaveAttribute('href', 'https://ok.example');
  });

  it('parses untrusted HTML in an inert document, never in the live page', () => {
    const desc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML')!;
    const liveAssignments: string[] = [];
    Object.defineProperty(Element.prototype, 'innerHTML', {
      ...desc,
      set(this: Element, v: string) {
        if (this.ownerDocument === document) liveAssignments.push(String(v));
        desc.set!.call(this, v);
      },
    });
    try {
      render(<TkxRichEditor initialValue={'<img src="https://tracker.example/p.gif" onerror="alert(1)">'} />, { wrapper: W });
    } finally {
      Object.defineProperty(Element.prototype, 'innerHTML', desc);
    }
    const img = screen.getByRole('textbox').querySelector('img');
    expect(img?.getAttribute('onerror')).toBeNull();
    // The raw, unsanitised markup never touches the live document.
    expect(liveAssignments.filter((v) => v.includes('onerror'))).toEqual([]);
  });
});

describe('T5: DOM clobbering names are matched case-insensitively', () => {
  it.each(['firstChild', 'ownerDocument', 'parentNode', 'documentElement', 'contentWindow', 'SUBMIT'])('%s is unsafe', (n) =>
    expect(isSafeAttrName(n)).toBe(false),
  );

  it('sanitizeHTML drops clobbering ids but keeps allowed title/target (with rel)', () => {
    const out = sanitizeHTML('<a id="firstChild" title="t" target="_blank" href="https://x.example">a</a>');
    expect(out).not.toContain('firstChild');
    expect(out).toContain('title="t"');
    expect(out).toContain('target="_blank"');
    expect(out).toContain('rel="noopener noreferrer"');
  });
});

describe('T8: TkxFileUpload rejects a file whose content does not match a signed type', () => {
  const upload = async (file: File) => {
    const onError = vi.fn();
    const { container } = render(<TkxFileUpload onError={onError} />, { wrapper: W });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });
    return onError;
  };

  it('a Windows executable renamed to .png', async () => {
    const exe = new File([new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0, 0, 0, 0x04, 0, 0, 0])], 'photo.png', { type: 'image/png' });
    const onError = await upload(exe);
    await waitFor(() => expect(onError).toHaveBeenCalledWith(expect.stringMatching(/does not match its type/)));
  });

  it('accepts a real PNG', async () => {
    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d])], 'ok.png', { type: 'image/png' });
    const onError = await upload(png);
    await new Promise((r) => setTimeout(r, 20));
    expect(onError).not.toHaveBeenCalled();
  });

  it('does not reject unsigned types like video/mp4 just because they are unknown', async () => {
    const mp4 = new File([new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32])], 'v.mp4', { type: 'video/mp4' });
    const onError = await upload(mp4);
    await new Promise((r) => setTimeout(r, 20));
    expect(onError).not.toHaveBeenCalled();
  });
});

describe('T12/T13: buildTkxCSP can enforce Trusted Types', () => {
  it('adds require-trusted-types-for and the tkx policy', () => {
    expect(buildTkxCSP()).not.toContain('trusted-types');
    const csp = buildTkxCSP({ requireTrustedTypes: ['dompurify'] });
    expect(csp).toContain("require-trusted-types-for 'script'");
    expect(csp).toContain('trusted-types tkx dompurify');
  });
});

// ── Controls that had no test before the review ────────────────────────────


describe('T7: clickjacking controls', () => {
  const framed = () => vi.spyOn(window, 'top', 'get').mockReturnValue({} as Window);

  it('installFrameBuster calls the handler only when framed', () => {
    const onDetect = vi.fn();
    installFrameBuster(onDetect);
    expect(onDetect).not.toHaveBeenCalled();
    const spy = framed();
    installFrameBuster(onDetect);
    expect(onDetect).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('TkxModal dispatches tkx:framed-modal when opened inside a frame', () => {
    const spy = framed();
    const seen = vi.fn();
    window.addEventListener('tkx:framed-modal', seen);
    render(<TkxModal isOpen onClose={() => {}} title="Pay">x</TkxModal>, { wrapper: W });
    expect(seen).toHaveBeenCalled();
    window.removeEventListener('tkx:framed-modal', seen);
    spy.mockRestore();
  });
});

describe('T13: installTrustedTypes', () => {
  it('registers a "tkx" policy that sanitises HTML, URLs and forbids scripts', () => {
    const policies: Record<string, { createHTML(s: string): string; createScriptURL(s: string): string; createScript(s: string): string }> = {};
    (window as unknown as { trustedTypes: unknown }).trustedTypes = { createPolicy: (name: string, rules: never) => (policies[name] = rules) };
    try {
      installTrustedTypes();
      const p = policies.tkx;
      expect(p.createHTML('<img src=x onerror=alert(1)>b')).not.toContain('onerror');
      expect(p.createScriptURL('javascript:alert(1)')).toBe('');
      expect(() => p.createScript('alert(1)')).toThrow();
    } finally {
      delete (window as unknown as { trustedTypes?: unknown }).trustedTypes;
    }
  });
});

describe('T9: TkxFileUpload rejects path-traversal file names', () => {
  it.each(['../../etc/passwd.png', '..\\..\\win.ini', 'a\u0000b.png'])('%j', (name) => {
    const onError = vi.fn();
    const { container } = render(<TkxFileUpload onError={onError} />, { wrapper: W });
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [new File(['x'], name, { type: 'image/png' })] } });
    expect(onError).toHaveBeenCalledWith(expect.stringMatching(/forbidden characters/));
  });
});
