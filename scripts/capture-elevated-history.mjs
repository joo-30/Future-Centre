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

  console.log('Logging in...');
  await page.goto('http://localhost:5176/login', { waitUntil: 'networkidle' });
  await page.fill('input[type="tel"]', '01285523418');
  await page.fill('input[type="password"]', 'Admin@123456');
  await page.click('button[type="submit"]');
  await page.waitForTimeout(3000);

  console.log('Navigating to /admin/appointments...');
  await page.goto('http://localhost:5176/admin/appointments', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);

  // 1. Open AppointmentReview drawer for Rana Mohamed
  console.log('Opening AppointmentReview drawer for Rana Mohamed...');
  const ranaRow = page.locator('.console-table tbody tr', { hasText: 'رنا محمد' });
  if ((await ranaRow.count()) > 0) {
    await ranaRow.locator('.table-details-btn').click();
    await page.waitForTimeout(1200);

    const drawerPath = path.join(ARTIFACT_DIR, 'patient_appointment_drawer_elevated_dossier.png');
    await page.screenshot({ path: drawerPath });
    console.log('Saved elevated drawer screenshot:', drawerPath);

    // Close drawer
    await page.locator('.appointment-review .icon-button').first().click();
    await page.waitForTimeout(600);
  }

  // 2. Open Manual Booking for Mona Abdelaziz (> 30 days expired) to show the new history dossier
  console.log('Testing Mona Abdelaziz in ManualBooking...');
  const addBookingBtn = page.locator('button:has-text("إضافة موعد يدوي")');
  if ((await addBookingBtn.count()) > 0) {
    await addBookingBtn.first().click();
    await page.waitForTimeout(1000);

    const phoneInput = page.locator('input[type="tel"]');
    await phoneInput.fill('01019998877');
    await page.waitForTimeout(1500);

    const modalPath = path.join(ARTIFACT_DIR, 'manual_booking_elevated_dossier.png');
    await page.screenshot({ path: modalPath });
    console.log('Saved elevated modal screenshot:', modalPath);
  }

  await browser.close();
  console.log('All elevated screenshots captured!');
}

main().catch(console.error);
