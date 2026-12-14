import path from 'node:path';
import fs from 'node:fs';
import { chromium } from '@playwright/test';

const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const RAW_DIR = 'E:/Future Center/Future-Center/video_production/raw';

if (!fs.existsSync(RAW_DIR)) {
  fs.mkdirSync(RAW_DIR, { recursive: true });
}

async function smoothScrollBy(page, deltaY, durationMs = 1800, steps = 30) {
  const stepDelay = durationMs / steps;
  const perStep = deltaY / steps;
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, perStep);
    await page.waitForTimeout(stepDelay);
  }
}

async function recordScene(sceneName, viewport, scaleFactor, runActions) {
  console.log(`\n========================================`);
  console.log(`Starting Scene Recording: ${sceneName}`);
  console.log(`========================================`);

  const browser = await chromium.launch({
    executablePath: chromeSystem,
    headless: true,
  });

  const sceneDir = path.join(RAW_DIR, `${sceneName}_temp`);
  if (!fs.existsSync(sceneDir)) fs.mkdirSync(sceneDir, { recursive: true });

  const context = await browser.newContext({
    recordVideo: {
      dir: sceneDir,
      size: viewport,
    },
    viewport: viewport,
    deviceScaleFactor: scaleFactor,
  });

  const page = await context.newPage();

  try {
    await runActions(page);
  } catch (err) {
    console.error(`Error in ${sceneName}:`, err);
  } finally {
    await page.waitForTimeout(800);
    await page.close();
    await context.close();
    await browser.close();
  }

  const files = fs.readdirSync(sceneDir).filter((f) => f.endsWith('.webm'));
  if (files.length > 0) {
    const oldPath = path.join(sceneDir, files[0]);
    const finalPath = path.join(RAW_DIR, `${sceneName}.webm`);
    if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
    fs.renameSync(oldPath, finalPath);
    try {
      fs.rmdirSync(sceneDir);
    } catch (e) {}
    console.log(`✓ Saved: ${finalPath}`);
  }
}

