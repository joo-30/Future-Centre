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
// OPTION A: The Iconic Slogan & Golden Arch (صحتكِ تبدأ بفهمكِ.. ورعايتكِ بخطة على مقاس حياتكِ)
// =========================================================================
const htmlOptionA = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${globalCss}
    body {
      background-color: #faf8f5;
      background-image: 
        radial-gradient(#d5e0da 1.2px, transparent 1.2px),
        radial-gradient(circle at 65% 35%, #ffffff 0%, #faf8f4 55%, #ede6db 100%);
      background-size: 26px 26px, 100% 100%;
      color: #063126;
      display: flex;
      flex-direction: row;
      justify-content: space-between;
      align-items: center;
      padding: 50px 80px;
      position: relative;
    }

    .text-side {
      flex: 1;
      max-width: 610px;
      z-index: 2;
    }

    .brand-eyebrow {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      padding: 7px 18px;
      background: #ffffff;
      border: 1px solid rgba(6, 49, 38, 0.1);
      border-radius: 999px;
      box-shadow: 0 4px 14px rgba(6, 49, 38, 0.04);
      margin-bottom: 24px;
    }
    .brand-eyebrow img {
      width: 22px;
      height: 22px;
      object-fit: contain;
    }
    .brand-eyebrow span {
      font-size: 14px;
      font-weight: 700;
      color: #063126;
    }

    .main-title {
      font-size: 47px;
      font-weight: 800;
      line-height: 1.28;
      color: #063126;
      letter-spacing: -0.8px;
      margin-bottom: 18px;
    }
    .main-title .green-text {
      color: #167a5e;
      display: block;
    }

    .lead-paragraph {
      font-size: 18.5px;
      line-height: 1.65;
      color: #415e54;
      font-weight: 400;
      margin-bottom: 26px;
      max-width: 530px;
    }

    .doctor-strip {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      padding: 10px 18px;
      background: #ffffff;
      border: 1px solid rgba(6, 49, 38, 0.1);
      border-radius: 12px;
      box-shadow: 0 4px 14px rgba(6, 49, 38, 0.04);
      margin-bottom: 30px;
      font-size: 14.5px;
      font-weight: 700;
      color: #063126;
    }
    .doctor-strip .emaso-badge {
      background: #fbf5e2;
      color: #8f6d14;
      font-weight: 700;
      font-size: 12.5px;
      padding: 3px 10px;
      border-radius: 999px;
      border: 1px solid rgba(197, 162, 39, 0.25);
    }

    .footer-row {
      display: flex;
      align-items: center;
      gap: 18px;
      padding-top: 18px;
      border-top: 1px solid rgba(6, 49, 38, 0.1);
      font-size: 13.5px;
      font-weight: 600;
      color: #638075;
    }
    .footer-row .site-url {
      color: #063126;
      font-weight: 700;
      direction: ltr;
    }

    /* Left Side: Architectural Golden Arch */
    .visual-side {
      width: 390px;
      height: 520px;
      position: relative;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      z-index: 2;
    }
    .arch-backdrop {
      position: absolute;
      width: 345px;
      height: 480px;
      background: linear-gradient(180deg, #ffffff 0%, #f6f0e4 100%);
      border-radius: 175px 175px 28px 28px;
      border: 1.5px solid rgba(197, 162, 39, 0.35);
      box-shadow: 0 24px 60px rgba(6, 49, 38, 0.08);
      bottom: 0;
      left: 22px;
      z-index: 1;
    }
    .doctor-portrait-img {
      position: relative;
      z-index: 2;
      width: 370px;
      height: auto;
      object-fit: contain;
      filter: drop-shadow(0 20px 35px rgba(6, 49, 38, 0.12));
    }
    .floating-seal {
      position: absolute;
      bottom: 22px;
      right: 15px;
      z-index: 3;
      background: #063126;
      color: #ffffff;
      padding: 8px 16px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 700;
      box-shadow: 0 8px 20px rgba(6, 49, 38, 0.2);
      display: flex;
      align-items: center;
      gap: 7px;
    }
    .floating-seal span {
      color: #f7d774;
    }
  </style>
</head>
<body>
  <div class="text-side">
    <div class="brand-eyebrow">
      <img src="${brandMark}" alt="">
      <span>مركز المستقبل للتغذية العلاجية وتنسيق القوام</span>
    </div>

    <h1 class="main-title">
      صحتكِ تبدأ بفهمكِ..
      <span class="green-text">ورعايتكِ بخطة على مقاس حياتكِ.</span>
    </h1>

    <p class="lead-paragraph">
      إشراف طبي متكامل وتغذية علاجية مصممة خصيصاً لأسلوب حياتكِ، بنتائج حقيقية بدون حرمان.
    </p>

    <div class="doctor-strip">
      <span>د. رنا ياسر الشورى · أخصائية التغذية العلاجية</span>
      <span class="emaso-badge">عضو EMASO</span>
    </div>

    <div class="footer-row">
      <span>📍 كفر الزيات — أعلى أورانج</span>
      <span>•</span>
      <span>⚡ حجز موعد فوري</span>
      <span>•</span>
      <span class="site-url">futurecenter-clinic.com</span>
    </div>
  </div>

  <div class="visual-side">
    <div class="arch-backdrop"></div>
    <img src="${drRanaPortrait}" class="doctor-portrait-img" alt="د. رنا ياسر الشورى">
    <div class="floating-seal">
      <span>★</span> 4.9 تقييم الحالات المعتمدة
    </div>
  </div>
</body>
</html>`;

// =========================================================================
// OPTION B: The Framed Facebook-Cover Sanctuary (رعاية طبية تبدأ بفهمكِ.. ونتائج واقعية تدوم)
// =========================================================================
const htmlOptionB = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${globalCss}
    body {
      background-color: #f6f5f1;
      background-image: 
        radial-gradient(#d6e1db 1.2px, transparent 1.2px),
        radial-gradient(circle at 50% 50%, #ffffff 0%, #f7f5ef 70%, #ede6db 100%);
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

    /* Left Side: Framed Doctor Card (Exact facebook_cover_light spirit) */
    .doctor-card-container {
      width: 370px;
      height: 505px;
      background: #ffffff;
      border-radius: 28px;
      border: 1px solid rgba(6, 52, 40, 0.08);
      box-shadow: 0 20px 50px rgba(6, 52, 40, 0.08);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      padding: 24px 20px 18px 20px;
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
// OPTION C: The Ultra-Minimal Luxury (تغذية علاجية، تناسب حياتكِ)
// =========================================================================
const htmlOptionC = `<!DOCTYPE html>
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

async function renderCard(browser, html, brainPathPng, assetPathJpg, assetPathPng) {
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
  console.log('Rendering 3 Masterclass V4 concepts in 1200x630...');
  const browser = await chromium.launch({
    executablePath: chromeSystem,
    headless: true,
  });

  const brainDir = 'C:/Users/makah/.gemini/antigravity/brain/5691efa2-232b-4401-b8c3-4728f10a3c51';
  const assetsDir = path.resolve(__dirname, '../client/public/assets');

  // Option A
  console.log('Rendering Option A (Iconic Slogan & Golden Arch)...');
  await renderCard(
    browser,
    htmlOptionA,
    path.join(brainDir, 'v4_option_a_golden_arch.png'),
    path.join(assetsDir, 'v4_option_a_golden_arch.jpg'),
    path.join(assetsDir, 'v4_option_a_golden_arch.png'),
  );

  // Option B
  console.log('Rendering Option B (Framed Facebook Sanctuary)...');
  await renderCard(
    browser,
    htmlOptionB,
    path.join(brainDir, 'v4_option_b_framed_sanctuary.png'),
    path.join(assetsDir, 'v4_option_b_framed_sanctuary.jpg'),
    path.join(assetsDir, 'v4_option_b_framed_sanctuary.png'),
  );

  // Option C
  console.log('Rendering Option C (Ultra-Minimal Luxury)...');
  await renderCard(
    browser,
    htmlOptionC,
    path.join(brainDir, 'v4_option_c_ultra_minimal.png'),
    path.join(assetsDir, 'v4_option_c_ultra_minimal.jpg'),
    path.join(assetsDir, 'v4_option_c_ultra_minimal.png'),
  );

  await browser.close();
  console.log('All 3 V4 concepts rendered successfully!');
}

main().catch((err) => {
  console.error('Error generating V4 concepts:', err);
  process.exit(1);
});
