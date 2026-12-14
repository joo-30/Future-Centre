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

  console.log('2. Navigating to Today appointments...');
  await page.goto('http://127.0.0.1:5176/admin/appointments', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  // Take screenshot of newly seeded queue
  await page.screenshot({ path: path.join(ARTIFACT_DIR, 'new_seeded_queue_today.png') });
  console.log('Saved new_seeded_queue_today.png');

  // Test Analytics link navigation
  console.log('3. Navigating to /admin/analytics (testing route)...');
  await page.goto('http://127.0.0.1:5176/admin/analytics', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(ARTIFACT_DIR, 'analytics_page_verified.png') });
  console.log('Saved analytics_page_verified.png');

  await browser.close();
}

main().catch(console.error);
