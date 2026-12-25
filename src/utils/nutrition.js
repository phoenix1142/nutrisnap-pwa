/**
 * Mifflin-St Jeor BMR, TDEE, daily calorie limit, macro split, water target & BMI calculations.
 */

export const ACTIVITY_LEVELS = [
  {
    id: 'sedentary',
    label: 'Малорухливий',
    desc: 'Офісна робота, мінімум фізичних навантажень',
    factor: 1.2,
  },
  {
    id: 'light',
    label: 'Легка активність',
    desc: 'Прогулянки або 1–3 легких тренування на тиждень',
    factor: 1.375,
  },
  {
    id: 'moderate',
    label: 'Помірна активність',
    desc: '3–5 тренувань на тиждень або активний день',
    factor: 1.55,
  },
  {
    id: 'active',
    label: 'Висока активність',
    desc: '6–7 інтенсивних тренувань на тиждень',
    factor: 1.725,
  },
  {
    id: 'very_active',
    label: 'Дуже висока',
    desc: 'Фізична робота або 2 тренування щодня',
    factor: 1.9,
  },
];

export const GOAL_OPTIONS = [
  {
    id: 'lose_fast',
    label: 'Активне схуднення',
    shortLabel: 'Схуднення (-500)',
    delta: -500,
    weeklyKg: -0.45,
    desc: 'Дефіцит ~500 ккал/день (~0.45 кг/тиждень)',
  },
  {
    id: 'lose_mild',
    label: 'Мʼяке схуднення',
    shortLabel: 'Схуднення (-300)',
    delta: -300,
    weeklyKg: -0.27,
    desc: 'Комфортний дефіцит ~300 ккал/день (~0.27 кг/тиждень)',
  },
  {
    id: 'maintain',
    label: 'Підтримка ваги',
    shortLabel: 'Підтримка',
    delta: 0,
    weeklyKg: 0,
    desc: 'Баланс калорій для стабільної ваги',
  },
  {
    id: 'gain',
    label: 'Набір маси',
    shortLabel: 'Набір (+300)',
    delta: 300,
    weeklyKg: 0.27,
    desc: 'Профіцит ~300 ккал/день для росту мʼязів',
  },
];

export const MACRO_PRESETS = [
  {
    id: 'balanced',
    label: 'Збалансований',
    carbsPct: 45,
    proteinPct: 25,
    fatPct: 30,
  },
  {
    id: 'high_protein',
    label: 'Високобілковий',
    carbsPct: 40,
    proteinPct: 35,
    fatPct: 25,
  },
  {
    id: 'low_carb',
    label: 'Низьковуглеводний',
    carbsPct: 25,
    proteinPct: 30,
    fatPct: 45,
  },
];

export const MEAL_TYPES = [
  { id: 'breakfast', label: 'Сніданок', share: 0.25, icon: 'sunrise' },
  { id: 'lunch', label: 'Обід', share: 0.35, icon: 'sun' },
  { id: 'dinner', label: 'Вечеря', share: 0.3, icon: 'moon' },
  { id: 'snack', label: 'Перекуси', share: 0.1, icon: 'apple' },
];

