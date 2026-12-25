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
} from 'lucide-react';
import DiaryView from './components/DiaryView.jsx';
import ScannerView from './components/ScannerView.jsx';
import StatsView from './components/StatsView.jsx';
import ProfileView from './components/ProfileView.jsx';
import FoodSearchModal from './components/FoodSearchModal.jsx';
import { calculateNutritionPlan, formatDateKey } from './utils/nutrition.js';
import {
  getEmptyDay,
  loadAppState,
  loadGeminiApiKey,
  loadThemePreference,
  saveAppState,
  saveGeminiApiKey,
  saveThemePreference,
} from './utils/storage.js';

export default function App() {
  const [state, setState] = useState(() => loadAppState());
  const [theme, setTheme] = useState(() => loadThemePreference());
  const [activeTab, setActiveTab] = useState('diary'); // 'diary' | 'scan' | 'stats' | 'profile'
  const [selectedDate, setSelectedDate] = useState(() => formatDateKey(new Date()));
  const [scannerMealType, setScannerMealType] = useState('lunch');
  const [addFoodMealType, setAddFoodMealType] = useState(null);
  const [geminiApiKey, setGeminiApiKey] = useState(() => loadGeminiApiKey());
  const [serverGeminiConfigured, setServerGeminiConfigured] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);
  const [toast, setToast] = useState('');

  useEffect(() => {
    saveAppState(state);
  }, [state]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveThemePreference(theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', theme === 'dark' ? '#0B110E' : '#F5F7F4');
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Detect optional server-configured Gemini API key
  useEffect(() => {
    fetch('./api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && d.serverGeminiConfigured) setServerGeminiConfigured(true);
      })
      .catch(() => {});
  }, []);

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
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2800);
  };

  const plan = useMemo(() => calculateNutritionPlan(state.profile), [state.profile]);
  const currentDay = state.days[selectedDate] || getEmptyDay();

  const handleAddEntry = (mealType, entry) => {
    setState((prev) => {
      const existingDay = prev.days[selectedDate] || getEmptyDay();
      const updatedMeals = {
        ...existingDay.meals,
        [mealType]: [...(existingDay.meals[mealType] || []), entry],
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
    showToast(`Додано: ${entry.name} (${entry.calories} ккал)`);
    if (activeTab === 'scan') {
      setActiveTab('diary');
    }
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

  const openScanner = (mealId = 'lunch') => {
    setScannerMealType(mealId);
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
        </nav>

        <button
          id="nav-scan-desktop"
          type="button"
          className="rail-scan-cta"
          onClick={() => openScanner('lunch')}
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
            <div className="rail-goal-label">Денний ліміт</div>
            <div className="rail-goal-value tabular">{plan.dailyCalories} ккал</div>
            <div className="rail-goal-sub tabular">
              Б {plan.proteinGrams}г · Ж {plan.fatGrams}г · В {plan.carbsGrams}г
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="app-main">
        {/* Mobile Top Bar */}
        <header className="mobile-topbar">
          <div className="mobile-brand">
            <div className="mobile-brand-icon">
              <img src="./icons/icon-192.png" alt="NutriSnap" />
            </div>
            <span className="mobile-brand-name">NutriSnap</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              id="theme-toggle-mobile"
              type="button"
              className="theme-toggle-btn"
              aria-label={theme === 'dark' ? 'Увімкнути світлу тему' : 'Увімкнути темну тему'}
              title={theme === 'dark' ? 'Світла тема' : 'Темна тема'}
              onClick={toggleTheme}
            >
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <button
              type="button"
              className="icon-pill-btn"
              onClick={() => setActiveTab('profile')}
            >
              <SlidersHorizontal size={14} />
              <span className="tabular">{plan.dailyCalories} ккал</span>
            </button>
          </div>
        </header>

        {activeTab === 'diary' && (
          <DiaryView
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            dayData={currentDay}
            allDays={state.days}
            plan={plan}
            profile={state.profile}
            onOpenAddFood={(mealId) => setAddFoodMealType(mealId)}
            onOpenScanner={openScanner}
            onDeleteEntry={handleDeleteEntry}
            onChangeWater={handleChangeWater}
            onGoProfile={() => setActiveTab('profile')}
          />
        )}

        {activeTab === 'scan' && (
          <ScannerView
            defaultMealType={scannerMealType}
            geminiApiKey={geminiApiKey}
            serverGeminiConfigured={serverGeminiConfigured}
            onSaveApiKey={handleSaveApiKey}
            onAddEntry={handleAddEntry}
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
            onClick={() => openScanner('lunch')}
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
          type="button"
          className="bottom-tab"
          onClick={() => setAddFoodMealType('lunch')}
        >
          <SlidersHorizontal size={20} />
          <span>Продукти</span>
        </button>
      </nav>

      {/* Add Food Modal */}
      {addFoodMealType && (
        <FoodSearchModal
          mealType={addFoodMealType}
          customFoods={state.customFoods}
          onClose={() => setAddFoodMealType(null)}
          onAddEntry={handleAddEntry}
          onCreateCustomFood={handleCreateCustomFood}
          onSwitchToScanner={openScanner}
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
