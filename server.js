import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '10mb' }));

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
- Сума калорій, білків, жирів і вуглеводів в items має приблизно відповідати загальним значенням.
- Усі числа мають бути невід'ємними цілими або з одним знаком після коми.`;

const GEMINI_MODELS = [
  { id: 'gemini-3.5-flash-lite', thinkingLevel: 'MINIMAL' },
  { id: 'gemini-3.1-flash-lite', thinkingLevel: 'MINIMAL' },
  { id: 'gemini-3.6-flash', thinkingLevel: 'MINIMAL' },
  { id: 'gemini-3.8-flash', thinkingLevel: 'LOW' },
];

async function analyzeWithGemini(apiKey, base64Data, mimeType) {
  let lastError = null;

  for (const { id: model, thinkingLevel } of GEMINI_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpoint, {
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
                  data: base64Data,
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
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      lastError = new Error(`Gemini ${model} (${response.status}): ${errBody.slice(0, 260)}`);
      if (response.status === 400 || response.status === 401 || response.status === 403) {
        break;
      }
      continue;
    }

    const payload = await response.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned);
    return { ...parsed, modelUsed: model };
  }

  throw lastError || new Error('Не вдалося отримати відповідь від Gemini API.');
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    serverGeminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    garminSyncSupported: true,
  });
});

app.post('/api/garmin/sync', async (req, res) => {
  try {
    const { apiKey, startDate, endDate } = req.body || {};
    const key = String(apiKey || process.env.GARMIN_PERSONAL_API_KEY || '').trim();
    if (!key) {
      return res.status(400).json({
        error: 'MISSING_GARMIN_KEY',
        message: 'Введіть ваш Garmin Personal API ключ.',
      });
    }

    const base = 'https://personal.connectapi.garmin.com';
    const tokenRes = await fetch(
      `${base}/personalapitoken-service/personal-api/personal-api-key/token`,
      {
        method: 'POST',
        headers: { Accept: '*/*', Authorization: `ApiKey ${key}` },
      }
    );

    if (!tokenRes.ok) {
      return res.status(tokenRes.status).json({
        error: 'GARMIN_AUTH_FAILED',
        message:
          tokenRes.status === 401
            ? 'Garmin відхилив Personal API ключ (401). Перевірте ключ або створіть новий у Garmin Connect.'
            : `Помилка авторизації Garmin (${tokenRes.status}).`,
      });
    }

    const rawToken = (await tokenRes.text()).trim();
    let bearer = rawToken;
    if (rawToken.startsWith('{')) {
      const parsed = JSON.parse(rawToken);
      bearer = parsed.access_token || parsed.token || rawToken;
    }

    const headers = { Accept: 'application/json', Authorization: `Bearer ${bearer}` };
    const safeStart = startDate || new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10);
    const safeEnd = endDate || new Date().toISOString().slice(0, 10);

    const [actRes, sumRes] = await Promise.all([
      fetch(`${base}/activitylist-service/activities/search/activities?start=0&limit=30`, { headers }),
      fetch(
        `${base}/usersummary-service/v2/dailysummaries?startDate=${encodeURIComponent(safeStart)}&endDate=${encodeURIComponent(safeEnd)}`,
        { headers }
      ),
    ]);

    const activities = actRes.ok ? await actRes.json() : [];
    const dailySummaries = sumRes.ok ? await sumRes.json() : [];

    return res.json({
      activities,
      dailySummaries,
      actStatus: actRes.status,
      sumStatus: sumRes.status,
    });
  } catch (err) {
    console.error('Garmin sync error:', err);
    return res.status(500).json({
      error: 'GARMIN_SYNC_FAILED',
      message: err instanceof Error ? err.message : 'Помилка синхронізації з Garmin Connect.',
    });
  }
});

app.post('/api/analyze-food', async (req, res) => {
  try {
    const { imageBase64, mimeType } = req.body || {};
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(503).json({
        error: 'SERVER_NO_API_KEY',
        message:
          'На сервері не налаштовано GEMINI_API_KEY. Додайте свій безкоштовний ключ Google AI Studio у налаштуваннях додатку.',
      });
    }

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({
        error: 'INVALID_IMAGE',
        message: 'Не передано зображення для аналізу.',
      });
    }

    const base64Clean = imageBase64.includes(',')
      ? imageBase64.split(',')[1]
      : imageBase64;

    const result = await analyzeWithGemini(apiKey, base64Clean, mimeType);
    return res.json(result);
  } catch (err) {
    console.error('AI food analysis error:', err);
    return res.status(500).json({
      error: 'AI_ANALYSIS_FAILED',
      message: err instanceof Error ? err.message : 'Помилка аналізу фото.',
    });
  }
});

const distDir = path.join(__dirname, 'dist');
app.use(express.static(distDir));
app.get('/{*splat}', (_req, res) => {
  res.sendFile(path.join(distDir, 'index.html'));
});

const port = Number(process.env.PORT || 8080);
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
app.listen(port, host, () => {
  console.log(`NutriSnap running at http://localhost:${port}`);
});
