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
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.1-flash-lite',
];

async function analyzeWithGemini(apiKey, base64Data, mimeType) {
  let lastError = null;

  for (const model of GEMINI_MODELS) {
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
  });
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
