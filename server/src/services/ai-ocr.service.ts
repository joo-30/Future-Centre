import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

export interface ExtractedInBodyData {
  weight?: number;
  bodyFatPercent?: number;
  muscleMass?: number;
  waterPercent?: number;
  visceralFat?: number;
  waistCm?: number;
  source: 'ai_vision' | 'text_parser';
  rawSummary?: string;
}

/**
 * Dynamically resolves the Gemini API key from config, env, or disk
 */
export function getGeminiApiKey(): string {
  if (config.GEMINI_API_KEY) return config.GEMINI_API_KEY;
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;

  const candidatePaths = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '../.env'),
    path.resolve(process.cwd(), 'Future-Center/.env'),
    'E:/Future Center/Future-Center/.env',
  ];

  for (const p of candidatePaths) {
    if (fs.existsSync(p)) {
      try {
        const raw = fs.readFileSync(p, 'utf-8');
        const match = raw.match(/^GEMINI_API_KEY\s*=\s*(.+)$/m);
        if (match?.[1]) {
          const val = match[1].trim().replace(/^['"]|['"]$/g, '');
          if (val) {
            process.env.GEMINI_API_KEY = val;
            return val;
          }
        }
      } catch {}
    }
  }
  return '';
}

/**
 * Heuristic & Regex Parser for textual InBody / Charder receipts & copies
 */
export function parseInBodyText(text: string): ExtractedInBodyData {
  const result: ExtractedInBodyData = { source: 'text_parser' };
  if (!text || typeof text !== 'string') return result;

  const cleanText = text
    .replace(/,/g, '.')
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString());

  // 1. Weight (kg / كجم / WT / Weight)
  const weightMatch = cleanText.match(
    /(?:وزن|الوزن|weight|wt|body weight)\s*[:=]?\s*([0-9]{2,3}(?:\.[0-9]{1,2})?)/i,
  );
  if (weightMatch?.[1]) {
    const val = parseFloat(weightMatch[1]);
    if (val >= 20 && val <= 300) result.weight = val;
  }

  // 2. Body Fat % (PBF / FAT% / نسبة الدهون / الدهون)
  const fatMatch = cleanText.match(
    /(?:نسبة الدهون|الدهون|body fat|fat percent|pbf|fat%|%fat)\s*[:=]?\s*([0-9]{1,2}(?:\.[0-9]{1,2})?)/i,
  );
  if (fatMatch?.[1]) {
    const val = parseFloat(fatMatch[1]);
    if (val >= 3 && val <= 75) result.bodyFatPercent = val;
  }

  // 3. Muscle Mass (SMM / الكتلة العضلية / العضلات / Muscle)
  const muscleMatch = cleanText.match(
    /(?:الكتلة العضلية|العضلات|عضلات|muscle mass|smm|skeletal muscle)\s*[:=]?\s*([0-9]{1,3}(?:\.[0-9]{1,2})?)/i,
  );
  if (muscleMatch?.[1]) {
    const val = parseFloat(muscleMatch[1]);
    if (val >= 5 && val <= 150) result.muscleMass = val;
  }

  // 4. Total Body Water % (TBW / الماء / نسبة الماء / السوائل)
  const waterMatch = cleanText.match(
    /(?:نسبة الماء|ماء الجسم|الماء|السوائل|body water|water%|tbw)\s*[:=]?\s*([0-9]{1,2}(?:\.[0-9]{1,2})?)/i,
  );
  if (waterMatch?.[1]) {
    const val = parseFloat(waterMatch[1]);
    if (val >= 10 && val <= 85) result.waterPercent = val;
  }

  // 5. Visceral Fat (الدهون الحشوية / VFA / Visceral Fat level)
  const visceralMatch = cleanText.match(
    /(?:الدهون الحشوية|دهون حشوية|حشوية|visceral fat|vfl|vfa)\s*[:=]?\s*([0-9]{1,2})/i,
  );
  if (visceralMatch?.[1]) {
    const val = parseInt(visceralMatch[1], 10);
    if (val >= 1 && val <= 25) result.visceralFat = val;
  }

  // 6. Waist Circumference (محيط الخصر / الخصر / Waist)
  const waistMatch = cleanText.match(
    /(?:محيط الخصر|الخصر|waist)\s*[:=]?\s*([0-9]{2,3}(?:\.[0-9]{1,2})?)/i,
  );
  if (waistMatch?.[1]) {
    const val = parseFloat(waistMatch[1]);
    if (val >= 30 && val <= 250) result.waistCm = val;
  }

  result.rawSummary = `استخراج نصي: وزن ${result.weight ?? '—'} كجم، دهون ${result.bodyFatPercent ?? '—'}%، عضلات ${result.muscleMass ?? '—'} كجم`;
  return result;
}

/**
 * AI-powered Multimodal extraction using Google Gemini API
 * Accepts base64 image data (Charder U310, InBody, Tanita, printed slips, mobile screenshots).
 */
