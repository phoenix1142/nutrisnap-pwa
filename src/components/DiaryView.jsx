import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Plus,
  Camera,
  Trash2,
  Droplets,
  Sunrise,
  Sun,
  Moon,
  Apple,
  Minus,
  Flame,
  RefreshCw,
  Clock,
  Watch,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import {
  MEAL_TYPES,
  formatReadableDate,
  getShortWeekday,
  shiftDateKey,
  sumEntries,
  formatDateKey,
} from '../utils/nutrition.js';
import { getDayBurnedCalories, getGarminKeyExpiryInfo } from '../utils/garminSync.js';

function MealIcon({ type }) {
  if (type === 'sunrise') return <Sunrise size={17} strokeWidth={1.8} />;
  if (type === 'sun') return <Sun size={17} strokeWidth={1.8} />;
  if (type === 'moon') return <Moon size={17} strokeWidth={1.8} />;
  return <Apple size={17} strokeWidth={1.8} />;
}

export default function DiaryView({
  selectedDate,
  onSelectDate,
  dayData,
  allDays,
  plan,
  profile,
  garminConfig,
  garminSyncing,
  pendingScans = [],
  onRetryPendingScan,
  onDismissPendingScan,
  onOpenAddFood,
  onOpenScanner,
  onOpenGarmin,
  onQuickGarminSync,
  onDeleteEntry,
  onUpdateEntry,
  onDeleteWorkout,
  onChangeWater,
  onGoProfile,
  onUpdateProfileFlags,
}) {
  const [expandedMeals, setExpandedMeals] = useState({});
  const [editingKey, setEditingKey] = useState(null); // `${mealId}:${entryId}`
  const [editingKcal, setEditingKcal] = useState('');

  const startEditEntry = (mealId, entry) => {
    setEditingKey(`${mealId}:${entry.id}`);
    setEditingKcal(String(Math.round(entry.calories || 0)));
  };

  const commitEditEntry = (mealId, entryId) => {
    if (onUpdateEntry && editingKcal !== '') {
      onUpdateEntry(mealId, entryId, editingKcal);
    }
    setEditingKey(null);
    setEditingKcal('');
  };

  const cancelEditEntry = () => {
    setEditingKey(null);
    setEditingKcal('');
  };

  const toggleMeal = (mealId, hasItems) => {
    if (!hasItems) {
      onOpenAddFood(mealId);
      return;
    }
    setExpandedMeals((prev) => ({ ...prev, [mealId]: !prev[mealId] }));
  };

  const allEntries = [
    ...(dayData.meals.breakfast || []),
    ...(dayData.meals.lunch || []),
    ...(dayData.meals.dinner || []),
    ...(dayData.meals.snack || []),
  ];
  const totals = sumEntries(allEntries);

  const eaten = Math.round(totals.calories);
  const addBurned = profile.addBurnedToLimit !== false;
  const calorieMode = profile.garminCalorieMode || 'all_active';
  const burned = getDayBurnedCalories(dayData, calorieMode);
  const keyExpiry = getGarminKeyExpiryInfo(garminConfig);
  const baseLimit = plan.dailyCalories;
  const effectiveLimit = addBurned ? baseLimit + burned : baseLimit;
  const remaining = effectiveLimit - eaten;
  const isOver = remaining < 0;
  const pct = Math.min(1, effectiveLimit > 0 ? eaten / effectiveLimit : 0);

  const radius = 72;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * (1 - pct);
  const ringColor = isOver ? '#ef4444' : pct > 0.92 ? '#f59e0b' : '#22c55e';

  const todayKey = formatDateKey(new Date());
  const weekDates = [];
  for (let i = -5; i <= 1; i += 1) {
    weekDates.push(shiftDateKey(todayKey, i));
  }
  if (!weekDates.includes(selectedDate)) {
    weekDates.splice(0, weekDates.length);
    for (let i = -3; i <= 3; i += 1) {
      weekDates.push(shiftDateKey(selectedDate, i));
    }
  }

  const waterMl = dayData.waterMl || 0;
  const waterPct = Math.min(100, Math.round((waterMl / plan.waterMl) * 100));
  const workouts = dayData.workouts || [];

  const macros = [
    {
      key: 'carbs',
      label: 'Вуглеводи',
      val: Math.round(totals.carbs),
      target: plan.carbsGrams,
      color: 'var(--macro-carbs)',
    },
    {
      key: 'protein',
      label: 'Білки',
      val: Math.round(totals.protein),
      target: plan.proteinGrams,
      color: 'var(--macro-protein)',
    },
    {
      key: 'fat',
      label: 'Жири',
      val: Math.round(totals.fat),
      target: plan.fatGrams,
      color: 'var(--macro-fat)',
    },
  ];

  return (
    <div className="stack diary-minimal">
      {/* Garmin API key expiry reminder (only shown <= 14 days before expiration) */}
      {keyExpiry?.shouldRemind && (
        <div
          id="garmin-expiry-reminder-banner"
          className={`garmin-expiry-banner ${keyExpiry.daysLeft <= 0 ? 'expired' : 'warning'}`}
          role="alert"
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <Clock size={17} style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ fontSize: '0.82rem', lineHeight: 1.4 }}>
              <strong>
                {keyExpiry.daysLeft < 0
                  ? 'Ключ Garmin Connect закінчився'
                  : keyExpiry.daysLeft === 0
                  ? 'Ключ Garmin закінчується сьогодні'
                  : `Ключ Garmin закінчується через ${keyExpiry.daysLeft} дн.`}
              </strong>
              <div>Діє до {keyExpiry.formattedExpiresAt}.</div>
            </div>
          </div>
          <button
            id="garmin-renew-key-btn"
            type="button"
            className="btn btn-primary btn-sm"
            style={{ flexShrink: 0 }}
            onClick={onOpenGarmin}
          >
            Оновити
          </button>
        </div>
      )}

      {/* Subtle 1-line setup nudge if profile hasn't been customized yet */}
      {!profile.onboardingDone && (
        <button
          id="onboarding-calc-btn"
          type="button"
          className="minimal-nudge-bar"
          onClick={onGoProfile}
        >
          <span>Налаштувати норму за зростом, вагою та віком</span>
          <ChevronRight size={16} />
        </button>
      )}

      <div className="diary-grid">
        {/* MAIN COLUMN */}
        <div className="stack">
          {/* Clean Borderless Date Strip */}
          <section className="date-strip-minimal" aria-label="Вибір дати">
            <div className="date-nav-row">
              <button
                id="prev-day-btn"
                type="button"
                className="date-arrow-btn"
                aria-label="Попередній день"
                onClick={() => onSelectDate(shiftDateKey(selectedDate, -1))}
              >
                <ChevronLeft size={16} />
              </button>

              <div className="date-current-label">
                <span>{formatReadableDate(selectedDate)}</span>
                {selectedDate !== todayKey && (
                  <button
                    type="button"
                    className="minimal-today-chip"
                    onClick={() => onSelectDate(todayKey)}
                  >
                    Сьогодні
                  </button>
                )}
              </div>

              <button
                id="next-day-btn"
                type="button"
                className="date-arrow-btn"
                aria-label="Наступний день"
                onClick={() => onSelectDate(shiftDateKey(selectedDate, 1))}
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <div className="week-pills">
              {weekDates.map((dk) => {
                const dayObj = allDays[dk];
                const hasEntries =
                  dayObj &&
                  (MEAL_TYPES.some((m) => (dayObj.meals?.[m.id] || []).length > 0) ||
                    (dayObj.workouts || []).length > 0 ||
                    (dayObj.garminActiveCalories || 0) > 0);
                const dayNum = Number(dk.split('-')[2]);
                return (
                  <button
                    key={dk}
                    type="button"
                    className={`week-day-btn ${dk === selectedDate ? 'selected' : ''}`}
                    onClick={() => onSelectDate(dk)}
                  >
                    <span className="week-day-name">{getShortWeekday(dk)}</span>
                    <span className="week-day-num tabular">{dayNum}</span>
                    <span className={`week-day-dot ${hasEntries ? 'has-data' : ''}`} />
                  </button>
                );
              })}
            </div>
          </section>

          {/* Minimalist Hero Calorie Ring + Slim Macros */}
          <section className="card hero-summary-card" aria-label="Підсумок калорій">
            <div className="hero-ring-row">
              <div className="hero-side-stat">
                <span className="hero-side-val tabular">{eaten}</span>
                <span className="hero-side-lbl">Зʼїдено</span>
              </div>

              <div className="ring-container">
                <svg className="ring-svg" viewBox="0 0 168 168" aria-hidden="true">
                  <circle className="ring-track" cx="84" cy="84" r={radius} />
                  <circle
                    className="ring-progress"
                    cx="84"
                    cy="84"
                    r={radius}
                    stroke={ringColor}
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeOffset}
                  />
                </svg>
                <div className="ring-center">
                  <span className={`ring-big-num tabular ${isOver ? 'over' : ''}`}>
                    {Math.abs(remaining)}
                  </span>
                  <span className="ring-caption">
                    {isOver ? 'Перевищено' : 'Залишилось'}
                  </span>
                  <span className="ring-sub-unit tabular">з {effectiveLimit}</span>
                </div>
              </div>

              <button
                id="hero-burned-btn"
                type="button"
                className="hero-side-stat hero-burned-btn"
                onClick={onOpenGarmin}
                title="Garmin Connect · спалені калорії"
              >
                <span
                  className="hero-side-val tabular"
                  style={{ color: burned > 0 ? 'var(--garmin-accent)' : 'var(--ink-primary)' }}
                >
                  {burned > 0 ? `+${burned}` : '0'}
                </span>
                <span className="hero-side-lbl">Спалено</span>
              </button>
            </div>

            <div className="macros-row">
              {macros.map((m) => {
                const fillPct = Math.min(100, m.target > 0 ? (m.val / m.target) * 100 : 0);
                return (
                  <div key={m.key} className="macro-col">
                    <span className="macro-name">{m.label}</span>
                    <div className="macro-track">
                      <div
                        className="macro-fill"
                        style={{ width: `${fillPct}%`, backgroundColor: m.color }}
                      />
                    </div>
                    <span className="macro-nums tabular">
                      {m.val} / {m.target} г
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Live background AI scan strip (only visible while recognizing or on error) */}
          {pendingScans.length > 0 && (
            <div className="pending-scans-stack" aria-live="polite">
              {pendingScans.map((scan) => {
                const targetLabel =
                  MEAL_TYPES.find((m) => m.id === scan.mealType)?.label || 'Щоденник';
                return (
                  <div
                    key={scan.id}
                    className={`pending-scan-row ${scan.status === 'error' ? 'error' : ''}`}
                  >
                    <div className="pending-scan-left">
                      {scan.thumbUrl && (
                        <img
                          src={scan.thumbUrl}
                          alt=""
                          className="pending-scan-thumb"
                        />
                      )}
                      <div style={{ minWidth: 0 }}>
                        <div className="pending-scan-text">
                          {scan.status === 'scanning' && (
                            <RefreshCw size={14} className="spin" color="var(--brand)" />
                          )}
                          <span>
                            {scan.status === 'scanning'
                              ? `Розпізнаю фото у «${targetLabel}»...`
                              : `Не вдалося додати у «${targetLabel}»`}
                          </span>
                        </div>
                        {scan.status === 'error' && scan.errorMsg && (
                          <div className="pending-scan-sub">{scan.errorMsg}</div>
                        )}
                      </div>
                    </div>

                    {scan.status === 'error' && (
                      <div className="pending-scan-actions">
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => onRetryPendingScan?.(scan.id)}
                        >
                          Повторити
                        </button>
                        <button
                          type="button"
                          className="inline-kcal-btn"
                          aria-label="Закрити"
                          onClick={() => onDismissPendingScan?.(scan.id)}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Unified Minimalist Meals List (collapsed by default, expand on tap) */}
          <section className="card meals-group-card" aria-label="Прийоми їжі">
            {MEAL_TYPES.map((meal) => {
              const items = dayData.meals[meal.id] || [];
              const mealSum = sumEntries(items);
              const recommended = Math.round(effectiveLimit * meal.share);
              const isOpen = Boolean(expandedMeals[meal.id]) && items.length > 0;
              const isMealScanning = pendingScans.some(
                (s) => s.status === 'scanning' && s.mealType === meal.id && s.dateKey === selectedDate
              );

              return (
                <div key={meal.id} className="meal-group-row">
                  <div className="meal-card-header">
                    <button
                      id={`toggle-${meal.id}-btn`}
                      type="button"
                      className="meal-toggle-trigger"
                      aria-expanded={isOpen}
                      onClick={() => toggleMeal(meal.id, items.length > 0)}
                    >
                      <div className="meal-icon-minimal">
                        <MealIcon type={meal.icon} />
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <h2 className="meal-name">{meal.label}</h2>
                          {isMealScanning && (
                            <span className="meal-scanning-pill">
                              <RefreshCw size={10} className="spin" /> ШІ
                            </span>
                          )}
                          {items.length > 0 && (
                            <ChevronDown
                              size={15}
                              className={`meal-chevron ${isOpen ? 'open' : ''}`}
                            />
                          )}
                        </div>
                        <div className="meal-meta tabular">
                          {Math.round(mealSum.calories)} / {recommended} ккал
                          {items.length > 0 && ` · ${items.length} поз.`}
                        </div>
                      </div>
                    </button>

                    <div className="meal-actions">
                      <button
                        id={`scan-${meal.id}-btn`}
                        type="button"
                        className="meal-cam-btn"
                        title={`Сфотографувати ${meal.label.toLowerCase()}`}
                        aria-label={`ШІ-скан для ${meal.label}`}
                        onClick={() => onOpenScanner(meal.id)}
                      >
                        <Camera size={15} />
                      </button>
                      <button
                        id={`add-${meal.id}-btn`}
                        type="button"
                        className="meal-add-btn"
                        title={`Додати у ${meal.label.toLowerCase()}`}
                        aria-label={`Додати страву у ${meal.label}`}
                        onClick={() => onOpenAddFood(meal.id)}
                      >
                        <Plus size={17} />
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="meal-items-minimal">
                      {items.map((entry) => {
                        const rowKey = `${meal.id}:${entry.id}`;
                        const isEditing = editingKey === rowKey;
                        return (
                          <div key={entry.id} className="meal-entry-minimal">
                            <div className="meal-entry-info">
                              <div className="meal-entry-title">
                                <span>{entry.name}</span>
                              </div>
                              <div className="meal-entry-sub tabular">
                                {entry.grams} г · Б {Math.round(entry.protein)} · Ж{' '}
                                {Math.round(entry.fat)} · В {Math.round(entry.carbs)}
                              </div>
                            </div>

                            <div className="meal-entry-right">
                              {isEditing ? (
                                <form
                                  className="inline-kcal-editor"
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    commitEditEntry(meal.id, entry.id);
                                  }}
                                >
                                  <input
                                    type="number"
                                    min={0}
                                    max={10000}
                                    className="inline-kcal-input tabular"
                                    aria-label="Нова кількість калорій"
                                    value={editingKcal}
                                    onChange={(e) => setEditingKcal(e.target.value)}
                                    autoFocus
                                  />
                                  <button
                                    type="submit"
                                    className="inline-kcal-btn save"
                                    aria-label="Зберегти калорії"
                                  >
                                    <Check size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    className="inline-kcal-btn"
                                    aria-label="Скасувати"
                                    onClick={cancelEditEntry}
                                  >
                                    <X size={14} />
                                  </button>
                                </form>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    className="kcal-edit-pill tabular"
                                    title="Натисніть, щоб змінити калорії"
                                    aria-label={`Редагувати калорії для ${entry.name}`}
                                    onClick={() => startEditEntry(meal.id, entry)}
                                  >
                                    <span>{Math.round(entry.calories)}</span>
                                    <Pencil size={11} style={{ opacity: 0.65 }} />
                                  </button>
                                  <button
                                    type="button"
                                    className="icon-delete-btn"
                                    aria-label={`Видалити ${entry.name}`}
                                    onClick={() => onDeleteEntry(meal.id, entry.id)}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        </div>

        {/* SECONDARY COLUMN (compact on mobile, right sidebar on desktop) */}
        <aside className="stack">
          {/* Compact Garmin Activity Card */}
          <section className="card compact-widget-card" aria-label="Активність Garmin">
            <div className="meal-card-header">
              <div className="meal-title-wrap">
                <div className="meal-icon-minimal garmin">
                  <Flame size={17} strokeWidth={1.9} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <h2 className="meal-name">Активність · Garmin</h2>
                  <div className="meal-meta tabular">
                    {burned > 0 ? (
                      <>
                        <span style={{ color: 'var(--garmin-accent)', fontWeight: 700 }}>
                          +{burned} ккал
                        </span>
                        {dayData.garminSteps > 0 && (
                          <span> · {dayData.garminSteps.toLocaleString('uk-UA')} кроків</span>
                        )}
                      </>
                    ) : (
                      <span>Немає активності за цей день</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="meal-actions">
                {garminConfig.apiKey && (
                  <button
                    id="quick-garmin-sync-btn"
                    type="button"
                    className="meal-cam-btn"
                    title="Оновити дані з Garmin"
                    aria-label="Синхронізувати Garmin"
                    disabled={garminSyncing}
                    onClick={onQuickGarminSync}
                  >
                    <RefreshCw size={14} className={garminSyncing ? 'spin' : ''} />
                  </button>
                )}
                <button
                  id="add-workout-garmin-btn"
                  type="button"
                  className="meal-add-btn"
                  title="Налаштування Garmin / додати тренування"
                  aria-label="Відкрити Garmin Connect"
                  onClick={onOpenGarmin}
                >
                  <Plus size={17} />
                </button>
              </div>
            </div>

            {calorieMode === 'workouts' && (dayData.garminActiveCalories || 0) > 0 && onUpdateProfileFlags && (
              <div className="meal-items-minimal">
                <div className="meal-entry-minimal">
                  <div className="meal-entry-info">
                    <div className="meal-entry-title">
                      <span>Денна активність Garmin</span>
                    </div>
                    <div className="meal-entry-sub tabular">
                      {Math.round(dayData.garminActiveCalories)} ккал (не в ліміті)
                    </div>
                  </div>
                  <button
                    type="button"
                    className="minimal-today-chip"
                    onClick={() =>
                      onUpdateProfileFlags({
                        garminCalorieMode: 'all_active',
                        garminModeManual: true,
                      })
                    }
                  >
                    Додати
                  </button>
                </div>
              </div>
            )}

            {workouts.length > 0 && (
              <div className="meal-items-minimal">
                {workouts.map((w) => (
                  <div key={w.id} className="meal-entry-minimal">
                    <div className="meal-entry-info">
                      <div className="meal-entry-title">
                        <Watch size={13} color="var(--garmin-accent)" style={{ flexShrink: 0 }} />
                        <span>{w.name}</span>
                      </div>
                      {(w.minutes > 0 || w.distanceKm > 0 || w.avgHr > 0) && (
                        <div className="meal-entry-sub tabular">
                          {[
                            w.minutes > 0 ? `${w.minutes} хв` : '',
                            w.distanceKm > 0 ? `${w.distanceKm} км` : '',
                            w.avgHr > 0 ? `${w.avgHr} уд/хв` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                    </div>

                    <div className="meal-entry-right">
                      <span
                        className="meal-entry-kcal tabular"
                        style={{ color: 'var(--garmin-accent)' }}
                      >
                        +{Math.round(w.calories)}
                      </span>
                      <button
                        type="button"
                        className="icon-delete-btn"
                        aria-label={`Видалити тренування ${w.name}`}
                        onClick={() => onDeleteWorkout(w.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Ultra-clean Compact Water Tracker */}
          <section className="card compact-widget-card" aria-label="Трекер води">
            <div className="meal-card-header">
              <div className="meal-title-wrap">
                <div className="meal-icon-minimal water">
                  <Droplets size={17} strokeWidth={1.8} />
                </div>
                <div>
                  <h2 className="meal-name">Вода</h2>
                  <div className="meal-meta tabular">
                    {(waterMl / 1000).toFixed(2)} / {(plan.waterMl / 1000).toFixed(2)} л
                  </div>
                </div>
              </div>

              <div className="meal-actions">
                <button
                  id="water-minus-btn"
                  type="button"
                  className="meal-cam-btn"
                  aria-label="Мінус 250 мл"
                  onClick={() => onChangeWater(Math.max(0, waterMl - 250))}
                >
                  <Minus size={15} />
                </button>
                <button
                  id="water-plus-btn"
                  type="button"
                  className="meal-add-btn water"
                  aria-label="Плюс 250 мл"
                  onClick={() => onChangeWater(waterMl + 250)}
                >
                  <Plus size={17} />
                </button>
              </div>
            </div>

            <div className="water-slim-track" style={{ marginTop: 12 }}>
              <div className="water-slim-fill" style={{ width: `${waterPct}%` }} />
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
