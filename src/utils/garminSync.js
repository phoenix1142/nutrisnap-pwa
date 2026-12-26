/**
 * Garmin Connect integration utilities:
 * 1. Official Garmin Connect Personal API (token exchange + activities + daily summaries)
 * 2. Garmin Connect CSV export parser (English & Ukrainian headers)
 * 3. Garmin TCX XML workout parser
 * 4. iPhone Shortcuts / Apple Health URL sync parser
 */

const GARMIN_BASE = 'https://personal.connectapi.garmin.com';
const TOKEN_PATH = '/personalapitoken-service/personal-api/personal-api-key/token';
const ACTIVITIES_PATH = '/activitylist-service/activities/search/activities';
const DAILY_SUMMARIES_PATH = '/usersummary-service/v2/dailysummaries';

export const WORKOUT_PRESETS = [
  { id: 'running', label: 'Біг', kcalPerMin: 10.5 },
  { id: 'cycling', label: 'Велосипед', kcalPerMin: 8.5 },
  { id: 'walking', label: 'Ходьба', kcalPerMin: 4.5 },
  { id: 'strength', label: 'Силове тренування', kcalPerMin: 6.5 },
  { id: 'swimming', label: 'Плавання', kcalPerMin: 9.0 },
  { id: 'hiit', label: 'Кардіо / HIIT', kcalPerMin: 11.0 },
  { id: 'football', label: 'Футбол / Ігри', kcalPerMin: 9.5 },
  { id: 'yoga', label: 'Йога / Стретчинг', kcalPerMin: 3.5 },
];

export const GARMIN_KEY_EXPIRY_OPTIONS = [
  { days: 30, label: '30 дн.' },
  { days: 90, label: '90 дн.' },
  { days: 180, label: '180 дн.' },
  { days: 365, label: '1 рік' },
];

export const GARMIN_REMINDER_WINDOW_DAYS = 14;

const UK_MONTHS_SHORT = [
  'січ.',
  'лют.',
  'бер.',
  'квіт.',
  'трав.',
  'черв.',
  'лип.',
  'серп.',
  'вер.',
  'жовт.',
  'лист.',
  'груд.',
];

