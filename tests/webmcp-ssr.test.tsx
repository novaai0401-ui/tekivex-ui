// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';

// Sprint 3 of docs/webmcp-hardening-plan.md: importing and server-rendering
// tekivex-ui/webmcp in a plain Node environment, as Next.js and other SSR
// frameworks do, with no window, document or navigator.

describe('C5: tekivex-ui/webmcp on the server', () => {
  it('has no browser globals here', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof document).toBe('undefined');
  });

  it('imports and server-renders every binding without touching the DOM', async () => {
    const webmcp = await import('../src/webmcp');
    const { TkxForm, TkxFormField, useTkxForm } = await import('../src/components/TkxForm');
    const { ThemeProvider, quantumDark } = await import('../src/themes');
    function App() {
      const form = useTkxForm();
      webmcp.useAgentTool({
        name: 'ssr.echo',
        description: 'Echo, rendered on the server to prove nothing runs there.',
        inputSchema: { type: 'object' },
        handler: () => ({ summary: 'ok' }),
      });
      webmcp.useFormAgentTool(form, {
        namespace: 'ssr',
        purpose: 'A form rendered on the server.',
        fields: [{ name: 'email', description: 'Email address' }],
      });
      const manifest = webmcp.useAgentToolManifest();
      return (
        <ThemeProvider theme={quantumDark}>
          <webmcp.TkxAgentConfirm />
          <p>{`${manifest.tools.length} tools`}</p>
          <TkxForm form={form}>
            <TkxFormField name="email" label="Email">
              <input />
            </TkxFormField>
          </TkxForm>
        </ThemeProvider>
      );
    }
    const html = renderToString(<App />);
    expect(html).toContain('0 tools');
    expect(webmcp.listAgentTools()).toEqual([]);
    expect(webmcp.isWebMcpSupported()).toBe(false);
    expect(webmcp.refreshAgentHost()).toBeNull();
  });

  it('registering directly on the server works without a DOM, and publishes nowhere', async () => {
    const webmcp = await import('../src/webmcp');
    const off = webmcp.registerAgentTool({
      name: 'ssr.direct',
      description: 'Registered in Node to prove the registry needs no DOM.',
      inputSchema: { type: 'object' },
      handler: () => ({ summary: 'ran' }),
    });
    expect((await webmcp.callAgentTool('ssr.direct', {})).ok).toBe(true);
    off();
    expect(webmcp.listAgentTools()).toEqual([]);
  });
});
