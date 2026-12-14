import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

// Helper to get base64 data URI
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
const sculptureArt = getBase64DataUri(
  '../client/public/assets/hero-brand-sculpture-cutout.webp',
  'image/webp',
);

const commonStyles = `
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

// ==========================================
// CONCEPT 1: The Pure Minimalist (النقاء الإكلينيكي الهادئ)
// ==========================================
const htmlConcept1 = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${commonStyles}
    body {
      background: radial-gradient(circle at 65% 40%, #ffffff 0%, #fbf9f4 55%, #f2ede2 100%);
      color: #073f33;
      display: flex;
      flex-direction: row;
      justify-content: space-between;
      align-items: center;
      padding: 50px 75px;
      position: relative;
    }
    /* Subtle background ambient ring */
    .ambient-glow {
      position: absolute;
      top: -100px;
      left: 100px;
      width: 500px;
      height: 500px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(28, 133, 103, 0.06) 0%, rgba(255, 255, 255, 0) 70%);
      pointer-events: none;
    }
    .ambient-leaf {
      position: absolute;
      bottom: -60px;
      right: -40px;
      width: 320px;
      height: 320px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(197, 155, 39, 0.05) 0%, rgba(255, 255, 255, 0) 70%);
      pointer-events: none;
    }

    /* Right Column (Text) */
    .content-side {
      flex: 1;
      max-width: 610px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      z-index: 2;
    }
    .brand-pill {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      padding: 7px 18px 7px 14px;
      background: #ffffff;
      border: 1px solid rgba(7, 63, 51, 0.12);
      border-radius: 999px;
      box-shadow: 0 4px 14px rgba(7, 63, 51, 0.04);
      margin-bottom: 22px;
      align-self: flex-start;
    }
    .brand-pill img {
      width: 26px;
      height: 26px;
      object-fit: contain;
    }
    .brand-pill span {
      font-size: 14.5px;
      font-weight: 700;
      color: #073f33;
      letter-spacing: -0.2px;
    }
    .brand-pill .divider {
      width: 4px;
      height: 4px;
      border-radius: 50%;
      background: #c59b27;
    }
    .brand-pill .sub {
      font-size: 13px;
      font-weight: 500;
      color: #617b71;
    }

    .main-title {
      font-size: 48px;
      font-weight: 800;
      line-height: 1.25;
      color: #073f33;
      letter-spacing: -0.8px;
      margin-bottom: 16px;
    }
    .main-title span {
      color: #1a8264;
    }

    .lead-text {
      font-size: 19px;
      font-weight: 400;
      line-height: 1.6;
      color: #4a635a;
      margin-bottom: 24px;
      max-width: 530px;
    }

    .doctor-credential-strip {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 10px 18px;
      background: rgba(7, 63, 51, 0.05);
      border: 1px solid rgba(7, 63, 51, 0.09);
      border-radius: 12px;
      font-size: 14.5px;
      font-weight: 600;
      color: #073f33;
      margin-bottom: 28px;
      align-self: flex-start;
    }
    .doctor-credential-strip .badge-gold {
      color: #9b7207;
      font-weight: 700;
    }

    .footer-meta {
      display: flex;
      align-items: center;
      gap: 22px;
      font-size: 14px;
      font-weight: 500;
      color: #6b857c;
      padding-top: 18px;
      border-top: 1px solid rgba(7, 63, 51, 0.1);
    }
    .footer-meta span {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .url-chip {
      font-size: 14.5px;
      font-weight: 700;
      color: #073f33;
      direction: ltr;
      letter-spacing: 0.3px;
    }

    /* Left Column (Doctor Portrait) */
    .visual-side {
      width: 390px;
      height: 490px;
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 2;
    }
    .pedestal-circle {
      position: absolute;
      width: 380px;
      height: 380px;
      background: #ffffff;
      border-radius: 50%;
      border: 1px solid rgba(7, 63, 51, 0.08);
      box-shadow: 0 20px 48px rgba(7, 63, 51, 0.07);
      top: 55px;
      left: 5px;
      z-index: 1;
    }
    .doctor-img {
      position: relative;
      z-index: 2;
      width: 370px;
      height: auto;
      object-fit: contain;
      filter: drop-shadow(0 14px 30px rgba(7, 63, 51, 0.12));
      transform: translateY(12px);
    }
    .floating-rate-badge {
      position: absolute;
      bottom: 25px;
      right: 15px;
      z-index: 3;
      background: #ffffff;
      padding: 9px 18px;
      border-radius: 999px;
      box-shadow: 0 8px 24px rgba(7, 63, 51, 0.1);
      border: 1px solid rgba(7, 63, 51, 0.08);
      display: flex;
      align-items: center;
      gap: 7px;
      font-size: 13.5px;
      font-weight: 700;
      color: #073f33;
      direction: rtl;
    }
    .floating-rate-badge .star {
      color: #d4a017;
      font-size: 15px;
    }
  </style>
</head>
<body>
  <div class="ambient-glow"></div>
  <div class="ambient-leaf"></div>

  <div class="content-side">
    <div class="brand-pill">
      <img src="${brandMark}" alt="">
      <span>مركز المستقبل للتغذية العلاجية</span>
      <div class="divider"></div>
      <span class="sub">كفر الزيات</span>
    </div>

    <h1 class="main-title">
      تغذية علاجية<br>
      <span>تناسب حياتكِ.</span>
    </h1>

    <p class="lead-text">
      نبدأ بفهم جسمكِ وروتينكِ، ونبني خطة مرنة نتابعها خطوة بخطوة بنتائج تدوم بدون حرمان.
    </p>

    <div class="doctor-credential-strip">
      <span>بإشراف د. رنا ياسر الشورى</span>
      <span class="badge-gold">· عضو الجمعية المصرية لدراسة السمنة (EMASO)</span>
    </div>

    <div class="footer-meta">
      <span>📍 كفر الزيات — أعلى أورانج</span>
      <span>⚡ حجز موعد إلكتروني فوري</span>
      <span class="url-chip">futurecenter-clinic.com</span>
    </div>
  </div>

  <div class="visual-side">
    <div class="pedestal-circle"></div>
    <img src="${drRanaPortrait}" class="doctor-img" alt="د. رنا ياسر الشورى">
    <div class="floating-rate-badge">
      <span class="star">★</span>
      <span>4.9 تقييم الحالات المعتمدة</span>
    </div>
  </div>
</body>
</html>`;

