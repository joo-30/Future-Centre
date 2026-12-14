import { chromium } from 'playwright';
import path from 'node:path';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { connectDatabase } from '../server/dist/database/connect.js';
import { Appointment } from '../server/dist/models/appointment.model.js';

const ARTIFACT_DIR =
  'C:/Users/makah/.gemini/antigravity/brain/30b46cbf-5ea9-4306-92a3-e19bc342e32b';

async function seedMona() {
  await connectDatabase('mongodb://127.0.0.1:27027/future_center?replicaSet=future-center');
  const existing = await Appointment.findOne({ phone: '01019998877' });
  if (!existing) {
    await Appointment.create({
      reference: 'HIST-MN-' + crypto.randomBytes(3).toString('hex').toUpperCase(),
      name: 'منى عبد العزيز',
      phone: '01019998877',
      whatsapp: '01019998877',
      serviceId: 'nutrition',
      serviceTitle: 'كشف واستشارة بالعيادة (حضور شخصي)',
      date: '2026-08-10',
      time: '16:00',
      duration: 30,
      startMinute: 16 * 60,
      endMinute: 16 * 60 + 30,
      price: 200,
      status: 'completed',
      idempotencyHash: crypto.randomBytes(16).toString('hex'),
      payloadHash: crypto.randomBytes(16).toString('hex'),
      tokenHash: crypto.randomBytes(16).toString('hex'),
      history: [
        {
          status: 'completed',
          at: new Date('2026-08-10T16:30:00Z'),
          message: 'تم حضور الكشف وإنهاء البرنامج',
          actor: 'admin',
        },
      ],
    });
    console.log('Seeded Mona Abdelaziz (3.5 months ago).');
  }
  await mongoose.disconnect();
}

async function main() {
  await seedMona();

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

  // 1. Scroll specifically so rows 1 to 7 of the table are visible in viewport
  console.log('Positioning at top of appointments table...');
  const tableHead = page.locator('.console-table thead');
  if ((await tableHead.count()) > 0) {
    await tableHead.first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(1000);
  }

  const tableTopPath = path.join(ARTIFACT_DIR, 'appointments_table_top_rows_badges_v3.png');
  await page.screenshot({ path: tableTopPath });
  console.log('Saved top rows table screenshot:', tableTopPath);

  // 2. Open standard manual booking modal and enter Mona Abdelaziz phone to see 30-day EXPIRED rule in action
  console.log('Testing Mona Abdelaziz (> 30 days expired)...');
  const addBookingBtn = page.locator('button:has-text("إضافة موعد يدوي")');
  if ((await addBookingBtn.count()) > 0) {
    await addBookingBtn.first().click();
    await page.waitForTimeout(1000);

    const phoneInput = page.locator('input[type="tel"]');
    await phoneInput.fill('01019998877');
    await page.waitForTimeout(1500);

    const monaExpiredPath = path.join(ARTIFACT_DIR, 'mona_expired_30days_auto_flip_to_200.png');
    await page.screenshot({ path: monaExpiredPath });
    console.log('Saved Mona expired modal screenshot:', monaExpiredPath);
  }

  await browser.close();
  console.log('Done capturing all final verified screenshots!');
}

main().catch(console.error);