function formatUkShortDate(dateKey) {
  const m = String(dateKey || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dateKey || '';
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  return `${day} ${UK_MONTHS_SHORT[monthIdx] || m[2]} ${year}`;
}

function dateKeyToUtcMs(dateKey) {
  const m = String(dateKey || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function utcMsToDateKey(ms) {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getGarminKeyExpiryInfo(garminConfig, now = new Date()) {
  if (!garminConfig?.apiKey) return null;

  const createdAt = formatGarminDate(garminConfig.keyCreatedAt) || '2026-12-26';
  const expiryDays = Number(garminConfig.keyExpiryDays) > 0 ? Number(garminConfig.keyExpiryDays) : 365;
  const createdMs = dateKeyToUtcMs(createdAt);
  if (Number.isNaN(createdMs)) return null;

  const expiresMs = createdMs + expiryDays * 86400000;
  const expiresAt = utcMsToDateKey(expiresMs);

  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const todayMs = dateKeyToUtcMs(todayKey);
  const daysLeft = Math.round((expiresMs - todayMs) / 86400000);

  let status = 'ok';
  if (daysLeft < 0) status = 'expired';
  else if (daysLeft === 0) status = 'expired_today';
  else if (daysLeft <= 7) status = 'urgent';
  else if (daysLeft <= GARMIN_REMINDER_WINDOW_DAYS) status = 'warning';

  return {
    createdAt,
    expiryDays,
    expiresAt,
    daysLeft,
    status,
    shouldRemind: daysLeft <= GARMIN_REMINDER_WINDOW_DAYS,
    formattedCreatedAt: formatUkShortDate(createdAt),
    formattedExpiresAt: formatUkShortDate(expiresAt),
  };
}

export function formatGarminDate(raw) {
  if (!raw) return null;
  const str = String(raw).trim();
  const isoMatch = str.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const euMatch = str.match(/(\d{2})[./](\d{2})[./](\d{4})/);
  if (euMatch) return `${euMatch[3]}-${euMatch[2]}-${euMatch[1]}`;
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return null;
}

function parseNumberLoose(val) {
  if (val === null || val === undefined) return 0;
  const clean = String(val)
    .replace(/\u00A0/g, '')
    .replace(/\s+/g, '')
    .replace(/,/g, '.')
    .replace(/[^\d.-]/g, '');
  // Handle thousands separators like "1.240" vs decimals "5.4"
  const parts = clean.split('.');
  if (parts.length > 2) {
    return Number(parts.join('')) || 0;
  }
  return Number(clean) || 0;
}

function parseCaloriesLoose(val) {
  if (val === null || val === undefined) return 0;
  // Garmin CSV often uses comma as thousands separator e.g. "1,120" or "540"
  const raw = String(val).trim().replace(/\u00A0/g, '').replace(/\s+/g, '');
  if (/^\d{1,3}(,\d{3})+$/.test(raw)) {
    return Number(raw.replace(/,/g, '')) || 0;
  }
  return Math.round(parseNumberLoose(raw));
}

function parseDurationMinutes(raw) {
  if (!raw) return 0;
  const s = String(raw).trim();
  if (/^\d+:\d{2}(:\d{2})?/.test(s)) {
    const parts = s.split(':').map((p) => Number(p.replace(',', '.')) || 0);
    if (parts.length === 3) return Math.round(parts[0] * 60 + parts[1] + parts[2] / 60);
    if (parts.length === 2) return Math.round(parts[0] + parts[1] / 60);
  }
  const num = parseNumberLoose(s);
  return Math.round(num);
}

function splitCsvLine(line, delimiter = ',') {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Parse Garmin Connect Activities.csv (supports English, Ukrainian, Russian headers).
 * Returns array of { date, workout } objects.
 */
export function parseGarminCsv(csvText) {
  const lines = String(csvText || '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('CSV-файл порожній або не містить тренувань.');
  }

  const headerLine = lines[0];
  const delimiter =
    (headerLine.match(/;/g) || []).length > (headerLine.match(/,/g) || []).length
      ? ';'
      : ',';
  const headers = splitCsvLine(headerLine, delimiter).map((h) => h.toLowerCase());

  const findCol = (patterns) =>
    headers.findIndex((h) => patterns.some((p) => h.includes(p)));

  const colType = findCol(['activity type', 'тип діяльності', 'тип занятия', 'тип']);
  const colDate = findCol(['date', 'дата']);
  const colTitle = findCol(['title', 'назва', 'название', 'name']);
  const colCal = findCol(['calories', 'калор']);
  const colTime = findCol(['time', 'час', 'время', 'duration', 'тривалість']);
  const colDist = findCol(['distance', 'відстань', 'расстояние', 'дистанц']);
  const colHr = findCol(['avg hr', 'середн', 'средн', 'heart rate', 'чсс', 'пульс']);

  if (colDate === -1 || colCal === -1) {
    throw new Error(
      'Не знайдено колонок «Date / Дата» або «Calories / Калорії». Експортуйте CSV зі сторінки «Усі види діяльності» у Garmin Connect.'
    );
  }

  const imported = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i], delimiter);
    const date = formatGarminDate(cols[colDate]);
    const calories = parseCaloriesLoose(cols[colCal]);
    if (!date || calories <= 0) continue;

    const rawType = colType >= 0 ? cols[colType] : '';
    const rawTitle = colTitle >= 0 ? cols[colTitle] : '';
    const name = rawTitle || rawType || 'Тренування Garmin';
    const minutes = colTime >= 0 ? parseDurationMinutes(cols[colTime]) : 0;
    const distanceKm = colDist >= 0 ? Number(parseNumberLoose(cols[colDist]).toFixed(2)) : 0;
    const avgHr = colHr >= 0 ? Math.round(parseNumberLoose(cols[colHr])) : 0;

    imported.push({
      date,
      workout: {
        id: `garmin-csv-${date}-${i}-${calories}`,
        garminKey: `csv:${date}:${name.toLowerCase()}:${calories}:${minutes}`,
        name,
        type: rawType || 'Garmin',
        minutes,
        distanceKm,
        avgHr,
        calories,
        source: 'garmin_csv',
        createdAt: Date.now(),
      },
    });
  }

  if (imported.length === 0) {
    throw new Error('У CSV-файлі не знайдено жодного тренування зі спаленими калоріями.');
  }

  return imported;
}

/**
 * Parse a Garmin Connect .tcx XML activity export in the browser.
 */
export function parseGarminTcx(xmlText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const activities = Array.from(doc.getElementsByTagName('Activity'));
  if (!activities.length) {
    throw new Error('У файлі TCX не знайдено активностей Garmin.');
  }

  const imported = [];
  activities.forEach((act, idx) => {
    const sport = act.getAttribute('Sport') || 'Тренування Garmin';
    const idNode = act.getElementsByTagName('Id')[0];
    const date = formatGarminDate(idNode?.textContent);
    const laps = Array.from(act.getElementsByTagName('Lap'));

    let totalCal = 0;
    let totalSec = 0;
    let totalMeters = 0;
    let hrSum = 0;
    let hrCount = 0;

    laps.forEach((lap) => {
      totalCal += Number(lap.getElementsByTagName('Calories')[0]?.textContent || 0);
      totalSec += Number(lap.getElementsByTagName('TotalTimeSeconds')[0]?.textContent || 0);
      totalMeters += Number(lap.getElementsByTagName('DistanceMeters')[0]?.textContent || 0);
      const hrVal = Number(
        lap.getElementsByTagName('AverageHeartRateBpm')[0]?.getElementsByTagName('Value')[0]
          ?.textContent || 0
      );
      if (hrVal > 0) {
        hrSum += hrVal;
        hrCount += 1;
      }
    });

    const calories = Math.round(totalCal);
    if (!date || calories <= 0) return;

    const minutes = Math.round(totalSec / 60);
    const distanceKm = Number((totalMeters / 1000).toFixed(2));
    const avgHr = hrCount > 0 ? Math.round(hrSum / hrCount) : 0;

    imported.push({
      date,
      workout: {
        id: `garmin-tcx-${date}-${idx}-${calories}`,
        garminKey: `tcx:${idNode?.textContent || date}:${sport}:${calories}`,
        name: `Garmin: ${sport}`,
        type: sport,
        minutes,
        distanceKm,
        avgHr,
        calories,
        source: 'garmin_tcx',
        createdAt: Date.now(),
      },
    });
  });

  if (!imported.length) {
    throw new Error('У TCX-файлі не знайдено даних про спалені калорії.');
  }
  return imported;
}

function unwrapArray(payload, candidateKeys = []) {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === 'object') {
    for (const key of candidateKeys) {
      if (Array.isArray(payload[key])) return payload[key];
    }
    if (payload.calendarDate || payload.date || payload.activityId) {
      return [payload];
    }
  }
  return [];
}

/**
 * Normalize Garmin Personal API JSON responses (activities + v2 daily summaries)
 * into { byDate: { [YYYY-MM-DD]: { workouts: [], activeCalories, steps } } }
 */
export function normalizeGarminApiPayload(activities = [], dailySummaries = []) {
  const byDate = {};

  const ensureDate = (dk) => {
    if (!byDate[dk]) {
      byDate[dk] = { workouts: [], activeCalories: null, steps: null };
    }
    return byDate[dk];
  };

  const activitiesArr = unwrapArray(activities, ['activities', 'activityList', 'data', 'items']);
  activitiesArr.forEach((act) => {
    if (!act || typeof act !== 'object') return;
    const summary = act.summaryDTO || {};
    const date = formatGarminDate(
      act.startTimeLocal ||
        act.startTimeGMT ||
        summary.startTimeLocal ||
        summary.startTimeGMT ||
        act.calendarDate
    );
    const calories = Math.round(
      Number(act.calories ?? summary.calories ?? act.activeKilocalories ?? 0)
    );
    if (!date || calories <= 0) return;

    const bucket = ensureDate(date);
    const typeKey =
      act.activityType?.typeKey ||
      act.activityTypeDTO?.typeKey ||
      act.sportType ||
      'garmin';
    const rawDuration = Number(
      act.duration ?? act.movingDuration ?? summary.duration ?? summary.movingDuration ?? 0
    );
    const minutes = Math.round(rawDuration / 60);
    const rawDistance = Number(act.distance ?? summary.distance ?? 0);
    const distanceKm = Number((rawDistance / 1000).toFixed(2));
    const avgHr = Math.round(Number(act.averageHR ?? summary.averageHR ?? 0));
    const actId = act.activityId ? String(act.activityId) : `${date}-${calories}-${minutes}`;

    bucket.workouts.push({
      id: `garmin-api-${actId}`,
      garminKey: `api:${actId}`,
      name: act.activityName || typeKey || 'Тренування Garmin',
      type: typeKey,
      minutes,
      distanceKm,
      avgHr,
      calories,
      source: 'garmin_api',
      createdAt: Date.now(),
    });
  });

  // Official /usersummary-service/v2/dailysummaries returns:
  // { data: [ { calendarDate, calories: { burnedActive, burnedResting, burnedTotal }, movement: { steps: { value } } } ] }
  const summariesArr = unwrapArray(dailySummaries, ['data', 'dailySummaries', 'summaries', 'items']);

  summariesArr.forEach((sum) => {
    if (!sum || typeof sum !== 'object') return;
    const date = formatGarminDate(sum.calendarDate || sum.date);
    if (!date) return;
    const bucket = ensureDate(date);

    const rawActive =
      sum.calories?.burnedActive ??
      sum.calories?.activeKilocalories ??
      sum.calories?.activeCalories ??
      sum.calories?.active ??
      sum.values?.activeCalories ??
      sum.activeKilocalories ??
      sum.activeCalories ??
      0;

    const rawSteps =
      sum.movement?.steps?.value ??
      (typeof sum.movement?.steps === 'number' ? sum.movement.steps : null) ??
      sum.movement?.totalSteps ??
      sum.values?.totalSteps ??
      sum.totalSteps ??
      sum.steps ??
      0;

    const activeKcal = Math.round(Number(rawActive) || 0);
    const steps = Math.round(Number(rawSteps) || 0);
    if (activeKcal > 0) bucket.activeCalories = activeKcal;
    if (steps > 0) bucket.steps = steps;
  });

  return byDate;
}

export function normalizeProxyUrl(proxyUrl) {
  const trimmed = String(proxyUrl || '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^(https?:\/\/|\/|\.)/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function buildSyncMeta(byDate, endDate, rawActivities, rawSummaries, extra = {}) {
  const activitiesArr = unwrapArray(rawActivities, ['activities', 'activityList', 'data', 'items']);
  const summariesArr = unwrapArray(rawSummaries, ['data', 'dailySummaries', 'summaries', 'items']);
  const todayBucket = (endDate && byDate[endDate]) || null;

  let totalWorkoutsFound = 0;
  let totalDaysWithData = 0;
  let latestActiveDate = null;
  let latestActiveCalories = 0;

  Object.keys(byDate)
    .sort()
    .forEach((dk) => {
      const b = byDate[dk];
      const hasWorkouts = (b.workouts || []).length > 0;
      const hasActive = (b.activeCalories || 0) > 0;
      const hasSteps = (b.steps || 0) > 0;
      totalWorkoutsFound += (b.workouts || []).length;
      if (hasWorkouts || hasActive || hasSteps) {
        totalDaysWithData += 1;
      }
      if (hasActive) {
        latestActiveDate = dk;
        latestActiveCalories = b.activeCalories;
      }
    });

  return {
    rawActivitiesCount: activitiesArr.length,
    rawSummariesCount: summariesArr.length,
    totalWorkoutsFound,
    totalDaysWithData,
    todayActiveCalories: todayBucket?.activeCalories || 0,
    todaySteps: todayBucket?.steps || 0,
    todayWorkoutsCount: (todayBucket?.workouts || []).length,
    latestActiveDate,
    latestActiveCalories,
    actStatus: extra.actStatus ?? null,
    sumStatus: extra.sumStatus ?? null,
  };
}

/**
 * Sync from Official Garmin Connect Personal API.
 * Uses either:
 *  - Custom free Cloudflare Worker proxy URL (if configured)
 *  - Local Express backend /api/garmin/sync (if available)
 *  - Direct fetch to personal.connectapi.garmin.com (fallback)
 */
export async function syncGarminPersonalApi({
  apiKey,
  proxyUrl,
  startDate,
  endDate,
  serverBackendAvailable,
}) {
  const cleanKey = String(apiKey || '')
    .trim()
    .replace(/^['"]+|['"]+$/g, '')
    .replace(/^ApiKey\s+/i, '')
    .trim();
  if (!cleanKey) {
    throw new Error('Введіть ваш Garmin Personal API ключ.');
  }

  const cleanProxy = normalizeProxyUrl(proxyUrl);

  // Path 1: Custom free Cloudflare Worker proxy or Express backend
  const targetBackend = cleanProxy || (serverBackendAvailable ? './api/garmin/sync' : '');
  if (targetBackend) {
    let res;
    try {
      res = await fetch(targetBackend, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: cleanKey, startDate, endDate }),
      });
    } catch {
      throw new Error(
        'Не вдалося підключитися до Cloudflare Worker. Перевірте, що URL починається з https:// і Worker задеплоєний.'
      );
    }

    const rawText = await res.text().catch(() => '');
    let data = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      throw new Error(
        `Cloudflare Worker повернув не JSON (HTTP ${res.status}). Перевірте, що ви вставили правильний URL Worker (https://....workers.dev) і натиснули Deploy.`
      );
    }

    if (!res.ok) {
      throw new Error(data.message || `Помилка синхронізації Garmin (${res.status}).`);
    }

    const byDate = normalizeGarminApiPayload(data.activities, data.dailySummaries);
    const meta = buildSyncMeta(byDate, endDate, data.activities, data.dailySummaries, {
      actStatus: data.actStatus,
      sumStatus: data.sumStatus,
    });
    return { byDate, meta };
  }

  // Path 2: Direct browser attempt (note: Garmin may block browser CORS on static hosting)
  try {
    const tokenRes = await fetch(`${GARMIN_BASE}${TOKEN_PATH}`, {
      method: 'POST',
      headers: { Accept: '*/*', Authorization: `ApiKey ${cleanKey}` },
    });
    if (!tokenRes.ok) {
      throw new Error(
        tokenRes.status === 401
          ? 'Garmin відхилив ключ (401). Перевірте, чи не закінчився термін дії ключа.'
          : `Помилка отримання токена Garmin (${tokenRes.status}).`
      );
    }
    const rawToken = (await tokenRes.text()).trim();
    let bearer = rawToken;
    if (rawToken.startsWith('{')) {
      const parsed = JSON.parse(rawToken);
      bearer = parsed.access_token || parsed.token || rawToken;
    }

    const authHeaders = { Accept: 'application/json', Authorization: `Bearer ${bearer}` };
    const [actRes, sumRes] = await Promise.all([
      fetch(`${GARMIN_BASE}${ACTIVITIES_PATH}?start=0&limit=30`, { headers: authHeaders }),
      fetch(
        `${GARMIN_BASE}${DAILY_SUMMARIES_PATH}?startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`,
        { headers: authHeaders }
      ),
    ]);

    const activities = actRes.ok ? await actRes.json() : [];
    const dailySummaries = sumRes.ok ? await sumRes.json() : [];
    const byDate = normalizeGarminApiPayload(activities, dailySummaries);
    const meta = buildSyncMeta(byDate, endDate, activities, dailySummaries, {
      actStatus: actRes.status,
      sumStatus: sumRes.status,
    });
    return { byDate, meta };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('Failed to fetch') || msg.includes('NetworkError') || msg.includes('Load failed')) {
      const corsErr = new Error(
        'Браузер заблокував прямий запит до Garmin через CORS. Для автоматичної синхронізації з GitHub Pages підключіть безкоштовний Cloudflare Worker (інструкція нижче) або скористайтеся імпортом CSV/TCX чи iPhone «Швидкі команди».'
      );
      corsErr.code = 'CORS_BLOCKED';
      throw corsErr;
    }
    throw err;
  }
}

