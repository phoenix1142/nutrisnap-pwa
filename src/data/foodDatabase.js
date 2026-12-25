/**
 * Built-in Ukrainian & international food database (per 100g) + demo AI scan presets.
 */

export const FOOD_CATEGORIES = [
  { id: 'all', label: 'Усі' },
  { id: 'dishes', label: 'Готові страви' },
  { id: 'protein', label: 'Мʼясо, риба, яйця' },
  { id: 'grains', label: 'Каші та хліб' },
  { id: 'dairy', label: 'Молочні' },
  { id: 'produce', label: 'Овочі та фрукти' },
  { id: 'drinks', label: 'Напої та снеки' },
];

export const FOOD_DATABASE = [
  // Готові страви (Українська та популярна кухня)
  { id: 'borscht', name: 'Борщ український на бульйоні', category: 'dishes', defaultGrams: 350, calories: 58, protein: 3.2, fat: 2.4, carbs: 6.1 },
  { id: 'syrnyky', name: 'Сирники зі сметаною', category: 'dishes', defaultGrams: 180, calories: 215, protein: 14.5, fat: 8.2, carbs: 20.4 },
  { id: 'varenyky_potato', name: 'Вареники з картоплею', category: 'dishes', defaultGrams: 220, calories: 168, protein: 4.9, fat: 3.1, carbs: 30.2 },
  { id: 'varenyky_cheese', name: 'Вареники з кисломолочним сиром', category: 'dishes', defaultGrams: 220, calories: 194, protein: 9.8, fat: 4.5, carbs: 28.4 },
  { id: 'caesar_chicken', name: 'Салат Цезар із куркою', category: 'dishes', defaultGrams: 260, calories: 162, protein: 11.4, fat: 9.8, carbs: 7.2 },
  { id: 'greek_salad', name: 'Грецький салат із фетою', category: 'dishes', defaultGrams: 250, calories: 108, protein: 3.6, fat: 8.4, carbs: 4.6 },
  { id: 'omelette_2', name: 'Омлет із молоком та зеленню', category: 'dishes', defaultGrams: 170, calories: 154, protein: 10.6, fat: 11.5, carbs: 2.1 },
  { id: 'pilaf_chicken', name: 'Плов із курятиною', category: 'dishes', defaultGrams: 280, calories: 166, protein: 8.9, fat: 5.4, carbs: 20.5 },
  { id: 'holubtsi', name: 'Голубці з мʼясом і рисом', category: 'dishes', defaultGrams: 250, calories: 132, protein: 7.5, fat: 5.8, carbs: 12.1 },
  { id: 'kotleta_chicken', name: 'Котлета куряча на парі', category: 'dishes', defaultGrams: 120, calories: 142, protein: 18.2, fat: 5.4, carbs: 4.8 },
  { id: 'pasta_bolognese', name: 'Паста Болоньєзе', category: 'dishes', defaultGrams: 300, calories: 158, protein: 8.2, fat: 5.9, carbs: 18.1 },
  { id: 'pizza_margherita', name: 'Піца Маргарита', category: 'dishes', defaultGrams: 200, calories: 252, protein: 10.4, fat: 9.1, carbs: 32.0 },
  { id: 'sushi_philadelphia', name: 'Рол Філадельфія з лососем', category: 'dishes', defaultGrams: 240, calories: 185, protein: 9.2, fat: 7.4, carbs: 20.5 },
  { id: 'avocado_toast', name: 'Тост із авокадо та яйцем пашот', category: 'dishes', defaultGrams: 180, calories: 210, protein: 8.8, fat: 12.4, carbs: 16.2 },
  { id: 'soup_chicken', name: 'Курячий суп із локшиною', category: 'dishes', defaultGrams: 350, calories: 46, protein: 3.4, fat: 1.5, carbs: 4.8 },
  { id: 'shakshuka', name: 'Шакшука з томатами і перцем', category: 'dishes', defaultGrams: 260, calories: 112, protein: 6.4, fat: 7.2, carbs: 5.8 },

  // М'ясо, риба, яйця
  { id: 'chicken_breast', name: 'Куряче філе гриль / відварне', category: 'protein', defaultGrams: 150, calories: 151, protein: 29.8, fat: 3.2, carbs: 0 },
  { id: 'turkey_fillet', name: 'Філе індички запечене', category: 'protein', defaultGrams: 150, calories: 138, protein: 28.4, fat: 2.4, carbs: 0 },
  { id: 'beef_lean', name: 'Яловичина тушкована нежирна', category: 'protein', defaultGrams: 150, calories: 187, protein: 26.2, fat: 8.8, carbs: 0 },
  { id: 'salmon_baked', name: 'Лосось запечений', category: 'protein', defaultGrams: 140, calories: 208, protein: 20.4, fat: 13.4, carbs: 0 },
  { id: 'tuna_canned', name: 'Тунець у власному соку', category: 'protein', defaultGrams: 120, calories: 101, protein: 23.5, fat: 0.8, carbs: 0 },
  { id: 'egg_boiled', name: 'Яйце куряче варене', category: 'protein', defaultGrams: 110, calories: 155, protein: 12.6, fat: 10.6, carbs: 1.1 },
  { id: 'egg_fried', name: 'Яєчня з 2 яєць', category: 'protein', defaultGrams: 115, calories: 196, protein: 13.6, fat: 14.8, carbs: 0.9 },
  { id: 'shrimp', name: 'Креветки відварні', category: 'protein', defaultGrams: 120, calories: 99, protein: 20.9, fat: 1.4, carbs: 0.2 },
  { id: 'tofu', name: 'Тофу класичний', category: 'protein', defaultGrams: 120, calories: 94, protein: 10.1, fat: 5.2, carbs: 2.0 },

  // Каші та хліб
  { id: 'oatmeal_water', name: 'Вівсянка на воді (готова)', category: 'grains', defaultGrams: 220, calories: 71, protein: 2.5, fat: 1.5, carbs: 12.0 },
  { id: 'oatmeal_milk', name: 'Вівсянка на молоці (готова)', category: 'grains', defaultGrams: 240, calories: 102, protein: 3.8, fat: 3.2, carbs: 14.8 },
  { id: 'buckwheat', name: 'Гречка відварна', category: 'grains', defaultGrams: 180, calories: 110, protein: 4.2, fat: 1.1, carbs: 21.3 },
  { id: 'rice_basmati', name: 'Рис басматі відварний', category: 'grains', defaultGrams: 180, calories: 128, protein: 2.7, fat: 0.3, carbs: 28.0 },
  { id: 'bulgur', name: 'Булгур відварний', category: 'grains', defaultGrams: 180, calories: 112, protein: 3.6, fat: 0.4, carbs: 23.5 },
  { id: 'quinoa', name: 'Кіноа відварна', category: 'grains', defaultGrams: 160, calories: 120, protein: 4.4, fat: 1.9, carbs: 21.3 },
  { id: 'pasta_durum', name: 'Макарони з твердих сортів (варені)', category: 'grains', defaultGrams: 180, calories: 131, protein: 5.0, fat: 1.1, carbs: 25.0 },
  { id: 'potato_baked', name: 'Картопля запечена в духовці', category: 'grains', defaultGrams: 200, calories: 93, protein: 2.5, fat: 0.2, carbs: 21.2 },
  { id: 'rye_bread', name: 'Хліб житній цільнозерновий', category: 'grains', defaultGrams: 60, calories: 214, protein: 6.6, fat: 1.2, carbs: 41.0 },
  { id: 'lavash', name: 'Лаваш тонкий вірменський', category: 'grains', defaultGrams: 70, calories: 236, protein: 7.9, fat: 1.0, carbs: 47.7 },

  // Молочні продукти
  { id: 'cottage_cheese_5', name: 'Сир кисломолочний 5%', category: 'dairy', defaultGrams: 150, calories: 121, protein: 17.2, fat: 5.0, carbs: 1.8 },
  { id: 'greek_yogurt', name: 'Грецький йогурт без цукру 2%', category: 'dairy', defaultGrams: 150, calories: 73, protein: 9.8, fat: 2.0, carbs: 3.9 },
  { id: 'kefir_25', name: 'Кефір 2.5%', category: 'dairy', defaultGrams: 250, calories: 53, protein: 2.9, fat: 2.5, carbs: 4.0 },
  { id: 'sour_cream_15', name: 'Сметана 15%', category: 'dairy', defaultGrams: 30, calories: 162, protein: 2.6, fat: 15.0, carbs: 3.6 },
  { id: 'mozzarella', name: 'Сир Моцарела', category: 'dairy', defaultGrams: 60, calories: 254, protein: 19.5, fat: 18.0, carbs: 2.2 },
  { id: 'hard_cheese', name: 'Сир твердий (Гауда / Голландський)', category: 'dairy', defaultGrams: 40, calories: 356, protein: 24.9, fat: 27.4, carbs: 2.2 },
  { id: 'milk_25', name: 'Молоко 2.5%', category: 'dairy', defaultGrams: 200, calories: 52, protein: 2.9, fat: 2.5, carbs: 4.7 },

  // Овочі та фрукти
  { id: 'banana', name: 'Банан свіжий', category: 'produce', defaultGrams: 120, calories: 89, protein: 1.1, fat: 0.3, carbs: 22.8 },
  { id: 'apple', name: 'Яблуко свіже', category: 'produce', defaultGrams: 180, calories: 52, protein: 0.3, fat: 0.2, carbs: 13.8 },
  { id: 'avocado', name: 'Авокадо', category: 'produce', defaultGrams: 100, calories: 160, protein: 2.0, fat: 14.7, carbs: 8.5 },
  { id: 'berries_mix', name: 'Ягоди (лохина, полуниця, малина)', category: 'produce', defaultGrams: 100, calories: 48, protein: 0.8, fat: 0.3, carbs: 11.4 },
  { id: 'orange', name: 'Апельсин', category: 'produce', defaultGrams: 180, calories: 47, protein: 0.9, fat: 0.1, carbs: 11.8 },
  { id: 'tomato', name: 'Помідори свіжі', category: 'produce', defaultGrams: 150, calories: 20, protein: 0.9, fat: 0.2, carbs: 3.9 },
  { id: 'cucumber', name: 'Огірки свіжі', category: 'produce', defaultGrams: 150, calories: 15, protein: 0.7, fat: 0.1, carbs: 3.6 },
  { id: 'broccoli', name: 'Броколі на парі', category: 'produce', defaultGrams: 150, calories: 35, protein: 2.4, fat: 0.4, carbs: 7.2 },
  { id: 'fresh_salad', name: 'Салат зі свіжих овочів з олією', category: 'produce', defaultGrams: 180, calories: 68, protein: 1.2, fat: 5.2, carbs: 4.5 },

  // Напої, горіхи та снеки
  { id: 'latte', name: 'Лате без цукру (на молоці)', category: 'drinks', defaultGrams: 300, calories: 42, protein: 2.2, fat: 1.9, carbs: 3.6 },
  { id: 'cappuccino', name: 'Капучино без цукру', category: 'drinks', defaultGrams: 220, calories: 38, protein: 2.0, fat: 1.8, carbs: 3.2 },
  { id: 'americano', name: 'Американо без цукру', category: 'drinks', defaultGrams: 200, calories: 2, protein: 0.1, fat: 0, carbs: 0.3 },
  { id: 'almonds', name: 'Мигдаль смажений / сирий', category: 'drinks', defaultGrams: 25, calories: 579, protein: 21.2, fat: 49.9, carbs: 21.6 },
  { id: 'walnuts', name: 'Волоські горіхи', category: 'drinks', defaultGrams: 25, calories: 654, protein: 15.2, fat: 65.2, carbs: 13.7 },
  { id: 'dark_chocolate', name: 'Чорний шоколад 70–85%', category: 'drinks', defaultGrams: 25, calories: 565, protein: 7.8, fat: 42.6, carbs: 33.0 },
  { id: 'protein_bar', name: 'Протеїновий батончик без цукру', category: 'drinks', defaultGrams: 60, calories: 340, protein: 32.0, fat: 11.0, carbs: 26.0 },
  { id: 'peanut_butter', name: 'Арахісова паста без цукру', category: 'drinks', defaultGrams: 20, calories: 588, protein: 25.0, fat: 50.0, carbs: 20.0 },
  { id: 'honey', name: 'Мед натуральний', category: 'drinks', defaultGrams: 15, calories: 304, protein: 0.3, fat: 0, carbs: 82.4 },
];

