import React, { useState } from 'react';
import {
  Calculator,
  Check,
  KeyRound,
  Download,
  Upload,
  Smartphone,
  ExternalLink,
  ShieldCheck,
  Moon,
  Sun,
  Watch,
} from 'lucide-react';
import {
  ACTIVITY_LEVELS,
  GOAL_OPTIONS,
  MACRO_PRESETS,
  calculateNutritionPlan,
} from '../utils/nutrition.js';
import { getGarminKeyExpiryInfo } from '../utils/garminSync.js';

export default function ProfileView({
  profile,
  onSaveProfile,
  theme,
  onChangeTheme,
  garminConfig,
  onOpenGarmin,
  geminiApiKey,
  serverGeminiConfigured,
  onSaveApiKey,
  onExportBackup,
  onImportBackup,
  deferredInstallPrompt,
  onInstallPwa,
}) {
  const [draft, setDraft] = useState({ ...profile });
  const [apiKeyInput, setApiKeyInput] = useState(geminiApiKey || '');
  const [savedNotice, setSavedNotice] = useState(false);

  const previewPlan = calculateNutritionPlan(draft);
  const garminKeyExpiry = getGarminKeyExpiryInfo(garminConfig);

  const bmiMarkerPct = Math.min(96, Math.max(4, ((previewPlan.bmi - 15) / (36 - 15)) * 100));

  const updateField = (key, value) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSaveProfile({ ...draft, onboardingDone: true });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleImportFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      onImportBackup(String(reader.result || ''));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="stack">
      <div className="page-title-row">
        <div>
          <h1 className="page-h1">Профіль та калькулятор норми</h1>
          <p className="page-subtitle">
            Автоматичний розрахунок денного ліміту калорій (Міффлін — Сан-Жеор) та налаштування ШІ
          </p>
        </div>
      </div>

      <div className="profile-grid">
        {/* LEFT: Anthropometry & Goal Calculator Form */}
        <form className="card stack" style={{ padding: 22 }} onSubmit={handleSubmit}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Calculator size={20} color="var(--brand)" />
            <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.1rem', fontWeight: 800 }}>
              Ваші параметри тіла
            </h2>
          </div>

          <div className="field-group">
            <span className="field-label">Стать</span>
            <div className="segment-group">
              <button
                type="button"
                className={`segment-btn ${draft.gender === 'male' ? 'active' : ''}`}
                onClick={() => updateField('gender', 'male')}
              >
                Чоловік
              </button>
              <button
                type="button"
                className={`segment-btn ${draft.gender === 'female' ? 'active' : ''}`}
                onClick={() => updateField('gender', 'female')}
              >
                Жінка
              </button>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="profile-age">
                Вік (років)
              </label>
              <input
                id="profile-age"
                type="number"
                min={14}
                max={100}
                className="text-input tabular"
                value={draft.age}
                onChange={(e) => updateField('age', Number(e.target.value))}
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="profile-height">
                Зріст (см)
              </label>
              <input
                id="profile-height"
                type="number"
                min={120}
                max={230}
                className="text-input tabular"
                value={draft.height}
                onChange={(e) => updateField('height', Number(e.target.value))}
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="profile-weight">
                Поточна вага (кг)
              </label>
              <input
                id="profile-weight"
                type="number"
                step="0.1"
                min={30}
                max={250}
                className="text-input tabular"
                value={draft.weight}
                onChange={(e) => updateField('weight', Number(e.target.value))}
                required
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="profile-target-weight">
                Цільова вага (кг)
              </label>
              <input
                id="profile-target-weight"
                type="number"
                step="0.1"
                min={30}
                max={250}
                className="text-input tabular"
                value={draft.targetWeight}
                onChange={(e) => updateField('targetWeight', Number(e.target.value))}
                required
              />
            </div>
          </div>

          <div className="field-group">
            <span className="field-label">Рівень фізичної активності</span>
            <div className="option-cards-list">
              {ACTIVITY_LEVELS.map((lvl) => (
                <button
                  key={lvl.id}
                  type="button"
                  className={`option-card-btn ${draft.activityLevel === lvl.id ? 'active' : ''}`}
                  onClick={() => updateField('activityLevel', lvl.id)}
                >
                  <div className="option-card-title">{lvl.label}</div>
                  <div className="option-card-desc">{lvl.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <span className="field-label">Ваша мета</span>
            <div className="option-cards-list">
              {GOAL_OPTIONS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`option-card-btn ${draft.goal === g.id ? 'active' : ''}`}
                  onClick={() => updateField('goal', g.id)}
                >
                  <div className="option-card-title">{g.label}</div>
                  <div className="option-card-desc">{g.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <span className="field-label">Розподіл БЖВ</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {MACRO_PRESETS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`segment-btn ${draft.macroPreset === m.id ? 'active' : ''}`}
                  style={{ fontSize: '0.78rem', padding: '9px 6px' }}
                  onClick={() => updateField('macroPreset', m.id)}
                >
                  <div>{m.label}</div>
                  <div style={{ fontSize: '0.7rem', opacity: 0.8, marginTop: 2 }}>
                    Б{m.proteinPct}/Ж{m.fatPct}/В{m.carbsPct}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="profile-custom-kcal">
              Ручний ліміт калорій (необовʼязково — залиште порожнім для авторозрахунку)
            </label>
            <input
              id="profile-custom-kcal"
              type="number"
              min={1000}
              max={6000}
              className="text-input tabular"
              placeholder={`Авто: ${previewPlan.autoCalories} ккал`}
              value={draft.customCalories}
              onChange={(e) => updateField('customCalories', e.target.value)}
            />
          </div>

          <button id="save-profile-btn" type="submit" className="btn btn-primary">
            <Check size={18} />
            {savedNotice ? 'Норму збережено!' : 'Зберегти параметри та застосувати норму'}
          </button>
        </form>

        {/* RIGHT: Live Auto-Calculated Plan + Free Gemini API Setup + PWA & Backup */}
        <div className="stack">
          <section className="card calc-result-card">
            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--brand-deep)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Розрахована денна норма
            </div>
            <div
              className="tabular"
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '2.35rem',
                fontWeight: 800,
                letterSpacing: '-0.03em',
                marginTop: 4,
                color: 'var(--ink-primary)',
              }}
            >
              {previewPlan.dailyCalories}{' '}
              <span style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--ink-secondary)' }}>
                ккал / день
              </span>
            </div>

            <div className="macro-summary-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
              <div className="macro-box">
                <div className="macro-box-val tabular" style={{ color: 'var(--macro-protein)' }}>
                  {previewPlan.proteinGrams} г
                </div>
                <div className="macro-box-lbl">Білки ({previewPlan.macroPreset.proteinPct}%)</div>
              </div>
              <div className="macro-box">
                <div className="macro-box-val tabular" style={{ color: 'var(--macro-fat)' }}>
                  {previewPlan.fatGrams} г
                </div>
                <div className="macro-box-lbl">Жири ({previewPlan.macroPreset.fatPct}%)</div>
              </div>
              <div className="macro-box">
                <div className="macro-box-val tabular" style={{ color: 'var(--macro-carbs)' }}>
                  {previewPlan.carbsGrams} г
                </div>
                <div className="macro-box-lbl">Вуглеводи ({previewPlan.macroPreset.carbsPct}%)</div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Базальний метаболізм (BMR):</span>
                <strong className="tabular">{previewPlan.bmr} ккал</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Добова витрата (TDEE):</span>
                <strong className="tabular">{previewPlan.tdee} ккал</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Рекомендована вода:</span>
                <strong className="tabular">
                  {(previewPlan.waterMl / 1000).toFixed(2)} л ({previewPlan.waterGlasses} скл.)
                </strong>
              </div>
              {previewPlan.estimatedWeeks && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Прогноз до {draft.targetWeight} кг:</span>
                  <strong className="tabular">~{previewPlan.estimatedWeeks} тижнів</strong>
                </div>
              )}
            </div>

            <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem' }}>
                <span style={{ fontWeight: 700 }}>Індекс маси тіла (ІМТ)</span>
                <strong className="tabular">
                  {previewPlan.bmi} — {previewPlan.bmiCategory}
                </strong>
              </div>
              <div className="bmi-scale">
                <div className="bmi-marker" style={{ left: `${bmiMarkerPct}%` }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                <span>16</span>
                <span>18.5</span>
                <span>25</span>
                <span>30</span>
                <span>35+</span>
              </div>
            </div>
          </section>

          {/* Free Gemini AI Key Settings */}
          <section className="card stack" style={{ padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <KeyRound size={19} color="var(--brand)" />
              <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.02rem', fontWeight: 800 }}>
                Безкоштовний ШІ для фото (Google Gemini)
              </h3>
            </div>

            {serverGeminiConfigured ? (
              <div className="ai-status-banner success" style={{ marginBottom: 0 }}>
                <ShieldCheck size={18} style={{ flexShrink: 0 }} />
                <span>ШІ вже активний на сервері! Ви можете одразу фотографувати їжу.</span>
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                Google AI Studio надає <strong>безкоштовний тариф Gemini API</strong> без привʼязки
                банківської картки. Ключ зберігається лише локально у вашому браузері.
              </p>
            )}

            <div className="field-group">
              <label className="field-label" htmlFor="gemini-api-key-input">
                Gemini API Key (безкоштовний)
              </label>
              <input
                id="gemini-api-key-input"
                type="password"
                className="text-input"
                placeholder="AIzaSy..."
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                id="save-api-key-btn"
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onSaveApiKey(apiKeyInput)}
              >
                <Check size={15} /> Зберегти ключ
              </button>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-outline btn-sm"
                style={{ textDecoration: 'none' }}
              >
                Отримати безкоштовно <ExternalLink size={14} />
              </a>
            </div>
          </section>

          {/* Garmin Connect Integration */}
          <section className="card stack" style={{ padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Watch size={19} color="var(--garmin-accent)" />
              <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.02rem', fontWeight: 800 }}>
                Garmin Connect та спалені калорії
              </h3>
            </div>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
              Підключіть офіційний <strong>Garmin Personal API</strong>, імпортуйте файл{' '}
              <code>Activities.csv</code> / <code>.tcx</code> або налаштуйте авто-синк на iPhone.
              Спалені калорії {profile.addBurnedToLimit !== false ? 'додаються до денного ліміту' : 'відображаються окремо'}.
            </p>
            {garminKeyExpiry && (
              <div
                className={`ai-status-banner ${
                  garminKeyExpiry.daysLeft <= 0
                    ? 'error'
                    : garminKeyExpiry.shouldRemind
                    ? 'warn'
                    : 'success'
                }`}
                style={{ marginBottom: 0, padding: '9px 12px', fontSize: '0.8rem' }}
              >
                <span>
                  {garminKeyExpiry.daysLeft < 0
                    ? `Ключ Garmin прострочено (${garminKeyExpiry.formattedExpiresAt}). Потрібно створити новий.`
                    : garminKeyExpiry.daysLeft === 0
                    ? `Ключ Garmin закінчується сьогодні (${garminKeyExpiry.formattedExpiresAt})!`
                    : `Ключ Garmin діє до ${garminKeyExpiry.formattedExpiresAt} (залишилось ${garminKeyExpiry.daysLeft} дн.). Нагадування — за 14 дн.`}
                </span>
              </div>
            )}
            {garminConfig?.lastSyncAt && (
              <div style={{ fontSize: '0.78rem', color: 'var(--brand-deep)', fontWeight: 600 }}>
                Остання синхронізація:{' '}
                {new Date(garminConfig.lastSyncAt).toLocaleString('uk-UA')}
              </div>
            )}
            <button
              id="profile-open-garmin-btn"
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onOpenGarmin}
            >
              <Watch size={16} /> Налаштувати або синхронізувати Garmin
            </button>
          </section>

          {/* Theme Appearance */}
          <section className="card stack" style={{ padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {theme === 'dark' ? (
                <Moon size={19} color="var(--brand)" />
              ) : (
                <Sun size={19} color="var(--brand)" />
              )}
              <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.02rem', fontWeight: 800 }}>
                Оформлення інтерфейсу
              </h3>
            </div>
            <div className="segment-group">
              <button
                id="profile-theme-dark"
                type="button"
                className={`segment-btn ${theme === 'dark' ? 'active' : ''}`}
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                onClick={() => onChangeTheme('dark')}
              >
                <Moon size={16} /> Темна тема
              </button>
              <button
                id="profile-theme-light"
                type="button"
                className={`segment-btn ${theme === 'light' ? 'active' : ''}`}
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                onClick={() => onChangeTheme('light')}
              >
                <Sun size={16} /> Світла тема
              </button>
            </div>
          </section>

          {/* PWA Install & Local Backup */}
          <section className="card stack" style={{ padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Smartphone size={19} color="var(--brand)" />
              <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.02rem', fontWeight: 800 }}>
                Мобільний додаток (PWA) та резервна копія
              </h3>
            </div>

            {deferredInstallPrompt ? (
              <button
                id="install-pwa-btn"
                type="button"
                className="btn btn-primary btn-sm"
                onClick={onInstallPwa}
              >
                <Smartphone size={16} /> Встановити NutriSnap на телефон
              </button>
            ) : (
              <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                На iPhone (Safari): натисніть <strong>•••</strong> (або <strong>Поділитися ⬆️</strong>) → прокрутіть вниз → <strong>«На початковий екран»</strong>.
                На Android (Chrome): меню <strong>⋮ → «Встановити додаток»</strong>.
              </p>
            )}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                id="export-backup-btn"
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ flex: 1 }}
                onClick={onExportBackup}
              >
                <Download size={15} /> Експорт даних
              </button>
              <label
                className="btn btn-secondary btn-sm"
                style={{ flex: 1, cursor: 'pointer', margin: 0 }}
              >
                <Upload size={15} /> Імпорт даних
                <input
                  type="file"
                  accept="application/json"
                  style={{ display: 'none' }}
                  onChange={handleImportFile}
                />
              </label>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
