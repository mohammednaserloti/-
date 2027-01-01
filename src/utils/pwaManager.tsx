import React, { useEffect, useState } from 'react';
import { APP_NAME } from '../config/branding';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Download,
  RefreshCw,
  Smartphone,
  Sparkles,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { registerSW } from 'virtual:pwa-register';

export const APP_BUILD_NUMBER = Number(import.meta.env.VITE_APP_BUILD_NUMBER || 0);
const ENV_VERSION_NAME = String(import.meta.env.VITE_APP_VERSION_NAME || '').trim();
export const APP_VERSION = ENV_VERSION_NAME
  ? ENV_VERSION_NAME.replace(/^v/i, '')
  : APP_BUILD_NUMBER > 0
  ? `2.5.${APP_BUILD_NUMBER}`
  : '2.5.0';
const GITHUB_RELEASES_API = 'https://api.github.com/repos/mohammednaserloti/-/releases/latest';

type UpdatePhase =
  | 'idle'
  | 'downloading'
  | 'permission_needed'
  | 'installing'
  | 'installed'
  | 'signature_mismatch'
  | 'error';

interface DownloadProgressEvent {
  phase:
    | 'downloading'
    | 'permission_needed'
    | 'installing'
    | 'installed'
    | 'signature_mismatch'
    | 'cancelled'
    | 'error';
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
  message?: string;
}

interface InAppUpdaterPlugin {
  downloadAndInstall(options: {
    url: string;
    fileName?: string;
  }): Promise<{
    status: 'installing' | 'permission_needed' | 'signature_mismatch' | 'cancelled';
    filePath?: string;
  }>;
  installPending(): Promise<{
    status: 'installing' | 'permission_needed' | 'signature_mismatch';
    filePath?: string;
  }>;
  canInstallPackages(): Promise<{ allowed: boolean; hasPendingApk: boolean }>;
  cancelDownload(): Promise<{ cancelled: boolean }>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (event: DownloadProgressEvent) => void
  ): Promise<PluginListenerHandle>;
}

const InAppUpdater = registerPlugin<InAppUpdaterPlugin>('InAppUpdater');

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
  updatePhase: UpdatePhase;
  downloadProgress: number;
  downloadedBytes: number;
  totalBytes: number;
  canInstallPendingApk: boolean;
  isOnline: boolean;
  isInstalled: boolean;
  isNativeApk: boolean;
  hasNativePrompt: boolean;
  isIOS: boolean;
  lastCheckedAt: string | null;
  statusMessage: string | null;
  apkUpdateUrl: string | null;
  apkLatestVersion: string | null;
  apkFileName: string | null;
  installDismissed: boolean;
  bannerHidden: boolean;
}

const DISMISS_INSTALL_KEY = 'electrician_pwa_install_dismissed_v1';
const nativeApk = (() => {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
})();

function isNativeUpdaterAvailable(): boolean {
  if (!nativeApk) return false;
  try {
    if (Capacitor.isPluginAvailable('InAppUpdater')) return true;
    const capWin = (
      window as Window & {
        Capacitor?: {
          PluginHeaders?: { name?: string }[];
          Plugins?: Record<string, unknown>;
        };
      }
    ).Capacitor;
    if (capWin?.PluginHeaders?.some((h) => h.name === 'InAppUpdater')) return true;
    if (capWin?.Plugins && 'InAppUpdater' in capWin.Plugins) return true;
    return false;
  } catch {
    return false;
  }
}

