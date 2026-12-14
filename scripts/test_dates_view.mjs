import path from 'node:path';
import { chromium } from '@playwright/test';

const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ARTIFACT_DIR =
  'C:/Users/makah/.gemini/antigravity/brain/30b46cbf-5ea9-4306-92a3-e19bc342e32b';

async function main() {
  const browser = await chromium.launch({ executablePath: chromeSystem, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const page = await context.newPage();

  console.log('1. Logging in...');
  await page.goto('http://127.0.0.1:5176/login', { waitUntil: 'networkidle' });
  const phoneInput = page.locator('input[type="tel"]');
  if ((await phoneInput.count()) > 0) {
    await phoneInput.fill('01285523418');
    await page.fill('input[type="password"]', 'Admin@123456');
    await page.click('button[type="submit"]');
    await page.waitForTimeout(1500);
  }

  // 1. Test Today (24 Nov)
  console.log('2. Navigating to Today...');
  await page.goto('http://127.0.0.1:5176/admin/appointments', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, 'preview_today_view.png') });
  console.log('Saved preview_today_view.png');

  // 2. Test Future Date (26 Nov)
  console.log('3. Clicking Next Day / Choosing 26 Nov...');
  // Click "اختيار يوم" or jump
  const jumpInput = page.locator('.agenda-day-nav-btn.is-calendar-toggle');
  if ((await jumpInput.count()) > 0) {
    await jumpInput.click();
    await page.waitForTimeout(500);
    // Click chip for 26th
    const chip26 = page.locator('.agenda-day-chip').filter({ hasText: '26' }).first();
    if ((await chip26.count()) > 0) {
      await chip26.click();
      await page.waitForTimeout(1500);
    }
  }

  await page.screenshot({ path: path.join(ARTIFACT_DIR, 'preview_future_26_nov_view.png') });
  console.log('Saved preview_future_26_nov_view.png');

  await browser.close();
}

main().catch(console.error);
