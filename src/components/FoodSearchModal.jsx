import React, { useMemo, useState } from 'react';
import { X, Search, Plus, Camera, Utensils } from 'lucide-react';
import { FOOD_CATEGORIES, FOOD_DATABASE } from '../data/foodDatabase.js';
import { MEAL_TYPES } from '../utils/nutrition.js';

export default function FoodSearchModal({
  mealType,
  customFoods,
  onClose,
  onAddEntry,
  onCreateCustomFood,
  onSwitchToScanner,
}) {
  const [tab, setTab] = useState('search'); // 'search' | 'custom'
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [selectedFood, setSelectedFood] = useState(null);
  const [grams, setGrams] = useState(150);

  // Custom food form state
  const [customName, setCustomName] = useState('');
  const [customGrams, setCustomGrams] = useState(200);
  const [customKcal, setCustomKcal] = useState('');
  const [customProtein, setCustomProtein] = useState('');
  const [customFat, setCustomFat] = useState('');
  const [customCarbs, setCustomCarbs] = useState('');

  const mealLabel = MEAL_TYPES.find((m) => m.id === mealType)?.label || 'Прийом їжі';

  const combinedFoods = useMemo(() => {
    return [...(customFoods || []), ...FOOD_DATABASE];
  }, [customFoods]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return combinedFoods.filter((f) => {
      const catOk = category === 'all' || f.category === category;
      const qOk = !q || f.name.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [combinedFoods, query, category]);

  const handleSelect = (food) => {
    setSelectedFood(food);
    setGrams(food.defaultGrams || 150);
  };

  const handleConfirmAdd = () => {
    if (!selectedFood) return;
    const g = Math.max(1, Number(grams) || 100);
    const factor = g / 100;
    onAddEntry(mealType, {
      id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: selectedFood.name,
      grams: Math.round(g),
      calories: Math.round(selectedFood.calories * factor),
      protein: Number((selectedFood.protein * factor).toFixed(1)),
      fat: Number((selectedFood.fat * factor).toFixed(1)),
      carbs: Number((selectedFood.carbs * factor).toFixed(1)),
      source: 'manual',
      createdAt: Date.now(),
    });
    onClose();
  };

  const handleCreateCustom = (e) => {
    e.preventDefault();
    if (!customName.trim() || !customKcal) return;
    const g = Math.max(1, Number(customGrams) || 100);
    const kcal = Math.max(0, Number(customKcal) || 0);
    const protein = Math.max(0, Number(customProtein) || 0);
    const fat = Math.max(0, Number(customFat) || 0);
    const carbs = Math.max(0, Number(customCarbs) || 0);

    // Save to custom foods per 100g for future reuse
    const per100Factor = 100 / g;
    onCreateCustomFood({
      id: `custom-${Date.now()}`,
      name: customName.trim(),
      category: 'dishes',
      defaultGrams: Math.round(g),
      calories: Math.round(kcal * per100Factor),
      protein: Number((protein * per100Factor).toFixed(1)),
      fat: Number((fat * per100Factor).toFixed(1)),
      carbs: Number((carbs * per100Factor).toFixed(1)),
    });

    onAddEntry(mealType, {
      id: `entry-${Date.now()}`,
      name: customName.trim(),
      grams: Math.round(g),
      calories: Math.round(kcal),
      protein,
      fat,
      carbs,
      source: 'manual',
      createdAt: Date.now(),
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Додати продукт">
      <div className="modal-sheet">
        <div className="modal-head">
          <h2>Додати у «{mealLabel}»</h2>
          <button
            id="close-food-modal-btn"
            type="button"
            className="date-arrow-btn"
            aria-label="Закрити"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {/* Quick tabs + AI camera shortcut */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'search' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => {
                setTab('search');
                setSelectedFood(null);
              }}
            >
              <Search size={15} /> База продуктів
            </button>
            <button
              type="button"
              className={`btn btn-sm ${tab === 'custom' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setTab('custom')}
            >
              <Utensils size={15} /> Своя страва
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ marginLeft: 'auto' }}
              onClick={() => {
                onClose();
                onSwitchToScanner(mealType);
              }}
            >
              <Camera size={15} /> Фото (ШІ)
            </button>
          </div>

          {tab === 'search' && !selectedFood && (
            <>
              <div style={{ position: 'relative' }}>
                <Search
                  size={17}
                  style={{
                    position: 'absolute',
                    left: 14,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--ink-muted)',
                  }}
                />
                <input
                  id="food-search-input"
                  type="text"
                  className="text-input"
                  style={{ paddingLeft: 40 }}
                  placeholder="Пошук: борщ, гречка, курка, вівсянка, сирники..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="cat-pills">
                {FOOD_CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`cat-pill ${category === c.id ? 'active' : ''}`}
                    onClick={() => setCategory(c.id)}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div className="food-list-scroll">
                {filtered.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '24px 12px', color: 'var(--ink-muted)' }}>
                    Нічого не знайдено. Спробуйте іншу назву або додайте «Свою страву».
                  </div>
                ) : (
                  filtered.map((food) => (
                    <button
                      key={food.id}
                      type="button"
                      className="food-pick-row"
                      onClick={() => handleSelect(food)}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{food.name}</div>
                        <div className="meal-meta tabular">
                          на 100 г: Б {food.protein} · Ж {food.fat} · В {food.carbs}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span className="tabular" style={{ fontWeight: 800, color: 'var(--brand-deep)' }}>
                          {food.calories} ккал
                        </span>
                        <Plus size={16} color="var(--brand)" />
                      </div>
                    </button>
                  ))
                )}
              </div>
            </>
          )}

          {tab === 'search' && selectedFood && (
            <div className="stack">
              <div className="card" style={{ padding: 16, background: 'var(--bg-canvas)' }}>
                <div style={{ fontWeight: 800, fontSize: '1.05rem', fontFamily: 'var(--font-display)' }}>
                  {selectedFood.name}
                </div>
                <div className="meal-meta tabular" style={{ marginTop: 4 }}>
                  На 100 г: {selectedFood.calories} ккал · Б {selectedFood.protein}г · Ж{' '}
                  {selectedFood.fat}г · В {selectedFood.carbs}г
                </div>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="portion-grams-input">
                  Вага порції (грамів)
                </label>
                <input
                  id="portion-grams-input"
                  type="number"
                  min={1}
                  max={3000}
                  className="text-input tabular"
                  value={grams}
                  onChange={(e) => setGrams(e.target.value)}
                />
                <div className="portion-pills" style={{ marginTop: 6 }}>
                  {[50, 100, 150, 200, 250, 350].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`portion-pill ${Number(grams) === preset ? 'active' : ''}`}
                      onClick={() => setGrams(preset)}
                    >
                      {preset} г
                    </button>
                  ))}
                </div>
              </div>

              <div className="macro-summary-grid">
                <div className="macro-box">
                  <div className="macro-box-val tabular" style={{ color: 'var(--brand-deep)' }}>
                    {Math.round((selectedFood.calories * (Number(grams) || 0)) / 100)}
                  </div>
                  <div className="macro-box-lbl">ккал</div>
                </div>
                <div className="macro-box">
                  <div className="macro-box-val tabular" style={{ color: 'var(--macro-protein)' }}>
                    {((selectedFood.protein * (Number(grams) || 0)) / 100).toFixed(1)} г
                  </div>
                  <div className="macro-box-lbl">Білки</div>
                </div>
                <div className="macro-box">
                  <div className="macro-box-val tabular" style={{ color: 'var(--macro-fat)' }}>
                    {((selectedFood.fat * (Number(grams) || 0)) / 100).toFixed(1)} г
                  </div>
                  <div className="macro-box-lbl">Жири</div>
                </div>
                <div className="macro-box">
                  <div className="macro-box-val tabular" style={{ color: 'var(--macro-carbs)' }}>
                    {((selectedFood.carbs * (Number(grams) || 0)) / 100).toFixed(1)} г
                  </div>
                  <div className="macro-box-lbl">Вуглеводи</div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ flex: 1 }}
                  onClick={() => setSelectedFood(null)}
                >
                  Назад
                </button>
                <button
                  id="confirm-add-food-btn"
                  type="button"
                  className="btn btn-primary"
                  style={{ flex: 1.5 }}
                  onClick={handleConfirmAdd}
                >
                  <Plus size={17} /> Додати в {mealLabel.toLowerCase()}
                </button>
              </div>
            </div>
          )}

          {tab === 'custom' && (
            <form className="stack" onSubmit={handleCreateCustom}>
              <div className="field-group">
                <label className="field-label" htmlFor="custom-name-input">
                  Назва страви або продукту
                </label>
                <input
                  id="custom-name-input"
                  type="text"
                  className="text-input"
                  placeholder="Наприклад: Домашня запіканка"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  required
                />
              </div>

              <div className="form-grid-2">
                <div className="field-group">
                  <label className="field-label" htmlFor="custom-grams-input">
                    Порція (г)
                  </label>
                  <input
                    id="custom-grams-input"
                    type="number"
                    min={1}
                    className="text-input tabular"
                    value={customGrams}
                    onChange={(e) => setCustomGrams(e.target.value)}
                    required
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="custom-kcal-input">
                    Калорії (ккал за порцію)
                  </label>
                  <input
                    id="custom-kcal-input"
                    type="number"
                    min={0}
                    className="text-input tabular"
                    placeholder="350"
                    value={customKcal}
                    onChange={(e) => setCustomKcal(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                <div className="field-group">
                  <label className="field-label" htmlFor="custom-p-input">Білки (г)</label>
                  <input
                    id="custom-p-input"
                    type="number"
                    min={0}
                    step="0.1"
                    className="text-input tabular"
                    placeholder="20"
                    value={customProtein}
                    onChange={(e) => setCustomProtein(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="custom-f-input">Жири (г)</label>
                  <input
                    id="custom-f-input"
                    type="number"
                    min={0}
                    step="0.1"
                    className="text-input tabular"
                    placeholder="10"
                    value={customFat}
                    onChange={(e) => setCustomFat(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="custom-c-input">Вуглеводи (г)</label>
                  <input
                    id="custom-c-input"
                    type="number"
                    min={0}
                    step="0.1"
                    className="text-input tabular"
                    placeholder="40"
                    value={customCarbs}
                    onChange={(e) => setCustomCarbs(e.target.value)}
                  />
                </div>
              </div>

              <button id="save-custom-food-btn" type="submit" className="btn btn-primary">
                <Plus size={17} /> Зберегти та додати
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
