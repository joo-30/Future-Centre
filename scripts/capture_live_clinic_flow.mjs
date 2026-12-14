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

  console.log('2. Navigating to /admin/appointments...');
  await page.goto('http://127.0.0.1:5176/admin/appointments', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  console.log('3. Capturing Live Clinic Chamber screenshot...');
  const chamber = page
    .locator('.live-clinic-chamber, .live-all-done-banner, .today-agenda-section')
    .first();
  if ((await chamber.count()) > 0) {
    await chamber.screenshot({
      path: path.join(ARTIFACT_DIR, 'live_clinic_flow_view.png'),
    });
    console.log('Saved live_clinic_flow_view.png');
  }

  await page.screenshot({
    path: path.join(ARTIFACT_DIR, 'admin_appointments_full_page.png'),
  });
  console.log('Saved admin_appointments_full_page.png');

  // Also test clicking the Skip button to capture the skip modal
  const skipBtn = page.locator('.btn-live-skip-next').first();
  if ((await skipBtn.count()) > 0) {
    console.log('4. Clicking Skip button...');
    await skipBtn.click();
    await page.waitForTimeout(700);
    const skipModal = page.locator('dialog.modal').first();
    if ((await skipModal.count()) > 0) {
      await skipModal.screenshot({
        path: path.join(ARTIFACT_DIR, 'skip_modal_view.png'),
      });
      console.log('Saved skip_modal_view.png');
    }
  }

  await browser.close();
}

main().catch(console.error);
