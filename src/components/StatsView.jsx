import React, { useMemo, useState } from 'react';
import { Flame, TrendingDown, Scale, Watch, Plus } from 'lucide-react';
import {
  MEAL_TYPES,
  formatDateKey,
  getShortWeekday,
  shiftDateKey,
  sumEntries,
} from '../utils/nutrition.js';
import { getDayBurnedCalories } from '../utils/garminSync.js';

export default function StatsView({ days, weightLog, profile, plan, onLogWeight }) {
  const [newWeight, setNewWeight] = useState(String(profile.weight || 75));
  const todayKey = formatDateKey(new Date());
  const addBurned = profile.addBurnedToLimit !== false;
  const calorieMode = profile.garminCalorieMode || 'all_active';

  const last7Days = useMemo(() => {
    const arr = [];
    for (let i = 6; i >= 0; i -= 1) {
      const dk = shiftDateKey(todayKey, -i);
      const dayObj = days[dk];
      const all = dayObj
        ? MEAL_TYPES.flatMap((m) => dayObj.meals?.[m.id] || [])
        : [];
      const sum = sumEntries(all);
      const burned = getDayBurnedCalories(dayObj, calorieMode);
      arr.push({
        dateKey: dk,
        weekday: getShortWeekday(dk),
        dayNum: Number(dk.split('-')[2]),
        calories: Math.round(sum.calories),
        burned,
        effectiveLimit: addBurned ? plan.dailyCalories + burned : plan.dailyCalories,
        protein: Math.round(sum.protein),
        fat: Math.round(sum.fat),
        carbs: Math.round(sum.carbs),
        waterMl: dayObj?.waterMl || 0,
      });
    }
    return arr;
  }, [days, todayKey, addBurned, calorieMode, plan.dailyCalories]);

  const activeDays = last7Days.filter((d) => d.calories > 0);
  const avgCalories = activeDays.length
    ? Math.round(activeDays.reduce((s, d) => s + d.calories, 0) / activeDays.length)
    : 0;
  const totalBurnedWeek = last7Days.reduce((s, d) => s + d.burned, 0);
  const avgProtein = activeDays.length
    ? Math.round(activeDays.reduce((s, d) => s + d.protein, 0) / activeDays.length)
    : 0;
  const avgFat = activeDays.length
    ? Math.round(activeDays.reduce((s, d) => s + d.fat, 0) / activeDays.length)
    : 0;
  const avgCarbs = activeDays.length
    ? Math.round(activeDays.reduce((s, d) => s + d.carbs, 0) / activeDays.length)
    : 0;

  const daysWithinLimit = activeDays.filter(
    (d) => d.calories <= d.effectiveLimit * 1.05
  ).length;

  const maxChartKcal = Math.max(
    plan.dailyCalories * 1.2,
    ...last7Days.map((d) => d.calories),
    1500
  );

  // Weight chart geometry
  const sortedWeights = useMemo(() => {
    return [...(weightLog || [])].sort((a, b) => a.date.localeCompare(b.date)).slice(-10);
  }, [weightLog]);

  const minW = Math.min(
    profile.targetWeight || 70,
    ...sortedWeights.map((w) => w.weight),
    (profile.weight || 75) - 2
  ) - 1;
  const maxW = Math.max(
    profile.targetWeight || 70,
    ...sortedWeights.map((w) => w.weight),
    (profile.weight || 75) + 2
  ) + 1;
  const wRange = Math.max(1, maxW - minW);

  const weightPoints = sortedWeights.map((pt, i) => {
    const x = sortedWeights.length === 1 ? 160 : 28 + (i / (sortedWeights.length - 1)) * 284;
    const y = 140 - ((pt.weight - minW) / wRange) * 112;
    return { ...pt, x, y };
  });

  const targetY = 140 - ((profile.targetWeight - minW) / wRange) * 112;

  const handleWeightSubmit = (e) => {
    e.preventDefault();
    const val = Number(newWeight);
    if (!val || val < 30 || val > 250) return;
    onLogWeight(todayKey, Number(val.toFixed(1)));
  };

  const totalMacroGrams = Math.max(1, avgProtein + avgFat + avgCarbs);
  const pPct = Math.round((avgProtein / totalMacroGrams) * 100);
  const fPct = Math.round((avgFat / totalMacroGrams) * 100);
  const cPct = Math.max(0, 100 - pPct - fPct);

  return (
    <div className="stack">
      <div className="page-title-row">
        <div>
          <h1 className="page-h1">Статистика та прогрес</h1>
          <p className="page-subtitle">Динаміка калорій, тренувань Garmin, БЖВ і ваги за 7 днів</p>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="kpi-strip">
        <div className="card kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="kpi-label">Середнє за 7 днів</span>
            <Flame size={17} color="#22c55e" />
          </div>
          <div className="kpi-val tabular">{avgCalories} ккал</div>
          <div className="kpi-sub">Базова норма: {plan.dailyCalories} ккал</div>
        </div>

        <div className="card kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="kpi-label">Спалено (Garmin)</span>
            <Watch size={17} color="var(--garmin-accent)" />
          </div>
          <div className="kpi-val tabular" style={{ color: totalBurnedWeek > 0 ? 'var(--garmin-accent)' : undefined }}>
            +{totalBurnedWeek} ккал
          </div>
          <div className="kpi-sub">За останні 7 днів</div>
        </div>

        <div className="card kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="kpi-label">Днів у межах ліміту</span>
            <TrendingDown size={17} color="#0ea5e9" />
          </div>
          <div className="kpi-val tabular">
            {daysWithinLimit} / {activeDays.length || 0}
          </div>
          <div className="kpi-sub">З урахуванням активності</div>
        </div>

        <div className="card kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="kpi-label">Поточна вага</span>
            <Scale size={17} color="#f59e0b" />
          </div>
          <div className="kpi-val tabular">{profile.weight} кг</div>
          <div className="kpi-sub">
            До цілі: {Math.abs(profile.weight - profile.targetWeight).toFixed(1)} кг
          </div>
        </div>
      </div>

      <div className="stats-grid">
        {/* 7-day Calorie Bar Chart */}
        <section className="card chart-card">
          <h3>Калорії за тиждень</h3>
          <p className="chart-sub">Пунктирна лінія — ваша денна норма ({plan.dailyCalories} ккал)</p>

          <svg viewBox="0 0 340 190" style={{ width: '100%', height: 'auto', overflow: 'visible' }}>
            {/* Limit Dashed Line */}
            {(() => {
              const limitY = 152 - (plan.dailyCalories / maxChartKcal) * 124;
              return (
                <g>
                  <line
                    x1="12"
                    x2="328"
                    y1={limitY}
                    y2={limitY}
                    stroke="var(--brand)"
                    strokeWidth="1.5"
                    strokeDasharray="5 4"
                    opacity="0.75"
                  />
                  <text
                    x="328"
                    y={limitY - 5}
                    textAnchor="end"
                    fontSize="10"
                    fontWeight="700"
                    fill="var(--brand-deep)"
                  >
                    Норма {plan.dailyCalories}
                  </text>
                </g>
              );
            })()}

            {last7Days.map((d, idx) => {
              const barW = 28;
              const x = 18 + idx * 45;
              const h = Math.max(4, (d.calories / maxChartKcal) * 124);
              const y = 152 - h;
              const isOver = d.calories > plan.dailyCalories * 1.03;
              const fill =
                d.calories === 0
                  ? 'var(--chart-empty)'
                  : isOver
                  ? 'var(--macro-fat)'
                  : 'var(--brand-bright)';
              return (
                <g key={d.dateKey}>
                  <rect x={x} y={y} width={barW} height={h} rx="8" fill={fill} />
                  {d.calories > 0 && (
                    <text
                      x={x + barW / 2}
                      y={y - 5}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="700"
                      fill="var(--ink-secondary)"
                    >
                      {d.calories}
                    </text>
                  )}
                  <text
                    x={x + barW / 2}
                    y="170"
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight="700"
                    fill="var(--ink-primary)"
                  >
                    {d.weekday}
                  </text>
                  <text
                    x={x + barW / 2}
                    y="183"
                    textAnchor="middle"
                    fontSize="9.5"
                    fill="var(--ink-muted)"
                  >
                    {d.dayNum}
                  </text>
                </g>
              );
            })}
          </svg>
        </section>

        {/* Weight Dynamics Chart + Quick Log */}
        <section className="card chart-card">
          <h3>Динаміка ваги</h3>
          <p className="chart-sub">
            Поточна: {profile.weight} кг · Ціль: {profile.targetWeight} кг
            {plan.estimatedWeeks ? ` (~${plan.estimatedWeeks} тиж.)` : ''}
          </p>

          <svg viewBox="0 0 340 165" style={{ width: '100%', height: 'auto', overflow: 'visible' }}>
            {/* Target weight line */}
            <line
              x1="20"
              x2="322"
              y1={targetY}
              y2={targetY}
              stroke="var(--macro-protein)"
              strokeWidth="1.5"
              strokeDasharray="4 4"
              opacity="0.75"
            />
            <text x="322" y={targetY - 5} textAnchor="end" fontSize="10" fontWeight="700" fill="var(--macro-protein)">
              Ціль {profile.targetWeight} кг
            </text>

            {weightPoints.length > 1 && (
              <polyline
                fill="none"
                stroke="var(--brand)"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={weightPoints.map((p) => `${p.x},${p.y}`).join(' ')}
              />
            )}

            {weightPoints.map((p) => (
              <g key={p.date}>
                <circle cx={p.x} cy={p.y} r="5" fill="var(--bg-card)" stroke="var(--brand)" strokeWidth="2.8" />
                <text
                  x={p.x}
                  y={p.y - 9}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="var(--ink-primary)"
                >
                  {p.weight}
                </text>
                <text x={p.x} y="158" textAnchor="middle" fontSize="9.5" fill="var(--ink-muted)">
                  {p.date.slice(5).replace('-', '.')}
                </text>
              </g>
            ))}
          </svg>

          <form
            onSubmit={handleWeightSubmit}
            style={{ display: 'flex', gap: 8, marginTop: 14, alignItems: 'center' }}
          >
            <input
              id="log-weight-input"
              type="number"
              step="0.1"
              min="30"
              max="250"
              className="text-input tabular"
              style={{ flex: 1 }}
              value={newWeight}
              onChange={(e) => setNewWeight(e.target.value)}
              aria-label="Записати поточну вагу (кг)"
            />
            <button id="log-weight-btn" type="submit" className="btn btn-primary btn-sm">
              <Plus size={15} /> Записати вагу
            </button>
          </form>
        </section>
      </div>

      {/* Macro Balance Summary */}
      <section className="card chart-card">
        <h3>Середній баланс БЖВ за тиждень</h3>
        <p className="chart-sub">
          Середньодобове споживання за активні дні ({activeDays.length} дн.)
        </p>

        <div
          style={{
            display: 'flex',
            height: 14,
            borderRadius: 999,
            overflow: 'hidden',
            background: 'var(--bg-subtle)',
            marginBottom: 16,
          }}
        >
          <div style={{ width: `${cPct}%`, background: 'var(--macro-carbs)' }} />
          <div style={{ width: `${pPct}%`, background: 'var(--macro-protein)' }} />
          <div style={{ width: `${fPct}%`, background: 'var(--macro-fat)' }} />
        </div>

        <div className="macros-row" style={{ marginTop: 0, paddingTop: 0, borderTop: 'none' }}>
          <div className="macro-box">
            <div className="macro-box-val tabular" style={{ color: 'var(--macro-carbs)' }}>
              {avgCarbs} г ({cPct}%)
            </div>
            <div className="macro-box-lbl">Вуглеводи · ціль {plan.carbsGrams} г</div>
          </div>
          <div className="macro-box">
            <div className="macro-box-val tabular" style={{ color: 'var(--macro-protein)' }}>
              {avgProtein} г ({pPct}%)
            </div>
            <div className="macro-box-lbl">Білки · ціль {plan.proteinGrams} г</div>
          </div>
          <div className="macro-box">
            <div className="macro-box-val tabular" style={{ color: 'var(--macro-fat)' }}>
              {avgFat} г ({fPct}%)
            </div>
            <div className="macro-box-lbl">Жири · ціль {plan.fatGrams} г</div>
          </div>
        </div>
      </section>
    </div>
  );
}
