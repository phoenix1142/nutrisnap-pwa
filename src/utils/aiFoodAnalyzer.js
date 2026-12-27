/**
 * Client-side image compression + Free Google Gemini Vision food analyzer.
 * Works both with a personal free Google AI Studio key (100% static/free PWA)
 * and via the Express backend /api/analyze-food when GEMINI_API_KEY is set on the server.
 */

const FOOD_PROMPT = `Ти професійний нутриціолог та експерт із розпізнавання їжі.
Проаналізуй це фото їжі та поверни ВИКЛЮЧНО валідний JSON (без markdown-блоків і зайвого тексту) українською мовою у такій точній структурі:
{
  "isFood": true,
  "dishName": "Назва страви українською (коротко і зрозуміло)",
  "confidence": 92,
  "estimatedWeightGrams": 350,
  "calories": 480,
  "protein": 34,
  "fat": 16,
  "carbs": 48,
  "fiber": 6,
  "healthScore": 8,
  "nutritionTip": "Коротка корисна порада українською (1-2 речення) щодо цієї страви та її балансу.",
  "items": [
    {
      "name": "Назва інгредієнта українською",
      "grams": 150,
      "calories": 240,
      "protein": 28,
      "fat": 8,
      "carbs": 2
    }
  ]
}
Правила:
- Якщо на фото немає їжі або напоїв, поверни {"isFood": false, "dishName": "Їжу не розпізнано", "confidence": 10, "estimatedWeightGrams": 0, "calories": 0, "protein": 0, "fat": 0, "carbs": 0, "fiber": 0, "healthScore": 0, "nutritionTip": "Спробуйте сфотографувати страву ближче при хорошому освітленні.", "items": []}.
- Оцінюй реалістичну вагу порції на фото в грамах.
- Сума калорій, білків, жирів і вуглеводів в items має приблизно відповідати загальним значенням.`;

const GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.1-flash-lite',
];

export async function compressImageFile(file, maxDimension = 1024, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не вдалося прочитати файл зображення.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Файл не є коректним зображенням.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          const ratio = Math.min(maxDimension / width, maxDimension / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);

        // Also build a tiny thumbnail for diary storage in localStorage
        const thumbMax = 160;
        const tRatio = Math.min(thumbMax / width, thumbMax / height, 1);
        const tCanvas = document.createElement('canvas');
        tCanvas.width = Math.max(1, Math.round(width * tRatio));
        tCanvas.height = Math.max(1, Math.round(height * tRatio));
        const tCtx = tCanvas.getContext('2d');
        tCtx.drawImage(img, 0, 0, tCanvas.width, tCanvas.height);
        const thumbUrl = tCanvas.toDataURL('image/jpeg', 0.68);

        resolve({
          dataUrl,
          base64: dataUrl.split(',')[1],
          mimeType: 'image/jpeg',
          thumbUrl,
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function captureVideoFrame(videoEl, maxDimension = 1024, quality = 0.82) {
  const vw = videoEl?.videoWidth || 0;
  const vh = videoEl?.videoHeight || 0;
  if (!vw || !vh) {
    throw new Error('Камера ще не готова. Зачекайте секунду і спробуйте ще раз.');
  }
  let width = vw;
  let height = vh;
  if (width > maxDimension || height > maxDimension) {
    const ratio = Math.min(maxDimension / width, maxDimension / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(videoEl, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', quality);

  const thumbMax = 160;
  const tRatio = Math.min(thumbMax / width, thumbMax / height, 1);
  const tCanvas = document.createElement('canvas');
  tCanvas.width = Math.max(1, Math.round(width * tRatio));
  tCanvas.height = Math.max(1, Math.round(height * tRatio));
  const tCtx = tCanvas.getContext('2d');
  tCtx.drawImage(videoEl, 0, 0, tCanvas.width, tCanvas.height);
  const thumbUrl = tCanvas.toDataURL('image/jpeg', 0.68);

  return {
    dataUrl,
    base64: dataUrl.split(',')[1],
    mimeType: 'image/jpeg',
    thumbUrl,
  };
}

function normalizeAiResult(raw) {
  const items = Array.isArray(raw.items)
    ? raw.items.map((it, idx) => ({
        id: `ai-item-${idx}-${Date.now()}`,
        name: String(it.name || 'Інгредієнт'),
        grams: Math.max(0, Math.round(Number(it.grams) || 0)),
        calories: Math.max(0, Math.round(Number(it.calories) || 0)),
        protein: Math.max(0, Number(Number(it.protein || 0).toFixed(1))),
        fat: Math.max(0, Number(Number(it.fat || 0).toFixed(1))),
        carbs: Math.max(0, Number(Number(it.carbs || 0).toFixed(1))),
        enabled: true,
      }))
    : [];

  return {
    isFood: raw.isFood !== false,
    dishName: String(raw.dishName || 'Розпізнана страва'),
    confidence: Math.min(100, Math.max(0, Math.round(Number(raw.confidence) || 85))),
    estimatedWeightGrams: Math.max(0, Math.round(Number(raw.estimatedWeightGrams) || 250)),
    calories: Math.max(0, Math.round(Number(raw.calories) || 0)),
    protein: Math.max(0, Number(Number(raw.protein || 0).toFixed(1))),
    fat: Math.max(0, Number(Number(raw.fat || 0).toFixed(1))),
    carbs: Math.max(0, Number(Number(raw.carbs || 0).toFixed(1))),
    fiber: Math.max(0, Number(Number(raw.fiber || 0).toFixed(1))),
    healthScore: Math.min(10, Math.max(0, Math.round(Number(raw.healthScore) || 7))),
    nutritionTip: String(raw.nutritionTip || ''),
    items,
    modelUsed: raw.modelUsed || 'gemini',
  };
}

async function callGeminiDirect(apiKey, base64, mimeType) {
  let lastError = null;
  for (const model of GEMINI_MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: FOOD_PROMPT },
              {
                inlineData: {
                  mimeType: mimeType || 'image/jpeg',
                  data: base64,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      if (res.status === 400 || res.status === 401 || res.status === 403) {
        throw new Error('Невірний або неактивний Gemini API ключ. Перевірте ключ у Google AI Studio.');
      }
      if (res.status === 429) {
        throw new Error('Перевищено хвилинний ліміт безкоштовного Gemini API. Зачекайте 20–30 секунд і спробуйте знову.');
      }
      lastError = new Error(`Помилка Gemini API (${res.status}): ${txt.slice(0, 140)}`);
      continue;
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned);
    return normalizeAiResult({ ...parsed, modelUsed: model });
  }
  throw lastError || new Error('Не вдалося звʼязатися з Gemini API.');
}

export async function analyzeFoodPhoto({ base64, mimeType, userApiKey, serverConfigured }) {
  if (userApiKey && userApiKey.trim()) {
    return callGeminiDirect(userApiKey.trim(), base64, mimeType);
  }

  if (serverConfigured) {
    const res = await fetch('./api/analyze-food', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: base64, mimeType }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || 'Помилка аналізу фото на сервері.');
    }
    return normalizeAiResult(data);
  }

  const err = new Error('NO_API_KEY');
  err.code = 'NO_API_KEY';
  throw err;
}
