import { version } from 'react';

/**
 * Major version of the React the app is running, e.g. 18 or 19.
 *
 * This is the single place 5.x code decides between React 18 and React 19
 * behaviour, so that 6.0 can delete every React 18 branch by removing this
 * module's callers.
 */
export const REACT_MAJOR: number = Number.parseInt(version, 10);

/** True on React 19 and later. */
export function isReact19OrLater(major: number = REACT_MAJOR): boolean {
  return major >= 19;
}

let shown = false;

/**
 * Logs a one-time development warning when the app runs React 18, since
 * tekivex-ui 6.0 requires React 19. Called from `ThemeProvider` and
 * `useTheme`, which nearly every component uses, so an app sees it once per
 * session. Production builds never warn.
 */
export function warnIfReact18(major: number = REACT_MAJOR): void {
  if (shown) return;
  shown = true;
  if (isReact19OrLater(major)) return;
  // Bundlers replace process.env.NODE_ENV; the globalThis cast avoids needing
  // @types/node in a browser library.
  const proc = (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process;
  if (proc?.env?.NODE_ENV === 'production') return;
  // eslint-disable-next-line no-console
  console.warn(
    `[tekivex-ui] React ${major} support ends in 6.0 (planned March 2027), which requires React 19. See docs/migrations/v5-to-v6.md`,
  );
}

/** Test-only: `shown = false` lets a test observe the warning; `true` silences it. */
export function __setReact18WarningShown(value: boolean): void {
  shown = value;
}
