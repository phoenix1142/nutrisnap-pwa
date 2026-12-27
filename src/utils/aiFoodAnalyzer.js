/**
 * Client-side fast image compression + Free Google Gemini Vision food analyzer.
 * Optimized for low-latency mobile scanning:
 *  - 640px single-tile JPEG (~35-55 KB) for fast cellular upload & vision encoding
 *  - Fastest Gemini Flash-Lite models first with MINIMAL thinking level
 *  - Compact JSON schema (~35 output tokens)
 *  - Per-model 12s AbortController timeout with automatic model failover
 */

const FOOD_PROMPT = `Визнач їжу на фото як нутриціолог. Поверни ТІЛЬКИ JSON українською без markdown:
{"isFood":true,"dishName":"Коротка назва страви","estimatedWeightGrams":300,"calories":420,"protein":25,"fat":14,"carbs":45}
Якщо на фото немає їжі чи напоїв:
{"isFood":false,"dishName":"Їжу не розпізнано","estimatedWeightGrams":0,"calories":0,"protein":0,"fat":0,"carbs":0}
Оціни реалістичну вагу порції в грамах, врахуй гарніри, соуси й олію. Усі числа >= 0.`;

// Balanced quality + speed: flagship Flash with LOW thinking first, then fast fallbacks.
// Each model declares its own valid thinkingLevel (e.g., gemini-3.8-flash supports LOW+, not MINIMAL).
const GEMINI_MODELS = [
  { id: 'gemini-3.8-flash', thinkingLevel: 'LOW' },
  { id: 'gemini-3.6-flash', thinkingLevel: 'LOW' },
  { id: 'gemini-3.5-flash-lite', thinkingLevel: 'LOW' },
  { id: 'gemini-3.1-flash-lite', thinkingLevel: 'MINIMAL' },
];

const MODEL_TIMEOUT_MS = 12000;

export async function compressImageFile(file, maxDimension = 768, quality = 0.78) {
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

        // Tiny thumbnail for diary storage in localStorage
        const thumbMax = 140;
        const tRatio = Math.min(thumbMax / width, thumbMax / height, 1);
        const tCanvas = document.createElement('canvas');
        tCanvas.width = Math.max(1, Math.round(width * tRatio));
        tCanvas.height = Math.max(1, Math.round(height * tRatio));
        const tCtx = tCanvas.getContext('2d');
        tCtx.drawImage(img, 0, 0, tCanvas.width, tCanvas.height);
        const thumbUrl = tCanvas.toDataURL('image/jpeg', 0.65);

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

export function captureVideoFrame(videoEl, maxDimension = 768, quality = 0.78) {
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

  const thumbMax = 140;
  const tRatio = Math.min(thumbMax / width, thumbMax / height, 1);
  const tCanvas = document.createElement('canvas');
  tCanvas.width = Math.max(1, Math.round(width * tRatio));
  tCanvas.height = Math.max(1, Math.round(height * tRatio));
  const tCtx = tCanvas.getContext('2d');
  tCtx.drawImage(videoEl, 0, 0, tCanvas.width, tCanvas.height);
  const thumbUrl = tCanvas.toDataURL('image/jpeg', 0.65);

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
    dishName: String(raw.dishName || 'Розпізнана страва').trim(),
    confidence: Math.min(100, Math.max(0, Math.round(Number(raw.confidence) || 90))),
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

function extractTextFromCandidate(data) {
  const parts = data?.candidates?.[0]?.content?.parts || [];
  // Skip thought parts if any were ever returned
  const answerPart = parts.find((p) => !p.thought && typeof p.text === 'string' && p.text.trim());
  return (answerPart?.text || parts[0]?.text || '').trim();
}

async function fetchWithTimeout(url, options, timeoutMs, externalSignal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('TIMEOUT')), timeoutMs);

  const onExternalAbort = () => controller.abort(new Error('USER_ABORT'));
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw new Error('USER_ABORT');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

async function callGeminiDirect(apiKey, base64, mimeType, { signal, onModelFallback } = {}) {
  let lastError = null;
  let sawRateLimit = false;
  let sawTimeout = false;

  for (let i = 0; i < GEMINI_MODELS.length; i += 1) {
    const { id: model, thinkingLevel } = GEMINI_MODELS[i];
    if (signal?.aborted) {
      const abortErr = new Error('Сканування скасовано.');
      abortErr.code = 'ABORTED';
      throw abortErr;
    }
    if (i > 0) {
      onModelFallback?.(model);
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;

    let res;
    try {
      res = await fetchWithTimeout(
        url,
        {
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
              thinkingConfig: {
                thinkingLevel,
              },
            },
          }),
        },
        MODEL_TIMEOUT_MS,
        signal
      );
    } catch (err) {
      if (signal?.aborted || err?.message === 'USER_ABORT') {
        const abortErr = new Error('Сканування скасовано.');
        abortErr.code = 'ABORTED';
        throw abortErr;
      }
      sawTimeout = true;
      lastError = new Error('Сервер ШІ довго не відповідає. Перевірте інтернет і спробуйте ще раз.');
      continue;
    }

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      const isAuthError =
        res.status === 401 ||
        res.status === 403 ||
        (res.status === 400 && /api[_ ]?key|invalid.*key|permission/i.test(txt));
      if (isAuthError) {
        throw new Error('Невірний або неактивний Gemini API ключ. Перевірте ключ у Google AI Studio.');
      }
      if (res.status === 429) {
        sawRateLimit = true;
        lastError = new Error(
          'Перевищено хвилинний ліміт безкоштовного Gemini API. Зачекайте 20–30 секунд і спробуйте знову.'
        );
        // Try next model — each model has its own free-tier RPM bucket!
        continue;
      }
      lastError = new Error(`Помилка Gemini API (${res.status}): ${txt.slice(0, 140)}`);
      continue;
    }

    try {
      const data = await res.json();
      const rawText = extractTextFromCandidate(data);
      const cleaned = rawText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/```$/i, '')
        .trim();
      const parsed = JSON.parse(cleaned);
      return normalizeAiResult({ ...parsed, modelUsed: model });
    } catch {
      lastError = new Error('ШІ повернув некоректну відповідь. Спробуйте ще раз.');
      continue;
    }
  }

  if (sawRateLimit && !sawTimeout) {
    throw new Error(
      'Перевищено хвилинний ліміт безкоштовного Gemini API. Зачекайте 20–30 секунд і спробуйте знову.'
    );
  }
  throw lastError || new Error('Не вдалося звʼязатися з Gemini API.');
}

export async function analyzeFoodPhoto({
  base64,
  mimeType,
  userApiKey,
  serverConfigured,
  signal,
  onModelFallback,
}) {
  if (userApiKey && userApiKey.trim()) {
    return callGeminiDirect(userApiKey.trim(), base64, mimeType, { signal, onModelFallback });
  }

  if (serverConfigured) {
    const res = await fetchWithTimeout(
      './api/analyze-food',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mimeType }),
      },
      MODEL_TIMEOUT_MS,
      signal
    );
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
