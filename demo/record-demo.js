import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { MongoClient } from 'mongodb';
import { chromium } from 'playwright';

const BASE_URL = process.env.DEMO_BASE_URL || 'http://127.0.0.1:5176';
const DEMO_ADMIN_PHONE = process.env.DEMO_ADMIN_PHONE || '01099000111';
const DEMO_ADMIN_PASSWORD = process.env.DEMO_ADMIN_PASSWORD || 'DemoAdmin@2026';
const DEMO_PATIENT_NAME = 'نور الهدى محمد';
const DEMO_PATIENT_PHONE = '01099887755';
const DEMO_PATIENT_PHONE_E164 = '+201099887755';

function resolveBrowserPath() {
  const installed = chromium.executablePath();
  if (installed && fs.existsSync(installed)) return installed;

  const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  if (fs.existsSync(chromeSystem)) return chromeSystem;

  const cache = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  if (fs.existsSync(cache)) {
    for (const f of fs
      .readdirSync(cache)
      .filter((n) => /^chromium-\d+$/.test(n))
      .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]))) {
      for (const binary of ['chrome-win64/chrome.exe', 'chrome-win/chrome.exe']) {
        const p = path.join(cache, f, binary);
        if (fs.existsSync(p)) return p;
      }
    }
  }
  return undefined;
}

function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(
      password,
      salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(`scrypt:${salt}:${key.toString('hex')}`)),
    );
  });
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

async function prepareDemoDatabase() {
  if (!process.env.MONGODB_URI) return;
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  try {
    const db = client.db();

    // Clean only temporary bookings from previous runs of this demo script
    const oldDemoBookings = await db
      .collection('appointments')
      .find({ phone: DEMO_PATIENT_PHONE_E164 }, { projection: { _id: 1, reference: 1 } })
      .toArray();

    if (oldDemoBookings.length > 0) {
      const ids = oldDemoBookings.map((b) => b._id);
      const refs = oldDemoBookings.map((b) => b.reference);
      await db.collection('reservations').deleteMany({ appointmentId: { $in: ids } });
      await db.collection('appointments').deleteMany({ _id: { $in: ids } });
      await db.collection('audits').deleteMany({ target: { $in: refs } });
    }

    // Ensure dedicated demo admin account exists without modifying any existing user accounts
    const normalizedAdminPhone = DEMO_ADMIN_PHONE.startsWith('+20')
      ? DEMO_ADMIN_PHONE
      : `+20${DEMO_ADMIN_PHONE.replace(/^0/, '')}`;

    const existingAdmin = await db.collection('users').findOne({ phone: normalizedAdminPhone });
    if (!existingAdmin) {
      const now = new Date();
      await db.collection('users').insertOne({
        name: 'د. رنا ياسر الشورى (عرض)',
        phone: normalizedAdminPhone,
        passwordHash: await hashPassword(DEMO_ADMIN_PASSWORD),
        recoveryHash: sha256(crypto.randomBytes(24).toString('base64url')),
        role: 'admin',
        authVersion: 1,
        createdAt: now,
        updatedAt: now,
      });
    }
  } finally {
    await client.close();
  }
}

async function smoothScroll(page, steps = 5, deltaY = 350, delayMs = 700) {
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, deltaY);
    await page.waitForTimeout(delayMs);
  }
}