async function main() {
  const mobileViewport = { width: 540, height: 1100 };
  const desktopViewport = { width: 1440, height: 900 };

  // SCENE 1: Home Hero, 2x2 Services & Program Interest Modal (~22s)
  await recordScene('scene1_hero_programs', mobileViewport, 2, async (page) => {
    await page.goto('http://localhost:5176/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);

    // Hero Overview & Intro
    await smoothScrollBy(page, 240, 2000);
    await page.waitForTimeout(1500);

    // Scroll to 2x2 Services section
    await smoothScrollBy(page, 520, 2500);
    await page.waitForTimeout(1800);

    // Click "طلب البرنامج" on the 280 EGP featured card
    const programBtn = page.locator('button:has-text("طلب البرنامج")').first();
    if ((await programBtn.count()) > 0) {
      await programBtn.click();
      await page.waitForTimeout(2000);

      // In the modal, fill in name and phone
      const nameInput = page.locator(
        '.program-interest-dialog input[name="name"], input#pi-name, input[placeholder*="سارة"]',
      );
      if ((await nameInput.count()) > 0) {
        await nameInput.first().fill('سارة عبد الرحمن');
        await page.waitForTimeout(800);
      }

      const phoneInput = page.locator(
        '.program-interest-dialog input[name="phone"], input#pi-phone, input[type="tel"]',
      );
      if ((await phoneInput.count()) > 0) {
        await phoneInput.first().fill('01041504201');
        await page.waitForTimeout(800);
      }

      // Click the signature submit button
      const submitBtn = page.locator(
        'button.interest-submit-btn, button:has-text("إرسال طلب البرنامج")',
      );
      if ((await submitBtn.count()) > 0) {
        await submitBtn.first().click();
        await page.waitForTimeout(3000);
      }
    }
  });

  // SCENE 2: Interactive Care Guide Quiz (~18s)
  await recordScene('scene2_care_guide_quiz', mobileViewport, 2, async (page) => {
    await page.goto('http://localhost:5176/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);

    // Scroll to Care Guide Quiz
    const quizHeading = page.locator('text=مش متأكدة تبدأي منين');
    if ((await quizHeading.count()) > 0) {
      await quizHeading.first().scrollIntoViewIfNeeded();
      await page.waitForTimeout(1500);
    } else {
      await smoothScrollBy(page, 1200, 2000);
      await page.waitForTimeout(1500);
    }

    // Step 1: Select "نزول الوزن"
    const step1Option = page
      .locator('button:has-text("نزول الوزن"), .care-path-option:has-text("نزول الوزن")')
      .first();
    if ((await step1Option.count()) > 0) {
      await step1Option.click();
      await page.waitForTimeout(1400);
    }

    // Step 2: Select challenge
    const step2Option = page
      .locator('button:has-text("ثبات الوزن بعد دايت قاسي"), .care-path-option')
      .first();
    if ((await step2Option.count()) > 0) {
      await step2Option.click();
      await page.waitForTimeout(1400);
    }

    // Step 3: Select start preference
    const step3Option = page
      .locator('button:has-text("متابعة شهرية بالعيادة"), .care-path-option')
      .first();
    if ((await step3Option.count()) > 0) {
      await step3Option.click();
      await page.waitForTimeout(2500);
    }

    // View dynamic recommendation card
    await smoothScrollBy(page, 200, 1500);
    await page.waitForTimeout(3000);
  });

  // SCENE 3: Success Stories & WhatsApp Lightbox (~22s)
  await recordScene('scene3_stories_lightbox', mobileViewport, 2, async (page) => {
    await page.goto('http://localhost:5176/#stories', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);

    const storiesSection = page.locator('#stories');
    if ((await storiesSection.count()) > 0) {
      await storiesSection.scrollIntoViewIfNeeded();
      await page.waitForTimeout(1800);
    }

    // Click on Nada card
    const firstCard = page.locator('.transform-card-compact').first();
    if ((await firstCard.count()) > 0) {
      await firstCard.click();
      await page.waitForTimeout(2500);

      // In modal, click image to open lightbox
      const modalImg = page.locator('.cmd-image-frame');
      if ((await modalImg.count()) > 0) {
        await modalImg.click();
        await page.waitForTimeout(2500);

        // Close lightbox
        const closeLightbox = page.locator('.story-lightbox-close');
        if ((await closeLightbox.count()) > 0) {
          await closeLightbox.click();
          await page.waitForTimeout(1000);
        }
      }

      // Close case modal
      const closeModal = page.locator('.cmd-close-btn');
      if ((await closeModal.count()) > 0) {
        await closeModal.click();
        await page.waitForTimeout(1000);
      }
    }

    // Scroll down to WhatsApp reviews
    await smoothScrollBy(page, 550, 2000);
    await page.waitForTimeout(1800);

    // Click review to open WhatsApp chat preview
    const firstReview = page.locator('.feedback-micro-card.is-clickable').first();
    if ((await firstReview.count()) > 0) {
      await firstReview.click();
      await page.waitForTimeout(3000);
      const closeLb = page.locator('.story-lightbox-close');
      if ((await closeLb.count()) > 0) {
        await closeLb.click();
        await page.waitForTimeout(1000);
      }
    }
  });

  // SCENE 4: Booking Flow & Instant QR Pass (~22s)
  await recordScene('scene4_booking_qr', mobileViewport, 2, async (page) => {
    await page.goto('http://localhost:5176/booking', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);

    // Select service if cards exist
    const serviceCard = page.locator('.service-select-card, .bk-service-pill').first();
    if ((await serviceCard.count()) > 0) {
      await serviceCard.click();
      await page.waitForTimeout(1000);
    }

    // Scroll down in step 1
    await smoothScrollBy(page, 300, 1500);
    await page.waitForTimeout(1000);

    // Click Next step button
    const nextBtn = page.locator('button:has-text("متابعة"), button:has-text("التالي")').first();
    if ((await nextBtn.count()) > 0) {
      await nextBtn.click();
      await page.waitForTimeout(1500);
    }

    // Step 2: Fill contact info
    const nameInput = page.locator('input[name="name"], input#name');
    if ((await nameInput.count()) > 0) {
      await nameInput.fill('سارة عبد الرحمن');
      await page.waitForTimeout(800);
    }

    const phoneInput = page.locator('input[name="phone"], input[type="tel"]');
    if ((await phoneInput.count()) > 0) {
      await phoneInput.fill('01041504201');
      await page.waitForTimeout(800);
    }

    // Confirm booking
    const submitBtn = page.locator('button[type="submit"], button:has-text("تأكيد الحجز")').first();
    if ((await submitBtn.count()) > 0) {
      await submitBtn.click();
      await page.waitForTimeout(3500);
    }

    // Highlight QR Pass
    await smoothScrollBy(page, 220, 1200);
    await page.waitForTimeout(3500);
  });

  // SCENE 5: Admin Dashboard, Daily Operations Pulse & Agenda (~22s)
  await recordScene('scene5_admin_pulse_agenda', desktopViewport, 1.5, async (page) => {
    await page.goto('http://localhost:5176/login', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);

    const adminBtn = page.locator('button.role-admin, button:has-text("مدير النظام")');
    if ((await adminBtn.count()) > 0) {
      await adminBtn.click();
      await page.waitForTimeout(1500);
    }

    await page.goto('http://localhost:5176/admin', { waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);

    // Smooth scroll down to agenda
    await smoothScrollBy(page, 280, 1500);
    await page.waitForTimeout(2000);

    // Open QR Scanner Modal
    const qrBtn = page.locator('button:has-text("مسح كود المريض")');
    if ((await qrBtn.count()) > 0) {
      await qrBtn.click();
      await page.waitForTimeout(3000);
      const closeQr = page
        .locator('.scanner-close-btn, .modal-close, button:has-text("إغلاق")')
        .first();
      if ((await closeQr.count()) > 0) {
        await closeQr.click();
        await page.waitForTimeout(1000);
      }
    }

    // Navigate to Programs
    await page.goto('http://localhost:5176/admin/programs', { waitUntil: 'networkidle' });
    await page.waitForTimeout(3000);
  });

  // SCENE 6: Clinical InBody / BMI Calculator & Prescription (~20s)
  await recordScene('scene6_patient_crm_rx', desktopViewport, 1.5, async (page) => {
    await page.goto('http://localhost:5176/admin/bmi', { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);

    // Gender toggle
    const maleBtn = page.locator('button:has-text("ذكر")');
    if ((await maleBtn.count()) > 0) {
      await maleBtn.click();
      await page.waitForTimeout(1000);
    }
    const femaleBtn = page.locator('button:has-text("أنثى")');
    if ((await femaleBtn.count()) > 0) {
      await femaleBtn.click();
      await page.waitForTimeout(1000);
    }

    // Scroll to BMI gauge and calculations
    await smoothScrollBy(page, 250, 1500);
    await page.waitForTimeout(2500);

    // Click "إنشاء روشتة بالبيانات"
    const rxBtn = page.locator('button:has-text("إنشاء روشتة بالبيانات"), .bmi-create-rx-btn');
    if ((await rxBtn.count()) > 0) {
      await rxBtn.click();
      await page.waitForTimeout(3000);
      const closeRx = page
        .locator('button:has-text("إغلاق"), .modal-close, button[aria-label="إغلاق"]')
        .first();
      if ((await closeRx.count()) > 0) {
        await closeRx.click();
        await page.waitForTimeout(1000);
      }
    }

    await page.waitForTimeout(2000);
  });

  console.log('\n========================================');
  console.log('ALL 6 FRESH SCENES RECORDED SUCCESSFULLY!');
  console.log('========================================');
}

main().catch(console.error);