export function calculateNutritionPlan(profile) {
  const gender = profile.gender === 'female' ? 'female' : 'male';
  const weight = Math.max(30, Math.min(250, Number(profile.weight) || 72));
  const height = Math.max(120, Math.min(230, Number(profile.height) || 175));
  const age = Math.max(14, Math.min(100, Number(profile.age) || 28));
  const targetWeight = Math.max(30, Math.min(250, Number(profile.targetWeight) || weight));

  // Mifflin-St Jeor Equation
  const bmrRaw =
    gender === 'male'
      ? 10 * weight + 6.25 * height - 5 * age + 5
      : 10 * weight + 6.25 * height - 5 * age - 161;
  const bmr = Math.round(bmrRaw);

  const activityObj =
    ACTIVITY_LEVELS.find((a) => a.id === profile.activityLevel) || ACTIVITY_LEVELS[2];
  const tdee = Math.round(bmr * activityObj.factor);

  const goalObj = GOAL_OPTIONS.find((g) => g.id === profile.goal) || GOAL_OPTIONS[1];
  const safeMin = gender === 'male' ? 1500 : 1200;
  const autoCalories = Math.max(safeMin, Math.round((tdee + goalObj.delta) / 10) * 10);

  const dailyCalories =
    profile.customCalories && Number(profile.customCalories) >= 1000
      ? Math.round(Number(profile.customCalories))
      : autoCalories;

  const macroPreset =
    MACRO_PRESETS.find((m) => m.id === profile.macroPreset) || MACRO_PRESETS[0];

  const proteinGrams = Math.round((dailyCalories * (macroPreset.proteinPct / 100)) / 4);
  const fatGrams = Math.round((dailyCalories * (macroPreset.fatPct / 100)) / 9);
  const carbsGrams = Math.round((dailyCalories * (macroPreset.carbsPct / 100)) / 4);

  // Water target: ~33 ml per kg, rounded to 250 ml glasses
  const waterMl = Math.max(1500, Math.min(4000, Math.round((weight * 33) / 250) * 250));
  const waterGlasses = Math.round(waterMl / 250);

  // BMI
  const heightM = height / 100;
  const bmi = Number((weight / (heightM * heightM)).toFixed(1));
  let bmiCategory = 'Норма';
  let bmiTone = 'good';
  if (bmi < 18.5) {
    bmiCategory = 'Недостатня вага';
    bmiTone = 'warn';
  } else if (bmi < 25) {
    bmiCategory = 'Нормальна вага';
    bmiTone = 'good';
  } else if (bmi < 30) {
    bmiCategory = 'Надмірна вага';
    bmiTone = 'warn';
  } else {
    bmiCategory = 'Ожиріння';
    bmiTone = 'danger';
  }

  // Estimated weeks to goal weight
  let estimatedWeeks = null;
  const diffKg = targetWeight - weight;
  if (Math.abs(diffKg) >= 0.5 && goalObj.weeklyKg !== 0) {
    if ((diffKg < 0 && goalObj.weeklyKg < 0) || (diffKg > 0 && goalObj.weeklyKg > 0)) {
      estimatedWeeks = Math.max(1, Math.round(Math.abs(diffKg / goalObj.weeklyKg)));
    }
  }

  return {
    bmr,
    tdee,
    autoCalories,
    dailyCalories,
    proteinGrams,
    fatGrams,
    carbsGrams,
    macroPreset,
    waterMl,
    waterGlasses,
    bmi,
    bmiCategory,
    bmiTone,
    estimatedWeeks,
    goalObj,
    activityObj,
  };
}

export function formatDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function shiftDateKey(dateKey, deltaDays) {
  const dt = parseDateKey(dateKey);
  dt.setDate(dt.getDate() + deltaDays);
  return formatDateKey(dt);
}

export function formatReadableDate(dateKey) {
  const today = formatDateKey(new Date());
  const yesterday = shiftDateKey(today, -1);
  const tomorrow = shiftDateKey(today, 1);
  if (dateKey === today) return 'Сьогодні';
  if (dateKey === yesterday) return 'Вчора';
  if (dateKey === tomorrow) return 'Завтра';
  const dt = parseDateKey(dateKey);
  return dt.toLocaleDateString('uk-UA', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function getShortWeekday(dateKey) {
  const dt = parseDateKey(dateKey);
  const names = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  return names[dt.getDay()];
}

export function sumEntries(entries = []) {
  return entries.reduce(
    (acc, item) => ({
      calories: acc.calories + (Number(item.calories) || 0),
      protein: acc.protein + (Number(item.protein) || 0),
      fat: acc.fat + (Number(item.fat) || 0),
      carbs: acc.carbs + (Number(item.carbs) || 0),
    }),
    { calories: 0, protein: 0, fat: 0, carbs: 0 }
  );
}