// ==========================================
// CONCEPT 2: Modern Editorial & Porcelain Art (التوازن العصري بالتموجات البورسلينية)
// ==========================================
const htmlConcept2 = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${commonStyles}
    body {
      background: #fbf9f6;
      color: #073f33;
      display: flex;
      flex-direction: row;
      justify-content: space-between;
      align-items: center;
      padding: 48px 75px;
      position: relative;
    }
    .bg-wave-1 {
      position: absolute;
      top: -80px;
      left: -80px;
      width: 450px;
      height: 450px;
      background: radial-gradient(circle, rgba(230, 243, 238, 0.8) 0%, rgba(251, 249, 246, 0) 70%);
      border-radius: 50%;
    }

    .content-col {
      flex: 1;
      max-width: 610px;
      z-index: 2;
    }
    .top-header {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 24px;
    }
    .logo-box {
      width: 42px;
      height: 42px;
      background: #073f33;
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 7px;
    }
    .logo-box img {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .clinic-title-box h2 {
      font-size: 19px;
      font-weight: 800;
      color: #073f33;
      line-height: 1.2;
    }
    .clinic-title-box p {
      font-size: 12.5px;
      color: #668278;
      font-weight: 500;
    }

    .headline {
      font-size: 44px;
      font-weight: 800;
      line-height: 1.28;
      color: #073f33;
      margin-bottom: 18px;
      letter-spacing: -0.6px;
    }
    .headline span {
      color: #167a5e;
    }

    .doctor-sub {
      font-size: 17.5px;
      color: #3b574e;
      line-height: 1.55;
      font-weight: 500;
      margin-bottom: 22px;
    }

    .chips-row {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 30px;
    }
    .clean-chip {
      padding: 8px 16px;
      background: #ffffff;
      border: 1px solid rgba(7, 63, 51, 0.12);
      border-radius: 999px;
      font-size: 13.5px;
      font-weight: 600;
      color: #073f33;
      box-shadow: 0 2px 8px rgba(7, 63, 51, 0.03);
    }
    .clean-chip span {
      color: #167a5e;
      margin-left: 4px;
    }

    .bottom-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-top: 18px;
      border-top: 1px solid rgba(7, 63, 51, 0.1);
      font-size: 14px;
      font-weight: 600;
      color: #557268;
    }
    .bottom-bar .web {
      color: #073f33;
      font-weight: 700;
      direction: ltr;
    }

    /* Doctor + Porcelain Wave Column */
    .visual-col {
      width: 400px;
      height: 500px;
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 2;
    }
    .porcelain-wave-bg {
      position: absolute;
      width: 390px;
      height: 390px;
      bottom: 20px;
      left: 10px;
      opacity: 0.85;
      transform: scaleX(-1);
      z-index: 1;
      pointer-events: none;
    }
    .dr-portrait {
      position: relative;
      z-index: 2;
      width: 375px;
      height: auto;
      filter: drop-shadow(0 16px 32px rgba(7, 63, 51, 0.1));
      transform: translateY(18px);
    }
    .card-badge-dr {
      position: absolute;
      bottom: 12px;
      right: 25px;
      z-index: 3;
      background: rgba(255, 255, 255, 0.95);
      backdrop-filter: blur(8px);
      border: 1px solid rgba(7, 63, 51, 0.1);
      border-radius: 14px;
      padding: 9px 16px;
      box-shadow: 0 10px 24px rgba(7, 63, 51, 0.08);
      text-align: right;
    }
    .card-badge-dr strong {
      display: block;
      font-size: 14.5px;
      color: #073f33;
    }
    .card-badge-dr small {
      display: block;
      font-size: 12px;
      color: #167a5e;
      font-weight: 600;
      margin-top: 2px;
    }
  </style>
