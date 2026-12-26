import { formatDateKey, shiftDateKey } from './nutrition.js';

const STORAGE_KEY = 'nutrisnap_ua_state_v1';
const API_KEY_STORAGE = 'nutrisnap_gemini_api_key';

export const DEFAULT_PROFILE = {
  name: 'Мій профіль',
  gender: 'male',
  age: 28,
  height: 178,
  weight: 78,
  targetWeight: 72,
  activityLevel: 'moderate',
  goal: 'lose_mild',
  macroPreset: 'balanced',
  customCalories: '',
  addBurnedToLimit: true,
  garminCalorieMode: 'all_active', // 'workouts' | 'all_active'
  garminModeManual: false,
  onboardingDone: false,
};

function createInitialState() {
  const today = formatDateKey(new Date());
  const d1 = shiftDateKey(today, -1);
  const d2 = shiftDateKey(today, -2);
  const d3 = shiftDateKey(today, -3);

  return {
    profile: { ...DEFAULT_PROFILE },
    days: {
      [today]: {
        meals: {
          breakfast: [
            {
              id: 'seed-1',
              name: 'Вівсянка з лохиною, полуницею, бананом і мигдалем',
              grams: 365,
              calories: 418,
              protein: 13,
              fat: 14,
              carbs: 62,
              source: 'ai',
              image: './demo/oatmeal.jpg',
              createdAt: Date.now() - 1000 * 60 * 180,
            },
          ],
          lunch: [],
          dinner: [],
          snack: [
            {
              id: 'seed-2',
              name: 'Капучино без цукру',
              grams: 220,
              calories: 84,
              protein: 4.4,
              fat: 4.0,
              carbs: 7.0,
              source: 'manual',
              createdAt: Date.now() - 1000 * 60 * 90,
            },
          ],
        },
        waterMl: 750,
      },
      [d1]: {
        meals: {
          breakfast: [{ id: 's-1a', name: 'Омлет із молоком та зеленню', grams: 200, calories: 308, protein: 21, fat: 23, carbs: 4, source: 'manual' }],
          lunch: [{ id: 's-1b', name: 'Український борщ зі сметаною та житнім хлібом', grams: 460, calories: 382, protein: 15, fat: 14, carbs: 49, source: 'ai' }],
          dinner: [{ id: 's-1c', name: 'Куряче філе гриль із гречкою та салатом', grams: 465, calories: 512, protein: 52, fat: 14, carbs: 44, source: 'ai' }],
          snack: [{ id: 's-1d', name: 'Грецький йогурт та банан', grams: 270, calories: 216, protein: 16, fat: 3.4, carbs: 33, source: 'manual' }],
        },
        waterMl: 2250,
      },
      [d2]: {
        meals: {
          breakfast: [{ id: 's-2a', name: 'Сирники зі сметаною', grams: 200, calories: 430, protein: 29, fat: 16, carbs: 41, source: 'manual' }],
          lunch: [{ id: 's-2b', name: 'Плов із курятиною', grams: 320, calories: 531, protein: 28, fat: 17, carbs: 66, source: 'manual' }],
          dinner: [{ id: 's-2c', name: 'Лосось запечений та броколі', grams: 320, calories: 356, protein: 33, fat: 20, carbs: 12, source: 'manual' }],
          snack: [{ id: 's-2d', name: 'Мигдаль і яблуко', grams: 205, calories: 238, protein: 5.8, fat: 12.8, carbs: 30, source: 'manual' }],
        },
        waterMl: 2000,
      },
      [d3]: {
        meals: {
          breakfast: [{ id: 's-3a', name: 'Тост із авокадо та яйцем пашот', grams: 210, calories: 441, protein: 18, fat: 26, carbs: 34, source: 'manual' }],
          lunch: [{ id: 's-3b', name: 'Салат Цезар із куркою', grams: 300, calories: 486, protein: 34, fat: 29, carbs: 22, source: 'manual' }],
          dinner: [{ id: 's-3c', name: 'Філе індички з булгуром', grams: 360, calories: 432, protein: 50, fat: 4.5, carbs: 44, source: 'manual' }],
          snack: [{ id: 's-3d', name: 'Кефір 2.5% та протеїновий батончик', grams: 310, calories: 336, protein: 26, fat: 12.8, carbs: 26, source: 'manual' }],
        },
        waterMl: 2500,
      },
    },
    weightLog: [
      { date: shiftDateKey(today, -14), weight: 79.4 },
      { date: shiftDateKey(today, -10), weight: 78.9 },
      { date: shiftDateKey(today, -6), weight: 78.5 },
      { date: shiftDateKey(today, -3), weight: 78.2 },
      { date: today, weight: 78.0 },
    ],
    customFoods: [],
  };
}

