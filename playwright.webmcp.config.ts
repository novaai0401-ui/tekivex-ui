import { defineConfig, devices } from '@playwright/test';

// ─────────────────────────────────────────────────────────────────────────────
// Real-browser tests for tekivex-ui/webmcp (Sprint 3 of
// docs/webmcp-hardening-plan.md).
//
//   chromium / firefox / webkit  the confirmation dialog: keyboard, focus,
//                                accessibility tree, axe, expiry, cancel
//   chromium-webmcp              Chromium with --enable-features=WebMCP: the
//                                bridge against the browser's own API, driven
//                                from the agent's side
//
// The JSON report feeds scripts/webmcp-compat.mjs, which writes the
// compatibility table in docs/WEBMCP.md (and checks it in CI).
//
// Run:
//   npx playwright test -c playwright.webmcp.config.ts
//   node scripts/webmcp-compat.mjs          # rewrite the table
//   node scripts/webmcp-compat.mjs --check  # fail if the table is stale
//
// TKX_PW_CHROMIUM / TKX_PW_FIREFOX / TKX_PW_WEBKIT point at a preinstalled
// browser, as in playwright.browser.config.ts.
// ─────────────────────────────────────────────────────────────────────────────

const exe = (envName: string, args: string[] = []) => ({
  launchOptions: {
    ...(process.env[envName] ? { executablePath: process.env[envName] } : {}),
    ...(args.length ? { args } : {}),
  },
});

export default defineConfig({
  testDir: './tests/browser-webmcp',
  outputDir: './playwright-report/webmcp-results',
  fullyParallel: true,
  timeout: 30_000,
  workers: process.env.CI ? 2 : 4,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ['list'],
    ['json', { outputFile: 'playwright-report/webmcp/results.json' }],
  ],
  use: {
    baseURL: 'http://localhost:5175',
    trace: 'retain-on-failure',
    viewport: { width: 1280, height: 900 },
  },
  webServer: {
    command: 'npx vite --config tests/browser-webmcp/vite.config.ts',
    port: 5175,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
  projects: [
    { name: 'chromium', testMatch: /confirm\.spec\.ts/, use: { ...devices['Desktop Chrome'], ...exe('TKX_PW_CHROMIUM') } },
    { name: 'firefox', testMatch: /confirm\.spec\.ts/, use: { ...devices['Desktop Firefox'], ...exe('TKX_PW_FIREFOX') } },
    { name: 'webkit', testMatch: /confirm\.spec\.ts/, use: { ...devices['Desktop Safari'], ...exe('TKX_PW_WEBKIT') } },
    {
      name: 'chromium-webmcp',
      testMatch: /native\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], ...exe('TKX_PW_CHROMIUM', ['--enable-features=WebMCP']) },
    },
  ],
});
