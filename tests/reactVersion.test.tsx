import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { version } from 'react';
import {
  REACT_MAJOR,
  isReact19OrLater,
  warnIfReact18,
  __setReact18WarningShown,
} from '../src/engine/reactVersion';
import { ThemeProvider } from '../src/themes';

describe('React version helper and React 18 warning', () => {
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    __setReact18WarningShown(false);
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    warn.mockRestore();
    vi.unstubAllEnvs();
    __setReact18WarningShown(true);
  });

  it('reads the major version of the running React', () => {
    expect(REACT_MAJOR).toBe(Number(version.split('.')[0]));
    expect(isReact19OrLater(18)).toBe(false);
    expect(isReact19OrLater(19)).toBe(true);
    expect(isReact19OrLater(20)).toBe(true);
  });

  it('warns once on React 18, pointing to the 6.0 migration guide', () => {
    warnIfReact18(18);
    warnIfReact18(18);
    expect(warn).toHaveBeenCalledTimes(1);
    const message = String(warn.mock.calls[0][0]);
    expect(message).toMatch(/React 18 support ends in 6\.0/);
    expect(message).toMatch(/requires React 19/);
    expect(message).toMatch(/v5-to-v6\.md/);
  });

  it('does not warn on React 19', () => {
    warnIfReact18(19);
    expect(warn).not.toHaveBeenCalled();
  });

  it('does not warn in production builds', () => {
    vi.stubEnv('NODE_ENV', 'production');
    warnIfReact18(18);
    expect(warn).not.toHaveBeenCalled();
  });

  it('ThemeProvider checks the running React version (warns only on React 18)', () => {
    render(<ThemeProvider><span>x</span></ThemeProvider>);
    render(<ThemeProvider><span>y</span></ThemeProvider>);
    expect(warn.mock.calls.filter((c: unknown[]) => String(c[0]).includes('React 18 support ends'))).toHaveLength(
      REACT_MAJOR < 19 ? 1 : 0,
    );
  });
});