</head>
<body>
  <div class="bg-wave-1"></div>

  <div class="content-col">
    <div class="top-header">
      <div class="logo-box">
        <img src="${brandMark}" alt="">
      </div>
      <div class="clinic-title-box">
        <h2>مركز المستقبل للتغذية ونحت القوام</h2>
        <p>إشراف طبي متكامل · رعاية تبدأ بفهمكِ</p>
      </div>
    </div>

    <h1 class="headline">
      صحتكِ تبدأ بفهمكِ..<br>
      <span>ورعايتكِ بخطة على مقاس حياتكِ.</span>
    </h1>

    <p class="doctor-sub">
      برامج علاجية متخصصة ومصممة خصيصاً لجسمكِ مع د. رنا ياسر الشورى (عضو الجمعية المصرية لدراسة السمنة EMASO).
    </p>

    <div class="chips-row">
      <div class="clean-chip"><span>✓</span> أنظمة بدون حرمان</div>
      <div class="clean-chip"><span>✓</span> فحص أجهزة InBody</div>
      <div class="clean-chip"><span>✓</span> نحت وتنسيق موضعي</div>
    </div>

    <div class="bottom-bar">
      <span>📍 كفر الزيات — شارع مسكول (أعلى أورانج)</span>
      <span class="web">futurecenter-clinic.com</span>
    </div>
  </div>

  <div class="visual-col">
    <img src="${porcelainArt}" class="porcelain-wave-bg" alt="">
    <img src="${drRanaPortrait}" class="dr-portrait" alt="د. رنا ياسر الشورى">
    <div class="card-badge-dr">
      <strong>د. رنا ياسر الشورى</strong>
      <small>أخصائية التغذية العلاجية والسمنة</small>
    </div>
  </div>
