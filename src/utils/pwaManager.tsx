import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  RefreshCw,
  Smartphone,
  Sparkles,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { registerSW } from 'virtual:pwa-register';

export const APP_VERSION = '2.5.0';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PWAState {
  needRefresh: boolean;
  offlineReady: boolean;
  swRegistered: boolean;
  checking: boolean;
  updating: boolean;
  isOnline: boolean;
  isInstalled: boolean;
  hasNativePrompt: boolean;
  isIOS: boolean;
  lastCheckedAt: string | null;
  statusMessage: string | null;
  installDismissed: boolean;
}

const DISMISS_INSTALL_KEY = 'electrician_pwa_install_dismissed_v1';

const state: PWAState = {
  needRefresh: false,
  offlineReady: false,
  swRegistered: false,
  checking: false,
  updating: false,
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  isInstalled:
    typeof window !== 'undefined'
      ? window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true
      : false,
  hasNativePrompt: false,
  isIOS:
    typeof navigator !== 'undefined'
      ? /iPad|iPhone|iPod/.test(navigator.userAgent) &&
        !(window as Window & { MSStream?: unknown }).MSStream
      : false,
  lastCheckedAt: null,
  statusMessage: null,
  installDismissed: (() => {
    try {
      return localStorage.getItem(DISMISS_INSTALL_KEY) === '1';
    } catch {
      return false;
    }
  })(),
};

const listeners = new Set<() => void>();
let initialized = false;
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let swRegistration: ServiceWorkerRegistration | undefined;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;

function notify() {
  listeners.forEach((fn) => fn());
}

function setState(patch: Partial<PWAState>) {
  Object.assign(state, patch);
  notify();
}

export function initPWAManager(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  // Track install prompt on Android Chromium
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    setState({ hasNativePrompt: true });
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    setState({
      isInstalled: true,
      hasNativePrompt: false,
      statusMessage: 'تم تثبيت التطبيق على جهازك ويعمل الآن بدون إنترنت',
    });
  });

  window.addEventListener('online', () => setState({ isOnline: true }));
  window.addEventListener('offline', () => setState({ isOnline: false }));

  const mm = window.matchMedia('(display-mode: standalone)');
  const onDisplayChange = (e: MediaQueryListEvent) => {
    setState({ isInstalled: e.matches });
  };
  mm.addEventListener?.('change', onDisplayChange);

  // Register Workbox Service Worker with prompt-based in-app update control
  try {
    updateSWFn = registerSW({
      immediate: true,
      onNeedRefresh() {
        setState({
          needRefresh: true,
          checking: false,
          statusMessage: 'يتوفر تحديث داخلي جديد للتطبيق — جاهز للتثبيت الآن',
        });
      },
      onOfflineReady() {
        setState({
          offlineReady: true,
          swRegistered: true,
        });
      },
      onRegisteredSW(_swUrl, registration) {
        swRegistration = registration;
        setState({ swRegistered: Boolean(registration) });

        if (registration) {
          if (registration.waiting) {
            setState({
              needRefresh: true,
              statusMessage: 'يتوفر تحديث داخلي جديد للتطبيق — جاهز للتثبيت الآن',
            });
          }

          // Background check every 30 minutes when online
          window.setInterval(() => {
            if (navigator.onLine) {
              registration.update().catch(() => {});
            }
          }, 30 * 60 * 1000);

          // Also check silently when returning to the app
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible' && navigator.onLine) {
              registration.update().catch(() => {});
            }
          });
        }
      },
      onRegisterError() {
        setState({ swRegistered: false });
      },
    });
  } catch {
    // Graceful fallback in environments blocking SW
  }
}

