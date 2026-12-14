import path from 'node:path';
import { chromium } from '@playwright/test';

const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ARTIFACT_DIR =
  'C:/Users/makah/.gemini/antigravity/brain/30b46cbf-5ea9-4306-92a3-e19bc342e32b';

async function main() {
  const browser = await chromium.launch({ executablePath: chromeSystem, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
  const page = await context.newPage();

  await page.goto('http://127.0.0.1:5176/login', { waitUntil: 'networkidle' });
  const phoneInput = page.locator('input[type="tel"]');
  if ((await phoneInput.count()) > 0) {
    await phoneInput.fill('01285523418');
    await page.fill('input[type="password"]', 'Admin@123456');
    await page.click('button[type="submit"]');
    await page.waitForTimeout(1500);
  }

  await page.goto('http://127.0.0.1:5176/admin/patients?tab=inbody', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  const openBtn = page.locator('button:has-text("تسجيل فحص InBody جديد")').first();
  if ((await openBtn.count()) > 0) {
    await openBtn.click();
    await page.waitForTimeout(1000);
  }

  const modalDialog = page.locator('dialog.modal').first();
  if ((await modalDialog.count()) > 0) {
    // Scroll to bottom of modal
    await modalDialog.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await page.waitForTimeout(500);
    await modalDialog.screenshot({
      path: path.join(ARTIFACT_DIR, 'new_inbody_redesign_bottom.png'),
    });
    console.log('Saved new_inbody_redesign_bottom.png');
  }

  await browser.close();
}

main().catch(console.error);
