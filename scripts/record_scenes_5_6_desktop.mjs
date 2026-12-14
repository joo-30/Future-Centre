import path from 'node:path';
import fs from 'node:fs';
import { chromium } from '@playwright/test';

const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const RAW_DIR = 'E:/Future Center/Future-Center/video_production/raw';

async function smoothScrollBy(page, deltaY, durationMs = 1800, steps = 30) {
  const stepDelay = durationMs / steps;
  const perStep = deltaY / steps;
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, perStep);
    await page.waitForTimeout(stepDelay);
  }
}

async function recordDesktopScenes() {
  const desktopViewport = { width: 1440, height: 900 };

  // SCENE 5: Admin Live Operations Pulse, Agenda & QR Scanner (~22s)
  {
    console.log('\n========================================');
    console.log('Starting Scene 5 Recording: scene5_admin_pulse_agenda');
    console.log('========================================');

    const browser = await chromium.launch({ executablePath: chromeSystem, headless: true });
    const sceneDir = path.join(RAW_DIR, 'scene5_temp');
    if (!fs.existsSync(sceneDir)) fs.mkdirSync(sceneDir, { recursive: true });

    const context = await browser.newContext({
      recordVideo: { dir: sceneDir, size: desktopViewport },
      viewport: desktopViewport,
      deviceScaleFactor: 1.5,
    });
    const page = await context.newPage();

    try {
      // 1. Login
      await page.goto('http://localhost:5176/login', { waitUntil: 'networkidle' });
      await page.fill('input[name="phone"]', '01099000111');
      await page.fill('input[name="password"]', 'Rana@2026');
      await page.click('button[type="submit"]');
      await page.waitForURL('**/admin**', { timeout: 10000 });
      await page.waitForTimeout(2000);

      // 2. Showcase Daily Operations Pulse & Stats
      await smoothScrollBy(page, 220, 1500);
      await page.waitForTimeout(2000);

      // 3. Open QR Code Scanner Modal
      const qrBtn = page.locator('button:has-text("مسح كود المريض")');
      if ((await qrBtn.count()) > 0) {
        await qrBtn.click();
        await page.waitForTimeout(3500);

        // Close scanner
        const closeQr = page
          .locator('.scanner-close-btn, button:has-text("إغلاق"), .modal-close')
          .first();
        if ((await closeQr.count()) > 0) {
          await closeQr.click();
          await page.waitForTimeout(1200);
        }
      }

      // 4. Smooth scroll through agenda table
      await smoothScrollBy(page, 320, 1800);
      await page.waitForTimeout(2500);
      await smoothScrollBy(page, -300, 1500);
      await page.waitForTimeout(2000);
    } catch (err) {
      console.error('Error in Scene 5:', err);
    } finally {
      await page.close();
      await context.close();
      await browser.close();
    }

    const files = fs.readdirSync(sceneDir).filter((f) => f.endsWith('.webm'));
    if (files.length > 0) {
      const oldPath = path.join(sceneDir, files[0]);
      const finalPath = path.join(RAW_DIR, 'scene5_admin_pulse_agenda.webm');
      if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
      fs.renameSync(oldPath, finalPath);
      try {
        fs.rmdirSync(sceneDir);
      } catch (e) {}
      console.log(`✓ Saved Scene 5: ${finalPath}`);
    }
  }

  // SCENE 6: Clinical InBody / BMI Calculator & Prescription Generator (~22s)
  {
    console.log('\n========================================');
    console.log('Starting Scene 6 Recording: scene6_patient_crm_rx');
    console.log('========================================');

    const browser = await chromium.launch({ executablePath: chromeSystem, headless: true });
    const sceneDir = path.join(RAW_DIR, 'scene6_temp');
    if (!fs.existsSync(sceneDir)) fs.mkdirSync(sceneDir, { recursive: true });

    const context = await browser.newContext({
      recordVideo: { dir: sceneDir, size: desktopViewport },
      viewport: desktopViewport,
      deviceScaleFactor: 1.5,
    });
    const page = await context.newPage();

    try {
      // 1. Login
      await page.goto('http://localhost:5176/login', { waitUntil: 'networkidle' });
      await page.fill('input[name="phone"]', '01099000111');
      await page.fill('input[name="password"]', 'Rana@2026');
      await page.click('button[type="submit"]');
      await page.waitForURL('**/admin**', { timeout: 10000 });

      // 2. Navigate to BMI Calculator
      await page.goto('http://localhost:5176/admin/bmi', { waitUntil: 'networkidle' });
      await page.waitForTimeout(2000);

      // Toggle Gender Male -> Female
      const maleBtn = page.locator('button:has-text("ذكر")').first();
      if ((await maleBtn.count()) > 0) {
        await maleBtn.click();
        await page.waitForTimeout(1200);
      }
      const femaleBtn = page.locator('button:has-text("أنثى")').first();
      if ((await femaleBtn.count()) > 0) {
        await femaleBtn.click();
        await page.waitForTimeout(1200);
      }

      // Fill Height and Weight inputs to trigger dynamic gauge animation
      const heightInput = page.locator('input[type="number"]').first();
      if ((await heightInput.count()) > 0) {
        await heightInput.fill('168');
        await page.waitForTimeout(800);
      }

      const weightInput = page.locator('input[type="number"]').nth(1);
      if ((await weightInput.count()) > 0) {
        await weightInput.fill('85');
        await page.waitForTimeout(1200);
      }

      // Smooth scroll down to dynamic metric cards & gauge
      await smoothScrollBy(page, 320, 1800);
      await page.waitForTimeout(2500);

      // Click "إنشاء روشتة بالبيانات"
      const rxBtn = page
        .locator('button:has-text("إنشاء روشتة بالبيانات"), .bmi-create-rx-btn')
        .first();
      if ((await rxBtn.count()) > 0) {
        await rxBtn.click();
        await page.waitForTimeout(3500);

        // Close Prescription Modal
        const closeRx = page
          .locator('.modal-close, button:has-text("إغلاق"), button[aria-label="إغلاق"]')
          .first();
        if ((await closeRx.count()) > 0) {
          await closeRx.click();
          await page.waitForTimeout(1200);
        }
      }

      await smoothScrollBy(page, -200, 1200);
      await page.waitForTimeout(2000);
    } catch (err) {
      console.error('Error in Scene 6:', err);
    } finally {
      await page.close();
      await context.close();
      await browser.close();
    }

    const files = fs.readdirSync(sceneDir).filter((f) => f.endsWith('.webm'));
    if (files.length > 0) {
      const oldPath = path.join(sceneDir, files[0]);
      const finalPath = path.join(RAW_DIR, 'scene6_patient_crm_rx.webm');
      if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
      fs.renameSync(oldPath, finalPath);
      try {
        fs.rmdirSync(sceneDir);
      } catch (e) {}
      console.log(`✓ Saved Scene 6: ${finalPath}`);
    }
  }

  console.log('\n========================================');
  console.log('DESKTOP SCENES 5 & 6 COMPLETED PERFECTLY!');
  console.log('========================================');
}

recordDesktopScenes().catch(console.error);
