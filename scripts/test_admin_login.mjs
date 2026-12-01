import { chromium } from '@playwright/test';

const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function testAdmin() {
  const browser = await chromium.launch({ executablePath: chromeSystem, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // Login
  await page.goto('http://localhost:5176/login', { waitUntil: 'networkidle' });
  await page.fill('input[name="phone"]', '01099000111');
  await page.fill('input[name="password"]', 'Rana@2026');
  await page.click('button[type="submit"]');

  await page.waitForURL('**/admin**', { timeout: 10000 });
  console.log('Logged in successfully, current URL:', page.url());

  // Wait for admin dashboard content
  await page.waitForSelector('.agenda-pro, .admin-ops-header, h1', { timeout: 5000 });
  console.log('Admin Dashboard Loaded!');

  // Navigate to BMI
  await page.goto('http://localhost:5176/admin/bmi', { waitUntil: 'networkidle' });
  await page.waitForSelector('.bmi-hero-metric, .bmi-value', { timeout: 5000 });
  console.log('Admin BMI Loaded!');

  await browser.close();
}

testAdmin().catch(console.error);
