import '@testing-library/jest-dom';
import { __setReact18WarningShown } from '../src/engine/reactVersion';

// The React 18 CI leg would otherwise log the one-time "React 18 support ends
// in 6.0" warning in every test file. tests/reactVersion.test.tsx covers it.
__setReact18WarningShown(true);

// The DOM stubs need a DOM. Server-rendering tests run in Node
// (`// @vitest-environment node`) and must not see one.
if (typeof window !== 'undefined') {
  await import('./setup-dom');
}