/**
 * Parse iOS Shortcuts / Apple Health URL sync params:
 * ?garmin_sync=1&burned=542,8&steps=9400&date=2026-12-26
 * Supports Ukrainian/EU decimal commas ("542,8"), spaces ("1 240,5"), and units ("542 ккал").
 * Default mode is 'daily_sync' so repeated runs during the day update today's total without duplicates.
 */
export function parseUrlGarminSync(searchString) {
  const params = new URLSearchParams(searchString);
  if (params.get('garmin_sync') !== '1' && !params.has('burned')) return null;

  const parseSingleLine = (raw) => {
    if (!raw) return 0;
    const cleaned = String(raw)
      .replace(/\u00A0/g, '')
      .replace(/[ \t]+/g, '')
      .replace(/,/g, '.')
      .replace(/[^\d.]/g, '');
    const parts = cleaned.split('.');
    if (parts.length > 2) {
      const dec = parts.pop();
      return Number(`${parts.join('')}.${dec}`) || 0;
    }
    return Number(cleaned) || 0;
  };

  const parseLocalized = (raw) => {
    if (!raw) return 0;
    const lines = String(raw)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return 0;
    // If iOS Shortcuts passes multiple grouped days separated by newlines, use the latest entry
    const nums = lines.map(parseSingleLine);
    for (let i = nums.length - 1; i >= 0; i -= 1) {
      if (nums[i] > 0) return nums[i];
    }
    return nums[nums.length - 1] || 0;
  };

  const burned = Math.round(parseLocalized(params.get('burned')));
  const steps = Math.round(parseLocalized(params.get('steps')));
  if (burned <= 0 && steps <= 0) return null;

  const date = formatGarminDate(params.get('date')) || formatGarminDate(new Date().toISOString());
  const mode = params.get('mode') || 'daily_sync'; // 'daily_sync' | 'workout' | 'daily_active'
  const name =
    params.get('workout') ||
    (mode === 'daily_sync' ? 'Активність Garmin · Apple Health' : 'Garmin Connect (iPhone)');
  const minutes = Math.round(parseLocalized(params.get('minutes')));
  const distanceKm = Number(parseLocalized(params.get('distance')).toFixed(2));
  const avgHr = Math.round(parseLocalized(params.get('hr')));

  return {
    date,
    burned,
    steps,
    mode,
    workout:
      mode === 'daily_active' || burned <= 0
        ? null
        : {
            id: mode === 'daily_sync' ? `garmin-health-daily-${date}` : `garmin-shortcut-${Date.now()}`,
            garminKey:
              mode === 'daily_sync'
                ? `health_daily:${date}`
                : `shortcut:${date}:${name.toLowerCase()}:${burned}:${minutes}`,
            name,
            type: 'Garmin · Apple Health',
            minutes,
            distanceKm,
            avgHr,
            calories: burned,
            source: 'ios_shortcut',
            createdAt: Date.now(),
          },
  };
}

