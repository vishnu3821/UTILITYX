import { expect, test } from '@playwright/test';

/**
 * End-to-end smoke tests for UTILITYX.
 * Run with: npm run build && npm run start, then `npm run test:e2e` (needs Playwright browsers: npx playwright install chromium).
 * These tests create real accounts in the configured database with unique emails.
 */

const email = `e2e-${Date.now()}@example.com`;
const password = 'TestPass12345!';

test('landing page renders hero and sections', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/tool/i);
  await expect(page.getByText('One Platform.', { exact: false }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: /sign up|get started|create/i }).first()).toBeVisible();
});

test('guests can browse tools but cannot use them', async ({ page }) => {
  await page.goto('/tools');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('All tools');
  await page.goto('/tools/word-counter');
  await expect(page.getByText('Sign in to use Word Counter')).toBeVisible();
});

test('protected APIs reject guests', async ({ request }) => {
  const res = await request.get('/api/v1/favorites');
  expect(res.status()).toBe(401);
  const admin = await request.get('/api/v1/admin/stats');
  expect([401, 403]).toContain(admin.status());
});

test('signup → use a tool → record history', async ({ page, request }) => {
  await page.goto('/signup');
  await page.getByLabel('Full name').fill('E2E Tester');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: /create free account/i }).click();

  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });

  // Use a client-side tool.
  await page.goto('/tools/word-counter');
  const input = page.locator('textarea').first();
  await input.fill('one two three four five');
  await page.getByRole('button', { name: /count/i }).first().click();
  await expect(page.getByText('5', { exact: false }).first()).toBeVisible({ timeout: 10_000 });

  // Save a result through the API with the browser session.
  const cookie = (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join('; ');
  const fav = await request.post('/api/v1/favorites', { headers: { Cookie: cookie }, data: { toolId: 'word-counter' } });
  expect(fav.ok()).toBeTruthy();
  const hist = await request.post('/api/v1/history', { headers: { Cookie: cookie }, data: { toolId: 'word-counter', summary: 'E2E run', status: 'success' } });
  expect(hist.status()).toBe(201);
});

test('login with wrong password shows an error', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill('wrong-password-1');
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page.getByText('Invalid email or password.')).toBeVisible();
});