const state: PWAState = {
  needRefresh: false,
  offlineReady: nativeApk,
  swRegistered: nativeApk,
  checking: false,
  updating: false,
  updatePhase: 'idle',
  downloadProgress: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  canInstallPendingApk: false,
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  isInstalled:
    nativeApk ||
    (typeof window !== 'undefined'
      ? window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true
      : false),
  isNativeApk: nativeApk,
  hasNativePrompt: false,
  isIOS:
    typeof navigator !== 'undefined'
      ? /iPad|iPhone|iPod/.test(navigator.userAgent) &&
        !(window as Window & { MSStream?: unknown }).MSStream
      : false,
  lastCheckedAt: null,
  statusMessage: null,
  apkUpdateUrl: null,
  apkLatestVersion: null,
  apkFileName: null,
  installDismissed: (() => {
    try {
      return localStorage.getItem(DISMISS_INSTALL_KEY) === '1';
    } catch {
      return false;
    }
  })(),
  bannerHidden: false,
};

const listeners = new Set<() => void>();
let initialized = false;
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let swRegistration: ServiceWorkerRegistration | undefined;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let progressListenerBound = false;
let awaitingInstallPermission = false;

function notify() {
  listeners.forEach((fn) => fn());
}

function setState(patch: Partial<PWAState>) {
  Object.assign(state, patch);
  notify();
}

