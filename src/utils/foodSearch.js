/**
 * Smart bilingual UK/RU/EN food search + free Open Food Facts barcode lookup
 * + free Google Gemini text nutrition lookup for any brand or dish not in offline DB.
 */

const GEMINI_MODELS = [
  { id: 'gemini-3.5-flash-lite', thinkingLevel: 'MINIMAL' },
  { id: 'gemini-3.1-flash-lite', thinkingLevel: 'MINIMAL' },
  { id: 'gemini-3.6-flash', thinkingLevel: 'MINIMAL' },
  { id: 'gemini-3.8-flash', thinkingLevel: 'LOW' },
];

/**
 * Normalize Ukrainian, Russian, and Latin characters so searches like
 * "шашлик свиной", "птичье молоко", "белая ночь", "милка", "біла ніч цукерка"
 * match seamlessly regardless of spelling or language mix.
 */
const SEARCH_STOP_WORDS = new Set([
  'з',
  'из',
  'с',
  'в',
  'у',
  'на',
  'та',
  'и',
  'по',
  'до',
  'для',
  'пид',
  'под',
  'без',
]);

export function normalizeSearchText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[ʼ'`"«»().,\-–—/]/g, ' ')
    .replace(/ї/g, 'и')
    .replace(/і/g, 'и')
    .replace(/ы/g, 'и')
    .replace(/є/g, 'е')
    .replace(/э/g, 'е')
    .replace(/ё/g, 'е')
    .replace(/ґ/g, 'г')
    .replace(/ъ/g, '')
    // Common Ukrainian/Russian diminutive & consonant-alternation roots
    .replace(/горишк\w*/g, 'горих')
    .replace(/горих\w*/g, 'горих')
    .replace(/орешк\w*/g, 'горих')
    .replace(/орех\w*/g, 'горих')
    .replace(/фундук\w*/g, 'горих фундук')
    .replace(/шоколадк\w*/g, 'шоколад')
    .replace(/цукерк\w*/g, 'цукерк')
    .replace(/цукерок/g, 'цукерк')
    .replace(/конфет\w*/g, 'цукерк')
    .replace(/свино\w*/g, 'свин')
    .replace(/свиняч\w*/g, 'свин')
    .replace(/свинин\w*/g, 'свин')
    .replace(/куряч\w*/g, 'курк')
    .replace(/курин\w*/g, 'курк')
    .replace(/птич\w*/g, 'пташин')
    .replace(/пташин\w*/g, 'пташин')
    .replace(/бел\w*/g, 'бил')
    .replace(/бил\w*/g, 'бил')
    .replace(/ноч\w*/g, 'нич')
    .replace(/нич\w*/g, 'нич')
    .replace(/\s+/g, ' ')
    .trim();
}

export function searchLocalFoods(foods, query, category = 'all') {
  const normQuery = normalizeSearchText(query);
  const rawTokens = normQuery ? normQuery.split(' ').filter(Boolean) : [];
  const tokens = rawTokens.filter((t) => t.length >= 2 && !SEARCH_STOP_WORDS.has(t));
  const effectiveTokens = tokens.length > 0 ? tokens : rawTokens;

  const scored = [];

  for (const food of foods) {
    if (category !== 'all' && food.category !== category) continue;

    if (effectiveTokens.length === 0) {
      scored.push({ food, score: 1 });
      continue;
    }

    const haystack = normalizeSearchText(
      [food.name, food.brand || '', ...(food.aliases || [])].join(' ')
    );
    const normName = normalizeSearchText(food.name);

    let matchedTokens = 0;
    let score = 0;

    if (normName === normQuery) score += 100;
    else if (normName.startsWith(normQuery)) score += 60;
    else if (haystack.includes(normQuery)) score += 45;

    for (const token of effectiveTokens) {
      if (haystack.includes(token)) {
        matchedTokens += 1;
        score += normName.includes(token) ? 18 : 14;
      } else if (token.length >= 4 && haystack.includes(token.slice(0, -1))) {
        matchedTokens += 1;
        score += 10;
      } else if (token.length >= 5 && haystack.includes(token.slice(0, -2))) {
        matchedTokens += 1;
        score += 7;
      }
    }

    if (
      matchedTokens === effectiveTokens.length ||
      (effectiveTokens.length >= 3 && matchedTokens >= effectiveTokens.length - 1 && score >= 24)
    ) {
      scored.push({ food, score: score + (matchedTokens === effectiveTokens.length ? 30 : 0) });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.food);
}

/**
 * Check if a query looks like an EAN/UPC barcode (8-14 digits).
 */
export function isBarcodeQuery(query) {
  return /^\d{8,14}$/.test(String(query || '').trim());
}

/**
 * Free Open Food Facts barcode lookup (CORS-supported, no key required).
 */
export async function lookupFoodByBarcode(barcode) {
  const code = String(barcode || '').trim();
  if (!isBarcodeQuery(code)) return null;

  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(
    code
  )}.json?fields=code,product_name,product_name_uk,product_name_ru,brands,nutriments,serving_quantity`;

  const res = await fetch(url);
  if (!res.ok) return null;
  const json = await res.json();
  if (json?.status !== 1 || !json?.product) return null;

  const p = json.product;
  const n = p.nutriments || {};
  const kcal = Math.round(
    Number(n['energy-kcal_100g'] ?? n['energy-kcal'] ?? (n.energy_100g ? n.energy_100g / 4.184 : 0)) || 0
  );
  if (kcal <= 0 && !p.product_name && !p.product_name_uk) return null;

  const rawName = p.product_name_uk || p.product_name_ru || p.product_name || `Продукт #${code}`;
  const brand = p.brands ? String(p.brands).split(',')[0].trim() : '';
  const name = brand && !rawName.toLowerCase().includes(brand.toLowerCase()) ? `${rawName} (${brand})` : rawName;
  const serving = Math.round(Number(p.serving_quantity) || 100);

  return {
    id: `off-${code}`,
    name,
    brand,
    category: 'dishes',
    defaultGrams: serving > 0 && serving <= 1000 ? serving : 100,
    calories: kcal,
    protein: Number((Number(n.proteins_100g) || 0).toFixed(1)),
    fat: Number((Number(n.fat_100g) || 0).toFixed(1)),
    carbs: Number((Number(n.carbohydrates_100g) || 0).toFixed(1)),
    sourceTag: 'Штрих-код',
  };
}

