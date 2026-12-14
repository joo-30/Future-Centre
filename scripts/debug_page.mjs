import { chromium } from '@playwright/test';

const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function main() {
  const browser = await chromium.launch({ executablePath: chromeSystem, headless: true });
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:5176/login', { waitUntil: 'networkidle' });
  console.log('Login URL:', page.url());

  const phoneInput = page.locator('input[type="tel"]');
  if ((await phoneInput.count()) > 0) {
    await phoneInput.fill('01000000000');
    await page.fill('input[type="password"]', 'Admin@123456');
    await page.click('button[type="submit"]');
    await page.waitForTimeout(1500);
  }
  console.log('Post-login URL:', page.url());

  await page.goto('http://127.0.0.1:5176/admin/patients', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  console.log('Admin patients URL:', page.url());

  const buttons = await page.locator('button').allInnerTexts();
  console.log('Buttons:', buttons);

  await browser.close();
}

main().catch(console.error);
