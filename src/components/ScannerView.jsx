import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Upload,
  Sparkles,
  Check,
  AlertCircle,
  KeyRound,
  ExternalLink,
  RefreshCw,
  CheckSquare,
  Square,
  Plus,
} from 'lucide-react';
import { DEMO_AI_MEALS } from '../data/foodDatabase.js';
import { MEAL_TYPES } from '../utils/nutrition.js';
import { analyzeFoodPhoto, compressImageFile } from '../utils/aiFoodAnalyzer.js';

const PORTION_MULTIPLIERS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export default function ScannerView({
  defaultMealType,
  geminiApiKey,
  serverGeminiConfigured,
  onSaveApiKey,
  onAddEntry,
}) {
  const [mealType, setMealType] = useState(defaultMealType || 'lunch');
  const [previewUrl, setPreviewUrl] = useState('');
  const [thumbUrl, setThumbUrl] = useState('');
  const [pendingBase64, setPendingBase64] = useState('');
  const [pendingMime, setPendingMime] = useState('image/jpeg');
  const [isDragging, setIsDragging] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [needsKeyPrompt, setNeedsKeyPrompt] = useState(false);
  const [inlineKey, setInlineKey] = useState(geminiApiKey || '');

  const [analysis, setAnalysis] = useState(null);
  const [dishName, setDishName] = useState('');
  const [items, setItems] = useState([]);
  const [multiplier, setMultiplier] = useState(1);
  const [manualCalories, setManualCalories] = useState(null);
  const [manualGrams, setManualGrams] = useState(null);

  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  useEffect(() => {
    if (defaultMealType) setMealType(defaultMealType);
  }, [defaultMealType]);

  // Allow Ctrl+V paste of a food photo on desktop
  useEffect(() => {
    const handlePaste = (e) => {
      const clipItems = e.clipboardData?.items || [];
      for (const item of clipItems) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) handleFileSelected(file);
          break;
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  });

  const runAnalysis = async (base64, mimeType, explicitKey = geminiApiKey) => {
    setIsScanning(true);
    setErrorMsg('');
    setNeedsKeyPrompt(false);
    try {
      const result = await analyzeFoodPhoto({
        base64,
        mimeType,
        userApiKey: explicitKey,
        serverConfigured: serverGeminiConfigured,
      });
      setAnalysis(result);
      setDishName(result.dishName);
      setItems(result.items || []);
      setMultiplier(1);
      setManualCalories(null);
      setManualGrams(null);
    } catch (err) {
      if (err?.code === 'NO_API_KEY') {
        setNeedsKeyPrompt(true);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Не вдалося проаналізувати фото.');
      }
    } finally {
      setIsScanning(false);
    }
  };

  const handleFileSelected = async (file) => {
    if (!file || !file.type.startsWith('image/')) {
      setErrorMsg('Оберіть зображення формату JPG, PNG або WebP.');
      return;
    }
    setErrorMsg('');
    setAnalysis(null);
    setManualCalories(null);
    setManualGrams(null);
    try {
      const compressed = await compressImageFile(file);
      setPreviewUrl(compressed.dataUrl);
      setThumbUrl(compressed.thumbUrl);
      setPendingBase64(compressed.base64);
      setPendingMime(compressed.mimeType);
      await runAnalysis(compressed.base64, compressed.mimeType);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Помилка обробки фото.');
    }
  };

  const handleDemoClick = (demo) => {
    setErrorMsg('');
    setNeedsKeyPrompt(false);
    setPreviewUrl(demo.imageUrl);
    setThumbUrl(demo.imageUrl);
    setPendingBase64('');
    setMealType(demo.mealType);
    setIsScanning(true);
    setAnalysis(null);
    setManualCalories(null);
    setManualGrams(null);

    setTimeout(() => {
      const normalizedItems = demo.analysis.items.map((it, idx) => ({
        ...it,
        id: `demo-it-${idx}`,
        enabled: true,
      }));
      setAnalysis(demo.analysis);
      setDishName(demo.analysis.dishName);
      setItems(normalizedItems);
      setMultiplier(1);
      setIsScanning(false);
    }, 650);
  };

  const handleSaveInlineKey = async () => {
    const clean = inlineKey.trim();
    if (!clean) return;
    onSaveApiKey(clean);
    setNeedsKeyPrompt(false);
    if (pendingBase64) {
      await runAnalysis(pendingBase64, pendingMime, clean);
    }
  };

  const toggleItem = (id) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, enabled: !it.enabled } : it))
    );
    setManualCalories(null);
    setManualGrams(null);
  };

  const handleMultiplierClick = (m) => {
    setMultiplier(m);
    setManualCalories(null);
    setManualGrams(null);
  };

  const baseTotals = useMemo(() => {
    if (!analysis) return null;
    if (items.length > 0) {
      const active = items.filter((it) => it.enabled);
      const base = active.reduce(
        (acc, it) => ({
          grams: acc.grams + it.grams,
          calories: acc.calories + it.calories,
          protein: acc.protein + it.protein,
          fat: acc.fat + it.fat,
          carbs: acc.carbs + it.carbs,
        }),
        { grams: 0, calories: 0, protein: 0, fat: 0, carbs: 0 }
      );
      return {
        grams: Math.round(base.grams * multiplier),
        calories: Math.round(base.calories * multiplier),
        protein: Number((base.protein * multiplier).toFixed(1)),
        fat: Number((base.fat * multiplier).toFixed(1)),
        carbs: Number((base.carbs * multiplier).toFixed(1)),
      };
    }
    return {
      grams: Math.round((analysis.estimatedWeightGrams || 250) * multiplier),
      calories: Math.round((analysis.calories || 0) * multiplier),
      protein: Number(((analysis.protein || 0) * multiplier).toFixed(1)),
      fat: Number(((analysis.fat || 0) * multiplier).toFixed(1)),
      carbs: Number(((analysis.carbs || 0) * multiplier).toFixed(1)),
    };
  }, [analysis, items, multiplier]);

  const computedTotals = useMemo(() => {
    if (!baseTotals) return null;
    let grams = baseTotals.grams;
    let calories = baseTotals.calories;
    let scale = 1;

    if (manualGrams !== null) {
      const parsedGrams = Math.max(0, Math.round(Number(manualGrams) || 0));
      grams = parsedGrams;
      if (baseTotals.grams > 0) {
        scale = parsedGrams / baseTotals.grams;
        calories = Math.round(baseTotals.calories * scale);
      }
    }

    if (manualCalories !== null) {
      const parsedCal = Math.max(0, Math.round(Number(manualCalories) || 0));
      calories = parsedCal;
      scale = baseTotals.calories > 0 ? parsedCal / baseTotals.calories : 1;
    }

    return {
      grams,
      calories,
      protein: Number((baseTotals.protein * scale).toFixed(1)),
      fat: Number((baseTotals.fat * scale).toFixed(1)),
      carbs: Number((baseTotals.carbs * scale).toFixed(1)),
    };
  }, [baseTotals, manualCalories, manualGrams]);

  const handleAddToDiary = () => {
    if (!analysis || !computedTotals || !analysis.isFood) return;
    onAddEntry(mealType, {
      id: `ai-entry-${Date.now()}`,
      name: dishName.trim() || analysis.dishName,
      grams: computedTotals.grams,
      calories: computedTotals.calories,
      protein: computedTotals.protein,
      fat: computedTotals.fat,
      carbs: computedTotals.carbs,
      source: 'ai',
      image: thumbUrl || undefined,
      createdAt: Date.now(),
    });
  };

  const aiReady = Boolean(geminiApiKey || serverGeminiConfigured);

  return (
    <div className="stack">
      <div className="page-title-row">
        <div>
          <h1 className="page-h1">ШІ-сканер їжі по фото</h1>
          <p className="page-subtitle">
            Сфотографуй тарілку — ШІ визначить назву страви, інгредієнти, вагу, калорії та БЖВ
          </p>
        </div>
        <span
          className="icon-pill-btn"
          style={{
            background: aiReady ? 'var(--bg-mint)' : 'var(--banner-warn-bg)',
            color: aiReady ? 'var(--brand-deep)' : 'var(--banner-warn-fg)',
            borderColor: 'transparent',
          }}
        >
          <Sparkles size={14} />
          {aiReady ? 'Gemini ШІ активний' : 'Потрібен безкоштовний ключ Gemini'}
        </span>
      </div>

      <div className="scanner-grid">
        {/* LEFT: Camera / Upload / Demo Picker */}
        <section className="card dropzone-card stack">
          <input
            ref={cameraInputRef}
            id="camera-file-input"
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: 'none' }}
            onChange={(e) => e.target.files?.[0] && handleFileSelected(e.target.files[0])}
          />
          <input
            ref={galleryInputRef}
            id="gallery-file-input"
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => e.target.files?.[0] && handleFileSelected(e.target.files[0])}
          />

          {!previewUrl ? (
            <div
              className={`camera-dropzone ${isDragging ? 'dragging' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) handleFileSelected(f);
              }}
            >
              <div className="dropzone-icon">
                <Camera size={28} />
              </div>
              <h2 style={{ margin: '0 0 6px', fontFamily: 'var(--font-display)', fontSize: '1.15rem', fontWeight: 800 }}>
                Сфотографуйте або завантажте їжу
              </h2>
              <p style={{ margin: '0 0 18px', fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
                Підтримується камера смартфона, галерея, перетягування файлу або вставка Ctrl+V
              </p>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                <button
                  id="open-camera-btn"
                  type="button"
                  className="btn btn-primary"
                  onClick={() => cameraInputRef.current?.click()}
                >
                  <Camera size={18} /> Зробити фото
                </button>
                <button
                  id="open-gallery-btn"
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => galleryInputRef.current?.click()}
                >
                  <Upload size={17} /> З галереї
                </button>
              </div>
            </div>
          ) : (
            <div className="stack" style={{ gap: 12 }}>
              <div className="preview-stage">
                <img src={previewUrl} alt="Фото страви для аналізу" />
                {isScanning && (
                  <div className="scan-overlay">
                    <div className="scan-laser" />
                    <RefreshCw size={28} className="spin" />
                    <span>ШІ розпізнає страву та рахує калорії...</span>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => cameraInputRef.current?.click()}
                >
                  <Camera size={15} /> Нове фото
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => galleryInputRef.current?.click()}
                >
                  <Upload size={15} /> Інше з галереї
                </button>
              </div>
            </div>
          )}

          {/* Demo samples */}
          <div>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
              Або протестуйте ШІ-скан на готових прикладах страв:
            </div>
            <div className="demo-meals-grid">
              {DEMO_AI_MEALS.map((demo) => (
                <button
                  key={demo.id}
                  id={`demo-scan-${demo.id}`}
                  type="button"
                  className="demo-meal-chip"
                  onClick={() => handleDemoClick(demo)}
                >
                  <img src={demo.imageUrl} alt={demo.label} />
                  <span>{demo.label}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* RIGHT: Analysis Output & Free Key Setup */}
        <section className="card ai-result-card stack">
          {!aiReady && (
            <div className="ai-status-banner info" style={{ marginBottom: 0 }}>
              <KeyRound size={18} style={{ flexShrink: 0, marginTop: 2 }} />
              <div className="stack" style={{ gap: 10, width: '100%' }}>
                <div>
                  <strong>Як увімкнути розпізнавання власних фото безкоштовно:</strong> отримайте
                  безкоштовний ключ у Google AI Studio (картка не потрібна) та вставте нижче.
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input
                    id="scanner-inline-key-input"
                    type="password"
                    className="text-input"
                    style={{ flex: 1, minWidth: 160, padding: '8px 12px' }}
                    placeholder="Вставте безкоштовний ключ AIzaSy..."
                    value={inlineKey}
                    onChange={(e) => setInlineKey(e.target.value)}
                  />
                  <button
                    id="scanner-save-key-btn"
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={handleSaveInlineKey}
                  >
                    <Check size={15} /> Активувати
                  </button>
                </div>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    color: 'var(--link-accent)',
                  }}
                >
                  Отримати безкоштовний Gemini API ключ за 30 секунд <ExternalLink size={13} />
                </a>
              </div>
            </div>
          )}

          {needsKeyPrompt && (
            <div className="ai-status-banner warn" style={{ marginBottom: 0 }}>
              <AlertCircle size={18} style={{ flexShrink: 0 }} />
              <span>
                Фото завантажено! Вставте безкоштовний Gemini API ключ вище, і ШІ миттєво
                проаналізує вашу страву (або оберіть приклад страви зліва для демо).
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="ai-status-banner error" role="alert" style={{ marginBottom: 0 }}>
              <AlertCircle size={18} style={{ flexShrink: 0 }} />
              <span>{errorMsg}</span>
            </div>
          )}

          {!analysis && !isScanning && (
            <div style={{ textAlign: 'center', padding: '32px 12px', color: 'var(--ink-muted)' }}>
              <Sparkles size={34} color="var(--brand)" style={{ margin: '0 auto 10px', opacity: 0.75 }} />
              <div style={{ fontWeight: 700, color: 'var(--ink-primary)', marginBottom: 6 }}>
                Очікую на фото вашої страви
              </div>
              <div style={{ fontSize: '0.85rem', lineHeight: 1.5 }}>
                Після сканування тут зʼявиться точна назва страви, список інгредієнтів (можна
                відредагувати), регулятор порції та кнопка додавання у щоденник.
              </div>
            </div>
          )}

          {analysis && !analysis.isFood && (
            <div className="ai-status-banner warn" style={{ marginBottom: 0 }}>
              <AlertCircle size={18} style={{ flexShrink: 0 }} />
              <div>
                <strong>{analysis.dishName}</strong>
                <div style={{ marginTop: 4 }}>{analysis.nutritionTip}</div>
              </div>
            </div>
          )}

          {analysis && analysis.isFood && computedTotals && (
            <div className="stack" style={{ gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <span className="ai-mini-badge" style={{ fontSize: '0.74rem', padding: '4px 9px' }}>
                  {analysis.modelUsed === 'demo-sample'
                    ? 'Демо-приклад ШІ'
                    : `Впевненість ШІ: ${analysis.confidence}%`}
                </span>
                {analysis.healthScore > 0 && (
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--brand-deep)' }}>
                    Оцінка користі: {analysis.healthScore}/10
                  </span>
                )}
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="ai-dish-name-input">
                  Розпізнана страва
                </label>
                <input
                  id="ai-dish-name-input"
                  type="text"
                  className="text-input"
                  value={dishName}
                  onChange={(e) => setDishName(e.target.value)}
                />
              </div>

              {/* Editable Calories & Grams */}
              <div className="form-grid-2">
                <div className="field-group">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <label className="field-label" htmlFor="ai-edit-calories-input">
                      Калорії (ккал)
                    </label>
                    {manualCalories !== null && baseTotals && (
                      <button
                        type="button"
                        className="minimal-today-chip"
                        onClick={() => setManualCalories(null)}
                      >
                        ШІ: {baseTotals.calories}
                      </button>
                    )}
                  </div>
                  <input
                    id="ai-edit-calories-input"
                    type="number"
                    min={0}
                    max={10000}
                    className="text-input tabular"
                    style={{ fontWeight: 700, color: 'var(--brand-deep)' }}
                    value={manualCalories !== null ? manualCalories : computedTotals.calories}
                    onChange={(e) => setManualCalories(e.target.value)}
                  />
                </div>

                <div className="field-group">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <label className="field-label" htmlFor="ai-edit-grams-input">
                      Вага (г)
                    </label>
                    {manualGrams !== null && baseTotals && (
                      <button
                        type="button"
                        className="minimal-today-chip"
                        onClick={() => {
                          setManualGrams(null);
                          setManualCalories(null);
                        }}
                      >
                        ШІ: {baseTotals.grams}
                      </button>
                    )}
                  </div>
                  <input
                    id="ai-edit-grams-input"
                    type="number"
                    min={1}
                    max={5000}
                    className="text-input tabular"
                    value={manualGrams !== null ? manualGrams : computedTotals.grams}
                    onChange={(e) => {
                      setManualGrams(e.target.value);
                      setManualCalories(null);
                    }}
                  />
                </div>
              </div>

              <div className="macro-summary-grid" style={{ margin: 0 }}>
                <div className="macro-box">
                  <div className="macro-box-val tabular" style={{ color: 'var(--brand-deep)' }}>
                    {computedTotals.calories}
                  </div>
                  <div className="macro-box-lbl">ккал</div>
                </div>
                <div className="macro-box">
                  <div className="macro-box-val tabular" style={{ color: 'var(--macro-protein)' }}>
                    {computedTotals.protein} г
                  </div>
                  <div className="macro-box-lbl">Білки</div>
                </div>
                <div className="macro-box">
                  <div className="macro-box-val tabular" style={{ color: 'var(--macro-fat)' }}>
                    {computedTotals.fat} г
                  </div>
                  <div className="macro-box-lbl">Жири</div>
                </div>
                <div className="macro-box">
                  <div className="macro-box-val tabular" style={{ color: 'var(--macro-carbs)' }}>
                    {computedTotals.carbs} г
                  </div>
                  <div className="macro-box-lbl">Вуглеводи</div>
                </div>
              </div>

              {/* Portion Multiplier */}
              <div className="field-group">
                <span className="field-label">
                  Швидкий множник порції
                </span>
                <div className="portion-pills">
                  {PORTION_MULTIPLIERS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`portion-pill ${multiplier === m && manualCalories === null && manualGrams === null ? 'active' : ''}`}
                      onClick={() => handleMultiplierClick(m)}
                    >
                      {m}×
                    </button>
                  ))}
                </div>
              </div>

              {/* Ingredients Breakdown */}
              {items.length > 0 && (
                <div className="field-group">
                  <span className="field-label">
                    Розпізнані інгредієнти (натисніть, щоб вимкнути зайве)
                  </span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {items.map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        className={`ingredient-row ${it.enabled ? '' : 'disabled'}`}
                        style={{ border: 'none', width: '100%', textAlign: 'left' }}
                        onClick={() => toggleItem(it.id)}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {it.enabled ? (
                            <CheckSquare size={16} color="var(--brand)" />
                          ) : (
                            <Square size={16} color="var(--ink-muted)" />
                          )}
                          <span style={{ fontWeight: 600 }}>{it.name}</span>
                        </div>
                        <span className="tabular" style={{ color: 'var(--ink-secondary)', fontSize: '0.8rem', fontWeight: 600 }}>
                          {Math.round(it.grams * multiplier)} г · {Math.round(it.calories * multiplier)} ккал
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {analysis.nutritionTip && (
                <div className="ai-status-banner success" style={{ marginBottom: 0 }}>
                  <Sparkles size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                  <span>{analysis.nutritionTip}</span>
                </div>
              )}

              {/* Meal Target Selector & Add CTA */}
              <div className="field-group">
                <span className="field-label">Куди додати у щоденник</span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                  {MEAL_TYPES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`segment-btn ${mealType === m.id ? 'active' : ''}`}
                      style={{ padding: '8px 4px', fontSize: '0.78rem' }}
                      onClick={() => setMealType(m.id)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                id="ai-add-to-diary-btn"
                type="button"
                className="btn btn-primary"
                onClick={handleAddToDiary}
              >
                <Plus size={18} />
                Додати у «{MEAL_TYPES.find((m) => m.id === mealType)?.label}» ({computedTotals.calories} ккал)
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
