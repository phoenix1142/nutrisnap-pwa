import React, { useMemo, useState } from 'react';
import { X, Search, Plus, Minus, Camera, Utensils, Sparkles, Loader2, Barcode } from 'lucide-react';
import { FOOD_CATEGORIES, FOOD_DATABASE } from '../data/foodDatabase.js';
import { MEAL_TYPES } from '../utils/nutrition.js';
import {
  isBarcodeQuery,
  lookupFoodByBarcode,
  lookupFoodWithGemini,
  searchLocalFoods,
} from '../utils/foodSearch.js';

function getUnitTitle(unitLabel) {
  const lbl = String(unitLabel || '').trim().toLowerCase();
  if (lbl.startsWith('кубик')) return 'Кубики';
  if (lbl.startsWith('цукерк')) return 'Цукерки';
  if (lbl.startsWith('шматок')) return 'Шматки';
  if (lbl.startsWith('батончик')) return 'Батончики';
  if (lbl.startsWith('печив')) return 'Печиво (шт)';
  if (lbl.startsWith('яйц')) return 'Яйця (шт)';
  if (lbl.startsWith('котлет')) return 'Котлети';
  if (lbl.startsWith('скибк')) return 'Скибки';
  if (lbl.startsWith('порц')) return 'Порції';
  return 'Штуки / порції';
}

function buildGramPresets(food) {
  const presets = [];
  const seen = new Set();
  const addPreset = (label, g) => {
    const rounded = Math.round(g);
    if (rounded <= 0 || seen.has(rounded)) return;
    seen.add(rounded);
    presets.push({ label, grams: rounded });
  };

  if (food?.packGrams > 0) {
    const half = Math.round(food.packGrams / 2);
    addPreset('25 г', 25);
    addPreset(`Пів${food.packLabel === 'плитка' ? 'плитки' : 'пачки'} (${half} г)`, half);
    addPreset(`Ціла ${food.packLabel || 'упаковка'} (${food.packGrams} г)`, food.packGrams);
    addPreset('100 г', 100);
    return presets;
  }

  if (food?.unitGrams > 0 && food.unitGrams <= 40) {
    addPreset(`${food.unitGrams} г`, food.unitGrams);
    addPreset('50 г', 50);
    addPreset('100 г', 100);
    addPreset('150 г', 150);
    return presets;
  }

  [50, 100, 150, 200, 250, 350].forEach((g) => addPreset(`${g} г`, g));
  return presets;
}

function buildUnitPresets(food) {
  if (!food?.unitGrams) return [];
  const u = food.unitGrams;
  const presets = [];
  if (u <= 10) {
    // e.g. chocolate cubes (6 g)
    [1, 2, 3, 4, 5, 6].forEach((n) => presets.push({ label: `${n}`, count: n }));
    if (food.packGrams > 0) {
      const halfCount = Number((food.packGrams / 2 / u).toFixed(1));
      const fullCount = Math.round(food.packGrams / u);
      presets.push({ label: `Півплитки (~${halfCount})`, count: halfCount });
      presets.push({ label: `Плитка (${fullCount})`, count: fullCount });
    }
  } else if (u <= 45) {
    [1, 2, 3, 4, 5].forEach((n) => presets.push({ label: `${n}`, count: n }));
  } else {
    [0.5, 1, 1.5, 2, 3].forEach((n) => presets.push({ label: `${n}`, count: n }));
  }
  return presets;
}

