import path from 'node:path';
import fs from 'node:fs';
import { chromium } from '@playwright/test';

const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OVERLAYS_DIR = 'E:/Future Center/Future-Center/video_production/overlays';

if (!fs.existsSync(OVERLAYS_DIR)) {
  fs.mkdirSync(OVERLAYS_DIR, { recursive: true });
}

const sceneOverlays = [
  {
    id: 1,
    chapter: 'الفصل 01 • برامج العيادة والخدمات الذكية',
    title: 'مركز المستقبل للتغذية العلاجية',
    sub: 'باقة المتابعة المتكاملة 280 ج.م — متابعة أسبوعية وخطة مخصصة بدون حرمان',
    features: ['إشراف د. رنا ياسر الشوري', 'خدمات متوازنة 2×2', 'طلب البرنامج المباشر'],
  },
  {
    id: 2,
    chapter: 'الفصل 02 • مرشد البداية التفاعلي',
    title: 'مش متأكدة تبدأي منين؟',
    sub: 'مرشد ذكي يحدد هدفكِ ويوجهكِ للمسار الأنسب بناءً على طبيعة يومكِ',
    features: ['تحديد الهدف الصحي', 'تحليل التجارب السابقة', 'توصية علاجية فورية'],
  },
  {
    id: 3,
    chapter: 'الفصل 03 • نتائج موثقة قبل وبعد',
    title: 'قصص نجاح ومحادثات موثقة',
    sub: 'حالات واقعية موثقة من داخل العيادة — معاينة صور التحول وتجارب المرضى',
    features: ['توثيق سريري بالمركز', 'معاينة Lightbox فائق الدقة', 'آراء مرضى حقيقية'],
  },
  {
    id: 4,
    chapter: 'الفصل 04 • الحجز الفوري وبطاقة QR',
    title: 'بطاقة المريض الرقمية (QR Pass)',
    sub: 'حجز الموعد واستلام كود الدخول الرقمي فوراً لمسحه بالعيادة بدون انتظار',
    features: ['حجز مؤكد بلحظات', 'باركود دخول رقمي ذكي', 'تنظيم سريري متكامل'],
  },
  {
    id: 5,
    chapter: 'الفصل 05 • لوحة تشغيل العيادة (Admin OS)',
    title: 'النبض المالي والتشغيلي لليوم',
    sub: 'إدارة العمليات وحالات اليوم لحظياً، متابعة الإيرادات، وسكانر كود المريض',
    features: ['متابعة الإيرادات المباشرة', 'أجندة وسعة العيادة', 'سكانر كود المريض QR'],
  },
  {
    id: 6,
    chapter: 'الفصل 06 • رعاية وملف المريض السريري',
    title: 'حاسبة الـ BMI والروشتة الغذائية',
    sub: 'حساب فوري للمؤشرات الحيوية والسعرات واحتياج الماء وتوليد الروشتة',
    features: ['مؤشر كتلة الجسم التفاعلي', 'حساب BMR والسعرات', 'إصدار الروشتة الذكية'],
  },
];

