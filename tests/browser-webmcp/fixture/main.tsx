// Test fixture for tests/browser-webmcp. Three tools cover the three kinds of
// confirmation the dialog shows: none (read), raw input (requiresConfirmation
// without a description) and a plain-language description (destructive).
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  callAgentTool,
  getAgentHostKind,
  listAgentTools,
  setAgentConfirmTimeout,
  useAgentTool,
  TkxAgentConfirm,
} from '../../../src/webmcp';
import { ThemeProvider } from '../../../src/themes';

const state = { paid: 0, renamed: 0 };

function Tools() {
  useAgentTool({
    name: 'demo.echo',
    title: 'Echo',
    description: 'Echo a short text back to the agent. Changes nothing.',
    effect: 'read',
    inputSchema: { type: 'object', properties: { text: { type: 'string', maxLength: 200 } }, required: ['text'] },
    handler: (input) => ({ summary: `echo: ${input.text as string}` }),
  });
  useAgentTool({
    name: 'demo.pay',
    title: 'Pay invoice',
    description: 'Pay an invoice with the saved card. Cannot be undone.',
    effect: 'destructive',
    inputSchema: {
      type: 'object',
      properties: { amount: { type: 'number', minimum: 0.01 }, payee: { type: 'string', maxLength: 80 } },
      required: ['amount', 'payee'],
    },
    describeCall: (input) => `Pay €${(input.amount as number).toFixed(2)} to ${input.payee as string}`,
    handler: () => {
      state.paid += 1;
      return { summary: 'Paid.' };
    },
  });
  useAgentTool({
    name: 'demo.rename',
    description: 'Rename the current project. The old name is kept in history.',
    requiresConfirmation: true,
    inputSchema: { type: 'object', properties: { name: { type: 'string', maxLength: 80 } }, required: ['name'] },
    handler: () => {
      state.renamed += 1;
      return { summary: 'Renamed.' };
    },
  });
  return null;
}

function App() {
  const [toolsOn, setToolsOn] = useState(true);
  return (
    <ThemeProvider mode="light">
      <main>
        <h1>WebMCP test fixture</h1>
        <label>
          Notes <input data-testid="notes" />
        </label>
        <button type="button" data-testid="toggle-tools" onClick={() => setToolsOn((v) => !v)}>
          {toolsOn ? 'Remove tools' : 'Add tools'}
        </button>
        {toolsOn && <Tools />}
        <TkxAgentConfirm />
      </main>
    </ThemeProvider>
  );
}

// What the specs drive from page.evaluate().
const calls: Record<string, AbortController> = {};
Object.assign(window, {
  __tkx: {
    state,
    getAgentHostKind,
    listAgentTools,
    setAgentConfirmTimeout,
    /** Start a call and keep its outcome on window, so a spec can await it later. */
    start(id: string, name: string, input: Record<string, unknown>) {
      calls[id] = new AbortController();
      const w = window as unknown as { __results: Record<string, unknown> };
      w.__results ??= {};
      void callAgentTool(name, input, 'direct', { signal: calls[id].signal }).then((o) => {
        w.__results[id] = o;
      });
    },
    cancel(id: string) {
      calls[id]?.abort();
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