const TEXT_LOOKUP_PROMPT = (query) => `Ти точний український довідник калорійності продуктів і страв (як база Yazio / FatSecret).
Користувач шукає продукт або страву: "${query}".
Поверни ВИКЛЮЧНО валідний JSON-масив із 3–5 найточніших варіантів (без markdown і зайвого тексту) українською мовою у такій точній структурі:
[
  {
    "name": "Точна зрозуміла назва продукту чи бренду українською",
    "brand": "Бренд або порожній рядок",
    "defaultGrams": 100,
    "unitLabel": "1 шт / 1 порція / 1 цукерка (або порожній рядок)",
    "unitGrams": 0,
    "calories": 480,
    "protein": 6.5,
    "fat": 24.0,
    "carbs": 58.0
  }
]
Правила:
- Усі значення calories, protein, fat, carbs мають бути СТРОГО на 100 грамів продукту (або 100 мл для напоїв).
- Якщо це конкретна українська або популярна марка (Roshen, Milka, АВК, Конті, Яготинське, Галичина, McDonald's тощо) — вкажи реальну калорійність з упаковки на 100 г.
- Якщо продукт зазвичай їдять поштучно (цукерка, батончик, сирок, бургер, пиріжок), вкажи реалістичну вагу 1 шт у defaultGrams та unitGrams, і коротку назву у unitLabel (напр. "цукерка", "батончик", "порція").`;

/**
 * Free AI text nutrition lookup via Google Gemini Free Tier (works with user's Gemini API key).
 */
export async function lookupFoodWithGemini(query, apiKey) {
  const cleanQuery = String(query || '').trim();
  const cleanKey = String(apiKey || '').trim();
  if (!cleanQuery) return [];
  if (!cleanKey) {
    const err = new Error(
      'Додайте безкоштовний Gemini API ключ у вкладці «Профіль і норма», щоб шукати будь-які бренди й страви через ШІ.'
    );
    err.code = 'NO_KEY';
    throw err;
  }

  let lastErr = null;
  for (const { id: model, thinkingLevel } of GEMINI_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      cleanKey
    )}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    let res;
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: TEXT_LOOKUP_PROMPT(cleanQuery) }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel },
          },
        }),
      });
    } catch {
      lastErr = new Error('Таймаут Gemini API');
      continue;
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      lastErr = new Error(`Gemini (${res.status})`);
      if (
        res.status === 401 ||
        res.status === 403 ||
        (res.status === 400 && /api[_ ]?key|invalid.*key/i.test(txt))
      ) {
        break;
      }
      continue;
    }

    const payload = await res.json();
    const parts = payload?.candidates?.[0]?.content?.parts || [];
    const answerPart = parts.find((p) => !p.thought && typeof p.text === 'string' && p.text.trim());
    const rawText = answerPart?.text || parts[0]?.text || '';
    const cleaned = rawText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned);
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : [];

    return list
      .filter((item) => item && item.name && Number(item.calories) >= 0)
      .slice(0, 5)
      .map((item, idx) => ({
        id: `ai-lookup-${Date.now()}-${idx}`,
        name: String(item.name).trim(),
        brand: String(item.brand || '').trim(),
        category: 'dishes',
        defaultGrams: Math.max(5, Math.min(1000, Math.round(Number(item.defaultGrams) || 100))),
        unitLabel: String(item.unitLabel || '').trim(),
        unitGrams: Math.max(0, Math.round(Number(item.unitGrams) || 0)),
        calories: Math.max(0, Math.round(Number(item.calories) || 0)),
        protein: Number(Math.max(0, Number(item.protein) || 0).toFixed(1)),
        fat: Number(Math.max(0, Number(item.fat) || 0).toFixed(1)),
        carbs: Number(Math.max(0, Number(item.carbs) || 0).toFixed(1)),
        sourceTag: 'ШІ-база',
      }));
  }

  throw lastErr || new Error('Не вдалося виконати ШІ-пошук продукту.');
}
