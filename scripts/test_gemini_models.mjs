import '../server/dist/config.js';
import { getGeminiApiKey } from '../server/dist/services/ai-ocr.service.js';

async function test() {
  const key = getGeminiApiKey();
  const models = [
    'gemini-3-flash-preview',
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite-preview',
    'gemini-flash-latest',
  ];

  for (const m of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${key}`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Respond strictly in JSON: {"status": "ok"}' }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      });
      console.log(`Model: ${m} -> HTTP ${res.status}`);
      if (res.ok) {
        const data = await res.json();
        console.log(`   Output:`, data.candidates?.[0]?.content?.parts?.[0]?.text?.trim());
      } else {
        const text = await res.text();
        console.log(`   Error:`, text.slice(0, 150));
      }
    } catch (e) {
      console.error(`Model ${m} exception:`, e);
    }
  }
}

test().catch(console.error);
