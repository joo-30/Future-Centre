import path from 'node:path';
import { chromium } from '@playwright/test';

const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ARTIFACT_DIR =
  'C:/Users/makah/.gemini/antigravity/brain/5c86694a-9ca7-4aa3-b3ca-10208304eaeb';

async function main() {
  const browser = await chromium.launch({ executablePath: chromeSystem, headless: true });
  const page = await browser.newPage();

  // 1. Charder ProScan App Report Screenshot
  const charderHtml = `
  <!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8">
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
      body { background: #0f172a; display: flex; justify-content: center; align-items: center; min-height: 100vh; padding: 20px; }
      .phone-frame { width: 390px; background: #ffffff; border-radius: 36px; overflow: hidden; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5); border: 8px solid #1e293b; }
      .app-header { background: #063e32; color: #ffffff; padding: 24px 20px 16px; text-align: center; }
      .app-title { font-size: 18px; font-weight: 800; letter-spacing: 0.5px; }
      .app-device { font-size: 12px; color: #34d399; font-weight: 600; margin-top: 4px; }
      .user-pill { display: flex; justify-content: space-between; align-items: center; background: #f8fafc; border-bottom: 1px solid #e2e8f0; padding: 12px 20px; font-size: 13px; color: #475569; }
      .user-name { font-weight: 800; color: #0f172a; font-size: 14px; }
      .content { padding: 18px 20px; display: flex; flex-direction: column; gap: 14px; }
      .main-metric { background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%); border: 1.5px solid #86efac; border-radius: 18px; padding: 16px; text-align: center; }
      .metric-label { font-size: 13px; font-weight: 700; color: #047857; text-transform: uppercase; letter-spacing: 0.5px; }
      .metric-value-huge { font-size: 42px; font-weight: 900; color: #064e3b; margin: 4px 0; }
      .metric-unit { font-size: 18px; font-weight: 700; color: #059669; }
      .metrics-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
      .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 14px; padding: 12px 14px; }
      .card-title { font-size: 12px; color: #64748b; font-weight: 600; margin-bottom: 4px; }
      .card-val { font-size: 22px; font-weight: 850; color: #0f172a; }
      .card-unit { font-size: 13px; color: #64748b; font-weight: 600; }
      .highlight-card { background: #fffbeb; border-color: #fde68a; }
      .highlight-card .card-title { color: #b45309; }
      .highlight-card .card-val { color: #92400e; }
      .highlight-card-blue { background: #eff6ff; border-color: #bfdbfe; }
      .highlight-card-blue .card-title { color: #1d4ed8; }
      .highlight-card-blue .card-val { color: #1e40af; }
      .footer-note { text-align: center; font-size: 11px; color: #94a3b8; padding: 8px 0 16px; }
    </style>
  </head>
  <body>
    <div class="phone-frame">
      <div class="app-header">
        <div class="app-title">CHARDER PROSCAN</div>
        <div class="app-device">Charder U310 Analyzer • Sync OK</div>
      </div>
      <div class="user-pill">
        <div>
          <span class="user-name">Sarah Ahmed</span>
          <span style="font-size:11px; color:#64748b; margin-left:6px;">Female, 29 yrs</span>
        </div>
        <div style="font-weight:700; color:#064e3b;">24 Nov 2026</div>
      </div>
      <div class="content">
        <div class="main-metric">
          <div class="metric-label">Total Body Weight (الوزن)</div>
          <div class="metric-value-huge">68.4 <span class="metric-unit">kg</span></div>
          <div style="font-size:12px; color:#047857; font-weight:600;">BMI: 24.8 • Normal Range</div>
        </div>
        <div class="metrics-grid">
          <div class="card highlight-card">
            <div class="card-title">Body Fat % (نسبة الدهون)</div>
            <div class="card-val">28.9 <span class="card-unit">%</span></div>
          </div>
          <div class="card">
            <div class="card-title">SMM (الكتلة العضلية)</div>
            <div class="card-val">27.2 <span class="card-unit">kg</span></div>
          </div>
          <div class="card highlight-card-blue">
            <div class="card-title">Body Water % (نسبة الماء)</div>
            <div class="card-val">52.4 <span class="card-unit">%</span></div>
          </div>
          <div class="card">
            <div class="card-title">Visceral Fat (الدهون الحشوية)</div>
            <div class="card-val">Level 5</div>
          </div>
          <div class="card">
            <div class="card-title">Fat Mass (كتلة الدهون)</div>
            <div class="card-val">19.8 <span class="card-unit">kg</span></div>
          </div>
          <div class="card">
            <div class="card-title">Waist (محيط الخصر)</div>
            <div class="card-val">78.0 <span class="card-unit">cm</span></div>
          </div>
        </div>
        <div class="card" style="display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div class="card-title">BMR (معدل الأيض الأساسي)</div>
            <div class="card-val" style="font-size:18px;">1,420 <span class="card-unit">kcal</span></div>
          </div>
          <div style="text-align:right;">
            <div class="card-title">Body Age</div>
            <div class="card-val" style="font-size:18px; color:#047857;">27 yrs</div>
          </div>
        </div>
        <div class="footer-note">Test Completed via Charder U310 Wireless BIA</div>
      </div>
    </div>
  </body>
  </html>
  `;

  await page.setContent(charderHtml);
  const phoneElement = page.locator('.phone-frame');
  await phoneElement.screenshot({
    path: path.join(ARTIFACT_DIR, 'test_sample_1_charder_u310_proscan.png'),
  });
  console.log('Saved test_sample_1_charder_u310_proscan.png');

  // 2. Clinical InBody 270 Sheet
  const inbodyHtml = `
  <!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8">
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; font-family: "Segoe UI", Tahoma, Arial, sans-serif; }
      body { background: #334155; display: flex; justify-content: center; align-items: center; min-height: 100vh; padding: 20px; }
      .sheet { width: 620px; background: #ffffff; border-radius: 8px; padding: 24px; box-shadow: 0 10px 25px rgba(0,0,0,0.3); color: #0f172a; }
      .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #b91c1c; padding-bottom: 8px; margin-bottom: 12px; }
      .logo { font-size: 26px; font-weight: 900; color: #b91c1c; letter-spacing: -1px; }
      .subtitle { font-size: 13px; font-weight: 700; color: #475569; }
      .info-bar { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; background: #f1f5f9; padding: 8px 12px; border-radius: 6px; font-size: 12px; margin-bottom: 16px; }
      .info-item strong { color: #0f172a; }
      .section-title { font-size: 13px; font-weight: 800; color: #1e293b; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 4px; margin: 12px 0 8px; text-transform: uppercase; }
      table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-bottom: 12px; }
      th, td { border: 1px solid #cbd5e1; padding: 7px 10px; text-align: left; }
      th { background: #f8fafc; font-weight: 700; color: #334155; }
      .num-cell { font-weight: 800; font-family: monospace; font-size: 14px; text-align: right; }
      .grid-box { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 8px; }
      .summary-card { border: 1.5px solid #e2e8f0; border-radius: 8px; padding: 10px; background: #fafafa; }
      .summary-row { display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px dashed #e2e8f0; font-size: 12px; }
      .summary-row:last-child { border: none; }
      .summary-row span:last-child { font-weight: 800; color: #0f172a; }
      .val-badge { color: #b91c1c; font-weight: 900; font-size: 14px; }
    </style>
  </head>
  <body>
    <div class="sheet">
      <div class="header">
        <div class="logo">InBody <span style="font-size:14px; font-weight:600; color:#64748b;">[Body Composition Sheet]</span></div>
        <div class="subtitle">Future Center Nutrition Clinic</div>
      </div>
      <div class="info-bar">
        <div class="info-item">ID: <strong>FC-2041</strong></div>
        <div class="info-item">Age: <strong>34</strong></div>
        <div class="info-item">Gender: <strong>Male</strong></div>
        <div class="info-item">Date: <strong>2026.11.23</strong></div>
      </div>

      <div class="section-title">1. Body Composition Analysis (تركيب الجسم)</div>
      <table>
        <tr>
          <th>Metric (القياس)</th>
          <th>Values</th>
          <th>Normal Range</th>
          <th>Evaluation</th>
        </tr>
        <tr>
          <td>Weight (الوزن الكلي)</td>
          <td class="num-cell val-badge">78.5 kg</td>
          <td>62.0 ~ 76.0</td>
          <td>Slightly High</td>
        </tr>
        <tr>
          <td>SMM (Skeletal Muscle Mass) (العضلات)</td>
          <td class="num-cell">34.2 kg</td>
          <td>29.0 ~ 36.0</td>
          <td>Normal</td>
        </tr>
        <tr>
          <td>Body Fat Mass (كتلة الدهون)</td>
          <td class="num-cell">17.8 kg</td>
          <td>10.5 ~ 17.5</td>
          <td>High</td>
        </tr>
        <tr>
          <td>TBW (Total Body Water) (نسبة الماء)</td>
          <td class="num-cell">54.8 %</td>
          <td>50.0 ~ 65.0</td>
          <td>Normal</td>
        </tr>
      </table>

      <div class="section-title">2. Obesity & Fat Analysis (تحليل السمنة)</div>
      <div class="grid-box">
        <div class="summary-card">
          <div class="summary-row">
            <span>BMI (مؤشر كتلة الجسم):</span>
            <span>26.2 kg/m²</span>
          </div>
          <div class="summary-row">
            <span>Percent Body Fat (PBF - نسبة الدهون):</span>
            <span class="val-badge">22.6 %</span>
          </div>
          <div class="summary-row">
            <span>Waist-Hip Ratio:</span>
            <span>0.88</span>
          </div>
          <div class="summary-row">
            <span>Waist Circumference (محيط الخصر):</span>
            <span>84.5 cm</span>
          </div>
        </div>

        <div class="summary-card">
          <div class="summary-row">
            <span>Visceral Fat Level (الدهون الحشوية):</span>
            <span class="val-badge">Level 6</span>
          </div>
          <div class="summary-row">
            <span>Basal Metabolic Rate (BMR):</span>
            <span>1,695 kcal</span>
          </div>
          <div class="summary-row">
            <span>InBody Score (درجة التناسق):</span>
            <span>76 / 100</span>
          </div>
          <div class="summary-row">
            <span>Target Fat Control:</span>
            <span>-3.5 kg</span>
          </div>
        </div>
      </div>
    </div>
  </body>
  </html>
  `;

  await page.setContent(inbodyHtml);
  const inbodyElement = page.locator('.sheet');
  await inbodyElement.screenshot({
    path: path.join(ARTIFACT_DIR, 'test_sample_2_inbody_clinical_sheet.png'),
  });
  console.log('Saved test_sample_2_inbody_clinical_sheet.png');

  // 3. Thermal Printout Receipt
  const thermalHtml = `
  <!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8">
    <style>
      * { box-sizing: border-box; margin: 0; padding: 0; font-family: "Courier New", Courier, monospace; }
      body { background: #475569; display: flex; justify-content: center; align-items: center; min-height: 100vh; padding: 20px; }
      .receipt { width: 310px; background: #fffefa; border-radius: 4px; padding: 18px 16px; box-shadow: 0 8px 20px rgba(0,0,0,0.3); color: #1e293b; border-bottom: 4px dashed #94a3b8; }
      .center { text-align: center; }
      .bold { font-weight: 900; }
      .line { border-bottom: 1px dashed #64748b; margin: 8px 0; }
      .row { display: flex; justify-content: space-between; margin: 4px 0; font-size: 13px; font-weight: 700; }
      .big-row { font-size: 15px; font-weight: 900; }
    </style>
  </head>
  <body>
    <div class="receipt">
      <div class="center bold" style="font-size:16px;">CHARDER MEDICAL</div>
      <div class="center" style="font-size:12px;">U310 BODY COMPOSITION ANALYZER</div>
      <div class="center" style="font-size:11px; margin-top:2px;">FUTURE CENTER CLINIC</div>
      <div class="line"></div>
      <div class="row"><span>DATE:</span><span>2026-11-24 11:20</span></div>
      <div class="row"><span>PATIENT ID:</span><span>#0842</span></div>
      <div class="row"><span>GENDER / AGE:</span><span>FEMALE / 32</span></div>
      <div class="row"><span>HEIGHT:</span><span>164.0 cm</span></div>
      <div class="line"></div>
      <div class="row big-row"><span>WEIGHT (الوزن):</span><span>64.8 kg</span></div>
      <div class="row big-row"><span>FAT % (الدهون):</span><span>25.4 %</span></div>
      <div class="row"><span>FAT MASS:</span><span>16.4 kg</span></div>
      <div class="row big-row"><span>MUSCLE (العضلات):</span><span>26.8 kg</span></div>
      <div class="row big-row"><span>WATER % (الماء):</span><span>54.1 %</span></div>
      <div class="row"><span>VISCERAL (الحشوية):</span><span>LEVEL 4</span></div>
      <div class="row"><span>WAIST (الخصر):</span><span>76.5 cm</span></div>
      <div class="row"><span>BMR:</span><span>1385 kcal</span></div>
      <div class="line"></div>
      <div class="center bold" style="font-size:11px; margin-top:6px;">*** DR. RANA EL-SHOURY ***</div>
      <div class="center" style="font-size:10px; color:#64748b;">KEEP FOR MEDICAL RECORDS</div>
    </div>
  </body>
  </html>
  `;

  await page.setContent(thermalHtml);
  const receiptElement = page.locator('.receipt');
  await receiptElement.screenshot({
    path: path.join(ARTIFACT_DIR, 'test_sample_3_thermal_receipt.png'),
  });
  console.log('Saved test_sample_3_thermal_receipt.png');

  await browser.close();
  console.log('All sample images created successfully!');
}

main().catch(console.error);