export function loadAppState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw);
    return {
      ...createInitialState(),
      ...parsed,
      profile: { ...DEFAULT_PROFILE, ...(parsed.profile || {}) },
      days: parsed.days || {},
      weightLog: Array.isArray(parsed.weightLog) ? parsed.weightLog : [],
      customFoods: Array.isArray(parsed.customFoods) ? parsed.customFoods : [],
    };
  } catch {
    return createInitialState();
  }
}

export function saveAppState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Could not persist state to localStorage:', err);
  }
}

export function loadGeminiApiKey() {
  try {
    return localStorage.getItem(API_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function saveGeminiApiKey(key) {
  try {
    const clean = (key || '').trim();
    if (clean) {
      localStorage.setItem(API_KEY_STORAGE, clean);
    } else {
      localStorage.removeItem(API_KEY_STORAGE);
    }
  } catch {
    // ignore storage failures
  }
}

const THEME_STORAGE = 'nutrisnap_theme_v1';

export function loadThemePreference() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  return 'dark';
}

export function saveThemePreference(theme) {
  try {
    localStorage.setItem(THEME_STORAGE, theme === 'light' ? 'light' : 'dark');
  } catch {
    // ignore
  }
}

const GARMIN_CONFIG_STORAGE = 'nutrisnap_garmin_cfg_v1';
export const DEFAULT_EXISTING_GARMIN_KEY_DATE = '2026-12-26';

export function loadGarminConfig() {
  try {
    const raw = localStorage.getItem(GARMIN_CONFIG_STORAGE);
    if (!raw) {
      return {
        apiKey: '',
        proxyUrl: '',
        lastSyncAt: null,
        keyCreatedAt: null,
        keyExpiryDays: 365,
      };
    }
    const parsed = JSON.parse(raw);
    const apiKey = String(parsed.apiKey || '');
    const keyExpiryDays = Number(parsed.keyExpiryDays) > 0 ? Number(parsed.keyExpiryDays) : 365;
    // Existing saved keys created before reminder tracking count from 2026-12-26
    const keyCreatedAt = apiKey
      ? String(parsed.keyCreatedAt || DEFAULT_EXISTING_GARMIN_KEY_DATE)
      : null;
    return {
      apiKey,
      proxyUrl: String(parsed.proxyUrl || ''),
      lastSyncAt: parsed.lastSyncAt || null,
      keyCreatedAt,
      keyExpiryDays,
    };
  } catch {
    return {
      apiKey: '',
      proxyUrl: '',
      lastSyncAt: null,
      keyCreatedAt: null,
      keyExpiryDays: 365,
    };
  }
}

export function saveGarminConfig(cfg) {
  try {
    const prev = loadGarminConfig();
    const apiKey = String(cfg?.apiKey ?? prev.apiKey ?? '').trim();
    const proxyUrl = String(cfg?.proxyUrl ?? prev.proxyUrl ?? '').trim();
    const lastSyncAt = cfg?.lastSyncAt !== undefined ? cfg.lastSyncAt : prev.lastSyncAt || null;
    const keyExpiryDays =
      Number(cfg?.keyExpiryDays) > 0
        ? Number(cfg.keyExpiryDays)
        : prev.keyExpiryDays || 365;

    let keyCreatedAt = null;
    if (apiKey) {
      const keyChanged = prev.apiKey && prev.apiKey !== apiKey;
      const isNewlyAdded = !prev.apiKey;
      if (cfg?.keyCreatedAt && !keyChanged) {
        keyCreatedAt = String(cfg.keyCreatedAt);
      } else if (keyChanged || isNewlyAdded) {
        keyCreatedAt = String(cfg?.keyCreatedAt || formatDateKey(new Date()));
      } else {
        keyCreatedAt = String(prev.keyCreatedAt || DEFAULT_EXISTING_GARMIN_KEY_DATE);
      }
    }

    const next = {
      apiKey,
      proxyUrl,
      lastSyncAt,
      keyCreatedAt,
      keyExpiryDays,
    };
    localStorage.setItem(GARMIN_CONFIG_STORAGE, JSON.stringify(next));
    return next;
  } catch {
    return cfg;
  }
}

export function getEmptyDay() {
  return {
    meals: {
      breakfast: [],
      lunch: [],
      dinner: [],
      snack: [],
    },
    workouts: [],
    garminActiveCalories: null,
    garminSteps: 0,
    waterMl: 0,
  };
}