</body>
</html>`;

// ==========================================
// CONCEPT 3: The Floating Luxury Card (كارت الاستوديو الزجاجي المعلق - Perfect Safe Zone)
// ==========================================
const htmlConcept3 = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <style>
    ${commonStyles}
    body {
      background: #ecefe9;
      color: #073f33;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 35px 45px;
    }

    /* Inner Safe-Zone Floating Luxury Card */
    .studio-card {
      width: 1110px;
      height: 550px;
      background: #fcfbfa;
      border-radius: 30px;
      box-shadow: 0 24px 60px rgba(7, 63, 51, 0.08), 0 2px 6px rgba(7, 63, 51, 0.04);
      border: 1px solid rgba(7, 63, 51, 0.07);
      display: flex;
      flex-direction: row;
      justify-content: space-between;
      align-items: center;
      padding: 44px 55px;
      position: relative;
      overflow: hidden;
    }

    /* Subtle background accent in card */
    .card-glow {
      position: absolute;
      top: -80px;
      right: -80px;
      width: 320px;
      height: 320px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(28, 133, 103, 0.06) 0%, rgba(255, 255, 255, 0) 70%);
      pointer-events: none;
    }

    .card-text {
      flex: 1;
      max-width: 580px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      z-index: 2;
    }

    .badge-top {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 14px;
      background: rgba(7, 63, 51, 0.06);
      border-radius: 999px;
      font-size: 13.5px;
      font-weight: 700;
      color: #073f33;
      margin-bottom: 20px;
      align-self: flex-start;
    }
    .badge-top .dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #1a8264;
    }

    .card-title {
      font-size: 42px;
      font-weight: 800;
      line-height: 1.3;
      color: #073f33;
      letter-spacing: -0.6px;
      margin-bottom: 14px;
    }
    .card-title span {
      color: #167a5e;
    }

    .card-desc {
      font-size: 18px;
      line-height: 1.6;
      color: #4a635a;
      font-weight: 400;
      margin-bottom: 22px;
    }

    .tags-group {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 26px;
    }
    .tag-item {
      padding: 7px 15px;
      background: #f3efe6;
      border-radius: 10px;
      font-size: 13.5px;
      font-weight: 600;
      color: #073f33;
    }

    .card-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-top: 16px;
      border-top: 1px solid rgba(7, 63, 51, 0.08);
      font-size: 13.5px;
      font-weight: 600;
      color: #657f76;
    }
    .card-footer .site-link {
      color: #073f33;
      font-weight: 700;
      direction: ltr;
    }

    /* Doctor Frame (Left) */
    .card-portrait-wrap {
      width: 360px;
      height: 440px;
      position: relative;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      z-index: 2;
    }
    .portrait-arch {
      position: absolute;
      width: 320px;
      height: 410px;
      background: linear-gradient(180deg, #f5f1e8 0%, #ebe5d7 100%);
      border-radius: 160px 160px 24px 24px;
      border: 1px solid rgba(197, 155, 39, 0.2);
      bottom: 0;
      left: 20px;
      z-index: 1;
    }
    .dr-arch-img {
      position: relative;
      z-index: 2;
      width: 340px;
      height: auto;
      object-fit: contain;
      filter: drop-shadow(0 14px 28px rgba(7, 63, 51, 0.12));
    }
    .emaso-badge {
      position: absolute;
      top: 20px;
      right: 5px;
      z-index: 3;
      background: #073f33;
      color: #ffffff;
      padding: 6px 14px;
      border-radius: 999px;
      font-size: 12.5px;
      font-weight: 700;
      box-shadow: 0 4px 14px rgba(7, 63, 51, 0.2);
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .emaso-badge span {
      color: #d6e899;
    }
  </style>
</head>
<body>
  <div class="studio-card">
    <div class="card-glow"></div>

    <div class="card-text">
      <div class="badge-top">
        <span class="dot"></span>
        <span>مركز المستقبل للتغذية العلاجية وتنسيق القوام</span>
      </div>

      <h1 class="card-title">
        رعاية طبية تبدأ بفهمكِ..<br>
        <span>بخطوات بسيطة ونتائج تدوم.</span>
      </h1>

      <p class="card-desc">
        خطة تغذية مخصصة لروتينكِ وظروف يومكِ، بإشراف د. رنا ياسر الشورى وأحدث تقنيات الـ InBody ونحت القوام.
      </p>

      <div class="tags-group">
        <div class="tag-item">كشوفات واستشارات بالعيادة</div>
        <div class="tag-item">متابعة إلكترونية ذكية</div>
        <div class="tag-item">أنظمة بدون حرمان</div>
      </div>

      <div class="card-footer">
        <span>📍 كفر الزيات — شارع مسكول (أعلى أورانج)</span>
        <span class="site-link">futurecenter-clinic.com</span>
      </div>
    </div>

    <div class="card-portrait-wrap">
      <div class="portrait-arch"></div>
      <img src="${drRanaPortrait}" class="dr-arch-img" alt="د. رنا ياسر الشورى">
      <div class="emaso-badge">
        <span>✓</span> معتمدة من EMASO
      </div>
    </div>
  </div>
</body>
</html>`;

