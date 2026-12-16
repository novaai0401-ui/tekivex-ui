import { test, expect, type Page } from '@playwright/test';
import { expectNoSeriousViolations, expectFocusTrapped, focusIsWithin } from '../browser/helpers';

// TkxAgentConfirm in real browsers (Chromium, Firefox, WebKit): what a
// keyboard and screen-reader user meets when an agent asks to act. The
// accessibility-tree checks read what assistive technology is given; they do
// not drive a screen reader. Titles carry a `@compat:` id that
// scripts/webmcp-compat.mjs turns into a row of the compatibility table.

const TITLE = 'An AI agent wants to act on this page';

async function start(page: Page, id: string, name: string, input: Record<string, unknown>) {
  await page.evaluate(([i, n, inp]) => (window as any).__tkx.start(i, n, inp), [id, name, input] as const);
}

async function result(page: Page, id: string) {
  await expect.poll(() => page.evaluate((i) => (window as any).__results?.[i] ?? null, id)).not.toBeNull();
  return page.evaluate((i) => (window as any).__results[i], id);
}

const dialogOf = (page: Page) => page.getByRole('dialog', { name: TITLE });

test.beforeEach(async ({ page, browser, browserName }) => {
  test.info().annotations.push({ type: 'browser', description: `${browserName} ${browser.version()}` });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'WebMCP test fixture' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).__tkx.listAgentTools().length)).toBe(3);
});

test('@compat:dialog-semantics the dialog is a named modal with the call described in text', async ({ page }) => {
  await start(page, 'a', 'demo.pay', { amount: 120, payee: 'ACME Ltd' });
  const dialog = dialogOf(page);
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  // What assistive technology is given, in reading order.
  await expect(dialog).toMatchAriaSnapshot(`
    - heading "An AI agent wants to act on this page" [level=2]
    - button "Close"
    - paragraph: Pay €120.00 to ACME Ltd
    - paragraph: This action cannot be undone.
    - strong: "Action:"
    - code: demo.pay
    - text: Pay an invoice with the saved card. Cannot be undone.
    - group: Technical details
    - button "Deny"
    - button "Allow"
  `);
  await page.getByRole('button', { name: 'Deny' }).click();
  expect((await result(page, 'a')).error).toBe('confirmation_denied');
});

test('@compat:dialog-axe no serious or critical axe violations in the open dialog', async ({ page }) => {
  await start(page, 'a', 'demo.pay', { amount: 5, payee: 'B' });
  await expect(dialogOf(page)).toBeVisible();
  await expectNoSeriousViolations(page, { include: '[role="dialog"]' });
  await start(page, 'b', 'demo.rename', { name: 'Apollo' });
  await page.getByRole('button', { name: 'Deny' }).click();
  // The second request (raw input, no description) is shown next.
  await expect(dialogOf(page).getByText('"name": "Apollo"')).toBeVisible();
  await expectNoSeriousViolations(page, { include: '[role="dialog"]' });
});

test('@compat:dialog-focus focus moves in, is trapped, and returns on Escape (which denies)', async ({ page }) => {
  const notes = page.getByTestId('notes');
  await notes.focus();
  await start(page, 'a', 'demo.pay', { amount: 1, payee: 'C' });
  const dialog = dialogOf(page);
  await expect(dialog).toBeVisible();
  await expect.poll(() => focusIsWithin(dialog)).toBe(true);
  await expectFocusTrapped(page, dialog, 8);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(notes).toBeFocused();
  expect((await result(page, 'a')).error).toBe('confirmation_denied');
  expect(await page.evaluate(() => (window as any).__tkx.state.paid)).toBe(0);
});

test('@compat:dialog-keyboard-approve Allow is reachable and operable with the keyboard', async ({ page }) => {
  await start(page, 'a', 'demo.pay', { amount: 2, payee: 'D' });
  const allow = page.getByRole('button', { name: 'Allow' });
  await expect(allow).toBeVisible();
  // Tab until Allow has focus; the trap keeps this inside the dialog.
  for (let i = 0; i < 10 && !(await allow.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press('Tab');
  }
  await expect(allow).toBeFocused();
  await page.keyboard.press('Enter');
  expect(await result(page, 'a')).toMatchObject({ ok: true, result: { summary: 'Paid.' } });
  expect(await page.evaluate(() => (window as any).__tkx.state.paid)).toBe(1);
});

test('@compat:dialog-details the technical details open from the keyboard', async ({ page }) => {
  await start(page, 'a', 'demo.pay', { amount: 3, payee: 'E' });
  const summary = page.getByText('Technical details');
  await expect(summary).toBeVisible();
  const json = dialogOf(page).locator('pre');
  await expect(json).toBeHidden();
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(json).toBeVisible();
  await expect(json).toContainText('"payee": "E"');
  await page.keyboard.press('Escape');
  expect((await result(page, 'a')).error).toBe('confirmation_denied');
});

test('@compat:dialog-queue requests are asked one at a time, in order', async ({ page }) => {
  await start(page, 'a', 'demo.pay', { amount: 4, payee: 'First' });
  await start(page, 'b', 'demo.pay', { amount: 5, payee: 'Second' });
  await expect(dialogOf(page).getByText('Pay €4.00 to First')).toBeVisible();
  await page.getByRole('button', { name: 'Allow' }).click();
  await expect(dialogOf(page).getByText('Pay €5.00 to Second')).toBeVisible();
  await page.getByRole('button', { name: 'Deny' }).click();
  expect((await result(page, 'a')).ok).toBe(true);
  expect((await result(page, 'b')).error).toBe('confirmation_denied');
  await expect(dialogOf(page)).toBeHidden();
});

test('@compat:dialog-expiry an unanswered request expires and the dialog closes', async ({ page }) => {
  await page.evaluate(() => (window as any).__tkx.setAgentConfirmTimeout(800));
  const notes = page.getByTestId('notes');
  await notes.focus();
  await start(page, 'a', 'demo.pay', { amount: 6, payee: 'F' });
  await expect(dialogOf(page)).toBeVisible();
  expect((await result(page, 'a')).error).toBe('confirmation_expired');
  await expect(dialogOf(page)).toBeHidden();
  await expect(notes).toBeFocused();
});

test('@compat:dialog-cancel a call the agent cancels is withdrawn from the dialog', async ({ page }) => {
  await start(page, 'a', 'demo.pay', { amount: 7, payee: 'G' });
  await expect(dialogOf(page)).toBeVisible();
  await page.evaluate(() => (window as any).__tkx.cancel('a'));
  expect((await result(page, 'a')).error).toBe('cancelled');
  await expect(dialogOf(page)).toBeHidden();
  expect(await page.evaluate(() => (window as any).__tkx.state.paid)).toBe(0);
});
