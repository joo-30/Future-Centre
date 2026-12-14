import fs from 'node:fs';
import path from 'node:path';

const ARTIFACT_DIR =
  'C:/Users/makah/.gemini/antigravity/brain/5c86694a-9ca7-4aa3-b3ca-10208304eaeb';
const samplePath = path.join(ARTIFACT_DIR, 'test_sample_3_thermal_receipt.png');

async function main() {
  const fileBytes = fs.readFileSync(samplePath);
  const base64 = `data:image/png;base64,${fileBytes.toString('base64')}`;

  console.log(`Sending image of size: ${(base64.length / 1024).toFixed(1)} KB...`);

  // Login
  const loginRes = await fetch('http://127.0.0.1:5000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-FC-Request': '1' },
    body: JSON.stringify({ phone: '01285523418', password: 'Admin@123456' }),
  });
  const cookie = loginRes.headers.get('set-cookie');
  console.log('Login status:', loginRes.status, 'Cookie acquired:', Boolean(cookie));

  const extractRes = await fetch('http://127.0.0.1:5000/api/admin/inbody/extract', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-FC-Request': '1',
      Cookie: cookie || '',
    },
    body: JSON.stringify({ image: base64, mimeType: 'image/png' }),
  });

  const status = extractRes.status;
  const json = await extractRes.json();
  console.log('Extract status:', status);
  console.log('Extract response:', JSON.stringify(json, null, 2));
}

main().catch(console.error);