export async function extractInBodyFromImage(
  imageBase64: string,
  mimeType = 'image/jpeg',
): Promise<ExtractedInBodyData> {
  const apiKey = getGeminiApiKey();

  if (!apiKey) {
    throw new Error(
      'لم يتم العثور على مفتاح GEMINI_API_KEY في إعدادات السيرفر. يرجى إضافة المفتاح في ملف .env لتفعيل المسح الذكي لصور الفحص.',
    );
  }

  // Strip prefix like data:image/jpeg;base64, if present
  let cleanBase64 = imageBase64;
  let detectedMime = mimeType;
  if (imageBase64.includes(';base64,')) {
    const parts = imageBase64.split(';base64,');
    detectedMime = parts[0]?.replace('data:', '') || mimeType;
    cleanBase64 = parts[1] || '';
  }

  const prompt = `You are a clinical nutrition data extractor for Future Center Clinic (Dr. Rana El-Shoury).
Analyze this body composition analyzer (InBody / Charder U310 / Tanita / medical report / scale screen) image.
Carefully extract the exact clinical measurement numbers:
1. "weight": Total body weight in kg (number, e.g. 74.5)
2. "bodyFatPercent": Percent body fat / PBF / FAT% (number, e.g. 24.2)
3. "muscleMass": Skeletal muscle mass (SMM) or muscle mass in kg (number, e.g. 32.1)
4. "waterPercent": Total body water percent (TBW %) (number, e.g. 54.0)
5. "visceralFat": Visceral fat level or area (integer/number, e.g. 6)
6. "waistCm": Waist circumference in cm (number or null if not in image)

Rules:
- Be extremely accurate with decimal points.
- If a value is not present or unreadable, return null for that field.
- If numbers are in Arabic/Eastern digits, convert them to standard numbers.
- Return ONLY a valid JSON object matching this schema, without any markdown formatting or extra text:
{
  "weight": number,
  "bodyFatPercent": number or null,
  "muscleMass": number or null,
  "waterPercent": number or null,
  "visceralFat": number or null,
  "waistCm": number or null,
  "summary": string
}`;

  const requestBody = {
    contents: [
      {
        parts: [
          {
            inline_data: {
              mime_type: detectedMime,
              data: cleanBase64,
            },
          },
          {
            text: prompt,
          },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.1,
    },
  };

  const modelsToTry = [
    'gemini-3.5-flash-lite',
    'gemini-3-flash-preview',
    'gemini-2.5-flash-lite',
    'gemini-3.8-flash',
    'gemini-flash-latest',
  ];
  let response: Response | null = null;
  let lastErrText = '';

  for (const modelName of modelsToTry) {
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`;
    try {
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        response = res;
        break;
      }
      lastErrText = await res.text();
      console.warn(`[Gemini OCR] Model ${modelName} returned status ${res.status}:`, lastErrText);
    } catch (fetchErr) {
      lastErrText = (fetchErr as Error).message;
    }
  }

  if (!response) {
    console.error('[Gemini OCR Error All Models Failed]', lastErrText);
    if (
      lastErrText.includes('429') ||
      lastErrText.includes('RESOURCE_EXHAUSTED') ||
      lastErrText.includes('quota') ||
      lastErrText.includes('rate limit')
    ) {
      throw new Error(
        'تم بلوغ حد الاستخدام اللحظي لخدمة الذكاء الاصطناعي (Rate Limit). يرجى الانتظار دقيقة والمحاولة، أو كتابة الأرقام يدوياً.',
      );
    }
    if (lastErrText.includes('503') || lastErrText.includes('UNAVAILABLE')) {
      throw new Error(
        'خدمة الذكاء الاصطناعي من Google تشهد ضغطاً مؤقتاً. يرجى إعادة المحاولة بعد لحظات.',
      );
    }
    throw new Error(
      'تعذر استخراج البيانات من الصورة عبر الذكاء الاصطناعي. يرجى التأكد من وضوح الأرقام أو كتابتها يدوياً.',
    );
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };

  const rawJson = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawJson) {
    throw new Error('لم يتمكن نموذج الذكاء الاصطناعي من قراءة أي أرقام من التقرير المعروض.');
  }

  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    // Attempt cleaning backticks if model wrapped JSON
    const clean = rawJson
      .replace(/```json/gi, '')
      .replace(/```/g, '')
      .trim();
    parsed = JSON.parse(clean);
  }

  const sanitizeNum = (v: unknown, min: number, max: number): number | undefined => {
    if (typeof v === 'number' && !isNaN(v) && v >= min && v <= max) return v;
    if (typeof v === 'string') {
      const n = parseFloat(v);
      if (!isNaN(n) && n >= min && n <= max) return n;
    }
    return undefined;
  };

  const extracted: ExtractedInBodyData = {
    source: 'ai_vision',
    weight: sanitizeNum(parsed.weight, 20, 300),
    bodyFatPercent: sanitizeNum(parsed.bodyFatPercent, 1, 75),
    muscleMass: sanitizeNum(parsed.muscleMass, 5, 150),
    waterPercent: sanitizeNum(parsed.waterPercent, 10, 85),
    visceralFat: sanitizeNum(parsed.visceralFat, 1, 25),
    waistCm: sanitizeNum(parsed.waistCm, 30, 250),
    rawSummary: typeof parsed.summary === 'string' ? parsed.summary : undefined,
  };

  return extracted;
}
