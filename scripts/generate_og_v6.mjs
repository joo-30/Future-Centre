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
const loungeBg = getBase64DataUri(
  '../client/public/assets/concept_1_consultation_lounge.jpg',
  'image/jpeg',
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
// CONCEPT 1: Natural Clinic Radiance (الإشراق الإكلينيكي الطبيعي)
// 100% Simplicity, zero clutter, single unified Deep Forest Emerald palette.
// Real photo seamlessly melting into luminous porcelain white.
// =========================================================================
const htmlV6_1 = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${globalCss}
    body {
      background: #fafbfa;
      color: #06382c;
      width: 1200px;
      height: 630px;
      position: relative;
      display: flex;
      flex-direction: row;
      align-items: center;
      justify-content: space-between;
      overflow: hidden;
    }

    .photo-pane {
      position: absolute;
      top: 0;
      left: 0;
      width: 530px;
      height: 630px;
      z-index: 1;
    }
    .photo-pane img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: center 15%;
      display: block;
    }
    .photo-feather {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: linear-gradient(to right, rgba(250, 251, 250, 0) 45%, rgba(250, 251, 250, 0.85) 80%, #fafbfa 100%),
                  linear-gradient(to top, rgba(250, 251, 250, 0.5) 0%, transparent 22%),
                  linear-gradient(to bottom, rgba(250, 251, 250, 0.35) 0%, transparent 18%);
      pointer-events: none;
    }

    .content-pane {
      position: relative;
      z-index: 2;
      margin-right: 90px;
      max-width: 590px;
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
      color: #06382c;
      letter-spacing: -0.2px;
    }

    .headline-smooth {
      font-size: 50px;
      font-weight: 800;
      line-height: 1.25;
      color: #06382c;
      letter-spacing: -1px;
      margin-bottom: 20px;
    }
    .headline-smooth span {
      color: #168065;
      display: block;
    }

    .lead-smooth {
      font-size: 19px;
      line-height: 1.65;
      color: #426357;
      font-weight: 400;
      margin-bottom: 28px;
      max-width: 520px;
    }

    .doctor-byline {
      font-size: 16px;
      font-weight: 700;
      color: #06382c;
      margin-bottom: 32px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .doctor-byline .dot {
      color: #168065;
    }
    .doctor-byline .role {
      font-weight: 500;
      color: #55776d;
    }

    .footer-clean {
      display: flex;
      align-items: center;
      gap: 20px;
      padding-top: 20px;
      border-top: 1px solid rgba(6, 56, 44, 0.1);
      font-size: 14px;
      font-weight: 600;
      color: #65867a;
    }
    .footer-clean .url {
      color: #06382c;
      font-weight: 800;
      direction: ltr;
      letter-spacing: 0.3px;
    }
  </style>
</head>
<body>
  <div class="photo-pane">
    <img src="${drRanaAi}" alt="د. رنا ياسر الشورى">
    <div class="photo-feather"></div>
  </div>

  <div class="content-pane">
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

    <div class="doctor-byline">
      <span>د. رنا ياسر الشورى</span>
      <span class="dot">•</span>
      <span class="role">أخصائية التغذية العلاجية وعضو EMASO</span>
    </div>

    <div class="footer-clean">
      <span>كفر الزيات — أعلى أورانج</span>
      <span>•</span>
      <span>حجز موعد إلكتروني فوري</span>
      <span>•</span>
      <span class="url">futurecenter-clinic.com</span>
    </div>
  </div>
</body>
</html>`;

// =========================================================================
// CONCEPT 2: Pure Porcelain Minimalist (بساطة البورسلين النقية)
// Silky pure light ivory, seamless doctor cutout, maximum breathing room.
// =========================================================================
const htmlV6_2 = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${globalCss}
    body {
      background: radial-gradient(circle at 65% 40%, #ffffff 0%, #faf8f5 55%, #f2eee5 100%);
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

    .brand-eyebrow-minimal {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-size: 14.5px;
      font-weight: 700;
      color: #158063;
      margin-bottom: 24px;
    }
    .brand-eyebrow-minimal .dot-leaf {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #158063;
    }

    .title-pure {
      font-size: 52px;
      font-weight: 800;
      line-height: 1.22;
      color: #042e23;
      letter-spacing: -1px;
      margin-bottom: 18px;
    }
    .title-pure span {
      color: #158063;
    }

    .lead-pure {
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
    .doctor-line-pure .emaso-pill {
      background: #eef7f3;
      color: #158063;
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 700;
    }

    .footer-pure {
      display: flex;
      align-items: center;
      gap: 22px;
      padding-top: 20px;
      border-top: 1px solid rgba(4, 46, 35, 0.1);
      font-size: 14px;
      font-weight: 600;
      color: #6a867c;
    }
    .footer-pure .url {
      color: #042e23;
      font-weight: 800;
      direction: ltr;
      letter-spacing: 0.2px;
    }

    /* Left Side: Doctor cutout with natural soft ambient drop shadow */
    .doctor-stage-pure {
      width: 390px;
      height: 520px;
      position: relative;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      z-index: 2;
    }
    .ambient-soft-aura {
      position: absolute;
      width: 380px;
      height: 450px;
      background: radial-gradient(circle at 50% 55%, #ffffff 0%, rgba(250, 248, 245, 0.8) 60%, rgba(242, 238, 229, 0) 100%);
      border-radius: 50%;
      bottom: 20px;
      z-index: 1;
    }
    .doctor-cutout-img {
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
    <div class="brand-eyebrow-minimal">
      <div class="dot-leaf"></div>
      <span>مركز المستقبل للتغذية العلاجية وتنسيق القوام</span>
    </div>

    <h1 class="title-pure">
      تغذية علاجية،<br>
      <span>تناسب حياتكِ.</span>
    </h1>

    <p class="lead-pure">
      نبدأ بفهم جسمكِ وروتينكِ، ونبني معكِ خطة تغذية نتابعها خطوة بخطوة بنتائج تدوم بدون حرمان.
    </p>

    <div class="doctor-line-pure">
      <span>د. رنا ياسر الشورى</span>
      <span class="emaso-pill">عضو الجمعية المصرية EMASO</span>
    </div>

    <div class="footer-pure">
      <span>كفر الزيات</span>
      <span>•</span>
      <span>حجز مواعيد أونلاين</span>
      <span>•</span>
      <span class="url">futurecenter-clinic.com</span>
    </div>
  </div>

  <div class="doctor-stage-pure">
    <div class="ambient-soft-aura"></div>
    <img src="${drRanaCutout}" class="doctor-cutout-img" alt="د. رنا ياسر الشورى">
  </div>
</body>
</html>`;

// =========================================================================
// CONCEPT 3: The Serene Clinical Lounge (هدوء الاسترخاء والراحة الطبية)
// Warm natural consultation lounge atmosphere fading seamlessly into light ivory.
// =========================================================================
const htmlV6_3 = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${globalCss}
    body {
      background: #faf9f6;
      color: #053328;
      width: 1200px;
      height: 630px;
      position: relative;
      display: flex;
      flex-direction: row;
      justify-content: space-between;
      align-items: center;
      overflow: hidden;
    }

    /* Ambient background from clinic lounge, softly faded */
    .lounge-backdrop {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background-image: url('${loungeBg}');
      background-size: cover;
      background-position: center 35%;
      opacity: 0.12;
      filter: blur(12px);
      z-index: 1;
    }
    .lounge-overlay {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: linear-gradient(to right, rgba(250, 249, 246, 0.4) 0%, rgba(250, 249, 246, 0.95) 45%, #faf9f6 70%);
      z-index: 1;
    }

    .content-box-v3 {
      position: relative;
      z-index: 2;
      margin-right: 90px;
      max-width: 580px;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }

    .brand-row-v3 {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 24px;
    }
    .brand-icon-v3 {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      background: #053328;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 6px;
    }
    .brand-icon-v3 img {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .brand-title-v3 {
      font-size: 16px;
      font-weight: 800;
      color: #053328;
    }

    .headline-v3 {
      font-size: 48px;
      font-weight: 800;
      line-height: 1.26;
      color: #053328;
      letter-spacing: -0.8px;
      margin-bottom: 18px;
    }
    .headline-v3 span {
      color: #167e61;
      display: block;
    }

    .lead-v3 {
      font-size: 19px;
      line-height: 1.65;
      color: #456358;
      font-weight: 400;
      margin-bottom: 26px;
      max-width: 510px;
    }

    .doctor-callout-v3 {
      font-size: 16px;
      font-weight: 700;
      color: #053328;
      margin-bottom: 30px;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .doctor-callout-v3 .badge-sub {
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
    .footer-v3 .url-v3 {
      color: #053328;
      font-weight: 800;
      direction: ltr;
    }

    /* Left Side: Doctor Cutout with serene natural shadow */
    .visual-wrap-v3 {
      position: relative;
      z-index: 2;
      width: 400px;
      height: 540px;
      margin-left: 70px;
      display: flex;
      align-items: flex-end;
      justify-content: center;
    }
    .dr-img-v3 {
      width: 385px;
      height: auto;
      object-fit: contain;
      filter: drop-shadow(0 22px 35px rgba(5, 51, 40, 0.14));
    }
  </style>
</head>
<body>
  <div class="lounge-backdrop"></div>
  <div class="lounge-overlay"></div>

  <div class="content-box-v3">
    <div class="brand-row-v3">
      <div class="brand-icon-v3">
        <img src="${brandMark}" alt="">
      </div>
      <span class="brand-title-v3">مركز المستقبل للتغذية العلاجية</span>
    </div>

    <h1 class="headline-v3">
      رعاية طبية تبدأ بفهمكِ..
      <span>ونتائج واقعية تدوم.</span>
    </h1>

    <p class="lead-v3">
      خطة تغذية متكاملة مصممة لظروف يومكِ وروتينكِ، بأحدث المعايير الطبية وأجهزة الـ InBody المعتمدة.
    </p>

    <div class="doctor-callout-v3">
      <span>بإشراف د. رنا ياسر الشورى</span>
      <span>•</span>
      <span class="badge-sub">أخصائية التغذية العلاجية (عضو EMASO)</span>
    </div>

    <div class="footer-v3">
      <span>كفر الزيات — أعلى أورانج</span>
      <span>•</span>
      <span>حجز موعد فوري</span>
      <span>•</span>
      <span class="url-v3">futurecenter-clinic.com</span>
    </div>
  </div>

  <div class="visual-wrap-v3">
    <img src="${drRanaCutout}" class="dr-img-v3" alt="د. رنا ياسر الشورى">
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
  console.log('Rendering 3 Masterpiece V6 concepts in 1200x630...');
  const browser = await chromium.launch({
    executablePath: chromeSystem,
    headless: true,
  });

  const brainDir = 'C:/Users/makah/.gemini/antigravity/brain/5691efa2-232b-4401-b8c3-4728f10a3c51';
  const assetsDir = path.resolve(__dirname, '../client/public/assets');

  // Concept 1
  console.log('Rendering V6 Concept 1 (Natural Clinic Radiance)...');
  await renderCard(
    browser,
    htmlV6_1,
    path.join(brainDir, 'v6_concept_1_clinic_radiance.png'),
    path.join(assetsDir, 'v6_concept_1_clinic_radiance.jpg'),
    path.join(assetsDir, 'v6_concept_1_clinic_radiance.png'),
  );

  // Concept 2
  console.log('Rendering V6 Concept 2 (Pure Porcelain Minimalist)...');
  await renderCard(
    browser,
    htmlV6_2,
    path.join(brainDir, 'v6_concept_2_porcelain_minimal.png'),
    path.join(assetsDir, 'v6_concept_2_porcelain_minimal.jpg'),
    path.join(assetsDir, 'v6_concept_2_porcelain_minimal.png'),
  );

  // Concept 3
  console.log('Rendering V6 Concept 3 (Serene Clinical Lounge)...');
  await renderCard(
    browser,
    htmlV6_3,
    path.join(brainDir, 'v6_concept_3_serene_lounge.png'),
    path.join(assetsDir, 'v6_concept_3_serene_lounge.jpg'),
    path.join(assetsDir, 'v6_concept_3_serene_lounge.png'),
  );

  await browser.close();
  console.log('All 3 V6 concepts rendered successfully!');
}

main().catch((err) => {
  console.error('Error generating V6 concepts:', err);
  process.exit(1);
});
