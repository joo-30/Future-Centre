import fs from 'node:fs';
import path from 'node:path';

const samples = [
  'E:/Future Center/test-inbody-samples/1_charder_u310_proscan_app.png',
  'E:/Future Center/test-inbody-samples/3_thermal_receipt_slip.png',
];

async function main() {
  console.log('Logging in via Vite proxy (5176)...');
  const loginRes = await fetch('http://127.0.0.1:5176/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-FC-Request': '1' },
    body: JSON.stringify({ phone: '01285523418', password: 'Admin@123456' }),
  });
  const cookie = loginRes.headers.get('set-cookie');
  console.log('Login status:', loginRes.status);

  for (const samplePath of samples) {
    const fileBytes = fs.readFileSync(samplePath);
    const base64 = `data:image/png;base64,${fileBytes.toString('base64')}`;
    const name = path.basename(samplePath);
    console.log(`\nTesting sample: ${name} (${(base64.length / 1024).toFixed(1)} KB)...`);

    const t0 = Date.now();
    try {
      const res = await fetch('http://127.0.0.1:5176/api/admin/inbody/extract', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-FC-Request': '1',
          Cookie: cookie || '',
        },
        body: JSON.stringify({ image: base64, mimeType: 'image/png' }),
      });
      const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
      console.log(`Extracted in ${elapsed}s, status: ${res.status}`);
      const json = await res.json();
      console.log('Data:', JSON.stringify(json.data, null, 2));
    } catch (err) {
      console.error(`Error on ${name}:`, err);
    }
  }
}

main().catch(console.error);