export const DEMO_AI_MEALS = [
  {
    id: 'demo-borscht',
    label: 'Борщ зі сметаною та хлібом',
    mealType: 'lunch',
    imageUrl: './demo/borscht.jpg',
    analysis: {
      isFood: true,
      dishName: 'Український борщ зі сметаною та житнім хлібом',
      confidence: 96,
      estimatedWeightGrams: 460,
      calories: 382,
      protein: 15,
      fat: 14,
      carbs: 49,
      fiber: 8,
      healthScore: 9,
      nutritionTip:
        'Чудовий збалансований обід із високим вмістом клітковини та складних вуглеводів. Для вищої частки білка можна додати шматочок нежирного мʼяса або яйце.',
      items: [
        { name: 'Борщ червоний класичний', grams: 350, calories: 203, protein: 10.5, fat: 8.4, carbs: 21.4 },
        { name: 'Сметана 15% (1 ст. л.)', grams: 30, calories: 49, protein: 0.8, fat: 4.5, carbs: 1.1 },
        { name: 'Хліб житній (2 скибки)', grams: 75, calories: 128, protein: 3.7, fat: 1.1, carbs: 26.2 },
        { name: 'Свіжий кріп', grams: 5, calories: 2, protein: 0.1, fat: 0, carbs: 0.3 },
      ],
      modelUsed: 'demo-sample',
    },
  },
  {
    id: 'demo-oatmeal',
    label: 'Вівсянка з ягодами та мигдалем',
    mealType: 'breakfast',
    imageUrl: './demo/oatmeal.jpg',
    analysis: {
      isFood: true,
      dishName: 'Вівсянка з лохиною, полуницею, бананом і мигдалем',
      confidence: 95,
      estimatedWeightGrams: 365,
      calories: 418,
      protein: 13,
      fat: 14,
      carbs: 62,
      fiber: 9,
      healthScore: 9,
      nutritionTip:
        'Ідеальний енергійний сніданок: повільні вуглеводи вівса та корисні жири мигдалю й чіа забезпечать ситість на 3–4 години.',
      items: [
        { name: 'Вівсяна каша на молоці', grams: 220, calories: 224, protein: 8.4, fat: 7.0, carbs: 32.6 },
        { name: 'Лохина та полуниця', grams: 70, calories: 33, protein: 0.6, fat: 0.2, carbs: 8.0 },
        { name: 'Банан (половина)', grams: 50, calories: 45, protein: 0.6, fat: 0.2, carbs: 11.4 },
        { name: 'Мигдаль та насіння чіа', grams: 20, calories: 101, protein: 3.4, fat: 6.6, carbs: 4.2 },
        { name: 'Мед (1 ч. л.)', grams: 5, calories: 15, protein: 0, fat: 0, carbs: 4.1 },
      ],
      modelUsed: 'demo-sample',
    },
  },
  {
    id: 'demo-chicken',
    label: 'Куряче філе, гречка та салат',
    mealType: 'lunch',
    imageUrl: './demo/chicken-buckwheat.jpg',
    analysis: {
      isFood: true,
      dishName: 'Куряче філе гриль із гречкою та овочевим салатом',
      confidence: 97,
      estimatedWeightGrams: 465,
      calories: 512,
      protein: 52,
      fat: 14,
      carbs: 44,
      fiber: 7,
      healthScore: 10,
      nutritionTip:
        'Зразковий фітнес-прийом їжі з високим вмістом повноцінного білка (52 г) та помірною калорійністю — чудово підтримує мʼязи при дефіциті.',
      items: [
        { name: 'Куряче філе гриль', grams: 150, calories: 227, protein: 44.7, fat: 4.8, carbs: 0 },
        { name: 'Гречка відварна', grams: 170, calories: 187, protein: 7.1, fat: 1.9, carbs: 36.2 },
        { name: 'Салат (чері, огірок, рукола)', grams: 135, calories: 28, protein: 1.2, fat: 0.3, carbs: 5.8 },
        { name: 'Оливкова олія (заправка)', grams: 8, calories: 70, protein: 0, fat: 7.9, carbs: 0 },
      ],
      modelUsed: 'demo-sample',
    },
  },
];
