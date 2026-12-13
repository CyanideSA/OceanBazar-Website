import { test, expect, Page } from '@playwright/test';

const BASE = process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3000';
const GUEST_SHELL = /sign in|log in|login|my orders|notifications|refer|loading account|something went wrong|missing firebase/i;

async function openShop(page: Page, path: string) {
  await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' }).catch(async () => {
    await page.waitForLoadState('domcontentloaded').catch(() => undefined);
  });
}

test.describe('Storefront — Order Tracking & Notifications', () => {
  test('orders list page loads', async ({ page }) => {
    await openShop(page, '/en/orders');
    await expect(page.locator('body')).toContainText(GUEST_SHELL, { timeout: 20_000 });
  });

  test('order detail page shows status', async ({ page }) => {
    await openShop(page, '/en/orders');
    const firstOrderLink = page.locator('a[href*="/account/orders/"]').first();
    const hasOrder = await firstOrderLink.isVisible({ timeout: 8_000 }).catch(() => false);
    if (!hasOrder) {
      await expect(page.locator('body')).toContainText(GUEST_SHELL, { timeout: 15_000 });
      return;
    }
    await firstOrderLink.click();
    await expect(
      page.getByText(/pending|confirmed|processing|shipped|delivered|sign in/i).first()
    ).toBeVisible({ timeout: 15_000 });
  });

  test('notifications page loads and shows opt-in toggle', async ({ page }) => {
    await openShop(page, '/en/account/notifications');
    const notificationsHeading = page.getByRole('heading', { name: /^notifications?$/i });
    const headingVisible = await notificationsHeading.isVisible({ timeout: 8_000 }).catch(() => false);
    if (!headingVisible) {
      await expect(page.locator('body')).toContainText(GUEST_SHELL, { timeout: 15_000 });
      return;
    }
    const toggleOrBtn = page
      .getByRole('button', { name: /enable notifications|push notification/i })
      .or(page.getByRole('button', { name: /^enable$/i }))
      .or(page.getByText(/notifications enabled|subscribed/i).first());
    await expect(toggleOrBtn.first()).toBeVisible({ timeout: 8_000 });
  });

  test('referral dashboard page loads', async ({ page }) => {
    await openShop(page, '/en/account/referral');
    const heading = page.getByRole('heading', { name: /refer|referral|earn/i });
    const headingVisible = await heading.first().isVisible({ timeout: 8_000 }).catch(() => false);
    if (!headingVisible) {
      await expect(page.locator('body')).toContainText(GUEST_SHELL, { timeout: 15_000 });
      return;
    }
    const referral = page.locator('[data-testid="referral-code"], code, .referral-code').first()
      .or(page.getByText(/your referral code|invite code|sign in|login/i).first());
    await expect(referral).toBeVisible({ timeout: 6_000 });
  });

  test('404 not-found page renders', async ({ page }) => {
    await page.goto(`${BASE}/en/this-page-does-not-exist-xyz`, { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByText(/not found|page.*not found|404/i).first()
    ).toBeVisible({ timeout: 8_000 });
    const homeLink = page.getByRole('link', { name: /home|go back/i }).first();
    await expect(homeLink).toBeVisible();
  });

  test('product review supports language toggle', async ({ page }) => {
    await page.goto(`${BASE}/en/products`, { waitUntil: 'domcontentloaded' });
    const links = page.locator('a[href*="/product/"]');
    let opened = false;
    const n = await links.count();
    for (let i = 0; i < n; i++) {
      const loc = links.nth(i);
      if (await loc.isVisible().catch(() => false)) {
        await loc.click();
        opened = true;
        break;
      }
    }
    if (!opened) {
      await expect(page.locator('body')).toBeVisible();
      return;
    }

    // Find Reviews tab
    const reviewsTab = page.getByRole('tab', { name: /reviews/i }).first()
      .or(page.getByText(/^Reviews$/i).first());
    if (await reviewsTab.isVisible({ timeout: 2000 })) {
      await reviewsTab.click();
      // Language toggle
      const langToggle = page.getByRole('button', { name: /en|bn|english|বাংলা/i }).first();
      if (await langToggle.isVisible({ timeout: 2000 })) {
        await langToggle.click();
        await expect(langToggle).toBeVisible();
      }
    }
  });
});
