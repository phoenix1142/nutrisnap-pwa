import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Camera,
  Trash2,
  Droplets,
  Sunrise,
  Sun,
  Moon,
  Apple,
  Sparkles,
  SlidersHorizontal,
  Minus,
  Flame,
  Watch,
  RefreshCw,
  Footprints,
  Heart,
  Clock,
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
  if (type === 'sunrise') return <Sunrise size={20} />;
  if (type === 'sun') return <Sun size={20} />;
  if (type === 'moon') return <Moon size={20} />;
  return <Apple size={20} />;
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
  onOpenAddFood,
  onOpenScanner,
  onOpenGarmin,
  onQuickGarminSync,
  onDeleteEntry,
  onDeleteWorkout,
  onChangeWater,
  onGoProfile,
  onUpdateProfileFlags,
}) {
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

  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * (1 - pct);
  const ringColor = isOver ? '#dc2626' : pct > 0.9 ? '#f59e0b' : '#22c55e';

  // Build 7-day strip centered around today / selected date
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

  const filledGlasses = Math.round((dayData.waterMl || 0) / 250);
  const totalGlasses = Math.max(plan.waterGlasses, filledGlasses);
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
    <div className="stack">
      <div className="page-title-row">
        <div>
          <h1 className="page-h1">Щоденник харчування</h1>
          <p className="page-subtitle tabular">
            Ціль: <strong>{plan.goalObj.shortLabel}</strong> · Ліміт:{' '}
            <strong>{effectiveLimit} ккал</strong>
            {addBurned && burned > 0 && (
              <span style={{ color: 'var(--garmin-accent)', fontWeight: 700 }}>
                {' '}
                ({baseLimit} + {burned} 🔥)
              </span>
            )}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            id="diary-garmin-btn"
            type="button"
            className="icon-pill-btn"
            onClick={onOpenGarmin}
          >
            <Watch size={15} color="var(--garmin-accent)" />
            Garmin Connect
          </button>
          <button
            id="diary-edit-goal-btn"
            type="button"
            className="icon-pill-btn"
            onClick={onGoProfile}
          >
            <SlidersHorizontal size={15} />
            Норма
          </button>
        </div>
      </div>

      {keyExpiry?.shouldRemind && (
        <div
          id="garmin-expiry-reminder-banner"
          className={`garmin-expiry-banner ${keyExpiry.daysLeft <= 0 ? 'expired' : 'warning'}`}
          role="alert"
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <Clock size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ fontSize: '0.84rem', lineHeight: 1.4 }}>
              <strong>
                {keyExpiry.daysLeft < 0
                  ? 'Термін дії ключа Garmin Connect закінчився'
                  : keyExpiry.daysLeft === 0
                  ? 'Ключ Garmin Connect закінчується сьогодні!'
                  : `Ключ Garmin Connect закінчується через ${keyExpiry.daysLeft} дн.`}
              </strong>
              <div>
                {keyExpiry.daysLeft <= 0
                  ? `Діяв до ${keyExpiry.formattedExpiresAt}. Створіть новий безкоштовний ключ у Garmin Connect, щоб калорії знову підтягувались.`
                  : `Діє до ${keyExpiry.formattedExpiresAt}. Оновіть безкоштовний API-ключ заздалегідь, щоб синхронізація не зупинилась.`}
              </div>
            </div>
          </div>
          <button
            id="garmin-renew-key-btn"
            type="button"
            className="btn btn-primary btn-sm"
            style={{ flexShrink: 0 }}
            onClick={onOpenGarmin}
          >
            Оновити ключ
          </button>
        </div>
      )}

      {!profile.onboardingDone && (
        <div className="onboarding-banner">
          <div className="onboarding-banner-text">
            <h3>Розрахуйте вашу точну денну норму калорій</h3>
            <p>
              Вкажіть свій зріст, вагу, вік і рівень активності — додаток автоматично
              вирахує ваш ліміт ккал, БЖВ та норму води.
            </p>
          </div>
          <button
            id="onboarding-calc-btn"
            type="button"
            className="btn btn-primary btn-sm"
            onClick={onGoProfile}
          >
            Розрахувати норму
          </button>
        </div>
      )}

      <div className="diary-grid">
        {/* LEFT COLUMN: Date Strip + Hero Ring + Meals + Garmin Activity */}
        <div className="stack">
          {/* Date Strip */}
          <section className="card date-strip-card" aria-label="Вибір дати">
            <div className="date-nav-row">
              <button
                id="prev-day-btn"
                type="button"
                className="date-arrow-btn"
                aria-label="Попередній день"
                onClick={() => onSelectDate(shiftDateKey(selectedDate, -1))}
              >
                <ChevronLeft size={18} />
              </button>

              <div className="date-current-label">
                <span>{formatReadableDate(selectedDate)}</span>
                {selectedDate !== todayKey && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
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
                <ChevronRight size={18} />
              </button>
            </div>

            <div className="week-pills">
              {weekDates.map((dk) => {
                const dayObj = allDays[dk];
                const hasEntries =
                  dayObj &&
                  (MEAL_TYPES.some((m) => (dayObj.meals?.[m.id] || []).length > 0) ||
                    (dayObj.workouts || []).length > 0);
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

          {/* Yazio Hero Calorie Summary (Eaten | Remaining Ring | Burned Garmin) */}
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
                  <span className="ring-sub-unit tabular">з {effectiveLimit} ккал</span>
                </div>
              </div>

              <button
                id="hero-burned-btn"
                type="button"
                className="hero-side-stat hero-burned-btn"
                onClick={onOpenGarmin}
                title="Додати або синхронізувати спалені калорії з Garmin Connect"
              >
                <span className="hero-side-val tabular" style={{ color: burned > 0 ? 'var(--garmin-accent)' : 'var(--ink-primary)' }}>
                  {burned > 0 ? `+${burned}` : '0'}
                </span>
                <span className="hero-side-lbl" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 3 }}>
                  <Flame size={12} color="var(--garmin-accent)" /> Спалено
                </span>
              </button>
            </div>

            {addBurned && burned > 0 && (
              <div className="burned-bonus-strip tabular">
                <Flame size={14} />
                <span>
                  Денний ліміт збільшено на <strong>+{burned} ккал</strong> завдяки активності ({baseLimit} + {burned} = <strong>{effectiveLimit} ккал</strong>)
                </span>
              </div>
            )}

            <div className="macros-row">
              {macros.map((m) => {
                const fillPct = Math.min(100, m.target > 0 ? (m.val / m.target) * 100 : 0);
                return (
                  <div key={m.key} className="macro-col">
                    <div className="macro-head">
                      <span className="macro-name">{m.label}</span>
                    </div>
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

          {/* Garmin Connect & Activity Card */}
          <section className="card meal-card garmin-activity-card" aria-label="Активність Garmin">
            <div className="meal-card-header">
              <div className="meal-title-wrap">
                <div className="meal-icon-box garmin">
                  <Flame size={20} />
                </div>
                <div>
                  <h2 className="meal-name">Активність · Garmin Connect</h2>
                  <div className="meal-meta tabular">
                    {burned > 0 ? (
                      <>
                        <strong style={{ color: 'var(--garmin-accent)' }}>+{burned} ккал</strong>{' '}
                        {addBurned ? 'додано до ліміту' : 'спалено'}
                      </>
                    ) : (
                      <span>Синхронізуйте тренування, щоб додати ккал до ліміту</span>
                    )}
                    {dayData.garminSteps > 0 && (
                      <span> · 👟 {dayData.garminSteps.toLocaleString('uk-UA')} кроків</span>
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
                    title="Оновити дані з Garmin Connect"
                    aria-label="Синхронізувати Garmin"
                    disabled={garminSyncing}
                    onClick={onQuickGarminSync}
                  >
                    <RefreshCw size={16} className={garminSyncing ? 'spin' : ''} />
                  </button>
                )}
                <button
                  id="add-workout-garmin-btn"
                  type="button"
                  className="meal-add-btn"
                  title="Garmin Connect / Додати тренування"
                  aria-label="Відкрити Garmin Connect"
                  onClick={onOpenGarmin}
                >
                  <Plus size={19} />
                </button>
              </div>
            </div>

            {(workouts.length > 0 || (dayData.garminActiveCalories || 0) > 0) && (
              <div className="meal-items-list">
                {(dayData.garminActiveCalories || 0) > 0 && (
                  <div className="meal-entry-row">
                    <div className="meal-entry-left">
                      <div className="workout-thumb-badge">
                        <Footprints size={17} />
                      </div>
                      <div className="meal-entry-info">
                        <div className="meal-entry-title">
                          <span>Активна енергія дня</span>
                          <span className="garmin-mini-badge">Garmin</span>
                        </div>
                        <div className="meal-entry-sub tabular">
                          {dayData.garminSteps > 0
                            ? `${dayData.garminSteps.toLocaleString('uk-UA')} кроків`
                            : 'Уся активність із годинника Garmin'}
                          {calorieMode === 'workouts' && ' · не додається в режимі «Тільки тренування»'}
                        </div>
                      </div>
                    </div>

                    <div className="meal-entry-right">
                      {calorieMode === 'workouts' && onUpdateProfileFlags ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '4px 9px', fontSize: '0.72rem' }}
                          onClick={() =>
                            onUpdateProfileFlags({
                              garminCalorieMode: 'all_active',
                              garminModeManual: true,
                            })
                          }
                        >
                          +{Math.round(dayData.garminActiveCalories)} до ліміту
                        </button>
                      ) : (
                        <span
                          className="meal-entry-kcal tabular"
                          style={{ color: 'var(--garmin-accent)' }}
                        >
                          +{Math.round(dayData.garminActiveCalories)} ккал
                        </span>
                      )}
                    </div>
                  </div>
                )}
                {workouts.map((w) => (
                  <div key={w.id} className="meal-entry-row">
                    <div className="meal-entry-left">
                      <div className="workout-thumb-badge">
                        <Watch size={17} />
                      </div>
                      <div className="meal-entry-info">
                        <div className="meal-entry-title">
                          <span>{w.name}</span>
                          {w.source !== 'manual' && (
                            <span className="garmin-mini-badge">Garmin</span>
                          )}
                        </div>
                        <div className="meal-entry-sub tabular">
                          {w.minutes > 0 && `${w.minutes} хв`}
                          {w.distanceKm > 0 && ` · ${w.distanceKm} км`}
                          {w.avgHr > 0 && ` · ♥ ${w.avgHr} уд/хв`}
                        </div>
                      </div>
                    </div>

                    <div className="meal-entry-right">
                      <span
                        className="meal-entry-kcal tabular"
                        style={{ color: 'var(--garmin-accent)' }}
                      >
                        +{Math.round(w.calories)} ккал
                      </span>
                      <button
                        type="button"
                        className="icon-delete-btn"
                        aria-label={`Видалити тренування ${w.name}`}
                        onClick={() => onDeleteWorkout(w.id)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Meal Sections */}
          {MEAL_TYPES.map((meal) => {
            const items = dayData.meals[meal.id] || [];
            const mealSum = sumEntries(items);
            const recommended = Math.round(effectiveLimit * meal.share);

            return (
              <section key={meal.id} className="card meal-card">
                <div className="meal-card-header">
                  <div className="meal-title-wrap">
                    <div className={`meal-icon-box ${meal.id}`}>
                      <MealIcon type={meal.icon} />
                    </div>
                    <div>
                      <h2 className="meal-name">{meal.label}</h2>
                      <div className="meal-meta tabular">
                        <strong>{Math.round(mealSum.calories)}</strong> / ~{recommended} ккал
                        {items.length > 0 && (
                          <span>
                            {' '}
                            · Б {Math.round(mealSum.protein)} · Ж {Math.round(mealSum.fat)} · В{' '}
                            {Math.round(mealSum.carbs)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="meal-actions">
                    <button
                      id={`scan-${meal.id}-btn`}
                      type="button"
                      className="meal-cam-btn"
                      title={`Сфотографувати ${meal.label.toLowerCase()}`}
                      aria-label={`ШІ-скан для ${meal.label}`}
                      onClick={() => onOpenScanner(meal.id)}
                    >
                      <Camera size={17} />
                    </button>
                    <button
                      id={`add-${meal.id}-btn`}
                      type="button"
                      className="meal-add-btn"
                      title={`Додати страву у ${meal.label.toLowerCase()}`}
                      aria-label={`Додати страву у ${meal.label}`}
                      onClick={() => onOpenAddFood(meal.id)}
                    >
                      <Plus size={19} />
                    </button>
                  </div>
                </div>

                {items.length > 0 && (
                  <div className="meal-items-list">
                    {items.map((entry) => (
                      <div key={entry.id} className="meal-entry-row">
                        <div className="meal-entry-left">
                          {entry.image && (
                            <img
                              src={entry.image}
                              alt={entry.name}
                              className="meal-entry-thumb"
                            />
                          )}
                          <div className="meal-entry-info">
                            <div className="meal-entry-title">
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {entry.name}
                              </span>
                              {entry.source === 'ai' && (
                                <span className="ai-mini-badge">ШІ</span>
                              )}
                            </div>
                            <div className="meal-entry-sub tabular">
                              {entry.grams} г · Б {Math.round(entry.protein)}г · Ж{' '}
                              {Math.round(entry.fat)}г · В {Math.round(entry.carbs)}г
                            </div>
                          </div>
                        </div>

                        <div className="meal-entry-right">
                          <span className="meal-entry-kcal tabular">
                            {Math.round(entry.calories)} ккал
                          </span>
                          <button
                            type="button"
                            className="icon-delete-btn"
                            aria-label={`Видалити ${entry.name}`}
                            onClick={() => onDeleteEntry(meal.id, entry.id)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>

        {/* RIGHT COLUMN: Quick AI Card + Water Tracker + Daily Plan Summary */}
        <aside className="stack">
          <div className="card quick-ai-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <Sparkles size={18} color="#4ade80" />
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#86efac', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                ШІ-розпізнавання їжі
              </span>
            </div>
            <h3>Сфотографуй страву — отримай калорії та БЖВ</h3>
            <p>
              Наведи камеру або завантаж фото тарілки: ШІ визначить страву, інгредієнти,
              орієнтовну вагу порції та калорійність за секунди.
            </p>
            <button
              id="quick-ai-scan-btn"
              type="button"
              className="btn btn-white"
              style={{ width: '100%' }}
              onClick={() => onOpenScanner('lunch')}
            >
              <Camera size={18} />
              Відкрити ШІ-сканер фото
            </button>
          </div>

          {/* Water Tracker */}
          <section className="card water-card" aria-label="Трекер води">
            <div className="water-head">
              <div className="water-title-row">
                <div className="water-icon">
                  <Droplets size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1rem', fontWeight: 800 }}>
                    Водний баланс
                  </h3>
                  <div className="meal-meta tabular">
                    <strong>{((dayData.waterMl || 0) / 1000).toFixed(2)} л</strong> /{' '}
                    {(plan.waterMl / 1000).toFixed(2)} л
                  </div>
                </div>
              </div>
              <span
                className="tabular"
                style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--water)' }}
              >
                {Math.min(100, Math.round(((dayData.waterMl || 0) / plan.waterMl) * 100))}%
              </span>
            </div>

            <div className="water-glasses-grid">
              {Array.from({ length: totalGlasses }).map((_, idx) => {
                const isFilled = idx < filledGlasses;
                return (
                  <button
                    key={idx}
                    type="button"
                    className={`water-glass-btn ${isFilled ? 'filled' : ''}`}
                    title={`${(idx + 1) * 250} мл`}
                    aria-label={`Склянка ${idx + 1}`}
                    onClick={() => {
                      const nextGlasses = isFilled && idx === filledGlasses - 1 ? idx : idx + 1;
                      onChangeWater(nextGlasses * 250);
                    }}
                  >
                    <span className="water-glass-fill" />
                  </button>
                );
              })}
            </div>

            <div className="water-controls">
              <button
                id="water-minus-btn"
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ flex: 1 }}
                onClick={() => onChangeWater(Math.max(0, (dayData.waterMl || 0) - 250))}
              >
                <Minus size={15} /> 250 мл
              </button>
              <button
                id="water-plus-btn"
                type="button"
                className="btn btn-primary btn-sm"
                style={{ flex: 1 }}
                onClick={() => onChangeWater((dayData.waterMl || 0) + 250)}
              >
                <Plus size={15} /> 250 мл
              </button>
            </div>
          </section>

          {/* Compact Daily Plan Card */}
          <section className="card" style={{ padding: '18px 20px' }}>
            <h3 style={{ margin: '0 0 10px', fontFamily: 'var(--font-display)', fontSize: '0.98rem', fontWeight: 800 }}>
              Твої параметри норми
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="macro-box">
                <div className="macro-box-val tabular">{plan.bmr}</div>
                <div className="macro-box-lbl">Базовий обмін (BMR)</div>
              </div>
              <div className="macro-box">
                <div className="macro-box-val tabular">{plan.tdee}</div>
                <div className="macro-box-lbl">Витрата/день (TDEE)</div>
              </div>
              <div className="macro-box">
                <div className="macro-box-val tabular">{plan.bmi}</div>
                <div className="macro-box-lbl">ІМТ ({plan.bmiCategory})</div>
              </div>
              <div className="macro-box">
                <div className="macro-box-val tabular">{profile.weight} кг</div>
                <div className="macro-box-lbl">Ціль: {profile.targetWeight} кг</div>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