(async () => {
  await prepareDemoDatabase();

  const videosDir = path.resolve(process.cwd(), 'videos');
  fs.mkdirSync(videosDir, { recursive: true });

  const executablePath = resolveBrowserPath();
  const browser = await chromium.launch({
    headless: false,
    slowMo: 400,
    ...(executablePath ? { executablePath } : {}),
  });

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    recordVideo: { dir: videosDir, size: { width: 1920, height: 1080 } },
  });

  const page = await context.newPage();

  // Inject visible mouse cursor circle so pointer movements and clicks show up in the recording
  await page.addInitScript(() => {
    const installCursor = () => {
      if (document.getElementById('demo-cursor-indicator')) return;
      const cursor = document.createElement('div');
      cursor.id = 'demo-cursor-indicator';
      Object.assign(cursor.style, {
        position: 'fixed',
        top: '-40px',
        left: '-40px',
        width: '22px',
        height: '22px',
        borderRadius: '50%',
        background: 'rgba(16, 185, 129, 0.35)',
        border: '2.5px solid #065f46',
        boxShadow: '0 0 0 4px rgba(16, 185, 129, 0.15)',
        pointerEvents: 'none',
        zIndex: '2147483647',
        transform: 'translate(-50%, -50%) scale(1)',
        transition: 'transform 120ms ease, background 120ms ease',
      });
      document.documentElement.appendChild(cursor);

      window.addEventListener(
        'mousemove',
        (e) => {
          cursor.style.left = `${e.clientX}px`;
          cursor.style.top = `${e.clientY}px`;
        },
        { passive: true },
      );
      window.addEventListener(
        'mousedown',
        () => {
          cursor.style.transform = 'translate(-50%, -50%) scale(0.75)';
          cursor.style.background = 'rgba(16, 185, 129, 0.65)';
        },
        { passive: true },
      );
      window.addEventListener(
        'mouseup',
        () => {
          cursor.style.transform = 'translate(-50%, -50%) scale(1)';
          cursor.style.background = 'rgba(16, 185, 129, 0.35)';
        },
        { passive: true },
      );
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', installCursor, { once: true });
    } else {
      installCursor();
    }
  });

  const video = page.video();

  try {
    // 1. الصفحة الرئيسية (المشكلة والحل)
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);
    await smoothScroll(page, 4, 420, 650);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await page.waitForTimeout(1000);

    // 2. رحلة المريض: حجز موعد جديد
    await page.locator('.head-cta-btn').first().click();
    await page.waitForURL('**/booking');
    await page.locator('.booking-day-card').first().waitFor({ state: 'visible' });
    await page.waitForTimeout(1200);

    // اختيار أول يوم متاح به مواعيد
    let pickedSlot = false;
    const dayCards = page.locator('.booking-day-card:not(.is-closed)');
    const dayCount = await dayCards.count();
    for (let i = 0; i < dayCount; i++) {
      await dayCards.nth(i).click();
      await page.waitForTimeout(500);
      const availableSlot = page.locator('.times button:not(:disabled)').first();
      if ((await availableSlot.count()) > 0) {
        await availableSlot.click();
        pickedSlot = true;
        break;
      }
    }

    if (!pickedSlot) {
      const nextWeekBtn = page.locator('button[aria-label="الأسبوع التالي"]');
      if ((await nextWeekBtn.count()) > 0 && (await nextWeekBtn.isEnabled())) {
        await nextWeekBtn.click();
        await page.waitForTimeout(600);
        const nextDays = page.locator('.booking-day-card:not(.is-closed)');
        for (let i = 0; i < (await nextDays.count()); i++) {
          await nextDays.nth(i).click();
          await page.waitForTimeout(500);
          const availableSlot = page.locator('.times button:not(:disabled)').first();
          if ((await availableSlot.count()) > 0) {
            await availableSlot.click();
            pickedSlot = true;
            break;
          }
        }
      }
    }

    await page.waitForTimeout(1000);
    const nextBtn = page.locator('button:has-text("متابعة لبيانات التواصل")');
    if (await nextBtn.isVisible()) {
      await nextBtn.click();
      await page.waitForTimeout(800);
    }

    await page.fill('input[name="name"]', DEMO_PATIENT_NAME);
    await page.fill('input[name="phone"]', DEMO_PATIENT_PHONE);
    await page.locator('input[name="consent"]').check();
    await page.waitForTimeout(800);
    await page.locator('button:has-text("إرسال طلب الموعد")').click();
    await page.waitForURL('**/booking/track#*');
    await page.waitForTimeout(2500);

    // 3. صفحة دخول الدكتور/الأدمن
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    await page.fill('input[name="phone"]', DEMO_ADMIN_PHONE);
    await page.fill('input[name="password"]', DEMO_ADMIN_PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL('**/admin');
    await page.waitForTimeout(2000);

    // 4. لوحة الدكتور/الأدمن: جدول اليوم والمواعيد + تأكيد الحجز
    await smoothScroll(page, 2, 260, 650);
    await page.fill('input[aria-label="البحث عن موعد"]', DEMO_PATIENT_NAME);
    await page.locator('form.admin-appointment-search button[type="submit"]').click();
    await page.waitForTimeout(1200);

    const detailsBtn = page.locator('.console-table button:has-text("التفاصيل")').first();
    if ((await detailsBtn.count()) > 0) {
      await detailsBtn.click();
      await page.waitForTimeout(1200);

      const approveBtn = page.locator('.review-decisions button:has-text("تأكيد الموعد")');
      if ((await approveBtn.count()) > 0) {
        await approveBtn.click();
        await page.waitForTimeout(700);
        await page.getByRole('dialog').getByRole('button', { name: 'تأكيد وحفظ القرار' }).click();
        await page.waitForTimeout(1500);
      }

      const closeDetailsBtn = page.locator('button[aria-label="إغلاق تفاصيل الموعد"]');
      if ((await closeDetailsBtn.count()) > 0) {
        await closeDetailsBtn.click();
        await page.waitForTimeout(600);
      }
    }

    // 5. ملف المريض، خطة العلاج، وتتبع التقدم
    await page.click('nav a[href="/admin/patients"]');
    await page.waitForURL('**/admin/patients');
    await page.waitForTimeout(1500);

    const accountsTabBtn = page.locator('button:has-text("حسابات العملاء")').first();
    if ((await accountsTabBtn.count()) > 0) {
      await accountsTabBtn.click();
      await page.waitForTimeout(1200);
    }

    const searchInput = page.locator('input[placeholder*="ابحثي"]').first();
    if ((await searchInput.count()) > 0) {
      await searchInput.fill('مروة أحمد سلامة');
      await page.waitForTimeout(900);
    }

    const openFileBtn = page.locator('button:has-text("عرض الملف الطبي الكامل")').first();
    if ((await openFileBtn.count()) > 0) {
      await openFileBtn.click();
      await page.waitForURL('**/admin/patients/*');
      await page.waitForTimeout(2000);

      // تتبع التقدم (InBody)
      await smoothScroll(page, 2, 260, 700);

      // خطة العلاج (الروشتات والأنظمة الغذائية)
      const rxTab = page.locator('.ppf-tab-item:has-text("الروشتات والأنظمة الغذائية")');
      if ((await rxTab.count()) > 0) {
        await rxTab.click();
        await page.waitForTimeout(2000);
        await smoothScroll(page, 2, 240, 650);
      }
    }

    // 6. الفواتير والتقارير والتحليلات (مع سكرول بطيء)
    await page.click('nav a[href="/admin/dashboard"]');
    await page.waitForURL('**/admin/dashboard');
    await page.waitForTimeout(1800);

    const monthBtn = page.locator('.timeframe-segmented-pills button:has-text("هذا الشهر")');
    if ((await monthBtn.count()) > 0) {
      await monthBtn.click();
      await page.waitForTimeout(1500);
    }

    await smoothScroll(page, 5, 300, 800);
    await page.waitForTimeout(1500);
  } finally {
    await context.close(); // لازم يتقفل عشان الفيديو يتحفظ
    await browser.close();
    if (video) {
      const savedPath = await video.path();
      console.log(`Demo video saved to: ${savedPath}`);
    }
  }
})();
