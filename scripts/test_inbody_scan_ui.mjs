import { chromium } from '@playwright/test';

const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function testScanUI() {
  console.log('Testing InBody Scan in Admin UI...');
  const browser = await chromium.launch({ executablePath: chromeSystem, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // 1. Login
  await page.goto('http://localhost:5176/login', { waitUntil: 'networkidle' });
  await page.fill('input[name="phone"]', '01099000111');
  await page.fill('input[name="password"]', 'Rana@2026');
  await page.click('button[type="submit"]');
  await page.waitForURL('**/admin**', { timeout: 10000 });

  // 2. Open InBody modal from patients or direct
  await page.goto('http://localhost:5176/admin/patients', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  // Click "فحص InBody جديد" or open inbody modal
  const newInbodyBtn = page
    .locator('button:has-text("تسجيل فحص InBody"), button:has-text("فحص InBody")')
    .first();
  if ((await newInbodyBtn.count()) > 0) {
    await newInbodyBtn.click();
    await page.waitForTimeout(1500);

    // Verify modal is open
    const modalTitle = page.locator('.inbody-ai-title');
    console.log('InBody Modal open:', await modalTitle.isVisible());
  }

  await browser.close();
}

testScanUI().catch(console.error);
