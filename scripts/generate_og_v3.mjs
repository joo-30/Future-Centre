import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

function getBase64DataUri(relPath, mimeType) {
  const fullPath = path.resolve(__dirname, relPath);
  if (!fs.existsSync(fullPath)) {
    console.warn(`File not found: ${fullPath}`);
    return '';
  }
  const buffer = fs.readFileSync(fullPath);
  return `data:${mimeType};base64,${buffer.toString('base64')}`;
}

const fontBase64 = getBase64DataUri('../client/public/assets/Alexandria.ttf', 'font/ttf');
const drRanaPortrait = getBase64DataUri(
  '../client/public/assets/doctor-profile-portrait.webp',
  'image/webp',
);
const brandMark = getBase64DataUri('../client/public/assets/brand-mark.png', 'image/png');
const porcelainArt = getBase64DataUri(
  '../client/public/assets/doctor-profile-porcelain.webp',
  'image/webp',
);

const globalCss = `
  @font-face {
    font-family: 'Alexandria';
    src: url('${fontBase64}') format('truetype');
    font-weight: 300 800;
  }
  *, *::before, *::after {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }
  html, body {
    width: 1200px;
    height: 630px;
    overflow: hidden;
    margin: 0;
    padding: 0;
    font-family: 'Alexandria', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
`;