export async function checkForInternalUpdate(): Promise<void> {
  initPWAManager();
  if (!navigator.onLine) {
    setState({
      statusMessage: 'أنت حالياً بدون إنترنت — سيفحص التحديث تلقائياً عند توفر الشبكة',
    });
    return;
  }

  setState({ checking: true, statusMessage: 'جاري البحث عن تحديثات داخلية...' });

  try {
    const reg =
      swRegistration ??
      ('serviceWorker' in navigator
        ? await navigator.serviceWorker.getRegistration()
        : undefined);
    swRegistration = reg;

    if (reg) {
      await reg.update();
      const nowStr = new Date().toLocaleTimeString('ar-IQ', {
        hour: '2-digit',
        minute: '2-digit',
      });
      if (reg.waiting || reg.installing || state.needRefresh) {
        setState({
          checking: false,
          needRefresh: true,
          lastCheckedAt: nowStr,
          statusMessage: 'تم العثور على تحديث داخلي جديد! اضغط (تحديث الآن)',
        });
      } else {
        setState({
          checking: false,
          lastCheckedAt: nowStr,
          statusMessage: 'التطبيق محدث إلى أحدث إصدار متاح',
        });
      }
    } else {
      setState({
        checking: false,
        lastCheckedAt: new Date().toLocaleTimeString('ar-IQ', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        statusMessage: 'تم التحقق — التطبيق يعمل بالنسخة الحالية',
      });
    }
  } catch {
    setState({
      checking: false,
      statusMessage: 'تعذر الوصول للخادم حالياً — تم الإبقاء على النسخة المحلية',
    });
  }
}

export async function applyInternalUpdate(): Promise<void> {
  setState({ updating: true, statusMessage: 'جاري تثبيت التحديث الداخلي...' });
  try {
    if (updateSWFn) {
      await updateSWFn(true);
    } else if (swRegistration?.waiting) {
      swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
      window.location.reload();
    } else {
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
}

export async function triggerAndroidInstall(): Promise<'prompted' | 'manual_guide'> {
  if (deferredPrompt) {
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    deferredPrompt = null;
    if (choice.outcome === 'accepted') {
      setState({
        hasNativePrompt: false,
        isInstalled: true,
        statusMessage: 'جاري تثبيت التطبيق على شاشة الأندرويد...',
      });
    } else {
      setState({ hasNativePrompt: false });
    }
    return 'prompted';
  }
  return 'manual_guide';
}

export function dismissInstallBanner(): void {
  try {
    localStorage.setItem(DISMISS_INSTALL_KEY, '1');
  } catch {
    // ignore
  }
  setState({ installDismissed: true });
}

export function dismissUpdateNotice(): void {
  setState({ needRefresh: false });
}

export function usePWAState(): PWAState {
  const [, setTick] = useState(0);
  useEffect(() => {
    initPWAManager();
    const listener = () => setTick((t) => t + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
  return { ...state };
}

/**
 * Floating In-App Update Banner shown when a new app bundle is ready
 */
export const PWAUpdateBanner: React.FC = () => {
  const pwa = usePWAState();
  if (!pwa.needRefresh) return null;

  return (
    <div
      dir="rtl"
      className="fixed bottom-20 left-3 right-3 sm:left-auto sm:right-4 sm:w-96 z-50 rounded-2xl bg-gradient-to-l from-blue-700 to-blue-600 text-white border border-blue-400/50 shadow-2xl p-3 flex items-center gap-3 animate-popover-in print:hidden"
    >
      <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
        <Sparkles className="w-5 h-5 text-amber-300" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-xs font-extrabold leading-tight">تحديث داخلي جديد متاح</div>
        <div className="text-[11px] text-blue-100 mt-0.5 truncate">
          حدّث التطبيق مباشرة دون فقدان بياناتك أو مشاريعك
        </div>
      </div>
      <button
        type="button"
        disabled={pwa.updating}
        onClick={() => void applyInternalUpdate()}
        className="px-3 py-1.5 rounded-xl bg-white text-blue-700 hover:bg-blue-50 text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${pwa.updating ? 'animate-spin' : ''}`} />
        <span>{pwa.updating ? 'جاري...' : 'تحديث'}</span>
      </button>
      <button
        type="button"
        onClick={dismissUpdateNotice}
        title="لاحقاً"
        className="p-1 rounded-lg hover:bg-white/15 text-blue-100 cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

/**
 * Compact Install Card on StartScreen Home Tab (auto-hidden when already installed)
 */
export const PWAInstallBanner: React.FC = () => {
  const pwa = usePWAState();
  const [showManualModal, setShowManualModal] = useState(false);

  if (pwa.isInstalled || pwa.installDismissed) return null;

  const handleInstallClick = async () => {
    const res = await triggerAndroidInstall();
    if (res === 'manual_guide') {
      setShowManualModal(true);
    }
  };

  return (
    <>
      <div className="mb-3 rounded-2xl bg-white/95 dark:bg-[#222831] border border-blue-200 dark:border-[#303947] px-3.5 py-2.5 shadow-xs flex items-center gap-2.5">
        <img
          src="/pwa-192x192.png"
          alt="ورشة الكهربائي"
          className="w-10 h-10 rounded-xl object-cover shrink-0"
        />
        <div className="flex-1 min-w-0">
          <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
            ثبّت ورشة الكهربائي كتطبيق أندرويد
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            يعمل بالكامل بدون إنترنت مع تحديث داخلي تلقائي
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer shadow-xs"
        >
          <Download className="w-3.5 h-3.5" />
          <span>تثبيت</span>
        </button>
        <button
          type="button"
          onClick={dismissInstallBanner}
          title="إخفاء"
          className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {showManualModal && (
        <PWAInstallGuideModal isIOS={pwa.isIOS} onClose={() => setShowManualModal(false)} />
      )}
    </>
  );
};

/**
 * Dedicated Settings Card for Android App Installation, Offline Cache, and Internal Updates
 */
export const PWAStatusSettingsCard: React.FC = () => {
  const pwa = usePWAState();
  const [showManualModal, setShowManualModal] = useState(false);

  const handleInstall = async () => {
    const res = await triggerAndroidInstall();
    if (res === 'manual_guide') {
      setShowManualModal(true);
    }
  };

  return (
    <>
      <div className="bg-white dark:bg-[#222831] border border-blue-100 dark:border-[#2f3744] rounded-2xl p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-[#2f3744]">
          <h2 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>تطبيق الأندرويد والتحديث الداخلي</span>
          </h2>
          <span className="text-[11px] font-mono-tech font-bold px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-[#191f28] text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-[#303947]">
            v{APP_VERSION}
          </span>
        </div>

        {/* Status pills row */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-100 dark:border-[#303947]">
            {pwa.offlineReady || pwa.swRegistered ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : (
              <Download className="w-4 h-4 text-blue-500 shrink-0" />
            )}
            <div className="min-w-0">
              <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                العمل بدون إنترنت
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {pwa.offlineReady || pwa.swRegistered
                  ? 'ملفات التطبيق محفوظة محلياً'
                  : 'يتم تهيئة الحفظ المحلي'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-100 dark:border-[#303947]">
            {pwa.isOnline ? (
              <Wifi className="w-4 h-4 text-blue-500 shrink-0" />
            ) : (
              <WifiOff className="w-4 h-4 text-amber-500 shrink-0" />
            )}
            <div className="min-w-0">
              <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                {pwa.isInstalled ? 'مُثبّت كتطبيق مستقل' : 'وضع المتصفح'}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {pwa.isOnline ? 'متصل بالشبكة' : 'يعمل بدون إنترنت'}
              </div>
            </div>
          </div>
        </div>

        {pwa.statusMessage && (
          <div
            className={`p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
              pwa.needRefresh
                ? 'bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100'
                : 'bg-blue-50/70 dark:bg-[#191f28] border border-blue-200/70 dark:border-[#303947] text-slate-700 dark:text-slate-200'
            }`}
          >
            <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>{pwa.statusMessage}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-extrabold">
          {!pwa.isInstalled && (
            <button
              type="button"
              onClick={() => void handleInstall()}
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white cursor-pointer shadow-xs"
            >
              <Download className="w-4 h-4" />
              <span>تثبيت التطبيق على أندرويد</span>
            </button>
          )}

          {pwa.needRefresh ? (
            <button
              type="button"
              disabled={pwa.updating}
              onClick={() => void applyInternalUpdate()}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shadow-xs ${
                pwa.isInstalled ? 'sm:col-span-2' : ''
              }`}
            >
              <RefreshCw className={`w-4 h-4 ${pwa.updating ? 'animate-spin' : ''}`} />
              <span>{pwa.updating ? 'جاري التحديث...' : 'تثبيت التحديث الداخلي الآن'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={pwa.checking}
              onClick={() => void checkForInternalUpdate()}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-50 dark:hover:bg-[#2a3340] border border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-300 cursor-pointer disabled:opacity-60 ${
                pwa.isInstalled ? 'sm:col-span-2' : ''
              }`}
            >
              <RefreshCw className={`w-4 h-4 ${pwa.checking ? 'animate-spin' : ''}`} />
              <span>
                {pwa.checking ? 'جاري الفحص...' : 'التحقق من التحديث الداخلي'}
              </span>
            </button>
          )}
        </div>

        {pwa.lastCheckedAt && (
          <div className="text-[10px] text-slate-400 dark:text-slate-500 text-center">
            آخر فحص للتحديث: {pwa.lastCheckedAt}
          </div>
        )}
      </div>

      {showManualModal && (
        <PWAInstallGuideModal isIOS={pwa.isIOS} onClose={() => setShowManualModal(false)} />
      )}
    </>
  );
};

const PWAInstallGuideModal: React.FC<{ isIOS: boolean; onClose: () => void }> = ({
  isIOS,
  onClose,
}) => (
  <div
    onClick={onClose}
    className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
  >
    <div
      onClick={(e) => e.stopPropagation()}
      className="w-full max-w-sm bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-4 space-y-3 shadow-2xl animate-popover-in"
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-blue-100 dark:border-[#303947]">
        <div className="flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
            خطوات تثبيت التطبيق على جهازك
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-slate-500 hover:bg-blue-50 dark:hover:bg-[#2a3340] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {isIOS ? (
        <ol className="text-xs text-slate-700 dark:text-slate-200 space-y-2 list-decimal pr-4 leading-relaxed">
          <li>افتح التطبيق في متصفح Safari.</li>
          <li>اضغط على أيقونة المشاركة (Share) أسفل الشاشة.</li>
          <li>اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.</li>
          <li>سيعمل بعدها كتطبيق مستقل بدون إنترنت.</li>
        </ol>
      ) : (
        <ol className="text-xs text-slate-700 dark:text-slate-200 space-y-2 list-decimal pr-4 leading-relaxed">
          <li>افتح رابط التطبيق في متصفح Chrome على الأندرويد.</li>
          <li>اضغط على قائمة النقاط الثلاث (⋮) في أعلى المتصفح.</li>
          <li>اختر <strong>تثبيت التطبيق (Install app)</strong> أو <strong>الإضافة إلى الشاشة الرئيسية</strong>.</li>
          <li>سيظهر التطبيق كأيقونة مستقلّة على هاتفك ويعمل بالكامل بدون إنترنت مع ميزة التحديث الداخلي.</li>
        </ol>
      )}

      <button
        type="button"
        onClick={onClose}
        className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
      >
        حسناً
      </button>
    </div>
  </div>
);
