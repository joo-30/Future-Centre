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
// CONCEPT 1 (V2): Elevated Editorial Wave (التطوير المتقن للفكرة الثانية)
// Focus: Luxury magazine editorial, poetic copy, sculptural flow, ZERO bullet points.
// =========================================================================
const htmlV2_1 = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${globalCss}
    body {
      background: #faf8f5;
      background: radial-gradient(circle at 65% 35%, #ffffff 0%, #faf7f2 50%, #f1ebe0 100%);
      color: #052c23;
      display: flex;
      flex-direction: row;
      justify-content: space-between;
      align-items: center;
      padding: 55px 85px;
      position: relative;
    }

    /* Ambient lighting */
    .light-orb-1 {
      position: absolute;
      top: -120px;
      right: -80px;
      width: 480px;
      height: 480px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(26, 125, 98, 0.05) 0%, rgba(255, 255, 255, 0) 70%);
      pointer-events: none;
    }
    .light-orb-2 {
      position: absolute;
      bottom: -100px;
      left: 120px;
      width: 520px;
      height: 520px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(197, 162, 39, 0.06) 0%, rgba(255, 255, 255, 0) 70%);
      pointer-events: none;
    }

    /* Right column: Editorial Typography */
    .editorial-content {
      flex: 1;
      max-width: 590px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      z-index: 2;
    }

    .brand-header {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 28px;
    }
    .brand-logo-circle {
      width: 38px;
      height: 38px;
      border-radius: 11px;
      background: #052c23;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 6px;
      box-shadow: 0 4px 12px rgba(5, 44, 35, 0.15);
    }
    .brand-logo-circle img {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .brand-text-block {
      display: flex;
      flex-direction: column;
    }
    .brand-title {
      font-size: 16.5px;
      font-weight: 800;
      color: #052c23;
      letter-spacing: -0.3px;
    }
    .brand-tagline {
      font-size: 12px;
      font-weight: 500;
      color: #6c867c;
      letter-spacing: 0.2px;
    }

    .editorial-headline {
      font-size: 50px;
      font-weight: 800;
      line-height: 1.22;
      color: #052c23;
      letter-spacing: -1px;
      margin-bottom: 20px;
    }
    .editorial-headline span {
      color: #188365;
      display: block;
    }

    .editorial-lead {
      font-size: 19px;
      font-weight: 400;
      line-height: 1.65;
      color: #436056;
      margin-bottom: 30px;
      max-width: 510px;
    }

    .doctor-byline {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-size: 15px;
      font-weight: 600;
      color: #052c23;
      margin-bottom: 34px;
    }
    .doctor-byline .gold-dot {
      width: 5px;
      height: 5px;
      border-radius: 50%;
      background: #c59b27;
    }
    .doctor-byline .emaso {
      color: #8b6e1b;
      font-weight: 700;
    }

    .editorial-footer {
      display: flex;
      align-items: center;
      gap: 20px;
      padding-top: 20px;
      border-top: 1px solid rgba(5, 44, 35, 0.1);
      font-size: 13.5px;
      font-weight: 600;
      color: #637f75;
    }
    .editorial-footer .url {
      color: #052c23;
      font-weight: 700;
      direction: ltr;
      letter-spacing: 0.3px;
    }

    /* Left column: Doctor + Sculpture Visual */
    .sculpture-visual {
      width: 410px;
      height: 520px;
      position: relative;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      z-index: 2;
    }
    .porcelain-backdrop {
      position: absolute;
      width: 400px;
      height: 400px;
      bottom: 20px;
      left: 10px;
      opacity: 0.9;
      transform: scaleX(-1);
      z-index: 1;
      pointer-events: none;
      filter: drop-shadow(0 20px 40px rgba(5, 44, 35, 0.08));
    }
    .doctor-cutout {
      position: relative;
      z-index: 2;
      width: 385px;
      height: auto;
      object-fit: contain;
      filter: drop-shadow(0 20px 35px rgba(5, 44, 35, 0.12));
    }
    .luxury-pill-tag {
      position: absolute;
      bottom: 25px;
      right: 20px;
      z-index: 3;
      background: rgba(255, 255, 255, 0.96);
      backdrop-filter: blur(10px);
      padding: 9px 18px;
      border-radius: 999px;
      border: 1px solid rgba(5, 44, 35, 0.08);
      box-shadow: 0 10px 25px rgba(5, 44, 35, 0.08);
      font-size: 13px;
      font-weight: 700;
      color: #052c23;
      direction: rtl;
    }
  </style>
</head>
<body>
  <div class="light-orb-1"></div>
  <div class="light-orb-2"></div>

  <div class="editorial-content">
    <div class="brand-header">
      <div class="brand-logo-circle">
        <img src="${brandMark}" alt="">
      </div>
      <div class="brand-text-block">
        <span class="brand-title">مركز المستقبل للتغذية العلاجية</span>
        <span class="brand-tagline">FUTURE CLINIC · كفر الزيات</span>
      </div>
    </div>

    <h1 class="editorial-headline">
      صحتكِ تبدأ بفهمكِ..
      <span>ورعايتكِ بخطة تناسبكِ.</span>
    </h1>

    <p class="editorial-lead">
      رعاية إكلينيكية متخصصة تجمع بين الفهم الدقيق لطبيعة جسمكِ والحلول العلاجية المستدامة.
    </p>

    <div class="doctor-byline">
      <span>د. رنا ياسر الشورى</span>
      <div class="gold-dot"></div>
      <span>أخصائية التغذية العلاجية</span>
      <div class="gold-dot"></div>
      <span class="emaso">عضو EMASO</span>
    </div>

    <div class="editorial-footer">
      <span>📍 كفر الزيات — أعلى أورانج</span>
      <span>•</span>
      <span class="url">futurecenter-clinic.com</span>
    </div>
  </div>

  <div class="sculpture-visual">
    <img src="${porcelainArt}" class="porcelain-backdrop" alt="">
    <img src="${drRanaPortrait}" class="doctor-cutout" alt="د. رنا ياسر الشورى">
    <div class="luxury-pill-tag">
      ✦ رعاية تبدأ بفهمكِ
    </div>
  </div>
</body>
</html>`;

// =========================================================================
// CONCEPT 2 (V2): The Architectural Studio Arch (الفخامة المعمارية الهادئة)
// Focus: Warm travertine ivory, golden hairline arch, ultra-clean balance.
// =========================================================================
const htmlV2_2 = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${globalCss}
    body {
      background: #f8f6f1;
      background: linear-gradient(135deg, #fdfcf9 0%, #f7f4ed 60%, #eee8dc 100%);
      color: #063429;
      display: flex;
      flex-direction: row;
      justify-content: space-between;
      align-items: center;
      padding: 50px 80px;
      position: relative;
    }

    .ambient-glow {
      position: absolute;
      top: -150px;
      left: -100px;
      width: 550px;
      height: 550px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(20, 130, 100, 0.05) 0%, rgba(255, 255, 255, 0) 70%);
      pointer-events: none;
    }

    /* Right Side Content */
    .arch-content {
      flex: 1;
      max-width: 580px;
      z-index: 2;
    }

    .brand-eyebrow {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 6px 16px;
      background: #ffffff;
      border: 1px solid rgba(197, 162, 39, 0.28);
      border-radius: 999px;
      box-shadow: 0 4px 12px rgba(6, 52, 41, 0.03);
      font-size: 13.5px;
      font-weight: 700;
      color: #063429;
      margin-bottom: 24px;
    }
    .brand-eyebrow .leaf-icon {
      width: 18px;
      height: 18px;
      object-fit: contain;
    }

    .arch-headline {
      font-size: 48px;
      font-weight: 800;
      line-height: 1.25;
      color: #063429;
      margin-bottom: 18px;
      letter-spacing: -0.7px;
    }
    .arch-headline span {
      color: #178062;
    }

    .arch-subtext {
      font-size: 18.5px;
      line-height: 1.65;
      color: #4b665c;
      font-weight: 400;
      margin-bottom: 28px;
      max-width: 500px;
    }

    .doctor-signature-box {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 12px 18px;
      background: rgba(255, 255, 255, 0.85);
      border: 1px solid rgba(6, 52, 41, 0.08);
      border-radius: 14px;
      margin-bottom: 30px;
      width: fit-content;
      box-shadow: 0 4px 16px rgba(6, 52, 41, 0.03);
    }
    .signature-titles strong {
      display: block;
      font-size: 15.5px;
      font-weight: 800;
      color: #063429;
    }
    .signature-titles span {
      display: block;
      font-size: 12.5px;
      color: #8b6e1b;
      font-weight: 600;
      margin-top: 1px;
    }

    .arch-footer {
      display: flex;
      align-items: center;
      gap: 18px;
      font-size: 13.5px;
      font-weight: 600;
      color: #6b867c;
      padding-top: 18px;
      border-top: 1px solid rgba(6, 52, 41, 0.1);
    }
    .arch-footer .web {
      color: #063429;
      font-weight: 700;
      direction: ltr;
    }

    /* Left Side: Architectural Arch */
    .arch-visual-wrap {
      width: 400px;
      height: 520px;
      position: relative;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      z-index: 2;
    }
    .arch-frame {
      position: absolute;
      width: 350px;
      height: 480px;
      background: linear-gradient(180deg, #ffffff 0%, #f4eee2 100%);
      border-radius: 175px 175px 28px 28px;
      border: 1.5px solid rgba(197, 162, 39, 0.32);
      box-shadow: 0 25px 60px rgba(6, 52, 41, 0.08), 0 2px 6px rgba(6, 52, 41, 0.02);
      bottom: 0;
      left: 25px;
      z-index: 1;
    }
    .doctor-arch-img {
      position: relative;
      z-index: 2;
      width: 370px;
      height: auto;
      object-fit: contain;
      filter: drop-shadow(0 18px 32px rgba(6, 52, 41, 0.12));
    }
    .emaso-gold-seal {
      position: absolute;
      top: 15px;
      right: 15px;
      z-index: 3;
      background: #063429;
      color: #ffffff;
      padding: 8px 16px;
      border-radius: 999px;
      font-size: 12.5px;
      font-weight: 700;
      box-shadow: 0 6px 18px rgba(6, 52, 41, 0.2);
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .emaso-gold-seal span {
      color: #f7d774;
    }
  </style>
</head>
<body>
  <div class="ambient-glow"></div>

  <div class="arch-content">
    <div class="brand-eyebrow">
      <img src="${brandMark}" class="leaf-icon" alt="">
      <span>مركز المستقبل للتغذية العلاجية وتنسيق القوام</span>
    </div>

    <h1 class="arch-headline">
      رعاية طبية،<br>
      <span>بخطوات تناسب حياتكِ.</span>
    </h1>

    <p class="arch-subtext">
      خطة تغذية مصممة لظروف يومكِ، بأحدث المعايير الطبية وأجهزة الـ InBody المعتمدة.
    </p>

    <div class="doctor-signature-box">
      <div class="signature-titles">
        <strong>د. رنا ياسر الشورى</strong>
        <span>أخصائية التغذية العلاجية · عضو الجمعية المصرية لدراسة السمنة</span>
      </div>
    </div>

    <div class="arch-footer">
      <span>📍 كفر الزيات — أعلى أورانج</span>
      <span>•</span>
      <span>⚡ حجز إلكتروني فوري</span>
      <span>•</span>
      <span class="web">futurecenter-clinic.com</span>
    </div>
  </div>

  <div class="arch-visual-wrap">
    <div class="arch-frame"></div>
    <img src="${drRanaPortrait}" class="doctor-arch-img" alt="د. رنا ياسر الشورى">
    <div class="emaso-gold-seal">
      <span>✦</span> معتمدة من EMASO
    </div>
  </div>
</body>
</html>`;

// =========================================================================
// CONCEPT 3 (V2): Pure Modern Prestige (البساطة الإكلينيكية الفائقة)
// Focus: Extreme minimalism, huge breathing room, bold clean statement.
// =========================================================================
const htmlV2_3 = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${globalCss}
    body {
      background: #fbfbf9;
      background: radial-gradient(circle at 75% 45%, #ffffff 0%, #faf9f5 60%, #f0ede4 100%);
      color: #04271f;
      display: flex;
      flex-direction: row;
      justify-content: space-between;
      align-items: center;
      padding: 55px 90px;
      position: relative;
    }

    .content-block {
      flex: 1;
      max-width: 590px;
      z-index: 2;
    }

    .clinic-tag {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 14.5px;
      font-weight: 700;
      color: #178062;
      margin-bottom: 22px;
      letter-spacing: -0.2px;
    }
    .clinic-tag .pill-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #178062;
    }

    .prestige-headline {
      font-size: 54px;
      font-weight: 800;
      line-height: 1.2;
      color: #04271f;
      letter-spacing: -1.2px;
      margin-bottom: 18px;
    }

    .prestige-lead {
      font-size: 20px;
      font-weight: 400;
      line-height: 1.6;
      color: #4a665c;
      margin-bottom: 28px;
      max-width: 510px;
    }

    .credentials-line {
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 15px;
      font-weight: 600;
      color: #04271f;
      margin-bottom: 34px;
    }
    .credentials-line .dr-name {
      font-weight: 800;
    }
    .credentials-line .sep {
      color: #b5c7c0;
    }
    .credentials-line .affil {
      color: #7a6117;
      font-weight: 700;
    }

    .minimal-footer {
      display: flex;
      align-items: center;
      gap: 22px;
      padding-top: 20px;
      border-top: 1px solid rgba(4, 39, 31, 0.09);
      font-size: 14px;
      font-weight: 600;
      color: #6a857b;
    }
    .minimal-footer .domain {
      color: #04271f;
      font-weight: 800;
      direction: ltr;
      letter-spacing: 0.3px;
    }

    /* Left Side: Natural Studio Cutout with soft pedestal shadow */
    .portrait-stage {
      width: 380px;
      height: 510px;
      position: relative;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      z-index: 2;
    }
    .soft-pedestal-light {
      position: absolute;
      width: 360px;
      height: 440px;
      background: radial-gradient(circle at 50% 60%, rgba(255, 255, 255, 0.95) 0%, rgba(245, 241, 233, 0.6) 65%, rgba(235, 229, 218, 0) 100%);
      border-radius: 50%;
      bottom: 20px;
      z-index: 1;
    }
    .doctor-figure {
      position: relative;
      z-index: 2;
      width: 380px;
      height: auto;
      object-fit: contain;
      filter: drop-shadow(0 22px 38px rgba(4, 39, 31, 0.12));
    }
    .rating-badge {
      position: absolute;
      bottom: 30px;
      right: 10px;
      z-index: 3;
      background: #ffffff;
      padding: 9px 18px;
      border-radius: 999px;
      box-shadow: 0 8px 24px rgba(4, 39, 31, 0.09);
      border: 1px solid rgba(4, 39, 31, 0.08);
      font-size: 13.5px;
      font-weight: 700;
      color: #04271f;
      display: flex;
      align-items: center;
      gap: 7px;
    }
    .rating-badge .star {
      color: #d4a017;
    }
  </style>
</head>
<body>
  <div class="content-block">
    <div class="clinic-tag">
      <div class="pill-dot"></div>
      <span>مركز المستقبل للتغذية العلاجية وتنسيق القوام</span>
    </div>

    <h1 class="prestige-headline">
      رعايتكِ تبدأ بفهمكِ.
    </h1>

    <p class="prestige-lead">
      تغذية علاجية مصممة خصيصاً لجسمكِ وروتينكِ، بإشراف طبي متكامل ونتائج تدوم بدون حرمان.
    </p>

    <div class="credentials-line">
      <span class="dr-name">د. رنا ياسر الشورى</span>
      <span class="sep">|</span>
      <span class="affil">عضو الجمعية المصرية لدراسة السمنة (EMASO)</span>
    </div>

    <div class="minimal-footer">
      <span>📍 كفر الزيات</span>
      <span>•</span>
      <span>حجز مواعيد أونلاين</span>
      <span>•</span>
      <span class="domain">futurecenter-clinic.com</span>
    </div>
  </div>

  <div class="portrait-stage">
    <div class="soft-pedestal-light"></div>
    <img src="${drRanaPortrait}" class="doctor-figure" alt="د. رنا ياسر الشورى">
    <div class="rating-badge">
      <span class="star">★</span>
      <span>تقييم معتمد 4.9</span>
    </div>
  </div>
</body>
</html>`;

async function renderV2(browser, html, brainPathPng, assetPathJpg, assetPathPng) {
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
  console.log('Rendering 3 Masterclass V2 concepts in 1200x630...');
  const browser = await chromium.launch({
    executablePath: chromeSystem,
    headless: true,
  });

  const brainDir = 'C:/Users/makah/.gemini/antigravity/brain/5691efa2-232b-4401-b8c3-4728f10a3c51';
  const assetsDir = path.resolve(__dirname, '../client/public/assets');

  // Render V2-1
  console.log('Rendering V2 Concept 1 (Elevated Editorial Wave)...');
  await renderV2(
    browser,
    htmlV2_1,
    path.join(brainDir, 'v2_concept_1_editorial_wave.png'),
    path.join(assetsDir, 'v2_concept_1_editorial_wave.jpg'),
    path.join(assetsDir, 'v2_concept_1_editorial_wave.png'),
  );

  // Render V2-2
  console.log('Rendering V2 Concept 2 (Architectural Studio Arch)...');
  await renderV2(
    browser,
    htmlV2_2,
    path.join(brainDir, 'v2_concept_2_luxury_arch.png'),
    path.join(assetsDir, 'v2_concept_2_luxury_arch.jpg'),
    path.join(assetsDir, 'v2_concept_2_luxury_arch.png'),
  );

  // Render V2-3
  console.log('Rendering V2 Concept 3 (Pure Modern Prestige)...');
  await renderV2(
    browser,
    htmlV2_3,
    path.join(brainDir, 'v2_concept_3_pure_prestige.png'),
    path.join(assetsDir, 'v2_concept_3_pure_prestige.jpg'),
    path.join(assetsDir, 'v2_concept_3_pure_prestige.png'),
  );

  await browser.close();
  console.log('All 3 V2 concepts rendered successfully!');
}

main().catch((err) => {
  console.error('Error generating V2 concepts:', err);
  process.exit(1);
});
