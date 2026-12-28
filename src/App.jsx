import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Camera,
  BarChart3,
  UserRound,
  CheckCircle2,
  SlidersHorizontal,
  Sun,
  Moon,
  Watch,
} from 'lucide-react';
import DiaryView from './components/DiaryView.jsx';
import ScannerView from './components/ScannerView.jsx';
import StatsView from './components/StatsView.jsx';
import ProfileView from './components/ProfileView.jsx';
import FoodSearchModal from './components/FoodSearchModal.jsx';
import GarminModal from './components/GarminModal.jsx';
import { calculateNutritionPlan, formatDateKey, shiftDateKey } from './utils/nutrition.js';
import {
  getEmptyDay,
  loadAppState,
  loadGarminConfig,
  loadGeminiApiKey,
  loadThemePreference,
  saveAppState,
  saveGarminConfig,
  saveGeminiApiKey,
  saveThemePreference,
} from './utils/storage.js';
import {
  getDayBurnedCalories,
  getGarminKeyExpiryInfo,
  parseUrlGarminSync,
  syncGarminPersonalApi,
} from './utils/garminSync.js';
import { analyzeFoodPhoto } from './utils/aiFoodAnalyzer.js';

export default function App() {
  const [state, setState] = useState(() => loadAppState());
  const [theme, setTheme] = useState(() => loadThemePreference());
  const [activeTab, setActiveTab] = useState('diary'); // 'diary' | 'scan' | 'stats' | 'profile'
  const [selectedDate, setSelectedDate] = useState(() => formatDateKey(new Date()));
  const [scannerMealType, setScannerMealType] = useState('lunch');
  const [addFoodMealType, setAddFoodMealType] = useState(null);
  const [garminModalOpen, setGarminModalOpen] = useState(false);
  const [garminConfig, setGarminConfig] = useState(() => loadGarminConfig());
  const garminKeyExpiry = useMemo(() => getGarminKeyExpiryInfo(garminConfig), [garminConfig]);
  const [garminSyncing, setGarminSyncing] = useState(false);
  const [geminiApiKey, setGeminiApiKey] = useState(() => loadGeminiApiKey());
  const [serverGeminiConfigured, setServerGeminiConfigured] = useState(false);
  const [serverGarminSupported, setServerGarminSupported] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);
  const [pendingScans, setPendingScans] = useState([]);
  const [toast, setToast] = useState('');

  useEffect(() => {
    saveAppState(state);
  }, [state]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveThemePreference(theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#0A0C0B' : '#F6F7F6');
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Detect optional server-configured Gemini API key & Garmin sync route
  useEffect(() => {
    fetch('./api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.serverGeminiConfigured) setServerGeminiConfigured(true);
        if (d?.garminSyncSupported) setServerGarminSupported(true);
      })
      .catch(() => {});
  }, []);

  // Silent auto-sync from Garmin Personal API on app launch when configured (throttled to every 10 min)
  useEffect(() => {
    if (!garminConfig.apiKey) return;
    if (!garminConfig.proxyUrl && !serverGarminSupported) return;
    const lastMs = garminConfig.lastSyncAt ? new Date(garminConfig.lastSyncAt).getTime() : 0;
    if (Date.now() - lastMs < 10 * 60 * 1000) return;

    let cancelled = false;
    (async () => {
      try {
        setGarminSyncing(true);
        const todayKey = formatDateKey(new Date());
        const startDate = shiftDateKey(todayKey, -14);
        const { byDate } = await syncGarminPersonalApi({
          apiKey: garminConfig.apiKey,
          proxyUrl: garminConfig.proxyUrl,
          startDate,
          endDate: todayKey,
          serverBackendAvailable: serverGarminSupported,
        });
        if (cancelled) return;
        const nextCfg = { ...garminConfig, lastSyncAt: new Date().toISOString() };
        saveGarminConfig(nextCfg);
        setGarminConfig(nextCfg);
        handleImportGarminBatch(byDate, { silent: true });
      } catch {
        // fail silently on background auto-sync; user can still trigger manually
      } finally {
        if (!cancelled) setGarminSyncing(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [serverGarminSupported]);

  // Capture Android/Chrome PWA install prompt
  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3200);
  };

  // Handle iPhone Shortcuts / Apple Health URL deep-link sync (?garmin_sync=1&burned=540...)
  useEffect(() => {
    const incoming = parseUrlGarminSync(window.location.search);
    if (!incoming) return;

    setState((prev) => {
      const existingDay = prev.days[incoming.date] || getEmptyDay();
      const existingWorkouts = existingDay.workouts || [];
      let nextWorkouts = existingWorkouts;

      if (incoming.workout) {
        const existingIdx = existingWorkouts.findIndex(
          (w) => w.garminKey && w.garminKey === incoming.workout.garminKey
        );
        if (existingIdx >= 0) {
          nextWorkouts = existingWorkouts.map((w, i) =>
            i === existingIdx ? { ...w, ...incoming.workout } : w
          );
        } else {
          nextWorkouts = [...existingWorkouts, incoming.workout];
        }
      }

      return {
        ...prev,
        days: {
          ...prev.days,
          [incoming.date]: {
            ...existingDay,
            workouts: nextWorkouts,
            garminActiveCalories:
              incoming.mode === 'daily_active' && incoming.burned > 0
                ? incoming.burned
                : existingDay.garminActiveCalories ?? null,
            garminSteps: incoming.steps > 0 ? incoming.steps : existingDay.garminSteps || 0,
          },
        },
      };
    });

    setSelectedDate(incoming.date);
    setActiveTab('diary');
    showToast(
      incoming.burned > 0
        ? `Garmin синхронізовано: +${incoming.burned} ккал додано до ліміту!`
        : `Garmin синхронізовано: ${incoming.steps} кроків`
    );

    try {
      const cleanUrl = `${window.location.origin}${window.location.pathname}`;
      window.history.replaceState({}, document.title, cleanUrl);
    } catch {
      // ignore history errors
    }
  }, []);

  const plan = useMemo(() => calculateNutritionPlan(state.profile), [state.profile]);
  const currentDay = state.days[selectedDate] || getEmptyDay();
  const todayBurned = getDayBurnedCalories(
    currentDay,
    state.profile.garminCalorieMode || 'all_active'
  );
  const effectiveDailyLimit =
    state.profile.addBurnedToLimit !== false
      ? plan.dailyCalories + todayBurned
      : plan.dailyCalories;

  const handleAddEntry = (mealType, entry, targetDateKey = selectedDate) => {
    setState((prev) => {
      const existingDay = prev.days[targetDateKey] || getEmptyDay();
      const updatedMeals = {
        ...existingDay.meals,
        [mealType]: [...(existingDay.meals[mealType] || []), entry],
      };
      return {
        ...prev,
        days: {
          ...prev.days,
          [targetDateKey]: {
            ...existingDay,
            meals: updatedMeals,
          },
        },
      };
    });
    const mealNames = {
      breakfast: 'Сніданок',
      lunch: 'Обід',
      dinner: 'Вечерю',
      snack: 'Перекуси',
    };
    const targetName = mealNames[mealType] || 'Щоденник';
    showToast(`Додано у ${targetName}: ${entry.name} (${entry.calories} ккал)`);
    if (activeTab === 'scan') {
      setActiveTab('diary');
    }
  };

  const runBackgroundScan = async (scanItem, explicitApiKey = geminiApiKey) => {
    try {
      const result = await analyzeFoodPhoto({
        base64: scanItem.frame.base64,
        mimeType: scanItem.frame.mimeType,
        userApiKey: explicitApiKey,
        serverConfigured: serverGeminiConfigured,
      });

      setPendingScans((prev) => prev.filter((s) => s.id !== scanItem.id));

      if (!result.isFood) {
        showToast('Їжу не розпізнано — спробуйте сфотографувати ближче');
        return;
      }

      const totalGrams =
        result.estimatedWeightGrams > 0
          ? result.estimatedWeightGrams
          : (result.items || []).reduce((sum, it) => sum + (it.grams || 0), 0) || 250;

      handleAddEntry(
        scanItem.mealType,
        {
          id: `ai-entry-${Date.now()}`,
          name: result.dishName || 'Розпізнана страва',
          grams: Math.round(totalGrams),
          calories: Math.max(0, Math.round(result.calories || 0)),
          protein: Math.max(0, Number(Number(result.protein || 0).toFixed(1))),
          fat: Math.max(0, Number(Number(result.fat || 0).toFixed(1))),
          carbs: Math.max(0, Number(Number(result.carbs || 0).toFixed(1))),
          source: 'ai',
          image: scanItem.frame.thumbUrl || undefined,
          createdAt: Date.now(),
        },
        scanItem.dateKey
      );
    } catch (err) {
      const msg =
        err?.code === 'NO_API_KEY'
          ? 'Додайте безкоштовний Gemini API ключ у «Норма»'
          : err instanceof Error
            ? err.message
            : 'Не вдалося розпізнати фото';
      setPendingScans((prev) =>
        prev.map((s) => (s.id === scanItem.id ? { ...s, status: 'error', errorMsg: msg } : s))
      );
    }
  };

  const handleInstantScan = (mealType, frame, explicitApiKey = geminiApiKey) => {
    const scanItem = {
      id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      mealType,
      dateKey: selectedDate,
      thumbUrl: frame.thumbUrl,
      frame,
      status: 'scanning',
      errorMsg: '',
    };
    setPendingScans((prev) => [scanItem, ...prev]);
    setActiveTab('diary');
    runBackgroundScan(scanItem, explicitApiKey);
  };

  const handleRetryPendingScan = (scanId) => {
    const found = pendingScans.find((s) => s.id === scanId);
    if (!found) return;
    setPendingScans((prev) =>
      prev.map((s) => (s.id === scanId ? { ...s, status: 'scanning', errorMsg: '' } : s))
    );
    runBackgroundScan(found);
  };

  const handleDismissPendingScan = (scanId) => {
    setPendingScans((prev) => prev.filter((s) => s.id !== scanId));
  };

  const handleDeleteEntry = (mealType, entryId) => {
    setState((prev) => {
      const existingDay = prev.days[selectedDate] || getEmptyDay();
      const updatedMeals = {
        ...existingDay.meals,
        [mealType]: (existingDay.meals[mealType] || []).filter((e) => e.id !== entryId),
      };
      return {
        ...prev,
        days: {
          ...prev.days,
          [selectedDate]: {
            ...existingDay,
            meals: updatedMeals,
          },
        },
      };
    });
    showToast('Запис видалено');
  };

  const handleUpdateEntry = (mealType, entryId, newCalories) => {
    const cleanKcal = Math.max(0, Math.round(Number(newCalories) || 0));
    setState((prev) => {
      const existingDay = prev.days[selectedDate] || getEmptyDay();
      const list = existingDay.meals[mealType] || [];
      const updatedList = list.map((e) => {
        if (e.id !== entryId) return e;
        const oldKcal = Number(e.calories) || 0;
        const scale = oldKcal > 0 ? cleanKcal / oldKcal : 1;
        return {
          ...e,
          calories: cleanKcal,
          protein: oldKcal > 0 ? Number(((Number(e.protein) || 0) * scale).toFixed(1)) : e.protein,
          fat: oldKcal > 0 ? Number(((Number(e.fat) || 0) * scale).toFixed(1)) : e.fat,
          carbs: oldKcal > 0 ? Number(((Number(e.carbs) || 0) * scale).toFixed(1)) : e.carbs,
        };
      });
      return {
        ...prev,
        days: {
          ...prev.days,
          [selectedDate]: {
            ...existingDay,
            meals: {
              ...existingDay.meals,
              [mealType]: updatedList,
            },
          },
        },
      };
    });
    showToast(`Калорії оновлено: ${cleanKcal} ккал`);
  };

  const handleAddManualWorkout = (dateKey, workout) => {
    setState((prev) => {
      const existingDay = prev.days[dateKey] || getEmptyDay();
      return {
        ...prev,
        days: {
          ...prev.days,
          [dateKey]: {
            ...existingDay,
            workouts: [...(existingDay.workouts || []), workout],
          },
        },
      };
    });
    showToast(`Тренування додано: +${workout.calories} ккал до ліміту!`);
  };

  const handleDeleteWorkout = (workoutId) => {
    setState((prev) => {
      const existingDay = prev.days[selectedDate] || getEmptyDay();
      return {
        ...prev,
        days: {
          ...prev.days,
          [selectedDate]: {
            ...existingDay,
            workouts: (existingDay.workouts || []).filter((w) => w.id !== workoutId),
          },
        },
      };
    });
    showToast('Тренування видалено');
  };

  const handleImportGarminBatch = (byDate, options = {}) => {
    const entries = Object.entries(byDate || {});
    let workoutsAdded = 0;
    let daysUpdated = 0;
    let hasAnyActiveCalories = false;

    entries.forEach(([dateKey, payload]) => {
      const existingDay = state.days[dateKey] || getEmptyDay();
      const existingKeys = new Set(
        (existingDay.workouts || []).map((w) => w.garminKey).filter(Boolean)
      );
      let addedForDay = 0;
      (payload.workouts || []).forEach((w) => {
        if (w.garminKey && existingKeys.has(w.garminKey)) return;
        if (w.garminKey) existingKeys.add(w.garminKey);
        addedForDay += 1;
      });
      const hasSummary =
        (payload.activeCalories != null && payload.activeCalories > 0) ||
        (payload.steps != null && payload.steps > 0);
      if (payload.activeCalories > 0) hasAnyActiveCalories = true;
      if (addedForDay > 0 || hasSummary) {
        workoutsAdded += addedForDay;
        daysUpdated += 1;
      }
    });

    setState((prev) => {
      const nextDays = { ...prev.days };
      entries.forEach(([dateKey, payload]) => {
        const existingDay = nextDays[dateKey] || getEmptyDay();
        const existingWorkouts = existingDay.workouts || [];
        const existingKeys = new Set(existingWorkouts.map((w) => w.garminKey).filter(Boolean));
        const newWorkouts = [];

        (payload.workouts || []).forEach((w) => {
          if (w.garminKey && existingKeys.has(w.garminKey)) return;
          if (w.garminKey) existingKeys.add(w.garminKey);
          newWorkouts.push(w);
        });

        const hasSummaryChange =
          (payload.activeCalories != null && payload.activeCalories > 0) ||
          (payload.steps != null && payload.steps > 0);

        if (newWorkouts.length > 0 || hasSummaryChange) {
          nextDays[dateKey] = {
            ...existingDay,
            workouts: [...existingWorkouts, ...newWorkouts],
            garminActiveCalories:
              payload.activeCalories != null && payload.activeCalories > 0
                ? payload.activeCalories
                : existingDay.garminActiveCalories ?? null,
            garminSteps:
              payload.steps != null && payload.steps > 0
                ? payload.steps
                : existingDay.garminSteps || 0,
          };
        }
      });

      const shouldAutoEnableActive =
        hasAnyActiveCalories &&
        !prev.profile.garminModeManual &&
        prev.profile.garminCalorieMode !== 'all_active';

      return {
        ...prev,
        profile: shouldAutoEnableActive
          ? { ...prev.profile, garminCalorieMode: 'all_active' }
          : prev.profile,
        days: nextDays,
      };
    });

    if (!options.silent && (workoutsAdded > 0 || daysUpdated > 0)) {
      const todayKey = formatDateKey(new Date());
      const todayActive = byDate?.[todayKey]?.activeCalories || 0;
      showToast(
        todayActive > 0
          ? `Garmin синхронізовано: сьогодні +${todayActive} активних ккал`
          : `Garmin: додано ${workoutsAdded} тренувань (${daysUpdated} дн.)`
      );
    }
    return { workoutsAdded, daysUpdated };
  };

  const handleSaveGarminConfig = (nextCfg) => {
    const saved = saveGarminConfig(nextCfg);
    setGarminConfig(saved);
  };

  const handleQuickGarminSync = async () => {
    if (!garminConfig.apiKey) {
      setGarminModalOpen(true);
      return;
    }
    setGarminSyncing(true);
    try {
      const todayKey = formatDateKey(new Date());
      const startDate = shiftDateKey(todayKey, -14);
      const { byDate, meta } = await syncGarminPersonalApi({
        apiKey: garminConfig.apiKey,
        proxyUrl: garminConfig.proxyUrl,
        startDate,
        endDate: todayKey,
        serverBackendAvailable: serverGarminSupported,
      });
      handleSaveGarminConfig({ ...garminConfig, lastSyncAt: new Date().toISOString() });
      const stats = handleImportGarminBatch(byDate, { silent: true });
      if (meta.todayActiveCalories > 0) {
        showToast(
          `Garmin оновлено: сьогодні +${meta.todayActiveCalories} активних ккал${
            meta.todaySteps > 0 ? ` · ${meta.todaySteps.toLocaleString('uk-UA')} кроків` : ''
          }`
        );
      } else if (stats.workoutsAdded > 0 || stats.daysUpdated > 0) {
        showToast(`Garmin оновлено: ${stats.workoutsAdded} тренувань (${stats.daysUpdated} дн.)`);
      } else {
        showToast('Garmin актуальний — нових даних за сьогодні ще немає');
      }
    } catch {
      setGarminModalOpen(true);
    } finally {
      setGarminSyncing(false);
    }
  };

  const handleUpdateProfileFlags = (patch) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, ...patch },
    }));
  };

  const handleChangeWater = (nextWaterMl) => {
    setState((prev) => {
      const existingDay = prev.days[selectedDate] || getEmptyDay();
      return {
        ...prev,
        days: {
          ...prev.days,
          [selectedDate]: {
            ...existingDay,
            waterMl: Math.max(0, Math.min(8000, nextWaterMl)),
          },
        },
      };
    });
  };

  const handleCreateCustomFood = (food) => {
    setState((prev) => ({
      ...prev,
      customFoods: [food, ...(prev.customFoods || [])],
    }));
  };

  const handleSaveProfile = (nextProfile) => {
    const todayKey = formatDateKey(new Date());
    setState((prev) => {
      const nextLog = [...(prev.weightLog || [])];
      const idx = nextLog.findIndex((w) => w.date === todayKey);
      if (idx >= 0) {
        nextLog[idx] = { date: todayKey, weight: Number(nextProfile.weight) };
      } else {
        nextLog.push({ date: todayKey, weight: Number(nextProfile.weight) });
      }
      return {
        ...prev,
        profile: nextProfile,
        weightLog: nextLog,
      };
    });
    showToast('Денну норму калорій та БЖВ оновлено!');
  };

  const handleLogWeight = (dateKey, weightVal) => {
    setState((prev) => {
      const nextLog = [...(prev.weightLog || [])];
      const idx = nextLog.findIndex((w) => w.date === dateKey);
      if (idx >= 0) {
        nextLog[idx] = { date: dateKey, weight: weightVal };
      } else {
        nextLog.push({ date: dateKey, weight: weightVal });
      }
      return {
        ...prev,
        profile: { ...prev.profile, weight: weightVal },
        weightLog: nextLog,
      };
    });
    showToast(`Вагу оновлено: ${weightVal} кг`);
  };

  const handleSaveApiKey = (key) => {
    saveGeminiApiKey(key);
    setGeminiApiKey(key.trim());
    showToast(key.trim() ? 'Gemini API ключ збережено локально!' : 'Ключ видалено');
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nutrisnap-backup-${formatDateKey(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Резервну копію збережено');
  };

  const handleImportBackup = (jsonText) => {
    try {
      const parsed = JSON.parse(jsonText);
      if (!parsed || typeof parsed !== 'object' || !parsed.profile) {
        throw new Error('bad format');
      }
      setState(parsed);
      showToast('Дані успішно відновлено з резервної копії!');
    } catch {
      showToast('Невірний формат файлу резервної копії');
    }
  };

  const handleInstallPwa = async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    setDeferredInstallPrompt(null);
  };

  const getDefaultMealByTime = () => {
    const hour = new Date().getHours();
    if (hour < 11) return 'breakfast';
    if (hour < 16) return 'lunch';
    if (hour < 21) return 'dinner';
    return 'snack';
  };

  const openScanner = (mealId) => {
    setScannerMealType(mealId || getDefaultMealByTime());
    setActiveTab('scan');
  };

  return (
    <div className="app-shell">
      {/* Desktop Left Navigation Rail */}
      <aside className="desktop-rail" aria-label="Головна навігація">
        <div className="brand-header">
          <div className="brand-icon">
            <img src="./icons/icon-192.png" alt="NutriSnap" />
          </div>
          <div>
            <div className="brand-title">NutriSnap</div>
            <div className="brand-sub">ШІ-трекер калорій</div>
          </div>
        </div>

        <nav className="rail-nav">
          <button
            id="nav-diary-desktop"
            type="button"
            className={`rail-btn ${activeTab === 'diary' ? 'active' : ''}`}
            onClick={() => setActiveTab('diary')}
          >
            <BookOpen size={19} /> Щоденник
          </button>
          <button
            id="nav-stats-desktop"
            type="button"
            className={`rail-btn ${activeTab === 'stats' ? 'active' : ''}`}
            onClick={() => setActiveTab('stats')}
          >
            <BarChart3 size={19} /> Статистика
          </button>
          <button
            id="nav-profile-desktop"
            type="button"
            className={`rail-btn ${activeTab === 'profile' ? 'active' : ''}`}
            onClick={() => setActiveTab('profile')}
          >
            <UserRound size={19} /> Профіль і норма
          </button>
          <button
            id="nav-garmin-desktop"
            type="button"
            className="rail-btn"
            onClick={() => setGarminModalOpen(true)}
          >
            <Watch size={19} color="var(--garmin-accent)" /> Garmin Connect
          </button>
        </nav>

        <button
          id="nav-scan-desktop"
          type="button"
          className="rail-scan-cta"
          onClick={() => openScanner()}
        >
          <Camera size={19} /> ШІ-Скан їжі
        </button>

        <div className="rail-footer">
          <button
            id="theme-toggle-desktop"
            type="button"
            className="rail-btn"
            style={{ justifyContent: 'space-between', background: 'var(--bg-subtle)' }}
            onClick={toggleTheme}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              {theme === 'dark' ? 'Світла тема' : 'Темна тема'}
            </span>
          </button>

          <div className="rail-goal-chip">
            <div className="rail-goal-label">
              {todayBurned > 0 && state.profile.addBurnedToLimit !== false
                ? 'Ліміт із Garmin 🔥'
                : 'Денний ліміт'}
            </div>
            <div className="rail-goal-value tabular">{effectiveDailyLimit} ккал</div>
            <div className="rail-goal-sub tabular">
              {todayBurned > 0 && state.profile.addBurnedToLimit !== false
                ? `База ${plan.dailyCalories} + ${todayBurned} спалено`
                : `Б ${plan.proteinGrams}г · Ж ${plan.fatGrams}г · В ${plan.carbsGrams}г`}
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="app-main">
        {/* Minimal Mobile Top Bar */}
        <header className="mobile-topbar">
          <div className="mobile-brand">
            <div className="mobile-brand-icon">
              <img src="./icons/icon-192.png" alt="NutriSnap" />
            </div>
            <span className="mobile-brand-name">NutriSnap</span>
          </div>
          <button
            id="theme-toggle-mobile"
            type="button"
            className="theme-toggle-btn"
            aria-label={theme === 'dark' ? 'Увімкнути світлу тему' : 'Увімкнути темну тему'}
            title={theme === 'dark' ? 'Світла тема' : 'Темна тема'}
            onClick={toggleTheme}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </header>

        {activeTab === 'diary' && (
          <DiaryView
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            dayData={currentDay}
            allDays={state.days}
            plan={plan}
            profile={state.profile}
            garminConfig={garminConfig}
            garminSyncing={garminSyncing}
            pendingScans={pendingScans}
            onRetryPendingScan={handleRetryPendingScan}
            onDismissPendingScan={handleDismissPendingScan}
            onOpenAddFood={(mealId) => setAddFoodMealType(mealId)}
            onOpenScanner={openScanner}
            onOpenGarmin={() => setGarminModalOpen(true)}
            onQuickGarminSync={handleQuickGarminSync}
            onDeleteEntry={handleDeleteEntry}
            onUpdateEntry={handleUpdateEntry}
            onDeleteWorkout={handleDeleteWorkout}
            onChangeWater={handleChangeWater}
            onGoProfile={() => setActiveTab('profile')}
            onUpdateProfileFlags={handleUpdateProfileFlags}
          />
        )}

        {activeTab === 'scan' && (
          <ScannerView
            defaultMealType={scannerMealType}
            geminiApiKey={geminiApiKey}
            serverGeminiConfigured={serverGeminiConfigured}
            onSaveApiKey={handleSaveApiKey}
            onAddEntry={handleAddEntry}
            onInstantScan={handleInstantScan}
            onCancel={() => setActiveTab('diary')}
          />
        )}

        {activeTab === 'stats' && (
          <StatsView
            days={state.days}
            weightLog={state.weightLog}
            profile={state.profile}
            plan={plan}
            onLogWeight={handleLogWeight}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            profile={state.profile}
            onSaveProfile={handleSaveProfile}
            theme={theme}
            onChangeTheme={setTheme}
            garminConfig={garminConfig}
            onOpenGarmin={() => setGarminModalOpen(true)}
            geminiApiKey={geminiApiKey}
            serverGeminiConfigured={serverGeminiConfigured}
            onSaveApiKey={handleSaveApiKey}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            deferredInstallPrompt={deferredInstallPrompt}
            onInstallPwa={handleInstallPwa}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (Yazio style) */}
      <nav className="mobile-bottom-nav" aria-label="Мобільна навігація">
        <button
          id="nav-diary-mobile"
          type="button"
          className={`bottom-tab ${activeTab === 'diary' ? 'active' : ''}`}
          onClick={() => setActiveTab('diary')}
        >
          <BookOpen size={20} />
          <span>Щоденник</span>
        </button>

        <button
          id="nav-stats-mobile"
          type="button"
          className={`bottom-tab ${activeTab === 'stats' ? 'active' : ''}`}
          onClick={() => setActiveTab('stats')}
        >
          <BarChart3 size={20} />
          <span>Статистика</span>
        </button>

        <div className="bottom-scan-wrap">
          <button
            id="nav-scan-mobile"
            type="button"
            className="bottom-scan-fab"
            aria-label="ШІ-скан їжі по фото"
            onClick={() => openScanner()}
          >
            <Camera size={24} />
          </button>
        </div>

        <button
          id="nav-profile-mobile"
          type="button"
          className={`bottom-tab ${activeTab === 'profile' ? 'active' : ''}`}
          onClick={() => setActiveTab('profile')}
        >
          <UserRound size={20} />
          <span>Норма</span>
        </button>

        <button
          id="nav-garmin-mobile"
          type="button"
          className="bottom-tab"
          style={{ position: 'relative' }}
          onClick={() => setGarminModalOpen(true)}
        >
          <Watch size={20} />
          <span>Garmin</span>
          {garminKeyExpiry?.shouldRemind && (
            <span
              className={`garmin-nav-dot ${garminKeyExpiry.daysLeft <= 0 ? 'expired' : ''}`}
              aria-label="Оновіть ключ Garmin"
            />
          )}
        </button>
      </nav>

      {/* Add Food Modal */}
      {addFoodMealType && (
        <FoodSearchModal
          mealType={addFoodMealType}
          customFoods={state.customFoods}
          geminiApiKey={geminiApiKey}
          onClose={() => setAddFoodMealType(null)}
          onAddEntry={handleAddEntry}
          onCreateCustomFood={handleCreateCustomFood}
          onSwitchToScanner={openScanner}
        />
      )}

      {/* Garmin Connect & Workouts Modal */}
      {garminModalOpen && (
        <GarminModal
          selectedDate={selectedDate}
          garminConfig={garminConfig}
          profile={state.profile}
          serverBackendAvailable={serverGarminSupported}
          onSaveGarminConfig={handleSaveGarminConfig}
          onUpdateProfileFlags={handleUpdateProfileFlags}
          onImportGarminBatch={handleImportGarminBatch}
          onAddManualWorkout={handleAddManualWorkout}
          onClose={() => setGarminModalOpen(false)}
        />
      )}

      {/* Toast */}
      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <CheckCircle2 size={17} color="#4ade80" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
