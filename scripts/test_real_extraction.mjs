import { chromium } from '@playwright/test';
import '../server/dist/config.js';
import { extractInBodyFromImage } from '../server/src/services/ai-ocr.service.js';

const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function testWithRealInBodyCard() {
  console.log('Generating test InBody report image...');
  const browser = await chromium.launch({ executablePath: chromeSystem, headless: true });
  const page = await browser.newPage();
  await page.setViewportSize({ width: 600, height: 800 });

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body { font-family: monospace; background: #ffffff; color: #000000; padding: 24px; font-size: 20px; line-height: 1.8; }
        .header { text-align: center; border-bottom: 2px dashed #000; padding-bottom: 12px; margin-bottom: 16px; font-weight: bold; }
        .row { display: flex; justify-content: space-between; margin-bottom: 8px; border-bottom: 1px dotted #ccc; }
        .label { font-weight: bold; }
        .val { font-size: 24px; font-weight: bold; }
      </style>
    </head>
    <body>
      <div class="header">
        CHARDER U310 / InBody Clinical Report<br>
        Future Center Clinic - Dr. Rana El-Shoury
      </div>
      <div class="row"><span class="label">Weight (الوزن):</span><span class="val">78.4 kg</span></div>
      <div class="row"><span class="label">Body Fat % (نسبة الدهون):</span><span class="val">28.5 %</span></div>
      <div class="row"><span class="label">SMM Muscle (العضلات):</span><span class="val">29.1 kg</span></div>
      <div class="row"><span class="label">TBW Water % (نسبة الماء):</span><span class="val">52.3 %</span></div>
      <div class="row"><span class="label">Visceral Fat (الدهون الحشوية):</span><span class="val">Level 7</span></div>
      <div class="row"><span class="label">Waist Circumference (الخصر):</span><span class="val">84 cm</span></div>
    </body>
    </html>
  `;

  await page.setContent(html);
  await page.waitForTimeout(500);

  const buffer = await page.screenshot({ type: 'jpeg', quality: 90 });
  await browser.close();

  const base64 = buffer.toString('base64');
  console.log(`Report image created (${buffer.length} bytes). Running AI extraction...`);

  const t0 = Date.now();
  try {
    const result = await extractInBodyFromImage(base64, 'image/jpeg');
    const elapsed = Date.now() - t0;
    console.log(`Extraction SUCCESS in ${elapsed}ms:`, result);
  } catch (err) {
    const elapsed = Date.now() - t0;
    console.error(`Extraction FAILED after ${elapsed}ms:`, err.message);
  }
}

testWithRealInBodyCard().catch(console.error);