async function generateOverlays() {
  console.log('Generating High-Resolution Overlays...');

  const browser = await chromium.launch({
    executablePath: chromeSystem,
    headless: true,
  });

  const page = await browser.newPage();
  await page.setViewportSize({ width: 1080, height: 1920 });

  for (const s of sceneOverlays) {
    const html = `
      <!DOCTYPE html>
      <html lang="ar" dir="rtl">
      <head>
        <meta charset="UTF-8">
        <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
        <style>
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            width: 1080px;
            height: 1920px;
            background: transparent;
            font-family: 'Cairo', system-ui, sans-serif;
            position: relative;
            overflow: hidden;
          }

          /* Top Floating Header */
          .top-bar {
            position: absolute;
            top: 45px;
            left: 50px;
            right: 50px;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 12px;
          }

          .brand-pill {
            display: inline-flex;
            align-items: center;
            gap: 12px;
            background: rgba(3, 38, 28, 0.9);
            border: 1.5px solid rgba(52, 211, 153, 0.45);
            padding: 10px 28px;
            border-radius: 999px;
            box-shadow: 0 12px 35px rgba(0,0,0,0.5), 0 0 20px rgba(16, 185, 129, 0.2);
            backdrop-filter: blur(16px);
          }

          .brand-dot {
            width: 10px;
            height: 10px;
            background: #10b981;
            border-radius: 50%;
            box-shadow: 0 0 14px #10b981;
          }

          .brand-text {
            color: #ecfdf5;
            font-size: 22px;
            font-weight: 800;
            letter-spacing: -0.2px;
          }

          .chapter-tag {
            background: rgba(15, 23, 42, 0.85);
            border: 1px solid rgba(228, 238, 167, 0.35);
            color: #e4eea7;
            font-size: 19px;
            font-weight: 700;
            padding: 6px 22px;
            border-radius: 999px;
            box-shadow: 0 8px 20px rgba(0,0,0,0.3);
          }

          /* Bottom Feature Card */
          .bottom-bar {
            position: absolute;
            bottom: 45px;
            left: 50px;
            right: 50px;
            background: rgba(2, 28, 20, 0.94);
            border: 1.5px solid rgba(52, 211, 153, 0.4);
            border-radius: 30px;
            padding: 26px 36px;
            box-shadow: 0 25px 60px rgba(0,0,0,0.65), 0 0 45px rgba(5, 150, 105, 0.25);
            backdrop-filter: blur(24px);
            display: flex;
            flex-direction: column;
            gap: 12px;
          }

          .bottom-title {
            color: #ffffff;
            font-size: 31px;
            font-weight: 900;
            line-height: 1.25;
            display: flex;
            align-items: center;
            justify-content: space-between;
          }

          .bottom-title-badge {
            background: linear-gradient(135deg, #059669 0%, #047857 100%);
            border: 1px solid #34d399;
            color: #ffffff;
            font-size: 15px;
            font-weight: 800;
            padding: 6px 14px;
            border-radius: 10px;
            letter-spacing: 0.5px;
          }

          .bottom-sub {
            color: #d1fae5;
            font-size: 20px;
            font-weight: 600;
            line-height: 1.45;
          }

          .pills-row {
            display: flex;
            gap: 12px;
            margin-top: 4px;
          }

          .feature-pill {
            background: rgba(255, 255, 255, 0.08);
            border: 1px solid rgba(228, 238, 167, 0.25);
            color: #e4eea7;
            font-size: 16.5px;
            font-weight: 700;
            padding: 6px 18px;
            border-radius: 999px;
            display: inline-flex;
            align-items: center;
            gap: 6px;
          }
        </style>
      </head>
      <body>
        <div class="top-bar">
          <div class="brand-pill">
            <span class="brand-dot"></span>
            <span class="brand-text">مركز المستقبل للتغذية العلاجية</span>
          </div>
          <span class="chapter-tag">${s.chapter}</span>
        </div>

        <div class="bottom-bar">
          <div class="bottom-title">
            <span>${s.title}</span>
            <span class="bottom-title-badge">د. رنا الشوري</span>
          </div>
          <p class="bottom-sub">${s.sub}</p>
          <div class="pills-row">
            ${s.features.map((f) => `<span class="feature-pill">✓ ${f}</span>`).join('')}
          </div>
        </div>
      </body>
      </html>
    `;

    await page.setContent(html);
    await page.waitForTimeout(500);

    const outPath = path.join(OVERLAYS_DIR, `overlay_${s.id}.png`);
    await page.screenshot({ path: outPath, omitBackground: true });
    console.log(`Rendered: overlay_${s.id}.png`);
  }

  // Grand Finale Outro Card
  const outroHtml = `
    <!DOCTYPE html>
    <html lang="ar" dir="rtl">
    <head>
      <meta charset="UTF-8">
      <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body {
          width: 1080px;
          height: 1920px;
          background: radial-gradient(circle at 50% 40%, #032b1f 0%, #011c14 55%, #010e0a 100%);
          font-family: 'Cairo', system-ui, sans-serif;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-align: center;
          padding: 60px;
          position: relative;
          overflow: hidden;
        }

        .outro-glow {
          position: absolute;
          width: 700px;
          height: 700px;
          background: radial-gradient(circle, rgba(16, 185, 129, 0.3) 0%, transparent 70%);
          border-radius: 50%;
          filter: blur(70px);
          z-index: 1;
        }

        .outro-content {
          position: relative;
          z-index: 2;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 26px;
        }

        .logo-box {
          width: 140px;
          height: 140px;
          background: linear-gradient(135deg, #059669 0%, #047857 100%);
          border: 3px solid #34d399;
          border-radius: 40px;
          display: flex;
          align-items: center;
          justify-content: center;
          box-shadow: 0 25px 60px rgba(5, 150, 105, 0.45);
        }

        .logo-icon {
          font-size: 70px;
        }

        h1 {
          color: #ffffff;
          font-size: 54px;
          font-weight: 900;
          line-height: 1.2;
          letter-spacing: -0.5px;
        }

        h2 {
          color: #e4eea7;
          font-size: 32px;
          font-weight: 800;
        }

        p {
          color: #d1fae5;
          font-size: 25px;
          font-weight: 600;
          max-width: 820px;
          line-height: 1.6;
        }

        .cta-box {
          margin-top: 15px;
          background: #e4eea7;
          color: #064e3b;
          font-size: 29px;
          font-weight: 900;
          padding: 20px 54px;
          border-radius: 999px;
          box-shadow: 0 15px 45px rgba(228, 238, 167, 0.35);
        }

        .contact-info {
          margin-top: 25px;
          display: flex;
          gap: 24px;
          color: #a7f3d0;
          font-size: 20px;
          font-weight: 700;
        }

        .contact-pill {
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(52, 211, 153, 0.3);
          padding: 8px 20px;
          border-radius: 999px;
        }
      </style>
    </head>
    <body>
      <div class="outro-glow"></div>
      <div class="outro-content">
        <div class="logo-box">
          <span class="logo-icon">🌿</span>
        </div>
        <h1>مركز المستقبل للتغذية العلاجية</h1>
        <h2>د. رنا ياسر الشوري</h2>
        <p>ابدأي رحلتكِ الصحية الآن وتخلصي من الوزن الزائد بدون حرمان</p>
        <div class="cta-box">احجزي موعدكِ واستشارتكِ الآن ↗</div>
        <div class="contact-info">
          <span class="contact-pill">📍 كفر الزيات — الدلجاوي</span>
          <span class="contact-pill">📱 01041504201</span>
        </div>
      </div>
    </body>
    </html>
  `;

  await page.setContent(outroHtml);
  await page.waitForTimeout(500);
  const outroPath = path.join(OVERLAYS_DIR, 'overlay_outro.png');
  await page.screenshot({ path: outroPath });
  console.log(`Rendered: overlay_outro.png`);

  await browser.close();
  console.log('ALL OVERLAYS GENERATED SUCCESSFULLY!');
}

generateOverlays().catch(console.error);
