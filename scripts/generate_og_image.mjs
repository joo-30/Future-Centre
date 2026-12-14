import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { chromium } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const chromeSystem = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function main() {
  const browser = await chromium.launch({
    executablePath: chromeSystem,
    headless: true,
  });

  // Render at 2x DPI (2400x1260) for razor-sharp Arabic typography and smooth gradients
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 2,
  });

  const htmlPath = path.resolve(__dirname, 'og-card-template.html');
  await page.goto('file:///' + htmlPath.replace(/\\/g, '/'));
  await page.waitForLoadState('load');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);

  const tmp2x = path.resolve(__dirname, '_tmp_og_2x.png');
  const outJpg = path.resolve(__dirname, '../client/public/assets/og-card.jpg');
  const outPng = path.resolve(__dirname, '../client/public/assets/og-card.png');

  await page.screenshot({ path: tmp2x, type: 'png', fullPage: false });
  await browser.close();

  // Downsample 2400x1260 -> 1200x630 via Lanczos + mild sharpening + 4:4:4 chroma JPEG
  const pyCode = `
from PIL import Image, ImageEnhance
im = Image.open(r"${tmp2x}").convert("RGB")
im = im.resize((1200, 630), Image.Resampling.LANCZOS)
im = ImageEnhance.Sharpness(im).enhance(1.10)
im.save(r"${outPng}", format="PNG", optimize=True)
im.save(r"${outJpg}", format="JPEG", quality=95, subsampling=0, optimize=True, progressive=True)
`;
  execFileSync('python', ['-c', pyCode], { stdio: 'inherit' });
  fs.rmSync(tmp2x, { force: true });

  const distAssets = path.resolve(__dirname, '../client/dist/assets');
  if (fs.existsSync(distAssets)) {
    fs.copyFileSync(outJpg, path.join(distAssets, 'og-card.jpg'));
    fs.copyFileSync(outPng, path.join(distAssets, 'og-card.png'));
  }

  console.log('Successfully generated high-clarity 4:4:4 OpenGraph preview cards:');
  console.log('1:', outJpg);
  console.log('2:', outPng);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
