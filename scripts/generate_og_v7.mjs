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
const drRanaAi = getBase64DataUri('../client/public/assets/dr-rana-ai.jpg', 'image/jpeg');
const drRanaCutout = getBase64DataUri(
  '../client/public/assets/doctor-profile-portrait.webp',
  'image/webp',
);
const brandMark = getBase64DataUri('../client/public/assets/brand-mark.png', 'image/png');

const resetCss = `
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
    font-family: 'Alexandria', -apple-system, BlinkMacSystemFont, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
`;

// =========================================================================
// CONCEPT 1: Pure Photographic Clean (عيادة حقيقية + بياض ناصع + لون نص واحد موحد)
// ZERO emojis, ZERO red, ZERO blue, ZERO green splits.
// Single unified dark color (#0c2d24) on pristine clean white (#ffffff).
// =========================================================================
const htmlV7_1 = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${resetCss}
    body {
      background: #ffffff;
      color: #0c2d24;
      width: 1200px;
      height: 630px;
      position: relative;
      display: flex;
      flex-direction: row;
      align-items: center;
      justify-content: space-between;
      overflow: hidden;
    }

    .photo-area {
      position: absolute;
      top: 0;
      left: 0;
      width: 520px;
      height: 630px;
      z-index: 1;
    }
    .photo-area img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: center 15%;
      display: block;
    }
    .photo-fade-mask {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: linear-gradient(to right, rgba(255, 255, 255, 0) 40%, rgba(255, 255, 255, 0.85) 75%, #ffffff 100%),
                  linear-gradient(to top, rgba(255, 255, 255, 0.6) 0%, transparent 25%),
                  linear-gradient(to bottom, rgba(255, 255, 255, 0.4) 0%, transparent 20%);
      pointer-events: none;
    }

    .text-area {
      position: relative;
      z-index: 2;
      margin-right: 85px;
      max-width: 630px;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }

    .brand-top {
      font-size: 15px;
      font-weight: 700;
      color: #0c2d24;
      margin-bottom: 24px;
      letter-spacing: -0.2px;
      opacity: 0.9;
    }

    .hero-title {
      font-size: 42px;
      font-weight: 800;
      line-height: 1.3;
      color: #0c2d24;
      letter-spacing: -0.8px;
      margin-bottom: 18px;
      white-space: nowrap;
    }

    .hero-desc {
      font-size: 19px;
      line-height: 1.65;
      color: #0c2d24;
      opacity: 0.75;
      font-weight: 400;
      margin-bottom: 28px;
      max-width: 500px;
    }

    .doctor-name {
      font-size: 16px;
      font-weight: 700;
      color: #0c2d24;
      margin-bottom: 32px;
    }
    .doctor-name span {
      font-weight: 400;
      opacity: 0.8;
      margin-right: 8px;
    }

    .footer-line {
      display: flex;
      align-items: center;
      gap: 16px;
      padding-top: 20px;
      border-top: 1px solid rgba(12, 45, 36, 0.12);
      font-size: 14px;
      font-weight: 600;
      color: #0c2d24;
      opacity: 0.8;
    }
    .footer-line .url {
      font-weight: 800;
      direction: ltr;
      opacity: 1;
    }
  </style>
</head>
<body>
  <div class="photo-area">
    <img src="${drRanaAi}" alt="د. رنا ياسر الشورى">
    <div class="photo-fade-mask"></div>
  </div>

  <div class="text-area">
    <div class="brand-top">
      مركز المستقبل للتغذية العلاجية وتنسيق القوام
    </div>

    <h1 class="hero-title">
      صحتكِ تبدأ بفهمكِ..<br>
      ورعايتكِ بخطة تناسب حياتكِ.
    </h1>

    <p class="hero-desc">
      رعاية إكلينيكية متخصصة مصممة لطبيعة جسمكِ ونسق يومكِ، بنتائج حقيقية بدون حرمان.
    </p>

    <div class="doctor-name">
      د. رنا ياسر الشورى <span>أخصائية التغذية العلاجية وعضو EMASO</span>
    </div>

    <div class="footer-line">
      <span>كفر الزيات — أعلى أورانج</span>
      <span>|</span>
      <span class="url">futurecenter-clinic.com</span>
    </div>
  </div>
</body>
</html>`;

// =========================================================================
// CONCEPT 2: Minimalist Balanced Layout (تنسيق نقي متوازن - كلام بسيط جداً ومريح)
// =========================================================================
const htmlV7_2 = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${resetCss}
    body {
      background: #fafafa;
      color: #112a22;
      width: 1200px;
      height: 630px;
      display: flex;
      flex-direction: row;
      justify-content: space-between;
      align-items: center;
      padding: 55px 95px;
      position: relative;
    }

    .content-left-text {
      flex: 1;
      max-width: 590px;
      z-index: 2;
    }

    .brand-eyebrow-clean {
      font-size: 14px;
      font-weight: 700;
      color: #112a22;
      opacity: 0.85;
      margin-bottom: 24px;
    }

    .clean-headline {
      font-size: 52px;
      font-weight: 800;
      line-height: 1.22;
      color: #112a22;
      letter-spacing: -1px;
      margin-bottom: 18px;
    }

    .clean-subtext {
      font-size: 20px;
      line-height: 1.6;
      color: #112a22;
      opacity: 0.72;
      font-weight: 400;
      margin-bottom: 30px;
      max-width: 500px;
    }

    .doctor-title-line {
      font-size: 16px;
      font-weight: 700;
      color: #112a22;
      margin-bottom: 34px;
    }
    .doctor-title-line span {
      font-weight: 400;
      opacity: 0.75;
      margin-right: 8px;
    }

    .footer-bar-clean {
      display: flex;
      align-items: center;
      gap: 20px;
      padding-top: 20px;
      border-top: 1px solid rgba(17, 42, 34, 0.12);
      font-size: 14px;
      font-weight: 600;
      color: #112a22;
      opacity: 0.8;
    }
    .footer-bar-clean .url {
      font-weight: 800;
      direction: ltr;
      opacity: 1;
    }

    /* Portrait Stage */
    .doctor-stage-v7 {
      width: 390px;
      height: 520px;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      position: relative;
      z-index: 2;
    }
    .doctor-stage-v7 img {
      width: 385px;
      height: auto;
      object-fit: contain;
      filter: drop-shadow(0 15px 30px rgba(0, 0, 0, 0.08));
    }
  </style>
</head>
<body>
  <div class="content-left-text">
    <div class="brand-eyebrow-clean">
      مركز المستقبل للتغذية العلاجية وتنسيق القوام
    </div>

    <h1 class="clean-headline">
      تغذية علاجية،<br>
      تناسب حياتكِ.
    </h1>

    <p class="clean-subtext">
      نبدأ بفهم جسمكِ وروتينكِ، ونبني معكِ خطة تغذية نتابعها خطوة بخطوة بنتائج تدوم بدون حرمان.
    </p>

    <div class="doctor-title-line">
      د. رنا ياسر الشورى <span>أخصائية التغذية العلاجية وعضو EMASO</span>
    </div>

    <div class="footer-bar-clean">
      <span>كفر الزيات — أعلى أورانج</span>
      <span>|</span>
      <span>حجز مواعيد أونلاين</span>
      <span>|</span>
      <span class="url">futurecenter-clinic.com</span>
    </div>
  </div>

  <div class="doctor-stage-v7">
    <img src="${drRanaCutout}" alt="د. رنا ياسر الشورى">
  </div>
</body>
</html>`;

// =========================================================================
// CONCEPT 3: The Restructured Monochromatic Frame (إعادة هيكلة هندسية راقية ونظيفة)
// =========================================================================
const htmlV7_3 = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${resetCss}
    body {
      background: #fbfbfb;
      color: #0e2b23;
      width: 1200px;
      height: 630px;
      display: flex;
      flex-direction: row;
      justify-content: space-between;
      align-items: center;
      padding: 50px 85px;
      position: relative;
    }

    .text-side-v7 {
      flex: 1;
      max-width: 590px;
      z-index: 2;
    }

    .brand-mark-top {
      font-size: 15px;
      font-weight: 700;
      color: #0e2b23;
      margin-bottom: 24px;
      opacity: 0.9;
    }

    .title-large-v7 {
      font-size: 48px;
      font-weight: 800;
      line-height: 1.25;
      color: #0e2b23;
      letter-spacing: -0.8px;
      margin-bottom: 18px;
    }

    .desc-v7 {
      font-size: 19px;
      line-height: 1.65;
      color: #0e2b23;
      opacity: 0.75;
      font-weight: 400;
      margin-bottom: 28px;
      max-width: 510px;
    }

    .doctor-callout-v7 {
      font-size: 16px;
      font-weight: 700;
      color: #0e2b23;
      margin-bottom: 30px;
    }
    .doctor-callout-v7 span {
      font-weight: 400;
      opacity: 0.8;
      margin-right: 8px;
    }

    .footer-v7 {
      display: flex;
      align-items: center;
      gap: 18px;
      padding-top: 18px;
      border-top: 1px solid rgba(14, 43, 35, 0.12);
      font-size: 14px;
      font-weight: 600;
      color: #0e2b23;
      opacity: 0.8;
    }
    .footer-v7 .web-url {
      font-weight: 800;
      direction: ltr;
      opacity: 1;
    }

    /* Right: Natural Doctor Frame */
    .portrait-box-v7 {
      width: 380px;
      height: 520px;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      position: relative;
      z-index: 2;
    }
    .portrait-box-v7 img {
      width: 375px;
      height: auto;
      object-fit: contain;
      filter: drop-shadow(0 15px 30px rgba(0, 0, 0, 0.07));
    }
  </style>
</head>
<body>
  <div class="text-side-v7">
    <div class="brand-mark-top">
      مركز المستقبل للتغذية العلاجية
    </div>

    <h1 class="title-large-v7">
      رعاية طبية تبدأ بفهمكِ..<br>
      ونتائج واقعية تدوم.
    </h1>

    <p class="desc-v7">
      خطة تغذية متكاملة مصممة لظروف يومكِ وروتينكِ، بأحدث المعايير الطبية وأجهزة الـ InBody المعتمدة.
    </p>

    <div class="doctor-callout-v7">
      د. رنا ياسر الشورى <span>أخصائية التغذية العلاجية وعضو EMASO</span>
    </div>

    <div class="footer-v7">
      <span>كفر الزيات — أعلى أورانج</span>
      <span>|</span>
      <span>حجز موعد فوري</span>
      <span>|</span>
      <span class="web-url">futurecenter-clinic.com</span>
    </div>
  </div>

  <div class="portrait-box-v7">
    <img src="${drRanaCutout}" alt="د. رنا ياسر الشورى">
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
  console.log('Rendering 3 Pure Monochromatic V7 concepts in 1200x630...');
  const browser = await chromium.launch({
    executablePath: chromeSystem,
    headless: true,
  });

  const brainDir = 'C:/Users/makah/.gemini/antigravity/brain/5691efa2-232b-4401-b8c3-4728f10a3c51';
  const assetsDir = path.resolve(__dirname, '../client/public/assets');

  // Concept 1
  console.log('Rendering V7 Concept 1 (Pure Clinic Fade)...');
  await renderCard(
    browser,
    htmlV7_1,
    path.join(brainDir, 'v7_concept_1_pure_clinic.png'),
    path.join(assetsDir, 'v7_concept_1_pure_clinic.jpg'),
    path.join(assetsDir, 'v7_concept_1_pure_clinic.png'),
  );

  // Concept 2
  console.log('Rendering V7 Concept 2 (Minimal Balanced)...');
  await renderCard(
    browser,
    htmlV7_2,
    path.join(brainDir, 'v7_concept_2_minimal_balanced.png'),
    path.join(assetsDir, 'v7_concept_2_minimal_balanced.jpg'),
    path.join(assetsDir, 'v7_concept_2_minimal_balanced.png'),
  );

  // Concept 3
  console.log('Rendering V7 Concept 3 (Restructured Monochromatic)...');
  await renderCard(
    browser,
    htmlV7_3,
    path.join(brainDir, 'v7_concept_3_monochrome_frame.png'),
    path.join(assetsDir, 'v7_concept_3_monochrome_frame.jpg'),
    path.join(assetsDir, 'v7_concept_3_monochrome_frame.png'),
  );

  await browser.close();
  console.log('All 3 V7 concepts rendered successfully!');
}

main().catch((err) => {
  console.error('Error generating V7 concepts:', err);
  process.exit(1);
});
