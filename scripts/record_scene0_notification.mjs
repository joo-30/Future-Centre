import path from 'node:path';
import fs from 'node:fs';
import { chromium } from '@playwright/test';

const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const RAW_DIR = 'E:/Future Center/Future-Center/video_production/raw';

if (!fs.existsSync(RAW_DIR)) {
  fs.mkdirSync(RAW_DIR, { recursive: true });
}

async function recordNotificationScene() {
  console.log('Recording Scene 0: Smartphone Notification Opening...');

  const browser = await chromium.launch({
    executablePath: chromeSystem,
    headless: true,
  });

  const sceneDir = path.join(RAW_DIR, 'scene0_temp');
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

  const html = `
    <!DOCTYPE html>
    <html lang="ar" dir="rtl">
    <head>
      <meta charset="UTF-8">
      <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
          width: 540px;
          height: 1100px;
          font-family: 'Cairo', system-ui, sans-serif;
          background: radial-gradient(circle at 50% 30%, #064e3b 0%, #022c22 45%, #01140e 100%);
          color: #ffffff;
          position: relative;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          align-items: center;
        }

        /* Ambient Glow Spheres */
        .glow-1 {
          position: absolute;
          width: 380px;
          height: 380px;
          background: radial-gradient(circle, rgba(16, 185, 129, 0.25) 0%, transparent 70%);
          top: -80px;
          left: 50%;
          transform: translateX(-50%);
          filter: blur(50px);
        }

        .glow-2 {
          position: absolute;
          width: 300px;
          height: 300px;
          background: radial-gradient(circle, rgba(228, 238, 167, 0.15) 0%, transparent 70%);
          bottom: 120px;
          right: -50px;
          filter: blur(60px);
        }

        /* Status Bar */
        .status-bar {
          width: 100%;
          padding: 16px 28px 0;
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 14px;
          font-weight: 700;
          color: #f1f5f9;
          z-index: 10;
        }

        .status-icons {
          display: flex;
          gap: 6px;
          align-items: center;
        }

        /* Lock Screen Header / Clock */
        .lock-header {
          margin-top: 55px;
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          z-index: 10;
        }

        .lock-icon {
          font-size: 20px;
          margin-bottom: 8px;
          opacity: 0.8;
        }

        .lock-date {
          font-size: 15px;
          font-weight: 600;
          color: #a7f3d0;
          margin-bottom: 4px;
        }

        .lock-time {
          font-size: 76px;
          font-weight: 900;
          line-height: 1;
          letter-spacing: -1px;
          color: #ffffff;
          text-shadow: 0 4px 20px rgba(0,0,0,0.4);
        }

        /* Notification Card */
        .notification-container {
          width: 100%;
          padding: 0 24px;
          margin-top: 40px;
          z-index: 20;
          perspective: 1000px;
        }

        .notification-card {
          background: rgba(3, 40, 30, 0.85);
          backdrop-filter: blur(24px);
          -webkit-backdrop-filter: blur(24px);
          border: 1.5px solid rgba(52, 211, 153, 0.4);
          border-radius: 24px;
          padding: 18px 20px;
          box-shadow: 0 20px 45px rgba(0, 0, 0, 0.5), 0 0 30px rgba(16, 185, 129, 0.25);
          display: flex;
          flex-direction: column;
          gap: 10px;
          transform: translateY(-60px);
          opacity: 0;
          transition: all 0.7s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .notification-card.is-visible {
          transform: translateY(0);
          opacity: 1;
        }

        .notification-card.is-tapped {
          transform: scale(0.97);
          border-color: #e4eea7;
          box-shadow: 0 0 40px rgba(228, 238, 167, 0.5);
        }

        .card-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .app-badge {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .app-icon {
          width: 36px;
          height: 36px;
          border-radius: 10px;
          background: linear-gradient(135deg, #059669 0%, #047857 100%);
          border: 1px solid #34d399;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 18px;
          box-shadow: 0 4px 10px rgba(0,0,0,0.3);
        }

        .app-name {
          font-size: 14px;
          font-weight: 700;
          color: #ecfdf5;
        }

        .notif-time {
          font-size: 12px;
          font-weight: 600;
          color: #94a3b8;
        }

        .card-body {
          display: flex;
          flex-direction: column;
          gap: 4px;
          padding-right: 4px;
        }

        .card-title {
          font-size: 16px;
          font-weight: 800;
          color: #ffffff;
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .card-text {
          font-size: 13.5px;
          font-weight: 500;
          color: #d1fae5;
          line-height: 1.45;
        }

        .card-action-bar {
          margin-top: 6px;
          display: flex;
          gap: 8px;
        }

        .action-pill {
          background: rgba(228, 238, 167, 0.15);
          border: 1px solid rgba(228, 238, 167, 0.4);
          color: #e4eea7;
          font-size: 12.5px;
          font-weight: 700;
          padding: 6px 14px;
          border-radius: 999px;
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }

        .action-pill.is-primary {
          background: #e4eea7;
          color: #064e3b;
          border-color: #e4eea7;
        }

        /* Touch Pointer / Tap Ripple */
        .touch-pointer {
          position: absolute;
          width: 44px;
          height: 44px;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.4);
          border: 2px solid #ffffff;
          box-shadow: 0 0 25px rgba(228, 238, 167, 0.8);
          pointer-events: none;
          opacity: 0;
          transform: scale(0.5);
          transition: all 0.35s ease;
          z-index: 100;
        }

        .touch-pointer.is-active {
          opacity: 1;
          transform: scale(1.1);
        }

        /* Bottom Lock Screen Bar */
        .bottom-actions {
          position: absolute;
          bottom: 35px;
          left: 0;
          right: 0;
          display: flex;
          justify-content: space-between;
          padding: 0 45px;
          z-index: 10;
        }

        .circle-tool {
          width: 50px;
          height: 50px;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.15);
          backdrop-filter: blur(10px);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 20px;
        }

        .home-indicator {
          position: absolute;
          bottom: 10px;
          left: 50%;
          transform: translateX(-50%);
          width: 140px;
          height: 5px;
          background: #ffffff;
          border-radius: 999px;
          opacity: 0.6;
        }
      </style>
    </head>
    <body>
      <div class="glow-1"></div>
      <div class="glow-2"></div>

      <!-- Status Bar -->
      <div class="status-bar">
        <span>09:41</span>
        <div class="status-icons">
          <span>5G</span>
          <span>100% 🔋</span>
        </div>
      </div>

      <!-- Lock Header -->
      <div class="lock-header">
        <div class="lock-icon">🔒</div>
        <div class="lock-date">الأربعاء، 25 نوفمبر</div>
        <div class="lock-time">09:41</div>
      </div>

      <!-- Notification Card -->
      <div class="notification-container">
        <div class="notification-card" id="card">
          <div class="card-top">
            <div class="app-badge">
              <div class="app-icon">🌿</div>
              <span class="app-name">مركز المستقبل — د. رنا الشوري</span>
            </div>
            <span class="notif-time">الآن</span>
          </div>
          <div class="card-body">
            <div class="card-title">✨ تم تأكيد حجزك وموعد قياس InBody بنجاح!</div>
            <p class="card-text">أهلاً بكِ سارة.. خطتكِ المتكاملة لصحة أفضل وجسم مثالي تبدأ الآن 🌿 انقري لفتح النظام ومتابعة ملفكِ.</p>
          </div>
          <div class="card-action-bar">
            <span class="action-pill is-primary" id="openBtn">فتح المنظومة ↗</span>
            <span class="action-pill">معاينة الباركود QR</span>
          </div>
        </div>
      </div>

      <div class="touch-pointer" id="pointer"></div>

      <!-- Bottom Lock Actions -->
      <div class="bottom-actions">
        <div class="circle-tool">🔦</div>
        <div class="circle-tool">📷</div>
      </div>

      <div class="home-indicator"></div>
    </body>
    </html>
  `;

  await page.setContent(html);
  await page.waitForTimeout(600);

  // 1. Reveal notification with spring bounce
  await page.evaluate(() => {
    document.getElementById('card').classList.add('is-visible');
  });
  await page.waitForTimeout(1600);

  // 2. Animate finger tap onto "فتح المنظومة"
  const btnPos = await page.evaluate(() => {
    const btn = document.getElementById('openBtn');
    const rect = btn.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });

  await page.evaluate((pos) => {
    const pointer = document.getElementById('pointer');
    pointer.style.left = `${pos.x - 22}px`;
    pointer.style.top = `${pos.y - 22}px`;
    pointer.classList.add('is-active');
    document.getElementById('card').classList.add('is-tapped');
  }, btnPos);

  await page.waitForTimeout(1400);

  await page.close();
  await context.close();
  await browser.close();

  // Find recorded file and rename
  const files = fs.readdirSync(sceneDir).filter((f) => f.endsWith('.webm'));
  if (files.length > 0) {
    const oldPath = path.join(sceneDir, files[0]);
    const finalPath = path.join(RAW_DIR, 'scene0_notification.webm');
    if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
    fs.renameSync(oldPath, finalPath);
    try {
      fs.rmdirSync(sceneDir);
    } catch (e) {}
    console.log(`Saved: ${finalPath}`);
  }
}

recordNotificationScene().catch(console.error);