/**
 * Compute effective burned calories added to the daily limit for a given day.
 */
export function getDayBurnedCalories(dayData, calorieMode = 'all_active') {
  const workouts = dayData?.workouts || [];
  const workoutSum = workouts.reduce((s, w) => s + (Number(w.calories) || 0), 0);
  const dailyActive = Number(dayData?.garminActiveCalories || 0);

  if (calorieMode === 'all_active' && dailyActive > 0) {
    return Math.max(Math.round(dailyActive), Math.round(workoutSum));
  }
  return Math.round(workoutSum);
}

export const CLOUDFLARE_WORKER_SNIPPET = `export default {
  async fetch(request) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'POST') return new Response('Use POST', { status: 405, headers: cors });

    try {
      const { apiKey, startDate, endDate } = await request.json();
      const base = 'https://personal.connectapi.garmin.com';
      const tokenRes = await fetch(base + '/personalapitoken-service/personal-api/personal-api-key/token', {
        method: 'POST',
        headers: { Accept: '*/*', Authorization: 'ApiKey ' + apiKey },
      });
      if (!tokenRes.ok) {
        return Response.json({ message: 'Garmin відхилив ключ (' + tokenRes.status + ')' }, { status: tokenRes.status, headers: cors });
      }
      const rawToken = (await tokenRes.text()).trim();
      const bearer = rawToken.startsWith('{') ? (JSON.parse(rawToken).access_token || rawToken) : rawToken;
      const headers = { Accept: 'application/json', Authorization: 'Bearer ' + bearer };

      const [actRes, sumRes] = await Promise.all([
        fetch(base + '/activitylist-service/activities/search/activities?start=0&limit=30', { headers }),
        fetch(base + '/usersummary-service/v2/dailysummaries?startDate=' + startDate + '&endDate=' + endDate, { headers }),
      ]);
      const activities = actRes.ok ? await actRes.json() : [];
      const dailySummaries = sumRes.ok ? await sumRes.json() : [];
      return Response.json({ activities, dailySummaries, actStatus: actRes.status, sumStatus: sumRes.status }, { headers: cors });
    } catch (e) {
      return Response.json({ message: e.message }, { status: 500, headers: cors });
    }
  }
};`;
