import path from 'node:path';
import fs from 'node:fs';
import { chromium } from '@playwright/test';

const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const RAW_DIR = 'E:/Future Center/Future-Center/video_production/raw';

async function smoothScrollBy(page, deltaY, durationMs = 1500, steps = 25) {
  const stepDelay = durationMs / steps;
  const perStep = deltaY / steps;
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, perStep);
    await page.waitForTimeout(stepDelay);
  }
}

async function recordScene4() {
  console.log('Recording Scene 4: Booking Flow & Smart QR Pass...');

  const browser = await chromium.launch({
    executablePath: chromeSystem,
    headless: true,
  });

  const sceneDir = path.join(RAW_DIR, 'scene4_temp');
  if (!fs.existsSync(sceneDir)) fs.mkdirSync(sceneDir, { recursive: true });

  const context = await browser.newContext({
    recordVideo: {
      dir: sceneDir,
      size: { width: 540, height: 1100 },
    },
    viewport: { width: 540, height: 1100 },
    deviceScaleFactor: 2,
  });

  const page = await context.newPage();

  try {
    await page.goto('http://localhost:5176/booking', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);

    // Scroll down to date & time slots
    await smoothScrollBy(page, 450, 1800);
    await page.waitForTimeout(1200);

    // Click first available time slot
    const slot = page.locator('button.time:not(:disabled)').first();
    if ((await slot.count()) > 0) {
      await slot.click();
      await page.waitForTimeout(1200);
    }

    // Scroll slightly down to recap button
    await smoothScrollBy(page, 200, 1000);
    await page.waitForTimeout(800);

    // Click "متابعة لبيانات التواصل"
    const nextBtn = page
      .locator('button:has-text("متابعة لبيانات التواصل"), .mobile-next button')
      .first();
    if ((await nextBtn.count()) > 0) {
      await nextBtn.click();
      await page.waitForTimeout(1500);
    }

    // Step 2: Fill contact info
    const nameInput = page.locator('input[name="name"]');
    if ((await nameInput.count()) > 0) {
      await nameInput.fill('سارة عبد الرحمن');
      await page.waitForTimeout(800);
    }

    const phoneInput = page.locator('input[name="phone"]');
    if ((await phoneInput.count()) > 0) {
      await phoneInput.fill('01041504201');
      await page.waitForTimeout(800);
    }

    // Check consent checkbox
    const consent = page.locator('input[name="consent"]');
    if ((await consent.count()) > 0) {
      await consent.check();
      await page.waitForTimeout(800);
    }

    // Scroll down to review card and submit
    await smoothScrollBy(page, 380, 1500);
    await page.waitForTimeout(1000);

    // Submit booking request
    const submitBtn = page.locator('button:has-text("إرسال طلب الموعد")');
    if ((await submitBtn.count()) > 0) {
      await submitBtn.click();
      await page.waitForTimeout(3500);
    }

    // Highlight confirmation & QR Pass
    await smoothScrollBy(page, 200, 1200);
    await page.waitForTimeout(4000);
  } catch (err) {
    console.error('Error in Scene 4:', err);
  } finally {
    await page.close();
    await context.close();
    await browser.close();
  }

  const files = fs.readdirSync(sceneDir).filter((f) => f.endsWith('.webm'));
  if (files.length > 0) {
    const oldPath = path.join(sceneDir, files[0]);
    const finalPath = path.join(RAW_DIR, 'scene4_booking_qr.webm');
    if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
    fs.renameSync(oldPath, finalPath);
    try {
      fs.rmdirSync(sceneDir);
    } catch (e) {}
    console.log(`✓ Saved: ${finalPath}`);
  }
}

recordScene4().catch(console.error);
