import { test, expect, type Page } from '@playwright/test';

// The bridge against the browser's own WebMCP implementation (Chromium with
// --enable-features=WebMCP), driven from the agent's side: the tools are
// listed and executed through the browser API, not through tekivex-ui.
//
// Browsers have shipped different shapes of the API (see "WebMCP host
// surface" in src/webmcp/registry.ts). Each test records which one it found,
// and skips, with the reason, when this build has no agent-side API to drive.

interface AgentSide {
  api: 'document.modelContext' | 'navigator.modelContextTesting' | null;
  host: string | null;
}

async function detect(page: Page): Promise<AgentSide> {
  return page.evaluate(() => {
    const d = (document as any).modelContext;
    const t = (navigator as any).modelContextTesting;
    const api =
      d && typeof d.getTools === 'function' && typeof d.executeTool === 'function'
        ? 'document.modelContext'
        : t && typeof t.listTools === 'function' && typeof t.executeTool === 'function'
          ? 'navigator.modelContextTesting'
          : null;
    return { api, host: (window as any).__tkx.getAgentHostKind() } as const;
  });
}

/** List tools through the browser, as an agent would. */
async function listTools(page: Page) {
  return page.evaluate(async () => {
    const d = (document as any).modelContext;
    if (d?.getTools) {
      const tools = await d.getTools();
      return tools.map((t: any) => ({ name: t.name, title: t.title, annotations: t.annotations ?? null }));
    }
    const tools = await (navigator as any).modelContextTesting.listTools();
    return tools.map((t: any) => ({ name: t.name, title: t.title ?? null, annotations: t.annotations ?? null }));
  });
}

/** Execute through the browser. Resolves with the JSON the agent receives, or the error it sees. */
async function execute(page: Page, name: string, input: Record<string, unknown>, id?: string) {
  return page.evaluate(
    async ([n, inp, callId]) => {
      const w = window as any;
      const d = (document as any).modelContext;
      try {
        if (d?.getTools) {
          const tool = (await d.getTools()).find((t: any) => t.name === n);
          const ac = new AbortController();
          if (callId) (w.__agentCalls ??= {})[callId] = ac;
          return { ok: true, value: JSON.parse(await d.executeTool(tool, inp, { signal: ac.signal })) };
        }
        const out = await (navigator as any).modelContextTesting.executeTool(n, JSON.stringify(inp));
        return { ok: true, value: typeof out === 'string' ? JSON.parse(out) : out };
      } catch (e: any) {
        return { ok: false, error: `${e?.name}: ${e?.message}` };
      }
    },
    [name, input, id ?? null] as const,
  );
}

let side: AgentSide;

test.beforeEach(async ({ page, browser, browserName }) => {
  test.info().annotations.push({ type: 'browser', description: `${browserName} ${browser.version()}` });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'WebMCP test fixture' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).__tkx.listAgentTools().length)).toBe(3);
  side = await detect(page);
  // browser.version(), not the user agent: Playwright's device profiles fix
  // the user-agent string, whatever the real build is.
  const version = `Chromium ${browser.version()}`;
  test.info().annotations.push({
    type: 'webmcp-host',
    description: `page API ${side.host ?? 'none'}, agent API ${side.api ?? 'none'}`,
  });
  test.skip(side.host === null, `${version} exposes no WebMCP API with --enable-features=WebMCP`);
  test.skip(side.api === null, `${version} has no agent-side API (getTools / listTools) to drive`);
});

test('@compat:native-register tools are listed by the browser with their annotations', async ({ page }) => {
  await expect.poll(async () => (await listTools(page)).map((t: any) => t.name).sort()).toEqual(['demo.echo', 'demo.pay', 'demo.rename']);
  const tools = await listTools(page);
  const byName = Object.fromEntries(tools.map((t: any) => [t.name, t]));
  if (byName['demo.echo'].annotations) {
    expect(byName['demo.echo'].annotations).toMatchObject({ readOnlyHint: true });
    expect(byName['demo.pay'].annotations).toMatchObject({ consequentialHint: true });
  }
});

test('@compat:native-execute a call through the browser runs the handler and returns JSON', async ({ page }) => {
  const out = await execute(page, 'demo.echo', { text: 'hello' });
  expect(out.ok).toBe(true);
  if (side.host === 'navigator-model-context') expect(out.value).toMatchObject({ summary: 'echo: hello' });
  else expect(out.value).toEqual({ ok: true, summary: 'echo: hello' });
});

test('@compat:native-refusal a refusal reaches the agent with its reason', async ({ page }) => {
  test.skip(side.host === 'navigator-model-context', 'the early-preview bridge reports refusals as a thrown error');
  const out = await execute(page, 'demo.echo', {});
  expect(out).toMatchObject({ ok: true, value: { ok: false, error: 'invalid_input' } });
});

test('@compat:native-confirm a destructive call waits for the person, then runs', async ({ page }) => {
  const pending = execute(page, 'demo.pay', { amount: 9, payee: 'Native' });
  const dialog = page.getByRole('dialog', { name: 'An AI agent wants to act on this page' });
  await expect(dialog.getByText('Pay €9.00 to Native')).toBeVisible();
  await page.getByRole('button', { name: 'Allow' }).click();
  const out = await pending;
  expect(out.ok).toBe(true);
  expect(await page.evaluate(() => (window as any).__tkx.state.paid)).toBe(1);
});

test('@compat:native-cancel the agent cancelling withdraws the confirmation', async ({ page }) => {
  test.skip(side.api !== 'document.modelContext', 'this agent API takes no AbortSignal');
  const pending = execute(page, 'demo.pay', { amount: 10, payee: 'Cancelled' }, 'c1');
  const dialog = page.getByRole('dialog', { name: 'An AI agent wants to act on this page' });
  await expect(dialog).toBeVisible();
  await page.evaluate(() => (window as any).__agentCalls.c1.abort());
  const out = await pending;
  expect(out.ok).toBe(false);
  expect(out.error).toMatch(/^AbortError/);
  await expect(dialog).toBeHidden();
  expect(await page.evaluate(() => (window as any).__tkx.state.paid)).toBe(0);
});

test('@compat:native-unregister unmounting removes the tools from the browser, remounting restores them', async ({ page }) => {
  await page.getByTestId('toggle-tools').click();
  await expect.poll(async () => (await listTools(page)).length).toBe(0);
  await page.getByTestId('toggle-tools').click();
  await expect.poll(async () => (await listTools(page)).length).toBe(3);
});