// =========================================================================
// OPTION 1: The Masterclass Signature (تطوير احترافي للصورة الثانية بدون زحمة)
// =========================================================================
const htmlV3_1 = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${globalCss}
    body {
      background-color: #faf8f5;
      background-image: 
        radial-gradient(#d4dfda 1.1px, transparent 1.1px),
        radial-gradient(circle at 65% 40%, #ffffff 0%, #faf8f4 60%, #eee7db 100%);
      background-size: 28px 28px, 100% 100%;
      color: #063126;
      display: flex;
      flex-direction: row;
      justify-content: space-between;
      align-items: center;
      padding: 55px 85px;
      position: relative;
    }

    .ambient-soft-glow {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 800px;
      height: 500px;
      background: radial-gradient(ellipse, rgba(255, 255, 255, 0.8) 0%, rgba(250, 248, 244, 0) 70%);
      pointer-events: none;
      z-index: 1;
    }

    /* Right Side: Clean Typography */
    .hero-text-side {
      flex: 1;
      max-width: 580px;
      z-index: 2;
    }

    .brand-top-row {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 26px;
    }
    .brand-icon-box {
      width: 40px;
      height: 40px;
      background: #063126;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 7px;
      box-shadow: 0 4px 14px rgba(6, 49, 38, 0.16);
    }
    .brand-icon-box img {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .brand-title-wrap h2 {
      font-size: 17px;
      font-weight: 800;
      color: #063126;
      line-height: 1.2;
    }
    .brand-title-wrap p {
      font-size: 12.5px;
      font-weight: 500;
      color: #617d73;
    }

    .main-headline {
      font-size: 48px;
      font-weight: 800;
      line-height: 1.25;
      color: #063126;
      letter-spacing: -0.8px;
      margin-bottom: 18px;
    }
    .main-headline .accent-line {
      color: #178062;
      display: block;
    }

    .clean-subtext {
      font-size: 18px;
      line-height: 1.65;
      color: #415e54;
      font-weight: 400;
      margin-bottom: 26px;
      max-width: 510px;
    }

    .doctor-badge-inline {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      padding: 9px 18px;
      background: #ffffff;
      border: 1px solid rgba(6, 49, 38, 0.1);
      border-radius: 12px;
      box-shadow: 0 4px 14px rgba(6, 49, 38, 0.04);
      margin-bottom: 30px;
      font-size: 14.5px;
      font-weight: 700;
      color: #063126;
    }
    .doctor-badge-inline .gold-emaso {
      color: #947113;
      font-weight: 700;
      background: #fdf6e2;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 12.5px;
    }

    .footer-bar {
      display: flex;
      align-items: center;
      gap: 18px;
      padding-top: 18px;
      border-top: 1px solid rgba(6, 49, 38, 0.1);
      font-size: 13.5px;
      font-weight: 600;
      color: #638075;
    }
    .footer-bar .site {
      color: #063126;
      font-weight: 700;
      direction: ltr;
    }

    /* Left Side: Seamless Doctor + Porcelain Wave */
    .hero-visual-side {
      width: 410px;
      height: 520px;
      position: relative;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      z-index: 2;
    }
    .porcelain-backdrop-multiply {
      position: absolute;
      width: 410px;
      height: 410px;
      bottom: 20px;
      left: 0;
      transform: scaleX(-1);
      mix-blend-mode: multiply; /* Eliminates white background perfectly */
      opacity: 0.95;
      z-index: 1;
      pointer-events: none;
    }
    .doctor-cutout-img {
      position: relative;
      z-index: 2;
      width: 385px;
      height: auto;
      object-fit: contain;
      filter: drop-shadow(0 20px 35px rgba(6, 49, 38, 0.12));
    }
    .dr-floating-nameplate {
      position: absolute;
      bottom: 20px;
      right: 25px;
      z-index: 3;
      background: #ffffff;
      padding: 9px 18px;
      border-radius: 14px;
      border: 1px solid rgba(6, 49, 38, 0.08);
      box-shadow: 0 10px 24px rgba(6, 49, 38, 0.08);
      text-align: right;
    }
    .dr-floating-nameplate strong {
      display: block;
      font-size: 14.5px;
      color: #063126;
    }
    .dr-floating-nameplate small {
      display: block;
      font-size: 12px;
      color: #178062;
      font-weight: 600;
      margin-top: 1px;
    }
  </style>
</head>
<body>
  <div class="ambient-soft-glow"></div>

  <div class="hero-text-side">
    <div class="brand-top-row">
      <div class="brand-icon-box">
        <img src="${brandMark}" alt="">
      </div>
      <div class="brand-title-wrap">
        <h2>مركز المستقبل للتغذية وتنسيق القوام</h2>
        <p>إشراف طبي متكامل · كفر الزيات</p>
      </div>
    </div>

    <h1 class="main-headline">
      صحتكِ تبدأ بفهمكِ..
      <span class="accent-line">ورعايتكِ بخطة تناسب حياتكِ.</span>
    </h1>

    <p class="clean-subtext">
      برامج علاجية مخصصة ومصممة لطبيعة جسمكِ ونسق يومكِ، بنتائج حقيقية بدون حرمان.
    </p>

    <div class="doctor-badge-inline">
      <span>د. رنا ياسر الشورى</span>
      <span class="gold-emaso">عضو EMASO</span>
    </div>

    <div class="footer-bar">
      <span>📍 كفر الزيات — أعلى أورانج</span>
      <span>•</span>
      <span>⚡ حجز موعد إلكتروني</span>
      <span>•</span>
      <span class="site">futurecenter-clinic.com</span>
    </div>
  </div>

  <div class="hero-visual-side">
    <img src="${porcelainArt}" class="porcelain-backdrop-multiply" alt="">
    <img src="${drRanaPortrait}" class="doctor-cutout-img" alt="د. رنا ياسر الشورى">
    <div class="dr-floating-nameplate">
      <strong>د. رنا ياسر الشورى</strong>
      <small>أخصائية التغذية العلاجية والسمنة</small>
    </div>
  </div>
</body>
</html>`;

// =========================================================================
// OPTION 2: The Framed Card Sanctuary (نفس روح كوفر الفيسبوك الفاتح بالظبط)
// =========================================================================
const htmlV3_2 = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${globalCss}
    body {
      background-color: #f7f6f2;
      background-image: 
        radial-gradient(#dbe3de 1.2px, transparent 1.2px),
        radial-gradient(circle at 50% 50%, #ffffff 0%, #f7f5ef 70%, #ede7dc 100%);
      background-size: 24px 24px, 100% 100%;
      color: #063428;
      display: flex;
      flex-direction: row;
      justify-content: space-between;
      align-items: center;
      padding: 45px 75px;
      position: relative;
    }

    .main-text-col {
      flex: 1;
      max-width: 590px;
      z-index: 2;
    }

    .pill-header {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 6px 16px;
      background: #ffffff;
      border: 1px solid rgba(6, 52, 40, 0.1);
      border-radius: 999px;
      box-shadow: 0 4px 12px rgba(6, 52, 40, 0.04);
      margin-bottom: 22px;
    }
    .pill-header img {
      width: 18px;
      height: 18px;
      object-fit: contain;
    }
    .pill-header span {
      font-size: 13.5px;
      font-weight: 700;
      color: #063428;
    }

    .headline-v2 {
      font-size: 47px;
      font-weight: 800;
      line-height: 1.26;
      color: #063428;
      letter-spacing: -0.7px;
      margin-bottom: 16px;
    }
    .headline-v2 .green-part {
      color: #178062;
    }

    .sub-v2 {
      font-size: 18.5px;
      line-height: 1.6;
      color: #48655b;
      font-weight: 400;
      margin-bottom: 24px;
      max-width: 510px;
    }

    .doctor-callout {
      display: flex;
      align-items: center;
      gap: 14px;
      margin-bottom: 28px;
    }
    .emaso-tag {
      background: #063428;
      color: #ffffff;
      padding: 6px 14px;
      border-radius: 8px;
      font-size: 12.5px;
      font-weight: 700;
      letter-spacing: 0.5px;
    }
    .doctor-titles {
      font-size: 15px;
      font-weight: 700;
      color: #063428;
    }

    .footer-pills {
      display: flex;
      align-items: center;
      gap: 16px;
      padding-top: 18px;
      border-top: 1px solid rgba(6, 52, 40, 0.1);
      font-size: 13.5px;
      font-weight: 600;
      color: #678378;
    }
    .footer-pills .domain {
      color: #063428;
      font-weight: 700;
      direction: ltr;
    }

    /* Left Side: Framed Doctor Card (Inspired directly by facebook_cover_light) */
    .doctor-card-container {
      width: 370px;
      height: 500px;
      background: #ffffff;
      border-radius: 28px;
      border: 1px solid rgba(6, 52, 40, 0.08);
      box-shadow: 0 20px 50px rgba(6, 52, 40, 0.08), 0 2px 6px rgba(0,0,0,0.02);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      padding: 24px 20px 20px 20px;
      position: relative;
      z-index: 2;
    }
    .card-top-tag {
      position: absolute;
      top: 16px;
      right: 18px;
      background: #eef6f2;
      color: #178062;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
    }
    .dr-portrait-framed {
      width: 320px;
      height: auto;
      object-fit: contain;
      margin-top: 25px;
      filter: drop-shadow(0 10px 20px rgba(6, 52, 40, 0.06));
    }
    .dr-card-footer {
      width: 100%;
      text-align: center;
      padding-top: 12px;
      border-top: 1px solid rgba(6, 52, 40, 0.06);
    }
    .dr-card-footer h3 {
      font-size: 16px;
      font-weight: 800;
      color: #063428;
    }
    .dr-card-footer p {
      font-size: 12px;
      color: #8b6e1b;
      font-weight: 600;
      margin-top: 2px;
    }
  </style>
</head>
<body>
  <div class="main-text-col">
    <div class="pill-header">
      <img src="${brandMark}" alt="">
      <span>مركز المستقبل للتغذية العلاجية</span>
    </div>

    <h1 class="headline-v2">
      رعاية طبية تبدأ بفهمكِ..<br>
      <span class="green-part">ونتائج واقعية تدوم.</span>
    </h1>

    <p class="sub-v2">
      خطة تغذية متكاملة مصممة لظروف يومكِ وروتينكِ، بأحدث المعايير الطبية وأجهزة الـ InBody المعتمدة.
    </p>

    <div class="doctor-callout">
      <span class="emaso-tag">EMASO</span>
      <span class="doctor-titles">بإشراف د. رنا ياسر الشورى · أخصائية التغذية العلاجية</span>
    </div>

    <div class="footer-pills">
      <span>📍 كفر الزيات — أعلى أورانج</span>
      <span>•</span>
      <span>⚡ حجز موعد فوري</span>
      <span>•</span>
      <span class="domain">futurecenter-clinic.com</span>
    </div>
  </div>

  <div class="doctor-card-container">
    <div class="card-top-tag">✓ استشارات معتمدة</div>
    <img src="${drRanaPortrait}" class="dr-portrait-framed" alt="د. رنا ياسر الشورى">
    <div class="dr-card-footer">
      <h3>د. رنا ياسر الشورى</h3>
      <p>أخصائية التغذية العلاجية ونحت القوام</p>
    </div>
  </div>
</body>
</html>`;

// =========================================================================
// OPTION 3: The Ultra-Minimal Luxury (أقصى درجات الهدوء والبساطة - كلمات قليلة جداً)
// =========================================================================
const htmlV3_3 = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${globalCss}
    body {
      background: #faf9f6;
      background: radial-gradient(circle at 60% 45%, #ffffff 0%, #faf8f3 55%, #f1ebdE 100%);
      color: #042920;
      display: flex;
      flex-direction: row;
      justify-content: space-between;
      align-items: center;
      padding: 55px 90px;
      position: relative;
    }

    .text-column-clean {
      flex: 1;
      max-width: 580px;
      z-index: 2;
    }

    .mini-badge {
      font-size: 14px;
      font-weight: 700;
      color: #178062;
      margin-bottom: 24px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .mini-badge::before {
      content: '';
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #178062;
    }

    .huge-clean-title {
      font-size: 54px;
      font-weight: 800;
      line-height: 1.2;
      color: #042920;
      letter-spacing: -1.2px;
      margin-bottom: 20px;
    }
    .huge-clean-title span {
      color: #178062;
    }

    .short-sentence {
      font-size: 20px;
      line-height: 1.6;
      color: #4b665c;
      font-weight: 400;
      margin-bottom: 30px;
      max-width: 500px;
    }

    .signature-row {
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 15.5px;
      font-weight: 700;
      color: #042920;
      margin-bottom: 36px;
    }
    .signature-row .gold-affil {
      color: #8b6e1b;
      font-weight: 600;
    }

    .clean-footer-line {
      display: flex;
      align-items: center;
      gap: 20px;
      padding-top: 20px;
      border-top: 1px solid rgba(4, 41, 32, 0.1);
      font-size: 14px;
      font-weight: 600;
      color: #6a867c;
    }
    .clean-footer-line .url-bold {
      color: #042920;
      font-weight: 800;
      direction: ltr;
    }

    /* Left: Pure Minimalist Portrait Stage */
    .portrait-clean-stage {
      width: 400px;
      height: 520px;
      position: relative;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      z-index: 2;
    }
    .halo-light {
      position: absolute;
      width: 380px;
      height: 450px;
      background: radial-gradient(circle at 50% 55%, #ffffff 0%, rgba(247, 244, 237, 0.7) 60%, rgba(240, 235, 225, 0) 100%);
      border-radius: 50%;
      bottom: 20px;
      z-index: 1;
    }
    .dr-portrait-stage-img {
      position: relative;
      z-index: 2;
      width: 385px;
      height: auto;
      object-fit: contain;
      filter: drop-shadow(0 22px 38px rgba(4, 41, 32, 0.13));
    }
    .rating-pill-floating {
      position: absolute;
      bottom: 25px;
      right: 15px;
      z-index: 3;
      background: #ffffff;
      padding: 9px 18px;
      border-radius: 999px;
      box-shadow: 0 10px 24px rgba(4, 41, 32, 0.08);
      border: 1px solid rgba(4, 41, 32, 0.08);
      font-size: 13.5px;
      font-weight: 700;
      color: #042920;
      display: flex;
      align-items: center;
      gap: 7px;
    }
    .rating-pill-floating span.star {
      color: #d4a017;
    }
  </style>
</head>
<body>
  <div class="text-column-clean">
    <div class="mini-badge">مركز المستقبل للتغذية العلاجية وتنسيق القوام</div>

    <h1 class="huge-clean-title">
      تغذية علاجية،<br>
      <span>تناسب حياتكِ.</span>
    </h1>

    <p class="short-sentence">
      نبدأ بفهم جسمكِ وروتينكِ، ونبني معكِ خطة تغذية نتابعها خطوة بخطوة بنتائج تدوم بدون حرمان.
    </p>

    <div class="signature-row">
      <span>د. رنا ياسر الشورى</span>
      <span>•</span>
      <span class="gold-affil">عضو الجمعية المصرية لدراسة السمنة (EMASO)</span>
    </div>

    <div class="clean-footer-line">
      <span>📍 كفر الزيات — أعلى أورانج</span>
      <span>•</span>
      <span class="url-bold">futurecenter-clinic.com</span>
    </div>
  </div>

  <div class="portrait-clean-stage">
    <div class="halo-light"></div>
    <img src="${drRanaPortrait}" class="dr-portrait-stage-img" alt="د. رنا ياسر الشورى">
    <div class="rating-pill-floating">
      <span class="star">★</span>
      <span>تقييم 4.9 المعتمد</span>
    </div>
  </div>
</body>
</html>`;

async function renderV3(browser, html, brainPathPng, assetPathJpg, assetPathPng) {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
  });

  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);

  await page.screenshot({
    path: brainPathPng,
    type: 'png',
    clip: { x: 0, y: 0, width: 1200, height: 630 },
  });
  if (assetPathJpg) {
    await page.screenshot({
      path: assetPathJpg,
      type: 'jpeg',
      quality: 95,
      clip: { x: 0, y: 0, width: 1200, height: 630 },
    });
  }
  if (assetPathPng) {
    await page.screenshot({
      path: assetPathPng,
      type: 'png',
      clip: { x: 0, y: 0, width: 1200, height: 630 },
    });
  }

  await page.close();
}

async function main() {
  console.log('Rendering 3 Masterclass V3 concepts in 1200x630...');
  const browser = await chromium.launch({
    executablePath: chromeSystem,
    headless: true,
  });

  const brainDir = 'C:/Users/makah/.gemini/antigravity/brain/5691efa2-232b-4401-b8c3-4728f10a3c51';
  const assetsDir = path.resolve(__dirname, '../client/public/assets');

  // Option 1
  console.log('Rendering V3 Option 1 (Elevated Wave & Refined Copy)...');
  await renderV3(
    browser,
    htmlV3_1,
    path.join(brainDir, 'v3_option_1_elevated_wave.png'),
    path.join(assetsDir, 'v3_option_1_elevated_wave.jpg'),
    path.join(assetsDir, 'v3_option_1_elevated_wave.png'),
  );

  // Option 2
  console.log('Rendering V3 Option 2 (Framed Sanctuary Card)...');
  await renderV3(
    browser,
    htmlV3_2,
    path.join(brainDir, 'v3_option_2_framed_sanctuary.png'),
    path.join(assetsDir, 'v3_option_2_framed_sanctuary.jpg'),
    path.join(assetsDir, 'v3_option_2_framed_sanctuary.png'),
  );

  // Option 3
  console.log('Rendering V3 Option 3 (Ultra-Minimal Luxury)...');
  await renderV3(
    browser,
    htmlV3_3,
    path.join(brainDir, 'v3_option_3_ultra_minimal.png'),
    path.join(assetsDir, 'v3_option_3_ultra_minimal.jpg'),
    path.join(assetsDir, 'v3_option_3_ultra_minimal.png'),
  );

  await browser.close();
  console.log('All 3 V3 concepts rendered successfully!');
}

main().catch((err) => {
  console.error('Error generating V3 concepts:', err);
  process.exit(1);
});
