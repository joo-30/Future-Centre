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
// CONCEPT 1: Pristine Clinical Radiance (دمج فوتوغرافي طبيعي في عيادة مشرقة)
// Real photo seamlessly melting into pure porcelain white.
// Single unified color palette: Deep Forest Emerald (#05382c) + Mint (#158063).
// Smooth, poetic Arabic copywriting.
// =========================================================================
const htmlV5_1 = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${globalCss}
    body {
      background: #fafbfa;
      color: #05382c;
      width: 1200px;
      height: 630px;
      position: relative;
      display: flex;
      flex-direction: row;
      align-items: center;
      justify-content: space-between;
      overflow: hidden;
    }

    /* Left Side: Natural Clinic Photo fading into white */
    .photo-wrapper {
      position: absolute;
      top: 0;
      left: 0;
      width: 540px;
      height: 630px;
      z-index: 1;
    }
    .photo-wrapper img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: center 15%;
      display: block;
    }
    /* Soft organic feather mask into body background */
    .photo-fade {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: linear-gradient(to right, rgba(250, 251, 250, 0) 45%, rgba(250, 251, 250, 0.85) 80%, #fafbfa 100%),
                  linear-gradient(to top, rgba(250, 251, 250, 0.6) 0%, transparent 25%),
                  linear-gradient(to bottom, rgba(250, 251, 250, 0.4) 0%, transparent 20%);
      pointer-events: none;
    }

    /* Right Side: Striking, Smooth, Uncluttered Typography */
    .content-container {
      position: relative;
      z-index: 2;
      margin-right: 90px;
      max-width: 580px;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }

    .brand-eyebrow {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 24px;
    }
    .brand-eyebrow img {
      width: 24px;
      height: 24px;
      object-fit: contain;
    }
    .brand-eyebrow span {
      font-size: 15px;
      font-weight: 700;
      color: #05382c;
      letter-spacing: -0.2px;
    }

    .headline-smooth {
      font-size: 50px;
      font-weight: 800;
      line-height: 1.24;
      color: #05382c;
      letter-spacing: -1px;
      margin-bottom: 20px;
    }
    .headline-smooth span {
      color: #158063;
      display: block;
    }

    .lead-smooth {
      font-size: 19px;
      line-height: 1.65;
      color: #416156;
      font-weight: 400;
      margin-bottom: 28px;
      max-width: 510px;
    }

    .doctor-nameplate {
      font-size: 16px;
      font-weight: 700;
      color: #05382c;
      margin-bottom: 32px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .doctor-nameplate .dot {
      color: #158063;
    }
    .doctor-nameplate .title {
      font-weight: 500;
      color: #53756a;
    }

    .clean-footer {
      display: flex;
      align-items: center;
      gap: 20px;
      padding-top: 20px;
      border-top: 1px solid rgba(5, 56, 44, 0.1);
      font-size: 14px;
      font-weight: 600;
      color: #638478;
    }
    .clean-footer .url {
      color: #05382c;
      font-weight: 800;
      direction: ltr;
      letter-spacing: 0.3px;
    }
  </style>
</head>
<body>
  <div class="photo-wrapper">
    <img src="${drRanaAi}" alt="د. رنا ياسر الشورى">
    <div class="photo-fade"></div>
  </div>

  <div class="content-container">
    <div class="brand-eyebrow">
      <img src="${brandMark}" alt="">
      <span>مركز المستقبل للتغذية العلاجية وتنسيق القوام</span>
    </div>

    <h1 class="headline-smooth">
      صحتكِ تبدأ بفهمكِ..
      <span>ورعايتكِ بخطة تناسبكِ.</span>
    </h1>

    <p class="lead-smooth">
      رعاية إكلينيكية متخصصة مصممة لطبيعة جسمكِ ونسق يومكِ، بنتائج حقيقية بدون حرمان.
    </p>

    <div class="doctor-nameplate">
      <span>د. رنا ياسر الشورى</span>
      <span class="dot">•</span>
      <span class="title">أخصائية التغذية العلاجية وعضو EMASO</span>
    </div>

    <div class="clean-footer">
      <span>📍 كفر الزيات — أعلى أورانج</span>
      <span>•</span>
      <span class="url">futurecenter-clinic.com</span>
    </div>
  </div>
</body>
</html>`;

// =========================================================================
// CONCEPT 2: Pure Minimalist Studio (بساطة البورسلين النقية - أقصى راحة للعين)
// Warm silky porcelain ivory canvas, seamless doctor cutout with natural floor shadow.
// Zero cards, zero dots, single cohesive typography.
// =========================================================================
const htmlV5_2 = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${globalCss}
    body {
      background: radial-gradient(circle at 70% 40%, #ffffff 0%, #f9f8f4 60%, #eeebe2 100%);
      color: #042e23;
      width: 1200px;
      height: 630px;
      display: flex;
      flex-direction: row;
      justify-content: space-between;
      align-items: center;
      padding: 55px 95px;
      position: relative;
    }

    .text-column-pure {
      flex: 1;
      max-width: 580px;
      z-index: 2;
    }

    .brand-badge-simple {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-size: 14.5px;
      font-weight: 700;
      color: #158063;
      margin-bottom: 24px;
    }
    .brand-badge-simple .circle-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #158063;
    }

    .title-massive {
      font-size: 52px;
      font-weight: 800;
      line-height: 1.22;
      color: #042e23;
      letter-spacing: -1px;
      margin-bottom: 18px;
    }
    .title-massive span {
      color: #158063;
    }

    .sub-clean {
      font-size: 20px;
      line-height: 1.6;
      color: #4a665c;
      font-weight: 400;
      margin-bottom: 28px;
      max-width: 510px;
    }

    .doctor-line-pure {
      font-size: 16px;
      font-weight: 700;
      color: #042e23;
      margin-bottom: 34px;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .doctor-line-pure .emaso-badge {
      background: #eef7f3;
      color: #158063;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 700;
    }

    .footer-line-pure {
      display: flex;
      align-items: center;
      gap: 22px;
      padding-top: 20px;
      border-top: 1px solid rgba(4, 46, 35, 0.1);
      font-size: 14px;
      font-weight: 600;
      color: #6a867c;
    }
    .footer-line-pure .domain-bold {
      color: #042e23;
      font-weight: 800;
      direction: ltr;
      letter-spacing: 0.2px;
    }

    /* Left Side: Seamless Doctor with natural soft drop shadow */
    .doctor-stage-pure {
      width: 390px;
      height: 520px;
      position: relative;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      z-index: 2;
    }
    .ambient-soft-light {
      position: absolute;
      width: 380px;
      height: 450px;
      background: radial-gradient(circle at 50% 55%, #ffffff 0%, rgba(249, 248, 244, 0.8) 60%, rgba(238, 235, 226, 0) 100%);
      border-radius: 50%;
      bottom: 20px;
      z-index: 1;
    }
    .doctor-cutout-pure {
      position: relative;
      z-index: 2;
      width: 390px;
      height: auto;
      object-fit: contain;
      filter: drop-shadow(0 25px 40px rgba(4, 46, 35, 0.12));
    }
  </style>
</head>
<body>
  <div class="text-column-pure">
    <div class="brand-badge-simple">
      <div class="circle-dot"></div>
      <span>مركز المستقبل للتغذية العلاجية وتنسيق القوام</span>
    </div>

    <h1 class="title-massive">
      تغذية علاجية،<br>
      <span>تناسب حياتكِ.</span>
    </h1>

    <p class="sub-clean">
      نبدأ بفهم جسمكِ وروتينكِ، ونبني معكِ خطة تغذية نتابعها خطوة بخطوة بنتائج تدوم بدون حرمان.
    </p>

    <div class="doctor-line-pure">
      <span>د. رنا ياسر الشورى</span>
      <span class="emaso-badge">عضو الجمعية المصرية EMASO</span>
    </div>

    <div class="footer-line-pure">
      <span>📍 كفر الزيات</span>
      <span>•</span>
      <span>حجز مواعيد أونلاين</span>
      <span>•</span>
      <span class="domain-bold">futurecenter-clinic.com</span>
    </div>
  </div>

  <div class="doctor-stage-pure">
    <div class="ambient-soft-light"></div>
    <img src="${drRanaCutout}" class="doctor-cutout-pure" alt="د. رنا ياسر الشورى">
  </div>
</body>
</html>`;

// =========================================================================
// CONCEPT 3: The Confident Luxury Slogan (رعايتكِ تبدأ بفهمكِ.. ونتائج تدوم)
// Sophisticated, extremely calm, high visual impact.
// =========================================================================
const htmlV5_3 = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${globalCss}
    body {
      background: #fbfbfa;
      background: linear-gradient(135deg, #ffffff 0%, #faf9f6 55%, #f2efe8 100%);
      color: #053328;
      width: 1200px;
      height: 630px;
      display: flex;
      flex-direction: row;
      justify-content: space-between;
      align-items: center;
      padding: 50px 85px;
      position: relative;
    }

    .text-side-v3 {
      flex: 1;
      max-width: 590px;
      z-index: 2;
    }

    .brand-crest {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 26px;
    }
    .brand-crest-box {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: #053328;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 6px;
    }
    .brand-crest-box img {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .brand-crest-title {
      font-size: 16px;
      font-weight: 800;
      color: #053328;
    }

    .title-v3 {
      font-size: 49px;
      font-weight: 800;
      line-height: 1.26;
      color: #053328;
      letter-spacing: -0.8px;
      margin-bottom: 18px;
    }
    .title-v3 span {
      color: #167e61;
      display: block;
    }

    .desc-v3 {
      font-size: 19px;
      line-height: 1.65;
      color: #456358;
      font-weight: 400;
      margin-bottom: 26px;
      max-width: 510px;
    }

    .doctor-v3 {
      font-size: 16px;
      font-weight: 700;
      color: #053328;
      margin-bottom: 30px;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .doctor-v3 .badge-sub {
      color: #167e61;
      font-weight: 600;
    }

    .footer-v3 {
      display: flex;
      align-items: center;
      gap: 18px;
      padding-top: 18px;
      border-top: 1px solid rgba(5, 51, 40, 0.1);
      font-size: 13.5px;
      font-weight: 600;
      color: #658276;
    }
    .footer-v3 .web-v3 {
      color: #053328;
      font-weight: 800;
      direction: ltr;
    }

    /* Left Side: Portrait in seamless light arch with zero clutter */
    .visual-v3-wrap {
      width: 400px;
      height: 520px;
      position: relative;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      z-index: 2;
    }
    .arch-ambient-v3 {
      position: absolute;
      width: 350px;
      height: 480px;
      background: #ffffff;
      border-radius: 175px 175px 24px 24px;
      border: 1px solid rgba(5, 51, 40, 0.08);
      box-shadow: 0 20px 50px rgba(5, 51, 40, 0.06);
      bottom: 0;
      left: 25px;
      z-index: 1;
    }
    .dr-portrait-v3 {
      position: relative;
      z-index: 2;
      width: 375px;
      height: auto;
      object-fit: contain;
      filter: drop-shadow(0 18px 30px rgba(5, 51, 40, 0.1));
    }
  </style>
</head>
<body>
  <div class="text-side-v3">
    <div class="brand-crest">
      <div class="brand-crest-box">
        <img src="${brandMark}" alt="">
      </div>
      <span class="brand-crest-title">مركز المستقبل للتغذية العلاجية</span>
    </div>

    <h1 class="title-v3">
      رعاية طبية تبدأ بفهمكِ..
      <span>ونتائج واقعية تدوم.</span>
    </h1>

    <p class="desc-v3">
      خطة تغذية متكاملة مصممة لظروف يومكِ وروتينكِ، بأحدث المعايير الطبية وأجهزة الـ InBody المعتمدة.
    </p>

    <div class="doctor-v3">
      <span>بإشراف د. رنا ياسر الشورى</span>
      <span>•</span>
      <span class="badge-sub">أخصائية التغذية العلاجية (EMASO)</span>
    </div>

    <div class="footer-v3">
      <span>📍 كفر الزيات — أعلى أورانج</span>
      <span>•</span>
      <span>⚡ حجز موعد فوري</span>
      <span>•</span>
      <span class="web-v3">futurecenter-clinic.com</span>
    </div>
  </div>

  <div class="visual-v3-wrap">
    <div class="arch-ambient-v3"></div>
    <img src="${drRanaCutout}" class="dr-portrait-v3" alt="د. رنا ياسر الشورى">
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
  console.log('Rendering 3 Masterpiece V5 concepts in 1200x630...');
  const browser = await chromium.launch({
    executablePath: chromeSystem,
    headless: true,
  });

  const brainDir = 'C:/Users/makah/.gemini/antigravity/brain/5691efa2-232b-4401-b8c3-4728f10a3c51';
  const assetsDir = path.resolve(__dirname, '../client/public/assets');

  // Concept 1
  console.log('Rendering V5 Concept 1 (Pristine Clinical Radiance)...');
  await renderCard(
    browser,
    htmlV5_1,
    path.join(brainDir, 'v5_concept_1_clinical_radiance.png'),
    path.join(assetsDir, 'v5_concept_1_clinical_radiance.jpg'),
    path.join(assetsDir, 'v5_concept_1_clinical_radiance.png'),
  );

  // Concept 2
  console.log('Rendering V5 Concept 2 (Pure Minimalist Studio)...');
  await renderCard(
    browser,
    htmlV5_2,
    path.join(brainDir, 'v5_concept_2_pure_minimalist.png'),
    path.join(assetsDir, 'v5_concept_2_pure_minimalist.jpg'),
    path.join(assetsDir, 'v5_concept_2_pure_minimalist.png'),
  );

  // Concept 3
  console.log('Rendering V5 Concept 3 (Confident Luxury Slogan)...');
  await renderCard(
    browser,
    htmlV5_3,
    path.join(brainDir, 'v5_concept_3_confident_luxury.png'),
    path.join(assetsDir, 'v5_concept_3_confident_luxury.jpg'),
    path.join(assetsDir, 'v5_concept_3_confident_luxury.png'),
  );

  await browser.close();
  console.log('All 3 V5 concepts rendered successfully!');
}

main().catch((err) => {
  console.error('Error generating V5 concepts:', err);
  process.exit(1);
});
