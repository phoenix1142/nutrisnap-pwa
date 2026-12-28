import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Image as ImageIcon,
  X,
  RefreshCw,
  AlertCircle,
  KeyRound,
  Check,
  ExternalLink,
  RotateCcw,
} from 'lucide-react';
import { MEAL_TYPES } from '../utils/nutrition.js';
import {
  analyzeFoodPhoto,
  captureVideoFrame,
  compressImageFile,
} from '../utils/aiFoodAnalyzer.js';

export default function ScannerView({
  defaultMealType,
  geminiApiKey,
  serverGeminiConfigured,
  onSaveApiKey,
  onAddEntry,
  onInstantScan,
  onCancel,
}) {
  const [mealType, setMealType] = useState(defaultMealType || 'lunch');
  const mealTypeRef = useRef(mealType);

  const [cameraStatus, setCameraStatus] = useState('starting'); // 'starting' | 'live' | 'fallback'
  const [cameraSession, setCameraSession] = useState(0);
  const [cameraError, setCameraError] = useState('');
  const [capturedUrl, setCapturedUrl] = useState('');
  const [pendingFrame, setPendingFrame] = useState(null); // { base64, mimeType, thumbUrl }
  const [isScanning, setIsScanning] = useState(false);
  const [scanSeconds, setScanSeconds] = useState(0);
  const [scanNote, setScanNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [notFoodNotice, setNotFoodNotice] = useState(null);
  const [needsKeyPrompt, setNeedsKeyPrompt] = useState(false);
  const [inlineKey, setInlineKey] = useState(geminiApiKey || '');

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const abortRef = useRef(null);
  const isMountedRef = useRef(true);
  const galleryInputRef = useRef(null);
  const fallbackCameraInputRef = useRef(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!isScanning) {
      setScanSeconds(0);
      return undefined;
    }
    const startedAt = Date.now();
    const id = setInterval(() => {
      setScanSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);
    return () => clearInterval(id);
  }, [isScanning]);

  useEffect(() => {
    if (defaultMealType) {
      setMealType(defaultMealType);
      mealTypeRef.current = defaultMealType;
    }
  }, [defaultMealType]);

  const handleSelectMeal = (id) => {
    setMealType(id);
    mealTypeRef.current = id;
  };

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore track stop errors
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (capturedUrl) {
      stopCamera();
      return undefined;
    }

    let cancelled = false;

    const bootCamera = async () => {
      stopCamera();
      setCameraError('');
      setCameraStatus('starting');

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        if (!cancelled) {
          setCameraStatus('fallback');
          setCameraError('Вбудована камера недоступна у цьому браузері.');
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 960 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled || !isMountedRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const videoEl = videoRef.current;
        if (videoEl) {
          videoEl.srcObject = stream;
          try {
            await videoEl.play();
          } catch {
            // iOS may start playback once metadata arrives
          }
        }
        setCameraStatus('live');
      } catch (err) {
        if (cancelled || !isMountedRef.current) return;
        const name = err?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError('Надайте дозвіл на камеру або оберіть фото нижче.');
        } else {
          setCameraError('Не вдалося запустити камеру напряму.');
        }
        setCameraStatus('fallback');
      }
    };

    bootCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [capturedUrl, cameraSession, stopCamera]);

  const runAnalysisAndAutoAdd = useCallback(
    async (frame, explicitKey = geminiApiKey) => {
      if (!frame?.base64) return;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsScanning(true);
      setScanNote('');
      setErrorMsg('');
      setNotFoodNotice(null);
      setNeedsKeyPrompt(false);

      const targetMeal = mealTypeRef.current;

      try {
        const result = await analyzeFoodPhoto({
          base64: frame.base64,
          mimeType: frame.mimeType,
          userApiKey: explicitKey,
          serverConfigured: serverGeminiConfigured,
          signal: controller.signal,
          onModelFallback: () => {
            if (isMountedRef.current) {
              setScanNote('Підключаю резервний сервер ШІ...');
            }
          },
        });

        if (!isMountedRef.current || controller.signal.aborted) return;

        if (!result.isFood) {
          setNotFoodNotice({
            title: result.dishName || 'Їжу не розпізнано',
            tip: result.nutritionTip || 'Наведіть камеру ближче на страву та зробіть фото ще раз.',
          });
          setIsScanning(false);
          return;
        }

        const totalGrams =
          result.estimatedWeightGrams > 0
            ? result.estimatedWeightGrams
            : (result.items || []).reduce((sum, it) => sum + (it.grams || 0), 0) || 250;

        onAddEntry(targetMeal, {
          id: `ai-entry-${Date.now()}`,
          name: result.dishName || 'Розпізнана страва',
          grams: Math.round(totalGrams),
          calories: Math.max(0, Math.round(result.calories || 0)),
          protein: Math.max(0, Number(Number(result.protein || 0).toFixed(1))),
          fat: Math.max(0, Number(Number(result.fat || 0).toFixed(1))),
          carbs: Math.max(0, Number(Number(result.carbs || 0).toFixed(1))),
          source: 'ai',
          image: frame.thumbUrl || undefined,
          createdAt: Date.now(),
        });
      } catch (err) {
        if (!isMountedRef.current) return;
        if (err?.code === 'ABORTED' || controller.signal.aborted) {
          setIsScanning(false);
          return;
        }
        if (err?.code === 'NO_API_KEY') {
          setNeedsKeyPrompt(true);
        } else {
          setErrorMsg(err instanceof Error ? err.message : 'Не вдалося проаналізувати фото.');
        }
        setIsScanning(false);
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [geminiApiKey, onAddEntry, serverGeminiConfigured]
  );

  const handleShutter = async () => {
    if (isScanning || cameraStatus !== 'live' || !videoRef.current) return;
    setErrorMsg('');
    setNotFoodNotice(null);
    try {
      const frame = captureVideoFrame(videoRef.current);
      stopCamera();
      const ready = Boolean(geminiApiKey || serverGeminiConfigured);
      if (ready && onInstantScan) {
        onInstantScan(mealTypeRef.current, {
          base64: frame.base64,
          mimeType: frame.mimeType,
          thumbUrl: frame.thumbUrl,
        });
        return;
      }
      setCapturedUrl(frame.dataUrl);
      setPendingFrame({
        base64: frame.base64,
        mimeType: frame.mimeType,
        thumbUrl: frame.thumbUrl,
      });
      await runAnalysisAndAutoAdd(frame);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Не вдалося зробити знімок.');
    }
  };

  const handleFileSelected = useCallback(
    async (file) => {
      if (!file || !file.type.startsWith('image/')) {
        setErrorMsg('Оберіть зображення формату JPG, PNG або WebP.');
        return;
      }
      stopCamera();
      setErrorMsg('');
      setNotFoodNotice(null);
      try {
        const compressed = await compressImageFile(file);
        const frame = {
          base64: compressed.base64,
          mimeType: compressed.mimeType,
          thumbUrl: compressed.thumbUrl,
        };
        const ready = Boolean(geminiApiKey || serverGeminiConfigured);
        if (ready && onInstantScan) {
          onInstantScan(mealTypeRef.current, frame);
          return;
        }
        setCapturedUrl(compressed.dataUrl);
        setPendingFrame(frame);
        await runAnalysisAndAutoAdd(frame);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Помилка обробки фото.');
      }
    },
    [geminiApiKey, onInstantScan, runAnalysisAndAutoAdd, serverGeminiConfigured, stopCamera]
  );

  // Desktop Ctrl+V paste support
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
  }, [handleFileSelected]);

  const handleRetake = () => {
    abortRef.current?.abort();
    setCapturedUrl('');
    setPendingFrame(null);
    setErrorMsg('');
    setNotFoodNotice(null);
    setNeedsKeyPrompt(false);
    setIsScanning(false);
    setScanNote('');
    setCameraStatus('starting');
    setCameraSession((s) => s + 1);
  };

  const handleRetryCamera = () => {
    setCameraError('');
    setCameraStatus('starting');
    setCameraSession((s) => s + 1);
  };

  const handleSaveInlineKey = async () => {
    const clean = inlineKey.trim();
    if (!clean) return;
    onSaveApiKey(clean);
    setNeedsKeyPrompt(false);
    if (pendingFrame) {
      if (onInstantScan) {
        onInstantScan(mealTypeRef.current, pendingFrame, clean);
      } else {
        await runAnalysisAndAutoAdd(pendingFrame, clean);
      }
    }
  };

  const aiReady = Boolean(geminiApiKey || serverGeminiConfigured);
  const activeMealLabel =
    MEAL_TYPES.find((m) => m.id === mealType)?.label || 'Прийом їжі';

  return (
    <div className="instant-scanner-wrap stack">
      {/* Hidden file inputs for gallery & fallback */}
      <input
        ref={galleryInputRef}
        id="gallery-file-input"
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFileSelected(f);
          e.target.value = '';
        }}
      />
      <input
        ref={fallbackCameraInputRef}
        id="camera-file-input"
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFileSelected(f);
          e.target.value = '';
        }}
      />

      {/* Compact Meal Target Pills */}
      <div className="scanner-meal-bar" role="group" aria-label="Прийом їжі">
        {MEAL_TYPES.map((m) => (
          <button
            key={m.id}
            id={`scanner-meal-${m.id}`}
            type="button"
            disabled={isScanning}
            className={`scanner-meal-pill ${mealType === m.id ? 'active' : ''}`}
            onClick={() => handleSelectMeal(m.id)}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Inline free Gemini API key prompt if not configured yet */}
      {(!aiReady || needsKeyPrompt) && (
        <div className="ai-status-banner info" style={{ marginBottom: 0 }}>
          <KeyRound size={17} style={{ flexShrink: 0, marginTop: 2 }} />
          <div className="stack" style={{ gap: 8, width: '100%' }}>
            <div>
              <strong>Потрібен безкоштовний Gemini API ключ</strong>, щоб ШІ розпізнав фото та одразу
              додав його у «{activeMealLabel}».
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                id="scanner-inline-key-input"
                type="password"
                className="text-input"
                style={{ flex: 1, minWidth: 160, padding: '8px 12px' }}
                placeholder="AIzaSy..."
                value={inlineKey}
                onChange={(e) => setInlineKey(e.target.value)}
              />
              <button
                id="scanner-save-key-btn"
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleSaveInlineKey}
              >
                <Check size={15} /> Зберегти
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
                fontSize: '0.78rem',
                fontWeight: 700,
                color: 'var(--link-accent)',
              }}
            >
              Отримати безкоштовний ключ <ExternalLink size={12} />
            </a>
          </div>
        </div>
      )}

      {/* Main Live Camera / Captured Stage */}
      <section className="card live-camera-card">
        {!capturedUrl && cameraStatus !== 'fallback' ? (
          <>
            <div className="live-camera-stage">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={() => {
                  videoRef.current?.play?.().catch(() => {});
                  setCameraStatus('live');
                }}
              />
              <div className="live-camera-badge">
                Одразу у «{activeMealLabel}»
              </div>
              {cameraStatus === 'starting' && (
                <div className="scan-overlay">
                  <RefreshCw size={24} className="spin" />
                  <span>Запускаю камеру...</span>
                </div>
              )}
            </div>

            <div className="camera-controls-bar">
              <button
                id="open-gallery-btn"
                type="button"
                className="camera-side-btn"
                aria-label="Обрати з галереї"
                onClick={() => galleryInputRef.current?.click()}
              >
                <ImageIcon size={20} />
                <span>Галерея</span>
              </button>

              <button
                id="shutter-capture-btn"
                type="button"
                className="shutter-btn"
                disabled={cameraStatus !== 'live' || isScanning}
                aria-label="Сфотографувати та додати їжу"
                onClick={handleShutter}
              >
                <span className="shutter-btn-inner" />
              </button>

              <button
                id="close-scanner-btn"
                type="button"
                className="camera-side-btn"
                aria-label="Назад у щоденник"
                onClick={() => {
                  stopCamera();
                  onCancel?.();
                }}
              >
                <X size={20} />
                <span>Закрити</span>
              </button>
            </div>
          </>
        ) : capturedUrl ? (
          <div className="stack" style={{ gap: 12 }}>
            <div className="live-camera-stage">
              <img src={capturedUrl} alt="Знімок їжі" />
              {isScanning && (
                <div className="scan-overlay">
                  <div className="scan-laser" />
                  <RefreshCw size={26} className="spin" />
                  <span>Додаю у «{activeMealLabel}»...</span>
                  <span className="scan-substatus tabular">
                    {scanNote
                      ? `${scanNote} (${scanSeconds} с)`
                      : scanSeconds >= 1
                        ? `ШІ аналізує фото · ${scanSeconds} с`
                        : 'Швидкий ШІ-аналіз...'}
                  </span>
                  <button
                    id="cancel-scan-btn"
                    type="button"
                    className="scan-cancel-btn"
                    onClick={handleRetake}
                  >
                    Скасувати
                  </button>
                </div>
              )}
            </div>

            {notFoodNotice && (
              <div className="ai-status-banner warn" style={{ marginBottom: 0 }}>
                <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                <div>
                  <strong>{notFoodNotice.title}</strong>
                  <div style={{ marginTop: 3 }}>{notFoodNotice.tip}</div>
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="ai-status-banner error" role="alert" style={{ marginBottom: 0 }}>
                <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{errorMsg}</span>
              </div>
            )}

            {!isScanning && (
              <div style={{ display: 'flex', gap: 8 }}>
                {errorMsg && pendingFrame && (
                  <button
                    id="retry-analysis-btn"
                    type="button"
                    className="btn btn-primary"
                    style={{ flex: 1 }}
                    onClick={() => runAnalysisAndAutoAdd(pendingFrame)}
                  >
                    <RefreshCw size={16} /> Повторити
                  </button>
                )}
                <button
                  id="retake-photo-btn"
                  type="button"
                  className={`btn ${errorMsg ? 'btn-secondary' : 'btn-primary'}`}
                  style={{ flex: 1 }}
                  onClick={handleRetake}
                >
                  <RotateCcw size={16} /> Зняти ще раз
                </button>
              </div>
            )}
          </div>
        ) : (
          /* Fallback UI when live WebRTC camera isn't available or permission denied */
          <div className="camera-fallback-box">
            <div className="dropzone-icon">
              <Camera size={26} />
            </div>
            <div className="camera-fallback-title">Фото одразу у «{activeMealLabel}»</div>
            <p className="camera-fallback-sub">
              {cameraError || 'Зробіть фото або виберіть з галереї — страва додасться автоматично.'}
            </p>
            <div className="camera-fallback-actions">
              <button
                id="open-camera-btn"
                type="button"
                className="btn btn-primary"
                onClick={() => fallbackCameraInputRef.current?.click()}
              >
                <Camera size={17} /> Зробити фото
              </button>
              <button
                id="open-gallery-btn"
                type="button"
                className="btn btn-secondary"
                onClick={() => galleryInputRef.current?.click()}
              >
                <ImageIcon size={17} /> З галереї
              </button>
            </div>
            <div className="camera-fallback-footer">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={handleRetryCamera}
              >
                <RefreshCw size={14} /> Увімкнути камеру
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => onCancel?.()}
              >
                Назад
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
