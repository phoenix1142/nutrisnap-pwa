import React, { useRef, useState } from 'react';
import {
  X,
  Watch,
  Upload,
  Smartphone,
  Plus,
  RefreshCw,
  Check,
  Copy,
  ExternalLink,
  AlertCircle,
  Flame,
  Footprints,
  Code2,
  Clock,
} from 'lucide-react';
import {
  CLOUDFLARE_WORKER_SNIPPET,
  GARMIN_KEY_EXPIRY_OPTIONS,
  WORKOUT_PRESETS,
  getGarminKeyExpiryInfo,
  parseGarminCsv,
  parseGarminTcx,
  syncGarminPersonalApi,
} from '../utils/garminSync.js';
import { formatDateKey, shiftDateKey } from '../utils/nutrition.js';
import { DEFAULT_EXISTING_GARMIN_KEY_DATE } from '../utils/storage.js';

export default function GarminModal({
  selectedDate,
  garminConfig,
  profile,
  serverBackendAvailable,
  onSaveGarminConfig,
  onUpdateProfileFlags,
  onImportGarminBatch,
  onAddManualWorkout,
  onClose,
}) {
  const [tab, setTab] = useState('api'); // 'api' | 'file' | 'iphone' | 'manual'
  const [apiKey, setApiKey] = useState(garminConfig.apiKey || '');
  const [proxyUrl, setProxyUrl] = useState(garminConfig.proxyUrl || '');
  const [keyCreatedAt, setKeyCreatedAt] = useState(
    garminConfig.keyCreatedAt || DEFAULT_EXISTING_GARMIN_KEY_DATE
  );
  const [keyExpiryDays, setKeyExpiryDays] = useState(garminConfig.keyExpiryDays || 365);
  const [syncing, setSyncing] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showWorkerCode, setShowWorkerCode] = useState(false);
  const [copiedWorker, setCopiedWorker] = useState(false);
  const [copiedShortcut, setCopiedShortcut] = useState(false);

  // Manual workout form
  const [presetId, setPresetId] = useState('running');
  const [manualName, setManualName] = useState('Біг (Garmin)');
  const [manualMinutes, setManualMinutes] = useState('45');
  const [manualCalories, setManualCalories] = useState('470');
  const [manualDistance, setManualDistance] = useState('7.0');
  const [manualHr, setManualHr] = useState('148');

  const fileInputRef = useRef(null);

  const addBurned = profile.addBurnedToLimit !== false;
  const calorieMode = profile.garminCalorieMode || 'all_active';
  const keyExpiryInfo = getGarminKeyExpiryInfo({
    apiKey: apiKey.trim(),
    keyCreatedAt,
    keyExpiryDays,
  });

  const handleSelectExpiryDays = (days) => {
    setKeyExpiryDays(days);
    onSaveGarminConfig({
      ...garminConfig,
      apiKey,
      proxyUrl,
      keyCreatedAt,
      keyExpiryDays: days,
    });
  };

  const handleChangeKeyCreatedAt = (dateVal) => {
    setKeyCreatedAt(dateVal);
    if (dateVal) {
      onSaveGarminConfig({
        ...garminConfig,
        apiKey,
        proxyUrl,
        keyCreatedAt: dateVal,
        keyExpiryDays,
      });
    }
  };

  const baseAppUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://phoenix1142.github.io/nutrisnap-pwa/';
  const shortcutUrlExample = `${baseAppUrl}?garmin_sync=1&burned=`;

  const handlePresetPick = (preset) => {
    setPresetId(preset.id);
    setManualName(`${preset.label} (Garmin)`);
    const mins = Math.max(5, Number(manualMinutes) || 30);
    setManualCalories(String(Math.round(mins * preset.kcalPerMin)));
  };

  const handleMinutesChange = (val) => {
    setManualMinutes(val);
    const preset = WORKOUT_PRESETS.find((p) => p.id === presetId);
    const mins = Number(val);
    if (preset && mins > 0) {
      setManualCalories(String(Math.round(mins * preset.kcalPerMin)));
    }
  };

  const handleApiSync = async () => {
    setErrorMsg('');
    setStatusMsg('');
    setSyncing(true);
    try {
      const todayKey = formatDateKey(new Date());
      const startDate = shiftDateKey(todayKey, -14);
      const { byDate, meta } = await syncGarminPersonalApi({
        apiKey,
        proxyUrl,
        startDate,
        endDate: todayKey,
        serverBackendAvailable,
      });

      const nowIso = new Date().toISOString();
      const keyReplaced = Boolean(garminConfig.apiKey && garminConfig.apiKey !== apiKey.trim());
      const nextCreatedAt = keyReplaced ? todayKey : keyCreatedAt || todayKey;
      if (keyReplaced) setKeyCreatedAt(todayKey);

      onSaveGarminConfig({
        apiKey,
        proxyUrl,
        lastSyncAt: nowIso,
        keyCreatedAt: nextCreatedAt,
        keyExpiryDays,
      });
      const stats = onImportGarminBatch(byDate, { silent: true });

      if (meta.totalDaysWithData === 0) {
        const statusHint =
          meta.sumStatus || meta.actStatus
            ? ` (HTTP summaries: ${meta.sumStatus ?? '—'}, activities: ${meta.actStatus ?? '—'})`
            : '';
        setErrorMsg(
          `Garmin відповів, але за останні 14 днів не знайдено жодних калорій чи тренувань${statusHint}. Переконайтеся, що годинник синхронізований із додатком Garmin Connect, і перевірте URL Cloudflare Worker.`
        );
      } else {
        const parts = [];
        if (meta.todayActiveCalories > 0) {
          parts.push(`сьогодні +${meta.todayActiveCalories} активних ккал`);
        }
        if (meta.todaySteps > 0) {
          parts.push(`${meta.todaySteps.toLocaleString('uk-UA')} кроків`);
        }
        if (meta.totalWorkoutsFound > 0) {
          parts.push(`тренувань за 14 дн.: ${meta.totalWorkoutsFound}`);
        }
        const detail = parts.length > 0 ? parts.join(' · ') : `оновлено ${stats.daysUpdated} дн.`;
        const modeHint =
          meta.todayActiveCalories > 0 &&
          meta.todayWorkoutsCount === 0 &&
          profile.garminModeManual &&
          calorieMode === 'workouts'
            ? ' (у вас обрано «Тільки тренування» — перемкніть вище на «Уся активність дня», щоб додати активні ккал до ліміту)'
            : '';
        setStatusMsg(`Синхронізовано з Garmin Connect: ${detail}!${modeHint}`);
      }
    } catch (err) {
      if (err?.code === 'CORS_BLOCKED') {
        setShowWorkerCode(true);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Не вдалося синхронізувати Garmin.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveApiSettingsOnly = () => {
    const todayKey = formatDateKey(new Date());
    const keyReplaced = Boolean(garminConfig.apiKey && garminConfig.apiKey !== apiKey.trim());
    const nextCreatedAt = keyReplaced ? todayKey : keyCreatedAt || todayKey;
    if (keyReplaced) setKeyCreatedAt(todayKey);

    onSaveGarminConfig({
      ...garminConfig,
      apiKey,
      proxyUrl,
      keyCreatedAt: nextCreatedAt,
      keyExpiryDays,
    });
    setStatusMsg('Налаштування Garmin та термін дії ключа збережено.');
    setErrorMsg('');
  };

  const handleFileUpload = async (file) => {
    if (!file) return;
    setErrorMsg('');
    setStatusMsg('');
    try {
      const text = await file.text();
      const lower = file.name.toLowerCase();
      let entries = [];
      if (lower.endsWith('.tcx') || text.trim().startsWith('<')) {
        entries = parseGarminTcx(text);
      } else {
        entries = parseGarminCsv(text);
      }

      const byDate = {};
      entries.forEach(({ date, workout }) => {
        if (!byDate[date]) byDate[date] = { workouts: [], activeCalories: null, steps: null };
        byDate[date].workouts.push(workout);
      });

      const stats = onImportGarminBatch(byDate);
      onSaveGarminConfig({ ...garminConfig, lastSyncAt: new Date().toISOString() });
      setStatusMsg(
        `Імпортовано з файлу Garmin: ${stats.workoutsAdded} нових тренувань за ${stats.daysUpdated} дн. (дублікати пропущено).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Помилка читання файлу Garmin.');
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const kcal = Math.round(Number(manualCalories) || 0);
    if (kcal <= 0) return;
    onAddManualWorkout(selectedDate, {
      id: `manual-workout-${Date.now()}`,
      name: manualName.trim() || 'Тренування Garmin',
      type: presetId,
      minutes: Math.round(Number(manualMinutes) || 0),
      distanceKm: Number(Number(manualDistance || 0).toFixed(2)),
      avgHr: Math.round(Number(manualHr) || 0),
      calories: kcal,
      source: 'manual',
      createdAt: Date.now(),
    });
    onClose();
  };

  const handleCopy = async (text, setter) => {
    try {
      await navigator.clipboard.writeText(text);
      setter(true);
      setTimeout(() => setter(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Інтеграція Garmin Connect">
      <div className="modal-sheet" style={{ maxWidth: 620 }}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="garmin-badge-icon">
              <Watch size={18} />
            </div>
            <div>
              <h2>Garmin Connect та активність</h2>
              <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                Спалені калорії автоматично збільшують ваш денний ліміт
              </div>
            </div>
          </div>
          <button
            id="close-garmin-modal-btn"
            type="button"
            className="date-arrow-btn"
            aria-label="Закрити"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {/* Calorie Bonus Settings Toggle */}
          <div className="card" style={{ padding: '12px 14px', background: 'var(--bg-canvas)' }}>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                cursor: 'pointer',
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                  Додавати спалені калорії до денного ліміту
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)' }}>
                  Формула: Залишилось = Базова норма + Спалено (Garmin) − Зʼїдено
                </div>
              </div>
              <input
                id="garmin-add-burned-toggle"
                type="checkbox"
                checked={addBurned}
                onChange={(e) => onUpdateProfileFlags({ addBurnedToLimit: e.target.checked })}
                style={{ width: 20, height: 20, accentColor: 'var(--brand)' }}
              />
            </label>

            {addBurned && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 10 }}>
                <button
                  type="button"
                  className={`segment-btn ${calorieMode === 'workouts' ? 'active' : ''}`}
                  style={{ fontSize: '0.76rem', padding: '7px 8px' }}
                  onClick={() =>
                    onUpdateProfileFlags({ garminCalorieMode: 'workouts', garminModeManual: true })
                  }
                >
                  Тільки тренування
                </button>
                <button
                  type="button"
                  className={`segment-btn ${calorieMode === 'all_active' ? 'active' : ''}`}
                  style={{ fontSize: '0.76rem', padding: '7px 8px' }}
                  onClick={() =>
                    onUpdateProfileFlags({ garminCalorieMode: 'all_active', garminModeManual: true })
                  }
                >
                  Уся активність дня
                </button>
              </div>
            )}
          </div>

          {/* Tabs */}
          <div className="cat-pills">
            <button
              id="garmin-tab-api"
              type="button"
              className={`cat-pill ${tab === 'api' ? 'active' : ''}`}
              onClick={() => {
                setTab('api');
                setErrorMsg('');
              }}
            >
              Garmin Personal API
            </button>
            <button
              id="garmin-tab-file"
              type="button"
              className={`cat-pill ${tab === 'file' ? 'active' : ''}`}
              onClick={() => {
                setTab('file');
                setErrorMsg('');
              }}
            >
              Файл CSV / TCX
            </button>
            <button
              id="garmin-tab-iphone"
              type="button"
              className={`cat-pill ${tab === 'iphone' ? 'active' : ''}`}
              onClick={() => {
                setTab('iphone');
                setErrorMsg('');
              }}
            >
              iPhone Авто-синк
            </button>
            <button
              id="garmin-tab-manual"
              type="button"
              className={`cat-pill ${tab === 'manual' ? 'active' : ''}`}
              onClick={() => {
                setTab('manual');
                setErrorMsg('');
              }}
            >
              + Вручну
            </button>
          </div>

          {statusMsg && (
            <div className="ai-status-banner success" style={{ marginBottom: 0 }}>
              <Check size={17} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{statusMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="ai-status-banner error" role="alert" style={{ marginBottom: 0 }}>
              <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* TAB 1: OFFICIAL GARMIN PERSONAL API */}
          {tab === 'api' && (
            <div className="stack" style={{ gap: 12 }}>
              <div className="ai-status-banner info" style={{ marginBottom: 0 }}>
                <Watch size={17} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  Офіційний безкоштовний <strong>Garmin Connect Personal API</strong> (без пароля,
                  тільки читання ваших тренувань, калорій та кроків).{' '}
                  <a
                    href="https://connect.garmin.com/app/settings/personalApiToken"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: 'var(--link-accent)', fontWeight: 700 }}
                  >
                    Створити ключ у Garmin Connect <ExternalLink size={12} style={{ display: 'inline' }} />
                  </a>
                </div>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="garmin-api-key-input">
                  Garmin Personal API Key
                </label>
                <input
                  id="garmin-api-key-input"
                  type="password"
                  className="text-input"
                  placeholder="Вставте ключ із connect.garmin.com..."
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                />
              </div>

              {!serverBackendAvailable && (
                <div className="field-group">
                  <label className="field-label" htmlFor="garmin-proxy-url-input">
                    URL безкоштовного Cloudflare Worker проксі (для обходу CORS на GitHub Pages)
                  </label>
                  <input
                    id="garmin-proxy-url-input"
                    type="url"
                    className="text-input"
                    placeholder="https://garmin-proxy.ваш-нік.workers.dev"
                    value={proxyUrl}
                    onChange={(e) => setProxyUrl(e.target.value)}
                  />
                </div>
              )}

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  id="garmin-sync-now-btn"
                  type="button"
                  className="btn btn-primary"
                  style={{ flex: 1.5 }}
                  disabled={syncing || !apiKey.trim()}
                  onClick={handleApiSync}
                >
                  <RefreshCw size={16} className={syncing ? 'spin' : ''} />
                  {syncing ? 'Синхронізую з Garmin...' : 'Синхронізувати Garmin зараз'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleSaveApiSettingsOnly}
                >
                  Зберегти
                </button>
              </div>

              {/* Garmin API Key Expiry & Reminder Tracker */}
              <div
                id="garmin-key-expiry-card"
                className="card stack"
                style={{ padding: 12, gap: 10, background: 'var(--bg-canvas)' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: '0.84rem' }}>
                    <Clock size={15} color="var(--garmin-accent)" />
                    <span>Нагадування про термін дії ключа</span>
                  </div>
                  {keyExpiryInfo && (
                    <span
                      className="tabular"
                      style={{
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        color:
                          keyExpiryInfo.daysLeft <= 0
                            ? '#ef4444'
                            : keyExpiryInfo.shouldRemind
                            ? '#f59e0b'
                            : 'var(--brand)',
                      }}
                    >
                      {keyExpiryInfo.daysLeft < 0
                        ? 'Прострочено'
                        : keyExpiryInfo.daysLeft === 0
                        ? 'Сьогодні'
                        : `${keyExpiryInfo.daysLeft} дн.`}
                    </span>
                  )}
                </div>

                {keyExpiryInfo && (
                  <div
                    className={`ai-status-banner ${
                      keyExpiryInfo.daysLeft <= 0
                        ? 'error'
                        : keyExpiryInfo.shouldRemind
                        ? 'warn'
                        : 'success'
                    }`}
                    style={{ marginBottom: 0, padding: '8px 11px', fontSize: '0.78rem' }}
                  >
                    <span>
                      {keyExpiryInfo.daysLeft < 0
                        ? `Ключ діяв до ${keyExpiryInfo.formattedExpiresAt}. Створіть новий у Garmin Connect і вставте вище.`
                        : keyExpiryInfo.daysLeft === 0
                        ? `Термін дії ключа закінчується сьогодні (${keyExpiryInfo.formattedExpiresAt})! Оновіть його в Garmin Connect.`
                        : `Діє до ${keyExpiryInfo.formattedExpiresAt} (створено ${keyExpiryInfo.formattedCreatedAt}). Нагадування на головному екрані зʼявиться за 14 днів до завершення.`}
                    </span>
                  </div>
                )}

                <div className="field-group" style={{ gap: 5 }}>
                  <span className="field-label" style={{ fontSize: '0.74rem' }}>
                    Термін дії, обраний у Garmin Connect
                  </span>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                    {GARMIN_KEY_EXPIRY_OPTIONS.map((opt) => (
                      <button
                        key={opt.days}
                        type="button"
                        className={`segment-btn ${Number(keyExpiryDays) === opt.days ? 'active' : ''}`}
                        style={{ fontSize: '0.74rem', padding: '6px 4px' }}
                        onClick={() => handleSelectExpiryDays(opt.days)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field-group" style={{ gap: 5 }}>
                  <label className="field-label" htmlFor="garmin-key-created-input" style={{ fontSize: '0.74rem' }}>
                    Дата створення поточного ключа
                  </label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      id="garmin-key-created-input"
                      type="date"
                      className="text-input tabular"
                      style={{ flex: 1, padding: '8px 10px', fontSize: '0.82rem' }}
                      value={keyCreatedAt}
                      onChange={(e) => handleChangeKeyCreatedAt(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleChangeKeyCreatedAt(formatDateKey(new Date()))}
                    >
                      Сьогодні
                    </button>
                  </div>
                </div>
              </div>

              {!serverBackendAvailable && (
                <div className="card" style={{ padding: 12, background: 'var(--bg-canvas)' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    style={{ width: '100%', justifyContent: 'space-between' }}
                    onClick={() => setShowWorkerCode((v) => !v)}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Code2 size={15} /> Як за 2 хв підняти безкоштовний Cloudflare Worker ($0)
                    </span>
                    <span>{showWorkerCode ? 'Сховати' : 'Показати'}</span>
                  </button>

                  {showWorkerCode && (
                    <div className="stack" style={{ gap: 8, marginTop: 10, fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                      <div>
                        1. Відкрийте{' '}
                        <a
                          href="https://dash.cloudflare.com"
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: 'var(--link-accent)', fontWeight: 700 }}
                        >
                          dash.cloudflare.com
                        </a>{' '}
                        → <strong>Workers & Pages → Create Worker</strong> (безкоштовно, 100 000 запитів/день, без картки).
                      </div>
                      <div>2. Вставте код нижче, натисніть <strong>Deploy</strong> і вставте отриманий URL `*.workers.dev` у поле вище.</div>
                      <pre className="code-snippet">{CLOUDFLARE_WORKER_SNIPPET}</pre>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleCopy(CLOUDFLARE_WORKER_SNIPPET, setCopiedWorker)}
                      >
                        <Copy size={14} /> {copiedWorker ? 'Код скопійовано!' : 'Скопіювати код Worker'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: CSV / TCX FILE IMPORT */}
          {tab === 'file' && (
            <div className="stack" style={{ gap: 12 }}>
              <input
                ref={fileInputRef}
                id="garmin-file-input"
                type="file"
                accept=".csv,.tcx,.xml"
                style={{ display: 'none' }}
                onChange={(e) => {
                  if (e.target.files?.[0]) handleFileUpload(e.target.files[0]);
                  e.target.value = '';
                }}
              />
              <div className="camera-dropzone" style={{ padding: '22px 16px' }}>
                <div className="dropzone-icon" style={{ width: 52, height: 52 }}>
                  <Upload size={24} />
                </div>
                <h3 style={{ margin: '0 0 6px', fontFamily: 'var(--font-display)', fontSize: '1.02rem' }}>
                  Імпорт тренувань з Garmin Connect
                </h3>
                <p style={{ margin: '0 0 14px', fontSize: '0.82rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                  Працює 100% офлайн і без серверів. Завантажте файл <strong>Activities.csv</strong>{' '}
                  (Garmin Connect Web → Діяльність → Усі види діяльності → <strong>Експорт CSV</strong>)
                  або окреме тренування <strong>.tcx</strong>.
                </p>
                <button
                  id="garmin-pick-file-btn"
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={16} /> Обрати файл CSV / TCX
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: IPHONE SHORTCUTS AUTO-SYNC */}
          {tab === 'iphone' && (
            <div className="stack" style={{ gap: 12, fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
              <div className="ai-status-banner info" style={{ marginBottom: 0 }}>
                <Smartphone size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <strong>Найзручніший безкоштовний спосіб на iPhone:</strong> додаток Garmin Connect
                  автоматично передає спалені калорії в <strong>Apple Health (Здоровʼя)</strong>, а
                  стандартна iOS-програма <strong>«Швидкі команди» (Shortcuts)</strong> передає їх
                  у NutriSnap за 1 клік або автоматично!
                </div>
              </div>

              <div className="card stack" style={{ padding: 14, gap: 8, background: 'var(--bg-canvas)' }}>
                <div><strong>1.</strong> У додатку <strong>Garmin Connect</strong> на iPhone увімкніть синхронізацію з <strong>Apple Health</strong> (Більше → Налаштування → Підключені програми → Apple Health).</div>
                <div><strong>2.</strong> Відкрийте на iPhone стандартний додаток <strong>«Швидкі команди» (Shortcuts)</strong> → натисніть <strong>+</strong>.</div>
                <div><strong>3.</strong> Додайте дію <strong>«Знайти зразки Здоровʼя» (Find Health Samples)</strong>: Тип = <em>Активна енергія (Active Energy)</em>, Дата початку = <em>Сьогодні</em>, Групувати за = <em>Днем</em>.</div>
                <div><strong>4.</strong> Додайте дію <strong>«Відкрити URL» (Open URLs)</strong> і вставте посилання нижче, додавши в кінець змінну суми калорій:</div>
                <code className="code-snippet" style={{ wordBreak: 'break-all' }}>
                  {shortcutUrlExample}[Активна енергія]
                </code>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleCopy(shortcutUrlExample, setCopiedShortcut)}
                >
                  <Copy size={14} /> {copiedShortcut ? 'Посилання скопійовано!' : 'Скопіювати базове посилання'}
                </button>
              </div>
            </div>
          )}

          {/* TAB 4: MANUAL WORKOUT ENTRY */}
          {tab === 'manual' && (
            <form className="stack" style={{ gap: 12 }} onSubmit={handleManualSubmit}>
              <div className="portion-pills">
                {WORKOUT_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`portion-pill ${presetId === p.id ? 'active' : ''}`}
                    onClick={() => handlePresetPick(p)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="manual-workout-name">
                  Назва тренування
                </label>
                <input
                  id="manual-workout-name"
                  type="text"
                  className="text-input"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  required
                />
              </div>

              <div className="form-grid-2">
                <div className="field-group">
                  <label className="field-label" htmlFor="manual-workout-kcal">
                    Спалено калорій (ккал)
                  </label>
                  <input
                    id="manual-workout-kcal"
                    type="number"
                    min={1}
                    max={5000}
                    className="text-input tabular"
                    value={manualCalories}
                    onChange={(e) => setManualCalories(e.target.value)}
                    required
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="manual-workout-mins">
                    Тривалість (хв)
                  </label>
                  <input
                    id="manual-workout-mins"
                    type="number"
                    min={1}
                    max={600}
                    className="text-input tabular"
                    value={manualMinutes}
                    onChange={(e) => handleMinutesChange(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="manual-workout-dist">
                    Дистанція (км, необовʼязково)
                  </label>
                  <input
                    id="manual-workout-dist"
                    type="number"
                    step="0.1"
                    min={0}
                    className="text-input tabular"
                    value={manualDistance}
                    onChange={(e) => setManualDistance(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="manual-workout-hr">
                    Середній пульс (уд/хв)
                  </label>
                  <input
                    id="manual-workout-hr"
                    type="number"
                    min={40}
                    max={230}
                    className="text-input tabular"
                    value={manualHr}
                    onChange={(e) => setManualHr(e.target.value)}
                  />
                </div>
              </div>

              <button id="save-manual-workout-btn" type="submit" className="btn btn-primary">
                <Flame size={17} /> Додати тренування (+{manualCalories || 0} ккал до ліміту)
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
