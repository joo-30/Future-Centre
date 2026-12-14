import '../server/dist/config.js';
import { extractInBodyFromImage } from '../server/src/services/ai-ocr.service.js';

async function testExtraction() {
  console.log('Testing extractInBodyFromImage with updated model list...');
  const testBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

  const t0 = Date.now();
  try {
    const result = await extractInBodyFromImage(testBase64, 'image/png');
    const elapsed = Date.now() - t0;
    console.log(`Success in ${elapsed}ms:`, result);
  } catch (err) {
    const elapsed = Date.now() - t0;
    console.error(`Failed after ${elapsed}ms:`, err.message);
  }
}

testExtraction().catch(console.error);
