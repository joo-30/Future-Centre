import { chromium } from '@playwright/test';

const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function test() {
  const browser = await chromium.launch({ executablePath: chromeSystem, headless: true });
  const page = await browser.newPage();
  await page.setViewportSize({ width: 540, height: 1100 });
  
  // 1. Home
  await page.goto('http://localhost:5176/', { waitUntil: 'networkidle' });
  console.log('1. Home Loaded');
  const programBtns = await page.locator('button:has-text("طلب البرنامج")').count();
  console.log('   Program Buttons count:', programBtns);
  
  // Test clicking "طلب البرنامج"
  if (programBtns > 0) {
    await page.locator('button:has-text("طلب البرنامج")').first().click();
    await page.waitForTimeout(1000);
    const modalVisible = await page.locator('text=إرسال طلب البرنامج').isVisible();
    console.log('   Program Interest Modal Visible:', modalVisible);
    // Close modal
    const closeBtn = page.locator('button[aria-label="إغلاق"], button:has-text("✕")');
    if (await closeBtn.count() > 0) await closeBtn.first().click();
  }

  // 2. BMI
  await page.goto('http://localhost:5176/#bmi', { waitUntil: 'networkidle' });
  const calcSection = await page.locator('#bmi, .calculator-section').count();
  console.log('2. BMI Section count:', calcSection);

  // 3. Stories
  await page.goto('http://localhost:5176/#stories', { waitUntil: 'networkidle' });
  const storiesCount = await page.locator('#stories, .transform-card-compact').count();
  console.log('3. Stories count:', storiesCount);

  // 4. Booking
  await page.goto('http://localhost:5176/booking', { waitUntil: 'networkidle' });
  console.log('4. Booking URL:', page.url());

  // 5. Login
  await page.goto('http://localhost:5176/login', { waitUntil: 'networkidle' });
  console.log('5. Login URL:', page.url());

  await browser.close();
}

test().catch(console.error);
