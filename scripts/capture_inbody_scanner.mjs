import path from 'node:path';
import { chromium } from '@playwright/test';

const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ARTIFACT_DIR =
  'C:/Users/makah/.gemini/antigravity/brain/5c86694a-9ca7-4aa3-b3ca-10208304eaeb';

async function main() {
  const browser = await chromium.launch({ executablePath: chromeSystem, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  const page = await context.newPage();

  console.log('1. Navigating to login...');
  await page.goto('http://127.0.0.1:5176/login', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);

  const phoneInput = page.locator('input[type="tel"]');
  if ((await phoneInput.count()) > 0) {
    console.log('Filling admin credentials (01285523418)...');
    await phoneInput.fill('01285523418');
    await page.fill('input[type="password"]', 'Admin@123456');
    await page.click('button[type="submit"]');
    await page.waitForTimeout(1500);
  }

  console.log('Post-login URL:', page.url());

  console.log('2. Navigating to /admin/patients?tab=inbody...');
  await page.goto('http://127.0.0.1:5176/admin/patients?tab=inbody', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  console.log('3. Clicking "تسجيل فحص InBody جديد"...');
  const openBtn = page.locator('button:has-text("تسجيل فحص InBody جديد")').first();
  if ((await openBtn.count()) > 0) {
    await openBtn.click();
    await page.waitForTimeout(1200);
    console.log('Modal opened!');
  } else {
    console.log('Button not found directly, checking for any button...');
    const anyBtn = page.locator('button:has-text("InBody")').first();
    if ((await anyBtn.count()) > 0) {
      await anyBtn.click();
      await page.waitForTimeout(1200);
    }
  }

  console.log('4. Taking modal screenshots...');
  const modal = page.locator('.modal-content, .inbody-editor-form').first();
  if ((await modal.count()) > 0) {
    await modal.screenshot({
      path: path.join(ARTIFACT_DIR, 'inbody_scanner_modal_real.png'),
    });
    console.log('Saved inbody_scanner_modal_real.png');
  }

  await page.screenshot({
    path: path.join(ARTIFACT_DIR, 'inbody_dashboard_full_real.png'),
  });
  console.log('Saved inbody_dashboard_full_real.png');

  // Also click "لصق نص / QR" to show the smart paste box
  const pasteBtn = page.locator('button:has-text("لصق نص / QR")').first();
  if ((await pasteBtn.count()) > 0) {
    await pasteBtn.click();
    await page.waitForTimeout(500);
    if ((await modal.count()) > 0) {
      await modal.screenshot({
        path: path.join(ARTIFACT_DIR, 'inbody_scanner_paste_box_real.png'),
      });
      console.log('Saved inbody_scanner_paste_box_real.png');
    }
  }

  await browser.close();
  console.log('Done successfully!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
