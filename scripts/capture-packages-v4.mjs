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

  // 1. Open "إدارة برامج وأسعار الأجهزة" modal
  console.log('Opening ManagePackagesModal...');
  const managePackagesBtn = page.locator('button:has-text("إدارة برامج وأسعار الأجهزة")');
  if ((await managePackagesBtn.count()) > 0) {
    await managePackagesBtn.click();
    await page.waitForTimeout(1000);

    const packagesListPath = path.join(ARTIFACT_DIR, 'manage_packages_modal_list_v4.png');
    await page.screenshot({ path: packagesListPath });
    console.log('Saved packages list modal:', packagesListPath);

    // Click "تعديل السعر والبيانات" on first package
    console.log('Opening package edit form...');
    const editBtn = page.locator('.ds-btn-pkg-edit');
    if ((await editBtn.count()) > 0) {
      await editBtn.first().click();
      await page.waitForTimeout(800);

      const packagesFormPath = path.join(ARTIFACT_DIR, 'manage_packages_modal_form_v4.png');
      await page.screenshot({ path: packagesFormPath });
      console.log('Saved packages form modal:', packagesFormPath);
    }

    // Close packages modal
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
  }

  // 2. Open Course History modal for Nourhan to verify star is removed
  console.log('Opening Nourhan course history modal...');
  const historyBtns = page.locator('button[title*="كشف حساب"]');
  if ((await historyBtns.count()) > 0) {
    // Nourhan is one of the cards
    await historyBtns.nth(3).click();
    await page.waitForTimeout(1000);

    const noStarModalPath = path.join(ARTIFACT_DIR, 'course_history_modal_no_star_v4.png');
    await page.screenshot({ path: noStarModalPath });
    console.log('Saved course history modal without star:', noStarModalPath);
  }

  await browser.close();
  console.log('All v4 screenshots captured successfully!');
}

main().catch(console.error);
