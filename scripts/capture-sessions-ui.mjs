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

  // 1. Dashboard Overview Screenshot
  const overviewPath = path.join(ARTIFACT_DIR, 'device_sessions_dashboard_v2.png');
  await page.screenshot({ path: overviewPath, fullPage: true });
  console.log('Saved overview screenshot:', overviewPath);

  // 2. Click on "تسجيل جلسة وسداد" on Yusuf's card
  console.log('Opening attend session modal...');
  const attendButtons = page.locator('.ds-btn-attend-session');
  if ((await attendButtons.count()) > 0) {
    await attendButtons.first().click();
    await page.waitForTimeout(1000);
    const modalPath = path.join(ARTIFACT_DIR, 'attend_session_modal_v2.png');
    await page.screenshot({ path: modalPath });
    console.log('Saved attend modal screenshot:', modalPath);

    // Close modal
    await page.click('button:has-text("إلغاء")');
    await page.waitForTimeout(600);
  }

  // 3. Open "فتح كورس جديد لمريض" modal
  console.log('Opening new course modal...');
  const newCourseBtn = page.locator('button:has-text("فتح كورس جديد لمريض")');
  if ((await newCourseBtn.count()) > 0) {
    await newCourseBtn.first().click();
    await page.waitForTimeout(1000);
    const newCourseModalPath = path.join(ARTIFACT_DIR, 'new_course_modal_v2.png');
    await page.screenshot({ path: newCourseModalPath });
    console.log('Saved new course modal screenshot:', newCourseModalPath);
  }

  await browser.close();
  console.log('Done capturing all screenshots!');
}

main().catch(console.error);
