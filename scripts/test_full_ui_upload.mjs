import path from 'node:path';
import { chromium } from '@playwright/test';

const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function testFullUIUpload() {
  console.log('Testing Full UI Upload & OCR in Admin Panel...');

  const browser = await chromium.launch({ executablePath: chromeSystem, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  // 1. Generate test image on disk
  const samplePage = await context.newPage();
  await samplePage.setViewportSize({ width: 600, height: 750 });
  await samplePage.setContent(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: Arial, sans-serif; background: #fff; color: #000; padding: 24px; font-size: 22px; line-height: 2; }
        .row { display: flex; justify-content: space-between; border-bottom: 2px solid #ddd; }
      </style>
    </head>
    <body>
      <h2>CHARDER U310 / InBody</h2>
      <div class="row"><span>Weight (الوزن):</span><b>78.4 kg</b></div>
      <div class="row"><span>Body Fat % (الدهون):</span><b>28.5 %</b></div>
      <div class="row"><span>SMM Muscle (العضلات):</span><b>29.1 kg</b></div>
      <div class="row"><span>TBW Water % (الماء):</span><b>52.3 %</b></div>
      <div class="row"><span>Visceral Fat (الحشوية):</span><b>7</b></div>
    </body>
    </html>
  `);
  const imagePath = path.resolve('temp_inbody_test.jpg');
  await samplePage.screenshot({ path: imagePath, type: 'jpeg', quality: 90 });
  await samplePage.close();

  // 2. Login
  await page.goto('http://localhost:5176/login', { waitUntil: 'networkidle' });
  await page.fill('input[name="phone"]', '01099000111');
  await page.fill('input[name="password"]', 'Rana@2026');
  await page.click('button[type="submit"]');
  await page.waitForURL('**/admin**', { timeout: 10000 });

  // 3. Navigate to InBody tab in patients
  await page.goto('http://localhost:5176/admin/patients?tab=inbody', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  // Click "تسجيل فحص InBody جديد"
  await page.click('button:has-text("تسجيل فحص InBody جديد")');
  await page.waitForSelector('.inbody-ai-scanner-card', { timeout: 5000 });
  console.log('InBody Modal is open!');

  // Set file into hidden file input
  const fileInput = page.locator('.inbody-ai-scanner-card input[type="file"]');
  await fileInput.setInputFiles(imagePath);
  console.log('File uploaded to input. Waiting for extraction...');

  // Wait for extraction success banner or fields filled
  await page.waitForSelector('.inbody-extracted-banner, input[name="weight"]', { timeout: 20000 });
  await page.waitForTimeout(5000);

  const weightVal = await page.inputValue('input[name="weight"]');
  const fatVal = await page.inputValue('input[name="bodyFatPercent"]');
  const muscleVal = await page.inputValue('input[name="muscleMass"]');
  const successBanner = await page
    .locator('.inbody-extracted-banner')
    .innerText()
    .catch(() => '');

  console.log('====================================');
  console.log('UI SCAN RESULTS:');
  console.log('Success Banner:', successBanner);
  console.log('Weight input value:', weightVal);
  console.log('Body Fat % input value:', fatVal);
  console.log('Muscle Mass input value:', muscleVal);
  console.log('====================================');

  await browser.close();
}

testFullUIUpload().catch(console.error);
