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

  console.log('Navigating to /admin/sessions...');
  await page.goto('http://localhost:5176/admin/sessions', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);

  // 1. Cards overview showing "سداد قسط" and "تجديد كورس"
  const cardsOverviewPath = path.join(ARTIFACT_DIR, 'device_sessions_cards_v3.png');
  await page.screenshot({ path: cardsOverviewPath, fullPage: true });
  console.log('Saved cards overview:', cardsOverviewPath);

  // 2. Open History Modal for Yusuf
  console.log('Opening CourseHistoryModal...');
  const historyBtns = page.locator('button[title*="كشف حساب"]');
  if ((await historyBtns.count()) > 0) {
    await historyBtns.first().click();
    await page.waitForTimeout(1000);

    const historyModalSessionsPath = path.join(
      ARTIFACT_DIR,
      'course_history_modal_sessions_v3.png',
    );
    await page.screenshot({ path: historyModalSessionsPath });
    console.log('Saved history modal sessions:', historyModalSessionsPath);

    // Switch to payments tab
    console.log('Switching to payments tab...');
    const paymentsTab = page.locator('.ds-dossier-nav-tab:has-text("سجل الدفعات")');
    if ((await paymentsTab.count()) > 0) {
      await paymentsTab.click();
      await page.waitForTimeout(600);
      const historyModalPaymentsPath = path.join(
        ARTIFACT_DIR,
        'course_history_modal_payments_v3.png',
      );
      await page.screenshot({ path: historyModalPaymentsPath });
      console.log('Saved history modal payments:', historyModalPaymentsPath);
    }

    // Click "تجديد كورس / شهر جديد" button
    console.log('Clicking renew course button...');
    const renewBtn = page.locator('.ds-btn-renew-course');
    if ((await renewBtn.count()) > 0) {
      await renewBtn.click();
      await page.waitForTimeout(1000);
      const renewModalPath = path.join(ARTIFACT_DIR, 'renew_course_modal_v3.png');
      await page.screenshot({ path: renewModalPath });
      console.log('Saved renew course modal:', renewModalPath);
    }
  }

  await browser.close();
  console.log('Screenshots v3 captured successfully!');
}

main().catch(console.error);