function formatBytesMB(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function ensureNativeProgressListener(): void {
  if (!isNativeUpdaterAvailable() || progressListenerBound) return;
  progressListenerBound = true;
  void InAppUpdater.addListener('downloadProgress', (ev) => {
    if (ev.phase === 'downloading') {
      const pct = Math.max(0, Math.min(100, Math.round(ev.percent || 0)));
      const sizeText =
        ev.totalBytes > 0
          ? `${formatBytesMB(ev.downloadedBytes)} / ${formatBytesMB(ev.totalBytes)} (${pct}%)`
          : formatBytesMB(ev.downloadedBytes);
      setState({
        updating: true,
        updatePhase: 'downloading',
        downloadProgress: pct,
        downloadedBytes: ev.downloadedBytes || 0,
        totalBytes: ev.totalBytes || 0,
        statusMessage: `جاري تنزيل التحديث داخل التطبيق... ${sizeText}`,
      });
    } else if (ev.phase === 'permission_needed') {
      awaitingInstallPermission = true;
      setState({
        updating: false,
        updatePhase: 'permission_needed',
        downloadProgress: 100,
        canInstallPendingApk: true,
        statusMessage:
          'فعّل السماح بتثبيت التحديثات من داخل التطبيق ثم ارجع أو اضغط (تثبيت)',
      });
    } else if (ev.phase === 'installing') {
      awaitingInstallPermission = false;
      setState({
        updating: false,
        updatePhase: 'installing',
        downloadProgress: 100,
        canInstallPendingApk: true,
        bannerHidden: false,
        statusMessage: 'تم تنزيل التحديث — أكمل التأكيد من نافذة التثبيت الظاهرة فوق التطبيق',
      });
    } else if (ev.phase === 'installed') {
      awaitingInstallPermission = false;
      setState({
        updating: false,
        needRefresh: false,
        updatePhase: 'installed',
        downloadProgress: 100,
        canInstallPendingApk: false,
        bannerHidden: false,
        statusMessage: 'تم تثبيت التحديث بنجاح ✓',
      });
    } else if (ev.phase === 'signature_mismatch') {
      awaitingInstallPermission = false;
      setState({
        updating: false,
        updatePhase: 'signature_mismatch',
        downloadProgress: 100,
        canInstallPendingApk: true,
        bannerHidden: false,
        statusMessage:
          'توقيع هذه النسخة يختلف عن النسخة المثبّتة — احذف التطبيق القديم مرة واحدة وثبّت هذه النسخة، وبعدها كل التحديثات راح تتثبت فوقها بدون حذف بياناتك.',
      });
    } else if (ev.phase === 'cancelled') {
      setState({
        updating: false,
        updatePhase: 'idle',
        downloadProgress: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        bannerHidden: false,
        statusMessage: 'تم إلغاء تنزيل التحديث',
      });
    } else if (ev.phase === 'error') {
      setState({
        updating: false,
        updatePhase: 'error',
        bannerHidden: false,
        statusMessage: ev.message
          ? `تعذر إكمال التحديث: ${ev.message}`
          : 'تعذر إكمال تنزيل التحديث داخل التطبيق — حاول مرة أخرى',
      });
    }
  }).catch(() => {
    progressListenerBound = false;
  });
}

async function checkGitHubApkRelease(manual: boolean): Promise<void> {
  if (!navigator.onLine) {
    if (manual) {
      setState({
        checking: false,
        statusMessage: 'أنت حالياً بدون إنترنت — سيفحص التحديث تلقائياً عند توفر الشبكة',
      });
    }
    return;
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 9000);
    const res = await fetch(GITHUB_RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    window.clearTimeout(timer);

    const nowStr = new Date().toLocaleTimeString('ar-IQ', {
      hour: '2-digit',
      minute: '2-digit',
    });

    if (!res.ok) {
      if (manual) {
        setState({
          checking: false,
          lastCheckedAt: nowStr,
          statusMessage:
            res.status === 404
              ? 'التطبيق محدث إلى أحدث إصدار متاح'
              : 'تعذر التحقق من التحديثات حالياً — حاول بعد قليل',
        });
      }
      return;
    }

    const data = (await res.json()) as {
      tag_name?: string;
      assets?: { name?: string; browser_download_url?: string }[];
    };
    const tag = String(data.tag_name ?? '');
    const match = tag.match(/(\d+)$/);
    const remoteBuild = match ? Number(match[1]) : 0;
    const apkAsset = (data.assets ?? []).find(
      (a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk')
    );

    if (remoteBuild > APP_BUILD_NUMBER && apkAsset?.browser_download_url) {
      const isNewAsset = state.apkUpdateUrl !== apkAsset.browser_download_url;
      setState({
        checking: false,
        needRefresh: true,
        lastCheckedAt: nowStr,
        apkLatestVersion: tag,
        apkUpdateUrl: apkAsset.browser_download_url,
        apkFileName: apkAsset.name || 'kahrabji-update.apk',
        ...(isNewAsset
          ? {
              canInstallPendingApk: false,
              updatePhase: 'idle' as UpdatePhase,
              downloadProgress: 0,
              downloadedBytes: 0,
              totalBytes: 0,
              bannerHidden: false,
            }
          : {}),
        statusMessage: `يتوفر تحديث داخلي جديد (${tag}) — اضغط للتحديث الآن`,
      });
    } else if (manual) {
      setState({
        checking: false,
        lastCheckedAt: nowStr,
        statusMessage: 'التطبيق محدث إلى أحدث إصدار متاح',
      });
    }
  } catch {
    if (manual) {
      setState({
        checking: false,
        statusMessage: 'تعذر الوصول للخادم حالياً — تم الإبقاء على النسخة المحلية',
      });
    }
  }
}

export function initPWAManager(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  window.addEventListener('online', () => setState({ isOnline: true }));
  window.addEventListener('offline', () => setState({ isOnline: false }));

  if (nativeApk) {
    ensureNativeProgressListener();
    document.addEventListener('visibilitychange', () => {
      if (
        document.visibilityState === 'visible' &&
        awaitingInstallPermission &&
        isNativeUpdaterAvailable()
      ) {
        void InAppUpdater.canInstallPackages()
          .then(({ allowed, hasPendingApk }) => {
            if (allowed && hasPendingApk) {
              awaitingInstallPermission = false;
              setState({
                updating: true,
                updatePhase: 'installing',
                statusMessage: 'جاري فتح مثبّت التحديث داخل التطبيق...',
              });
              void InAppUpdater.installPending().catch(() => {
                setState({
                  updating: false,
                  updatePhase: 'error',
                  statusMessage: 'تعذر فتح المثبّت — اضغط (تثبيت التحديث) للمحاولة مرة أخرى',
                });
              });
            }
          })
          .catch(() => {});
      }
    });

    if (APP_BUILD_NUMBER > 0 && navigator.onLine) {
      void checkGitHubApkRelease(false);
    }
    return;
  }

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

  const mm = window.matchMedia('(display-mode: standalone)');
  const onDisplayChange = (e: MediaQueryListEvent) => {
    setState({ isInstalled: e.matches });
  };
  mm.addEventListener?.('change', onDisplayChange);

  // In Vite dev preview, never register a caching service worker; clear any stale SWs.
  if (import.meta.env.DEV) {
    try {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistrations().then((regs) => {
          regs.forEach((reg) => {
            reg.unregister().catch(() => {});
          });
        }).catch(() => {});
      }
    } catch {
      // ignore
    }
    return;
  }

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

  if (nativeApk) {
    await checkGitHubApkRelease(true);
    return;
  }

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
  if (nativeApk && state.apkUpdateUrl) {
    ensureNativeProgressListener();

    // Native in-app APK updater (no external browser / link redirect)
    if (isNativeUpdaterAvailable()) {
      if (state.canInstallPendingApk) {
        setState({
          updating: true,
          updatePhase: 'installing',
          statusMessage: 'جاري فتح مثبّت التحديث داخل التطبيق...',
        });
        try {
          const res = await InAppUpdater.installPending();
          if (res.status === 'permission_needed') {
            awaitingInstallPermission = true;
            setState({
              updating: false,
              updatePhase: 'permission_needed',
              bannerHidden: false,
              statusMessage:
                'فعّل السماح بتثبيت التحديثات من داخل التطبيق ثم ارجع أو اضغط (تثبيت)',
            });
          } else if (res.status === 'signature_mismatch') {
            awaitingInstallPermission = false;
            setState({
              updating: false,
              updatePhase: 'signature_mismatch',
              bannerHidden: false,
              statusMessage:
                'توقيع هذه النسخة يختلف عن النسخة المثبّتة — احذف التطبيق القديم مرة واحدة وثبّت هذه النسخة، وبعدها كل التحديثات راح تتثبت فوقها بدون حذف بياناتك.',
            });
          } else {
            awaitingInstallPermission = false;
            setState({
              updating: false,
              updatePhase: 'installing',
              statusMessage: 'جاري تثبيت التحديث داخل التطبيق...',
            });
          }
          return;
        } catch {
          // If cached APK is missing/corrupt, fall through to fresh download
          setState({ canInstallPendingApk: false });
        }
      }

      setState({
        updating: true,
        updatePhase: 'downloading',
        downloadProgress: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        statusMessage: 'جاري تجهيز تنزيل التحديث داخل التطبيق...',
      });

      try {
        const res = await InAppUpdater.downloadAndInstall({
          url: state.apkUpdateUrl,
          fileName: state.apkFileName || 'kahrabji-update.apk',
        });
        if (res.status === 'permission_needed') {
          awaitingInstallPermission = true;
          setState({
            updating: false,
            updatePhase: 'permission_needed',
            downloadProgress: 100,
            canInstallPendingApk: true,
            bannerHidden: false,
            statusMessage:
              'فعّل السماح بتثبيت التحديثات من داخل التطبيق ثم ارجع أو اضغط (تثبيت)',
          });
        } else if (res.status === 'signature_mismatch') {
          awaitingInstallPermission = false;
          setState({
            updating: false,
            updatePhase: 'signature_mismatch',
            downloadProgress: 100,
            canInstallPendingApk: true,
            bannerHidden: false,
            statusMessage:
              'توقيع هذه النسخة يختلف عن النسخة المثبّتة — احذف التطبيق القديم مرة واحدة وثبّت هذه النسخة، وبعدها كل التحديثات راح تتثبت فوقها بدون حذف بياناتك.',
          });
        } else if (res.status === 'installing') {
          awaitingInstallPermission = false;
          setState({
            updating: false,
            updatePhase: 'installing',
            downloadProgress: 100,
            canInstallPendingApk: true,
            statusMessage: 'تم تنزيل التحديث — أكمل التأكيد من نافذة التثبيت الظاهرة فوق التطبيق',
          });
        } else {
          setState({
            updating: false,
            updatePhase: 'idle',
            downloadProgress: 0,
            statusMessage: 'تم إلغاء تنزيل التحديث',
          });
        }
      } catch (err) {
        const reason = err instanceof Error ? err.message : '';
        setState({
          updating: false,
          updatePhase: 'error',
          statusMessage: reason
            ? `تعذر تنزيل التحديث: ${reason}`
            : 'تعذر تنزيل التحديث داخل التطبيق — تأكد من الاتصال وحاول مجدداً',
        });
      }
      return;
    }

    setState({
      updating: false,
      updatePhase: 'error',
      statusMessage: 'المثبّت الداخلي غير متاح في هذه النسخة — حدّث التطبيق بأحدث إصدار APK.',
    });
    return;
  }

  setState({ updating: true, updatePhase: 'installing', statusMessage: 'جاري تثبيت التحديث الداخلي...' });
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

export async function cancelInternalUpdate(): Promise<void> {
  if (isNativeUpdaterAvailable()) {
    try {
      await InAppUpdater.cancelDownload();
    } catch {
      // ignore
    }
  }
  setState({
    updating: false,
    updatePhase: 'idle',
    downloadProgress: 0,
    downloadedBytes: 0,
    totalBytes: 0,
    statusMessage: 'تم إلغاء تنزيل التحديث',
  });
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
  setState({ needRefresh: false, bannerHidden: false });
}

export function hideUpdateBanner(): void {
  setState({ bannerHidden: true });
}

export function showUpdateBanner(): void {
  setState({ bannerHidden: false });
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
 * Floating In-App Update Banner shown when a new app bundle or APK is ready
 */
export const PWAUpdateBanner: React.FC = () => {
  const pwa = usePWAState();
  if (!pwa.needRefresh) return null;

  const isDownloading = pwa.updatePhase === 'downloading';
  const isMismatch = pwa.updatePhase === 'signature_mismatch';
  const showInstallBtn =
    pwa.canInstallPendingApk || pwa.updatePhase === 'permission_needed';

  // Minimized pill keeps background download visible & lets user restore banner anytime
  if (pwa.bannerHidden) {
    return (
      <button
        type="button"
        dir="rtl"
        onClick={showUpdateBanner}
        title="إظهار شريط التحديث"
        aria-label="إظهار شريط التحديث"
        className={`fixed bottom-20 left-3 z-50 flex items-center gap-1.5 px-3 py-2 rounded-full text-white text-[11px] font-extrabold shadow-xl border cursor-pointer print:hidden transition-transform active:scale-95 ${
          isMismatch
            ? 'bg-amber-600 border-amber-300/60'
            : isDownloading
            ? 'bg-blue-700 border-blue-400/60'
            : 'bg-emerald-600 border-emerald-300/60'
        }`}
      >
        {isDownloading ? (
          <>
            <Download className="w-3.5 h-3.5 text-amber-300 animate-pulse shrink-0" />
            <span className="font-mono-tech">{pwa.downloadProgress}%</span>
          </>
        ) : isMismatch ? (
          <>
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>تحديث</span>
          </>
        ) : (
          <>
            <Sparkles className="w-3.5 h-3.5 text-amber-200 shrink-0" />
            <span>تحديث</span>
          </>
        )}
      </button>
    );
  }

  return (
    <div
      dir="rtl"
      className={`fixed bottom-20 left-3 right-3 sm:left-auto sm:right-4 sm:w-96 z-50 rounded-2xl text-white border shadow-2xl p-3 space-y-2 animate-popover-in print:hidden ${
        isMismatch
          ? 'bg-gradient-to-l from-amber-700 to-amber-600 border-amber-300/60'
          : 'bg-gradient-to-l from-blue-700 to-blue-600 border-blue-400/50'
      }`}
    >
      <div className="flex items-center gap-2">
        <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
          {isMismatch ? (
            <AlertTriangle className="w-4 h-4 text-amber-200" />
          ) : isDownloading ? (
            <Download className="w-4 h-4 text-amber-300 animate-pulse" />
          ) : (
            <Sparkles className="w-4 h-4 text-amber-300" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-xs font-extrabold leading-tight truncate">
            {isMismatch
              ? 'يلزم تثبيت لمرة واحدة فقط'
              : pwa.apkLatestVersion
              ? `تحديث داخلي جديد (${pwa.apkLatestVersion})`
              : 'تحديث داخلي جديد متاح'}
          </div>
          <div className="text-[11px] text-white/90 mt-0.5 line-clamp-3 leading-snug">
            {pwa.statusMessage || 'حدّث التطبيق مباشرة داخل البرنامج دون فقدان بياناتك'}
          </div>
        </div>

        {isDownloading ? (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={hideUpdateBanner}
              title="إخفاء الشريط مع بقاء التنزيل"
              aria-label="إخفاء الشريط مع بقاء التنزيل"
              className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void cancelInternalUpdate()}
              title="إلغاء التنزيل"
              aria-label="إلغاء التنزيل"
              className="w-8 h-8 rounded-lg bg-white/15 hover:bg-rose-500/80 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={pwa.updating}
              onClick={() => void applyInternalUpdate()}
              title={showInstallBtn ? 'تثبيت التحديث الآن' : 'تحديث الآن'}
              aria-label={showInstallBtn ? 'تثبيت التحديث الآن' : 'تحديث الآن'}
              className={`w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-60 ${
                isMismatch ? 'text-amber-700 hover:bg-amber-50' : 'text-blue-700 hover:bg-blue-50'
              }`}
            >
              {showInstallBtn ? (
                <Download className="w-4 h-4" />
              ) : (
                <RefreshCw className={`w-4 h-4 ${pwa.updating ? 'animate-spin' : ''}`} />
              )}
            </button>
            <button
              type="button"
              onClick={hideUpdateBanner}
              title="إخفاء الشريط"
              aria-label="إخفاء الشريط"
              className="w-8 h-8 rounded-lg hover:bg-white/15 text-white/90 flex items-center justify-center cursor-pointer shrink-0"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={dismissUpdateNotice}
              title="لاحقاً"
              aria-label="لاحقاً"
              className="w-8 h-8 rounded-lg hover:bg-white/15 text-white/80 flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {isDownloading && (
        <div className="space-y-1">
          <div className="w-full h-2 rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full rounded-full bg-amber-300 transition-all duration-200"
              style={{ width: `${Math.max(4, pwa.downloadProgress)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] font-bold text-blue-100">
            <span>
              {pwa.totalBytes > 0
                ? `${formatBytesMB(pwa.downloadedBytes)} / ${formatBytesMB(pwa.totalBytes)}`
                : formatBytesMB(pwa.downloadedBytes)}
            </span>
            <span className="font-mono-tech">{pwa.downloadProgress}%</span>
          </div>
        </div>
      )}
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
      <div className="mb-3 rounded-2xl bg-white/95 dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] px-3.5 py-2.5 shadow-xs flex items-center gap-2.5">
        <img
          src="/pwa-192x192.png"
          alt={APP_NAME}
          className="w-10 h-10 rounded-xl object-cover shrink-0"
        />
        <div className="flex-1 min-w-0">
          <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
            ثبّت {APP_NAME} كتطبيق أندرويد
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            يعمل بالكامل بدون إنترنت مع تحديث داخلي تلقائي
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          title="تثبيت"
          aria-label="تثبيت"
          className="w-9 h-9 rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center shrink-0 cursor-pointer shadow-xs"
        >
          <Download className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={dismissInstallBanner}
          title="إخفاء"
          aria-label="إخفاء"
          className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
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

  const isDownloading = pwa.updatePhase === 'downloading';
  const showInstallPendingBtn =
    pwa.canInstallPendingApk || pwa.updatePhase === 'permission_needed';

  const handleInstall = async () => {
    const res = await triggerAndroidInstall();
    if (res === 'manual_guide') {
      setShowManualModal(true);
    }
  };

  return (
    <>
      <div className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl p-4 space-y-3 shadow-xs">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-[#26262b]">
          <h2 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>تطبيق الأندرويد والتحديث الداخلي</span>
          </h2>
          <span className="text-[11px] font-mono-tech font-bold px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-[#0c0c0f] text-blue-700 dark:text-blue-300 border border-blue-200/70 dark:border-[#26262b]">
            v{APP_VERSION}
          </span>
        </div>

        {/* Status pills row */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-100 dark:border-[#26262b]">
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

          <div className="flex items-center gap-2 p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-100 dark:border-[#26262b]">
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

        {pwa.isNativeApk && (
          <div
            className={`px-2.5 py-2 rounded-xl text-[11px] font-bold flex items-center gap-2 border ${
              isNativeUpdaterAvailable()
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
            }`}
          >
            {isNativeUpdaterAvailable() ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>المثبّت الداخلي للتحديثات مفعّل في هذه النسخة ✓</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  هذه النسخة المثبتة قديمة ولا تحتوي على المثبّت الداخلي — ثبّت أحدث APK من GitHub مرة واحدة فقط لتفعيله.
                </span>
              </>
            )}
          </div>
        )}

        {pwa.statusMessage && (
          <div
            className={`p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
              pwa.needRefresh
                ? 'bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100'
                : 'bg-blue-50/70 dark:bg-[#0c0c0f] border border-blue-200/70 dark:border-[#26262b] text-slate-700 dark:text-slate-200'
            }`}
          >
            <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>{pwa.statusMessage}</span>
          </div>
        )}

        {isDownloading && (
          <div className="space-y-1.5">
            <div className="w-full h-2.5 rounded-full bg-blue-100 dark:bg-[#0c0c0f] overflow-hidden border border-blue-200/70 dark:border-[#26262b]">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-200"
                style={{ width: `${Math.max(4, pwa.downloadProgress)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
              <span>
                {pwa.totalBytes > 0
                  ? `${formatBytesMB(pwa.downloadedBytes)} / ${formatBytesMB(pwa.totalBytes)}`
                  : formatBytesMB(pwa.downloadedBytes)}
              </span>
              <span className="font-mono-tech">{pwa.downloadProgress}%</span>
            </div>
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

          {isDownloading ? (
            <button
              type="button"
              onClick={() => void cancelInternalUpdate()}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white cursor-pointer shadow-xs ${
                pwa.isInstalled ? 'sm:col-span-2' : ''
              }`}
            >
              <X className="w-4 h-4" />
              <span>إلغاء تنزيل التحديث</span>
            </button>
          ) : pwa.needRefresh ? (
            <button
              type="button"
              disabled={pwa.updating}
              onClick={() => void applyInternalUpdate()}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shadow-xs ${
                pwa.isInstalled ? 'sm:col-span-2' : ''
              }`}
            >
              {showInstallPendingBtn ? (
                <Download className="w-4 h-4" />
              ) : (
                <RefreshCw className={`w-4 h-4 ${pwa.updating ? 'animate-spin' : ''}`} />
              )}
              <span>
                {pwa.updating
                  ? 'جاري التحديث...'
                  : showInstallPendingBtn
                  ? 'تثبيت التحديث الذي تم تنزيله'
                  : 'تثبيت التحديث الداخلي الآن'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={pwa.checking}
              onClick={() => void checkForInternalUpdate()}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] hover:bg-blue-50 dark:hover:bg-[#2a3340] border border-blue-200 dark:border-[#26262b] text-blue-700 dark:text-blue-300 cursor-pointer disabled:opacity-60 ${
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
      className="w-full max-w-sm bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-4 space-y-3 shadow-2xl animate-popover-in"
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-blue-100 dark:border-[#26262b]">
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