export default function FoodSearchModal({
  mealType,
  customFoods,
  geminiApiKey,
  onClose,
  onAddEntry,
  onCreateCustomFood,
  onSwitchToScanner,
}) {
  const [tab, setTab] = useState('search'); // 'search' | 'custom'
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [selectedFood, setSelectedFood] = useState(null);
  const [inputMode, setInputMode] = useState('grams'); // 'grams' | 'units'
  const [grams, setGrams] = useState(150);
  const [unitCount, setUnitCount] = useState(1);

  // Online AI / Barcode lookup state
  const [onlineResults, setOnlineResults] = useState([]);
  const [onlineLoading, setOnlineLoading] = useState(false);
  const [onlineError, setOnlineError] = useState('');
  const [lastOnlineQuery, setLastOnlineQuery] = useState('');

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
    const primary = searchLocalFoods(combinedFoods, query, category);
    if (primary.length === 0 && query.trim() && category !== 'all') {
      return searchLocalFoods(combinedFoods, query, 'all');
    }
    return primary;
  }, [combinedFoods, query, category]);

  const trimmedQuery = query.trim();
  const isBarcode = isBarcodeQuery(trimmedQuery);

  const handleQueryChange = (val) => {
    setQuery(val);
    setOnlineError('');
    if (val.trim() !== lastOnlineQuery) {
      setOnlineResults([]);
    }
  };

  const handleOnlineLookup = async () => {
    if (!trimmedQuery) return;
    setOnlineLoading(true);
    setOnlineError('');
    setOnlineResults([]);
    setLastOnlineQuery(trimmedQuery);
    try {
      if (isBarcode) {
        const product = await lookupFoodByBarcode(trimmedQuery);
        if (product) {
          setOnlineResults([product]);
        } else {
          setOnlineError(
            'Товар за цим штрих-кодом не знайдено у відкритій базі. Спробуйте ввести назву або знайти через ШІ.'
          );
        }
      } else {
        const items = await lookupFoodWithGemini(trimmedQuery, geminiApiKey);
        if (items.length === 0) {
          setOnlineError('ШІ не зміг визначити продукт. Спробуйте уточнити назву або додайте «Свою страву».');
        } else {
          setOnlineResults(items);
        }
      }
    } catch (err) {
      setOnlineError(
        err instanceof Error ? err.message : 'Не вдалося виконати онлайн-пошук продукту.'
      );
    } finally {
      setOnlineLoading(false);
    }
  };

  const handleSelect = (food) => {
    setSelectedFood(food);
    const defaultG = food.defaultGrams || 100;
    setGrams(defaultG);
    if (food.unitGrams > 0) {
      const initialUnits = Math.max(0.5, Number((defaultG / food.unitGrams).toFixed(1)));
      setUnitCount(initialUnits);
      setInputMode('units');
    } else {
      setUnitCount(1);
      setInputMode('grams');
    }
  };

  const handleSwitchMode = (nextMode) => {
    setInputMode(nextMode);
    if (!selectedFood?.unitGrams) return;
    if (nextMode === 'units') {
      const computed = Math.max(0.5, Number(((Number(grams) || 0) / selectedFood.unitGrams).toFixed(1)));
      setUnitCount(computed);
    } else {
      setGrams(Math.max(1, Math.round((Number(unitCount) || 0) * selectedFood.unitGrams)));
    }
  };

  const handleUnitCountChange = (nextVal) => {
    setUnitCount(nextVal);
    if (selectedFood?.unitGrams) {
      const num = Number(nextVal);
      if (!Number.isNaN(num) && num >= 0) {
        setGrams(Math.round(num * selectedFood.unitGrams));
      }
    }
  };

  const stepUnits = (delta) => {
    const current = Number(unitCount) || 0;
    const step = selectedFood?.unitGrams >= 80 ? 0.5 : 1;
    const next = Math.max(step, Number((current + delta * step).toFixed(1)));
    handleUnitCountChange(next);
  };

  const effectiveGrams =
    inputMode === 'units' && selectedFood?.unitGrams
      ? Math.max(0, Math.round((Number(unitCount) || 0) * selectedFood.unitGrams))
      : Math.max(0, Number(grams) || 0);

  const handleConfirmAdd = () => {
    if (!selectedFood) return;
    const g = Math.max(1, Math.round(effectiveGrams) || 100);
    const factor = g / 100;

    if (selectedFood.sourceTag) {
      const alreadySaved = (customFoods || []).some(
        (c) => c.name.toLowerCase() === selectedFood.name.toLowerCase()
      );
      if (!alreadySaved) {
        onCreateCustomFood({
          id: `saved-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          name: selectedFood.name,
          brand: selectedFood.brand || '',
          category: selectedFood.category || 'dishes',
          defaultGrams: selectedFood.defaultGrams || g,
          unitLabel: selectedFood.unitLabel || '',
          unitGrams: selectedFood.unitGrams || 0,
          packLabel: selectedFood.packLabel || '',
          packGrams: selectedFood.packGrams || 0,
          calories: selectedFood.calories,
          protein: selectedFood.protein,
          fat: selectedFood.fat,
          carbs: selectedFood.carbs,
        });
      }
    }

    onAddEntry(mealType, {
      id: `entry-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: selectedFood.name,
      grams: g,
      calories: Math.round(selectedFood.calories * factor),
      protein: Number((selectedFood.protein * factor).toFixed(1)),
      fat: Number((selectedFood.fat * factor).toFixed(1)),
      carbs: Number((selectedFood.carbs * factor).toFixed(1)),
      source: selectedFood.sourceTag === 'ШІ-база' ? 'ai' : 'manual',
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

  const gramPresets = useMemo(() => buildGramPresets(selectedFood), [selectedFood]);
  const unitPresets = useMemo(() => buildUnitPresets(selectedFood), [selectedFood]);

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
                  style={{ paddingLeft: 40, paddingRight: trimmedQuery ? 38 : 14 }}
                  placeholder="Шашлик, Мілка з горішками, Біла ніч, Пташине молоко..."
                  value={query}
                  onChange={(e) => handleQueryChange(e.target.value)}
                />
                {trimmedQuery && (
                  <button
                    type="button"
                    aria-label="Очистити пошук"
                    onClick={() => handleQueryChange('')}
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      border: 'none',
                      background: 'var(--bg-subtle)',
                      color: 'var(--ink-secondary)',
                      width: 24,
                      height: 24,
                      borderRadius: '50%',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <X size={14} />
                  </button>
                )}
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

              {trimmedQuery.length >= 2 && (
                <button
                  id="ai-text-lookup-btn"
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ width: '100%', justifyContent: 'center' }}
                  disabled={onlineLoading}
                  onClick={handleOnlineLookup}
                >
                  {onlineLoading ? (
                    <>
                      <Loader2 size={15} className="spin" /> Шукаю «{trimmedQuery}»...
                    </>
                  ) : isBarcode ? (
                    <>
                      <Barcode size={15} /> Знайти товар за штрих-кодом {trimmedQuery}
                    </>
                  ) : (
                    <>
                      <Sparkles size={15} color="var(--brand)" /> Знайти через ШІ: «{trimmedQuery}»
                    </>
                  )}
                </button>
              )}

              {onlineError && (
                <div className="ai-status-banner warn" style={{ marginBottom: 0, padding: '9px 12px', fontSize: '0.8rem' }}>
                  <span>{onlineError}</span>
                </div>
              )}

              <div className="food-list-scroll">
                {onlineResults.length > 0 && (
                  <>
                    <div
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        color: 'var(--brand)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        padding: '2px 4px',
                      }}
                    >
                      Знайдено онлайн ({onlineResults.length})
                    </div>
                    {onlineResults.map((food) => (
                      <button
                        key={food.id}
                        type="button"
                        className="food-pick-row"
                        style={{ borderColor: 'rgba(34, 197, 94, 0.35)' }}
                        onClick={() => handleSelect(food)}
                      >
                        <div style={{ minWidth: 0, textAlign: 'left' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>{food.name}</span>
                            <span className="ai-mini-badge">{food.sourceTag}</span>
                          </div>
                          <div className="meal-meta tabular">
                            на 100 г: Б {food.protein} · Ж {food.fat} · В {food.carbs}
                            {food.unitGrams > 0 && food.unitLabel ? ` · 1 ${food.unitLabel} ≈ ${food.unitGrams} г` : ''}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                          <span className="tabular" style={{ fontWeight: 800, color: 'var(--brand-deep)' }}>
                            {food.calories} ккал
                          </span>
                          <Plus size={16} color="var(--brand)" />
                        </div>
                      </button>
                    ))}
                  </>
                )}

                {filtered.length === 0 && onlineResults.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '18px 12px', color: 'var(--ink-muted)', fontSize: '0.86rem' }}>
                    У локальній базі не знайдено. Натисніть кнопку <strong>«Знайти через ШІ»</strong> вище — ШІ знайде калорійність на 100 г будь-якої страви чи бренду й збереже в базу!
                  </div>
                ) : (
                  filtered.map((food) => (
                    <button
                      key={food.id}
                      type="button"
                      className="food-pick-row"
                      onClick={() => handleSelect(food)}
                    >
                      <div style={{ minWidth: 0, textAlign: 'left' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{food.name}</div>
                        <div className="meal-meta tabular">
                          на 100 г: <strong>{food.calories} ккал</strong> · Б {food.protein} · Ж {food.fat} · В {food.carbs}
                          {food.unitGrams > 0 && food.unitLabel
                            ? ` · 1 ${food.unitLabel} (${food.unitGrams} г) ≈ ${Math.round((food.calories * food.unitGrams) / 100)} ккал`
                            : ''}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        <span className="tabular" style={{ fontWeight: 800, color: 'var(--brand-deep)' }}>
                          {food.calories}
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
              <div className="card" style={{ padding: 15, background: 'var(--bg-canvas)' }}>
                <div style={{ fontWeight: 800, fontSize: '1.03rem', fontFamily: 'var(--font-display)' }}>
                  {selectedFood.name}
                </div>
                <div className="meal-meta tabular" style={{ marginTop: 4 }}>
                  На 100 г: <strong>{selectedFood.calories} ккал</strong> · Б {selectedFood.protein} г · Ж{' '}
                  {selectedFood.fat} г · В {selectedFood.carbs} г
                </div>
              </div>

              {/* Measurement mode toggle: Grams vs Cubes / Pieces */}
              {selectedFood.unitGrams > 0 && (
                <div className="segment-group" role="tablist" aria-label="Спосіб виміру порції">
                  <button
                    id="mode-units-btn"
                    type="button"
                    className={`segment-btn ${inputMode === 'units' ? 'active' : ''}`}
                    onClick={() => handleSwitchMode('units')}
                  >
                    {getUnitTitle(selectedFood.unitLabel)} (≈ {selectedFood.unitGrams} г)
                  </button>
                  <button
                    id="mode-grams-btn"
                    type="button"
                    className={`segment-btn ${inputMode === 'grams' ? 'active' : ''}`}
                    onClick={() => handleSwitchMode('grams')}
                  >
                    У грамах (г)
                  </button>
                </div>
              )}

              {inputMode === 'units' && selectedFood.unitGrams > 0 ? (
                <div className="field-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label className="field-label" htmlFor="portion-units-input">
                      Скільки зʼїли ({getUnitTitle(selectedFood.unitLabel).toLowerCase()})
                    </label>
                    <span className="tabular" style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--brand)' }}>
                      = {effectiveGrams} г
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <button
                      id="units-minus-btn"
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: '10px 14px' }}
                      aria-label="Зменшити кількість"
                      onClick={() => stepUnits(-1)}
                    >
                      <Minus size={18} />
                    </button>
                    <input
                      id="portion-units-input"
                      type="number"
                      min={0.5}
                      max={100}
                      step={selectedFood.unitGrams >= 80 ? '0.5' : '1'}
                      className="text-input tabular"
                      style={{ textAlign: 'center', fontWeight: 800 }}
                      value={unitCount}
                      onChange={(e) => handleUnitCountChange(e.target.value)}
                    />
                    <button
                      id="units-plus-btn"
                      type="button"
                      className="btn btn-secondary"
                      style={{ padding: '10px 14px' }}
                      aria-label="Збільшити кількість"
                      onClick={() => stepUnits(1)}
                    >
                      <Plus size={18} />
                    </button>
                  </div>

                  <div className="portion-pills" style={{ marginTop: 6 }}>
                    {unitPresets.map((p) => (
                      <button
                        key={`${p.label}-${p.count}`}
                        type="button"
                        className={`portion-pill ${Number(unitCount) === p.count ? 'active' : ''}`}
                        onClick={() => handleUnitCountChange(p.count)}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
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
                    {gramPresets.map((preset) => (
                      <button
                        key={`${preset.label}-${preset.grams}`}
                        type="button"
                        className={`portion-pill ${Number(grams) === preset.grams ? 'active' : ''}`}
                        onClick={() => setGrams(preset.grams)}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="macro-summary-grid">
                <div className="macro-box">
                  <div className="macro-box-val tabular" style={{ color: 'var(--brand-deep)' }}>
                    {Math.round((selectedFood.calories * effectiveGrams) / 100)}
                  </div>
                  <div className="macro-box-lbl">ккал ({effectiveGrams} г)</div>
                </div>
                <div className="macro-box">
                  <div className="macro-box-val tabular" style={{ color: 'var(--macro-protein)' }}>
                    {((selectedFood.protein * effectiveGrams) / 100).toFixed(1)} г
                  </div>
                  <div className="macro-box-lbl">Білки</div>
                </div>
                <div className="macro-box">
                  <div className="macro-box-val tabular" style={{ color: 'var(--macro-fat)' }}>
                    {((selectedFood.fat * effectiveGrams) / 100).toFixed(1)} г
                  </div>
                  <div className="macro-box-lbl">Жири</div>
                </div>
                <div className="macro-box">
                  <div className="macro-box-val tabular" style={{ color: 'var(--macro-carbs)' }}>
                    {((selectedFood.carbs * effectiveGrams) / 100).toFixed(1)} г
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
                  <Plus size={17} /> Додати ({Math.round((selectedFood.calories * effectiveGrams) / 100)} ккал)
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
