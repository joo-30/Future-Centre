import path from 'node:path';
import { chromium } from '@playwright/test';

const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ARTIFACT_DIR =
  'C:/Users/makah/.gemini/antigravity/brain/30b46cbf-5ea9-4306-92a3-e19bc342e32b';

async function main() {
  const browser = await chromium.launch({ executablePath: chromeSystem, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();

  console.log('1. Navigating to login...');
  await page.goto('http://127.0.0.1:5176/login', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);

  const phoneInput = page.locator('input[type="tel"]');
  if ((await phoneInput.count()) > 0) {
    console.log('Filling admin credentials...');
    await phoneInput.fill('01285523418');
    await page.fill('input[type="password"]', 'Admin@123456');
    await page.click('button[type="submit"]');
    await page.waitForTimeout(1500);
  }

  console.log('2. Navigating to /admin/patients?tab=inbody...');
  await page.goto('http://127.0.0.1:5176/admin/patients?tab=inbody', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  console.log('3. Opening modal...');
  const openBtn = page.locator('button:has-text("تسجيل فحص InBody جديد")').first();
  if ((await openBtn.count()) > 0) {
    await openBtn.click();
    await page.waitForTimeout(1000);
  }

  console.log('4. Capturing modal screenshot...');
  const modalDialog = page.locator('dialog.modal').first();
  if ((await modalDialog.count()) > 0) {
    await modalDialog.screenshot({
      path: path.join(ARTIFACT_DIR, 'new_inbody_redesign_modal.png'),
    });
    console.log('Saved new_inbody_redesign_modal.png');
  }

  await page.screenshot({
    path: path.join(ARTIFACT_DIR, 'new_inbody_dashboard_full.png'),
  });
  console.log('Saved new_inbody_dashboard_full.png');

  await browser.close();
}

main().catch(console.error);
