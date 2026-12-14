import { chromium } from 'playwright';
import path from 'node:path';

const ARTIFACT_DIR =
  'C:/Users/makah/.gemini/antigravity/brain/30b46cbf-5ea9-4306-92a3-e19bc342e32b';

async function main() {
  const browser = await chromium.launch({
    headless: true,
    channel: 'chrome',
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 950 },
    locale: 'ar-EG',
  });

  const page = await context.newPage();

  console.log('Navigating to login...');
  await page.goto('http://localhost:5176/login', { waitUntil: 'networkidle' });

  console.log('Logging in...');
  await page.fill('input[type="tel"]', '01285523418');
  await page.fill('input[type="password"]', 'Admin@123456');
  await page.click('button[type="submit"]');
  await page.waitForTimeout(3000);

  console.log('Navigating to /admin/appointments...');
  await page.goto('http://localhost:5176/admin/appointments', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);

  // Scroll to main appointments table
  const tableEl = page.locator('.console-table');
  if ((await tableEl.count()) > 0) {
    await tableEl.first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(1000);
  }

  // Print all row names and badges
  const rows = page.locator('.console-table tbody tr');
  const count = await rows.count();
  console.log(`Found ${count} rows in main appointments table.`);
  for (let i = 0; i < Math.min(count, 8); i++) {
    const row = rows.nth(i);
    const name = await row
      .locator('.person-name-strong')
      .innerText()
      .catch(() => '');
    const badge = await row
      .locator('.last-visit-badge')
      .innerText()
      .catch(() => 'NO BADGE');
    console.log(`Row ${i + 1}: ${name} -> ${badge}`);
  }

  // 1. Capture table view with all visit badges
  const tableScreenshotPath = path.join(ARTIFACT_DIR, 'appointments_table_all_visit_badges_v2.png');
  await page.screenshot({ path: tableScreenshotPath });
  console.log('Saved table screenshot v2:', tableScreenshotPath);

  // 2. Open AppointmentReview drawer for Rana Mohamed (Row 2, who has expired consultation)
  console.log('Opening AppointmentReview drawer for Rana Mohamed...');
  const ranaRow = page.locator('.console-table tbody tr', { hasText: 'رنا محمد' });
  if ((await ranaRow.count()) > 0) {
    await ranaRow.locator('.table-details-btn').click();
    await page.waitForTimeout(1200);

    const drawerPath = path.join(ARTIFACT_DIR, 'patient_appointment_drawer_with_visit_history.png');
    await page.screenshot({ path: drawerPath });
    console.log('Saved drawer with visit history:', drawerPath);

    // Close drawer
    await page.locator('.appointment-review .icon-button').first().click();
    await page.waitForTimeout(600);
  }

  // 3. Click "حجز جديد" on Rana Mohamed to show 30-day expired rule + history
  console.log('Clicking quick rebook for Rana Mohamed...');
  if ((await ranaRow.count()) > 0) {
    await ranaRow.locator('.table-rebook-btn').click();
    await page.waitForTimeout(1500);

    const expiredModalPath = path.join(ARTIFACT_DIR, 'rebook_modal_30day_rule_and_history.png');
    await page.screenshot({ path: expiredModalPath });
    console.log('Saved 30-day rule rebook modal:', expiredModalPath);

    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
  }

  await browser.close();
  console.log('All screenshots completed successfully!');
}

main().catch(console.error);