async function renderCard(browser, html, outputPathPng, outputPathJpg, brainPathPng) {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
  });

  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);

  // Take screenshots
  if (outputPathPng) {
    await page.screenshot({
      path: outputPathPng,
      type: 'png',
      clip: { x: 0, y: 0, width: 1200, height: 630 },
    });
  }
  if (outputPathJpg) {
    await page.screenshot({
      path: outputPathJpg,
      type: 'jpeg',
      quality: 95,
      clip: { x: 0, y: 0, width: 1200, height: 630 },
    });
  }
  if (brainPathPng) {
    await page.screenshot({
      path: brainPathPng,
      type: 'png',
      clip: { x: 0, y: 0, width: 1200, height: 630 },
    });
  }

  await page.close();
}

async function main() {
  console.log('Launching browser to render 3 distinct OG & Cover concepts...');
  const browser = await chromium.launch({
    executablePath: chromeSystem,
    headless: true,
  });

  const brainDir = 'C:/Users/makah/.gemini/antigravity/brain/5691efa2-232b-4401-b8c3-4728f10a3c51';
  const assetsDir = path.resolve(__dirname, '../client/public/assets');

  // Concept 1
  console.log('Rendering Concept 1: The Pure Minimalist (النقاء الإكلينيكي الهادئ)...');
  await renderCard(
    browser,
    htmlConcept1,
    path.join(assetsDir, 'og-concept-1-minimalist.png'),
    path.join(assetsDir, 'og-concept-1-minimalist.jpg'),
    path.join(brainDir, 'concept_1_minimalist_light.png'),
  );

  // Concept 2
  console.log(
    'Rendering Concept 2: Modern Editorial & Porcelain Art (التوازن العصري بالتموجات البورسلينية)...',
  );
  await renderCard(
    browser,
    htmlConcept2,
    path.join(assetsDir, 'og-concept-2-editorial.png'),
    path.join(assetsDir, 'og-concept-2-editorial.jpg'),
    path.join(brainDir, 'concept_2_editorial_porcelain.png'),
  );

  // Concept 3
  console.log(
    'Rendering Concept 3: The Floating Luxury Studio Card (كارت الاستوديو المعلق - Safe Zone)...',
  );
  await renderCard(
    browser,
    htmlConcept3,
    path.join(assetsDir, 'og-concept-3-floating-card.png'),
    path.join(assetsDir, 'og-concept-3-floating-card.jpg'),
    path.join(brainDir, 'concept_3_floating_luxury_card.png'),
  );

  await browser.close();
  console.log('All 3 concepts rendered successfully in 1200x630!');
}

main().catch((err) => {
  console.error('Error generating cards:', err);
  process.exit(1);
});
