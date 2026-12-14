import fs from 'node:fs';
import '../server/dist/config.js';
import { getGeminiApiKey } from '../server/dist/services/ai-ocr.service.js';

async function testExtraction() {
  const apiKey = getGeminiApiKey();
  console.log('API Key present:', !!apiKey);

  // 1x1 transparent png as test
  const testBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

  const models = [
    'gemini-3-flash-preview',
    'gemini-3.5-flash-lite',
    'gemini-flash-latest',
    'gemini-3.8-flash',
  ];

  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    const body = {
      contents: [
        {
          parts: [
            {
              inline_data: {
                mime_type: 'image/png',
                data: testBase64,
              },
            },
            {
              text: 'Is this an image? Respond strictly in JSON: {"status": "ok", "summary": "test"}',
            },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
      },
    };

    console.log(`Testing model: ${model}...`);
    const t0 = Date.now();
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      });
      const elapsed = Date.now() - t0;
      console.log(`   Status: ${res.status} in ${elapsed}ms`);
      if (res.ok) {
        const json = await res.json();
        console.log(`   Output:`, json.candidates?.[0]?.content?.parts?.[0]?.text);
      } else {
        const err = await res.text();
        console.log(`   Error:`, err.slice(0, 200));
      }
    } catch (e) {
      console.log(`   Exception:`, e.message);
    }
  }
}

testExtraction().catch(console.error);
