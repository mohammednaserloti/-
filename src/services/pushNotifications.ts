import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import {
  PushNotifications,
  type ActionPerformed,
  type PushNotificationSchema,
  type Token,
} from '@capacitor/push-notifications';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  deleteToken as webDeleteToken,
  getMessaging,
  getToken as webGetToken,
  isSupported as isMessagingSupported,
  onMessage,
  type Messaging,
} from 'firebase/messaging';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { buildApiUrl } from '../utils/apiUrl';
import { playNotificationChime, showSystemNotification } from '../utils/notifications';

export const FCM_VAPID_KEY =
  'BDj40kADLF03WkXQMC2oIz4zx-kTj8s3FDwJs4y5p9-OtQrl74bQBoW4G47KVqaA4FYRnM7_T2XpqgWuoaaJUlM';

export const ANDROID_NOTIFICATION_CHANNEL_ID = 'kahrabji_alerts';
const ANDROID_NOTIFICATION_CHANNEL_NAME = 'كهربجي';

const LOCAL_TOKEN_STORAGE_KEY = 'kahrabji_fcm_current_token_v1';
const LOCAL_TOKEN_DOC_ID_KEY = 'kahrabji_fcm_current_doc_id_v1';
const LOCAL_PROMPT_SEEN_PREFIX = 'kahrabji_fcm_prompt_seen_v1_';
const FCM_SW_URL = '/firebase-messaging-sw.js';
const FCM_SW_SCOPE = '/firebase-cloud-messaging-push-scope';

// Lightweight helper plugin used only to check whether google-services.json initialized Firebase natively
interface NativePushHelperInterface {
  checkPermission(): Promise<{ permission: 'granted' | 'denied' | 'prompt'; firebaseConfigured: boolean }>;
  deleteToken(): Promise<{ deleted: boolean }>;
}

const NativePushHelper = registerPlugin<NativePushHelperInterface>('NativePush');

let cachedMessaging: Messaging | null = null;
let foregroundBound = false;
let nativeListenersBound = false;
let nativeChannelCreated = false;
let nativePendingTokenResolver: ((token: string) => void) | null = null;
let nativePendingTokenRejecter: ((err: Error) => void) | null = null;
let nativeListenerHandles: PluginListenerHandle[] = [];
let onForegroundBanner: ((payload: { title: string; body: string }) => void) | null = null;

export function setForegroundPushHandler(
  handler: ((payload: { title: string; body: string }) => void) | null
): void {
  onForegroundBanner = handler;
}

export function isNativeAndroidRuntime(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true
    );
  } catch {
    return false;
  }
}

function getPlatformName(): 'android' | 'pwa' | 'web' {
  if (isNativeAndroidRuntime()) return 'android';
  if (isStandalonePwa()) return 'pwa';
  return 'web';
}

function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return getPlatformName();
  const ua = navigator.userAgent || '';
  if (isNativeAndroidRuntime()) return 'تطبيق أندرويد (APK)';
  if (/android/i.test(ua)) return isStandalonePwa() ? 'PWA أندرويد' : 'متصفح أندرويد';
  if (/iphone|ipad|ipod/i.test(ua)) return isStandalonePwa() ? 'PWA آيفون' : 'Safari آيفون';
  if (/windows/i.test(ua)) return isStandalonePwa() ? 'PWA ويندوز' : 'متصفح ويندوز';
  if (/macintosh|mac os/i.test(ua)) return isStandalonePwa() ? 'PWA ماك' : 'متصفح ماك';
  return isStandalonePwa() ? 'تطبيق ويب (PWA)' : 'متصفح ويب';
}

async function tokenToDocId(token: string): Promise<string> {
  const clean = token.trim();
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    try {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clean));
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      return `tk_${hex.slice(0, 40)}`;
    } catch {
      // fall through to deterministic JS hash
    }
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `tk_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

function getStoredTokenMeta(): { token: string; docId: string } {
  try {
    return {
      token: localStorage.getItem(LOCAL_TOKEN_STORAGE_KEY) || '',
      docId: localStorage.getItem(LOCAL_TOKEN_DOC_ID_KEY) || '',
    };
  } catch {
    return { token: '', docId: '' };
  }
}

function saveStoredTokenMeta(token: string, docId: string): void {
  try {
    localStorage.setItem(LOCAL_TOKEN_STORAGE_KEY, token);
    localStorage.setItem(LOCAL_TOKEN_DOC_ID_KEY, docId);
  } catch {
    // ignore storage failures
  }
}

function clearStoredTokenMeta(): void {
  try {
    localStorage.removeItem(LOCAL_TOKEN_STORAGE_KEY);
    localStorage.removeItem(LOCAL_TOKEN_DOC_ID_KEY);
  } catch {
    // ignore storage failures
  }
}

export function hasSeenPushPromptForUser(uid: string): boolean {
  try {
    return localStorage.getItem(`${LOCAL_PROMPT_SEEN_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
}

export function markPushPromptSeenForUser(uid: string): void {
  try {
    localStorage.setItem(`${LOCAL_PROMPT_SEEN_PREFIX}${uid}`, '1');
  } catch {
    // ignore
  }
}

export async function getCurrentPushPermissionState(): Promise<
  'granted' | 'denied' | 'default' | 'unsupported'
> {
  if (isNativeAndroidRuntime()) {
    try {
      const res = await PushNotifications.checkPermissions();
      if (res.receive === 'granted') return 'granted';
      if (res.receive === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

async function ensureNativeAndroidChannel(): Promise<void> {
  if (!isNativeAndroidRuntime() || nativeChannelCreated) return;
  try {
    await PushNotifications.createChannel({
      id: ANDROID_NOTIFICATION_CHANNEL_ID,
      name: ANDROID_NOTIFICATION_CHANNEL_NAME,
      description: 'تنبيهات الطلبات والتحديثات والإشعارات الفورية لتطبيق كهربجي',
      importance: 5, // IMPORTANCE_HIGH
      visibility: 1, // VISIBILITY_PUBLIC
      sound: 'default',
      vibration: true,
      lights: true,
      lightColor: '#06b6d4',
    });
    nativeChannelCreated = true;
  } catch {
    // non-fatal on older Android versions or if channel already exists
  }
}

async function isNativeFirebaseConfigured(): Promise<boolean> {
  if (!isNativeAndroidRuntime()) return false;
  try {
    const res = await NativePushHelper.checkPermission();
    return Boolean(res?.firebaseConfigured);
  } catch {
    // If custom helper isn't registered, let PushNotifications.register() decide
    return true;
  }
}

async function getWebMessagingInstance(): Promise<Messaging | null> {
  if (isNativeAndroidRuntime()) return null;
  if (cachedMessaging) return cachedMessaging;
  try {
    const supported = await isMessagingSupported();
    if (!supported) return null;
    cachedMessaging = getMessaging();
    return cachedMessaging;
  } catch {
    return null;
  }
}

async function registerFcmServiceWorker(): Promise<ServiceWorkerRegistration | undefined> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return undefined;
  try {
    return await navigator.serviceWorker.register(FCM_SW_URL, {
      scope: FCM_SW_SCOPE,
    });
  } catch {
    return undefined;
  }
}

async function saveTokenDocForUser(uid: string, token: string): Promise<string> {
  const cleanToken = token.trim();
  if (cleanToken.length < 10 || cleanToken.length > 512) {
    throw new Error('رمز جهاز الإشعارات غير صالح');
  }
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid) {
    throw new Error('يرجى تسجيل الدخول أولاً لحفظ رمز الإشعارات');
  }
  if (!currentUser.emailVerified) {
    throw new Error('فعّل بريدك الإلكتروني أولاً حتى تُحفظ إعدادات الإشعارات سحابياً');
  }

  const prev = getStoredTokenMeta();
  const nextDocId = await tokenToDocId(cleanToken);
  const tokenPath = `users/${uid}/fcmTokens/${nextDocId}`;
  const docRef = doc(db, 'users', uid, 'fcmTokens', nextDocId);

  try {
    // Delete old doc for this same device if token rotated
    if (prev.docId && prev.docId !== nextDocId) {
      try {
        await deleteDoc(doc(db, 'users', uid, 'fcmTokens', prev.docId));
      } catch {
        // non-fatal cleanup of stale doc
      }
    }

    const existingSnap = await getDoc(docRef);
    const payload: Record<string, unknown> = {
      uid,
      token: cleanToken,
      platform: getPlatformName(),
      deviceLabel: getDeviceLabel().slice(0, 80),
      updatedAt: serverTimestamp(),
      createdAt:
        existingSnap.exists() && existingSnap.data()?.createdAt !== undefined
          ? existingSnap.data().createdAt
          : serverTimestamp(),
    };

    await setDoc(docRef, payload, { merge: existingSnap.exists() });
    saveStoredTokenMeta(cleanToken, nextDocId);
    return nextDocId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, tokenPath);
  }
}

export async function bindPushForegroundListeners(uid: string): Promise<void> {
  if (!uid) return;

  if (isNativeAndroidRuntime()) {
    await ensureNativeAndroidChannel();
    if (nativeListenersBound) return;
    nativeListenersBound = true;
    try {
      const regHandle = await PushNotifications.addListener(
        'registration',
        (token: Token) => {
          const clean = (token?.value || '').trim();
          if (clean && nativePendingTokenResolver) {
            const resolve = nativePendingTokenResolver;
            nativePendingTokenResolver = null;
            nativePendingTokenRejecter = null;
            resolve(clean);
          }
          const activeUser = auth.currentUser;
          if (activeUser && activeUser.emailVerified && clean) {
            void saveTokenDocForUser(activeUser.uid, clean).catch(() => undefined);
          }
        }
      );

      const errHandle = await PushNotifications.addListener(
        'registrationError',
        (error: { error?: string }) => {
          const msg = error?.error || 'تعذر تسجيل رمز إشعارات الأندرويد (FCM)';
          if (nativePendingTokenRejecter) {
            const reject = nativePendingTokenRejecter;
            nativePendingTokenResolver = null;
            nativePendingTokenRejecter = null;
            reject(new Error(msg));
          }
        }
      );

      const rxHandle = await PushNotifications.addListener(
        'pushNotificationReceived',
        (notification: PushNotificationSchema) => {
          const title =
            notification.title ||
            (typeof notification.data?.title === 'string' ? notification.data.title : 'كهربجي');
          const body =
            notification.body ||
            (typeof notification.data?.body === 'string'
              ? notification.data.body
              : 'لديك إشعار جديد');
          playNotificationChime();
          onForegroundBanner?.({ title, body });
        }
      );

      const actionHandle = await PushNotifications.addListener(
        'pushNotificationActionPerformed',
        (event: ActionPerformed) => {
          const title = event.notification?.title;
          const body = event.notification?.body;
          if (title && body) {
            onForegroundBanner?.({ title, body });
          }
        }
      );

      nativeListenerHandles = [regHandle, errHandle, rxHandle, actionHandle];
    } catch {
      nativeListenersBound = false;
    }
    return;
  }

  // Strictly Web/PWA — never called inside Capacitor native WebView
  if (foregroundBound) return;
  const messaging = await getWebMessagingInstance();
  if (!messaging) return;
  foregroundBound = true;

  onMessage(messaging, (payload) => {
    const title =
      payload.notification?.title ||
      (typeof payload.data?.title === 'string' ? payload.data.title : 'كهربجي');
    const body =
      payload.notification?.body ||
      (typeof payload.data?.body === 'string' ? payload.data.body : 'لديك إشعار جديد');
    playNotificationChime();
    void showSystemNotification(title, body, payload.data?.tag || 'kahrabji-fg');
    onForegroundBanner?.({ title, body });
  });
}

export interface RegisterPushResult {
  ok: boolean;
  permission: 'granted' | 'denied' | 'default' | 'unsupported';
  token?: string;
  message: string;
}

/**
 * Requests OS/browser notification permission, retrieves the FCM token
 * (Capacitor Android native plugin or Web Push with VAPID key), and stores it
 * under /users/{uid}/fcmTokens/{tokenId}.
 */
export async function enableAndRegisterPushForUser(
  uid: string,
  options?: { requestPermission?: boolean }
): Promise<RegisterPushResult> {
  const shouldAsk = options?.requestPermission !== false;
  if (!uid) {
    return { ok: false, permission: 'default', message: 'سجّل الدخول أولاً لتفعيل الإشعارات الفورية' };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, permission: 'default', message: 'لا يوجد اتصال بالإنترنت حالياً' };
  }

  if (isNativeAndroidRuntime()) {
    try {
      await ensureNativeAndroidChannel();
      let permState = await PushNotifications.checkPermissions();
      if (permState.receive !== 'granted' && shouldAsk) {
        permState = await PushNotifications.requestPermissions();
      }
      if (permState.receive !== 'granted') {
        return {
          ok: false,
          permission: permState.receive === 'denied' ? 'denied' : 'default',
          message:
            permState.receive === 'denied'
              ? 'إذن الإشعارات مرفوض — فعّله من إعدادات التطبيق في الهاتف'
              : 'لم يتم منح إذن الإشعارات بعد',
        };
      }

      const firebaseReady = await isNativeFirebaseConfigured();
      if (!firebaseReady) {
        return {
          ok: false,
          permission: 'granted',
          message:
            'تم منح إذن الإشعارات على الهاتف — أضف google-services.json لمشروع kahrabji-1e6d6 (حزمة com.lightplus.kahrabji) في GitHub Secret باسم GOOGLE_SERVICES_JSON وأعد بناء APK لتفعيل إشعارات التطبيق الأصلية.',
        };
      }

      await bindPushForegroundListeners(uid);

      const token = await new Promise<string>((resolve, reject) => {
        const timer = window.setTimeout(() => {
          if (nativePendingTokenRejecter === wrappedReject) {
            nativePendingTokenResolver = null;
            nativePendingTokenRejecter = null;
            reject(
              new Error(
                'انتهت مهلة تسجيل جهاز الأندرويد في FCM — تأكد من الإنترنت وصحة ملف google-services.json'
              )
            );
          }
        }, 15000);

        const wrappedResolve = (t: string) => {
          window.clearTimeout(timer);
          resolve(t);
        };
        const wrappedReject = (err: Error) => {
          window.clearTimeout(timer);
          reject(err);
        };

        nativePendingTokenResolver = wrappedResolve;
        nativePendingTokenRejecter = wrappedReject;

        void PushNotifications.register().catch((err: unknown) => {
          wrappedReject(
            err instanceof Error ? err : new Error('تعذر تسجيل خدمة الإشعارات الأصلية')
          );
        });
      });

      await saveTokenDocForUser(uid, token);
      return {
        ok: true,
        permission: 'granted',
        token,
        message: 'تم تفعيل الإشعارات الأصلية للتطبيق وحفظ رمز هذا الجهاز ✓',
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تسجيل رمز إشعارات الأندرويد';
      return { ok: false, permission: 'default', message: msg };
    }
  }

  // PWA / Web path
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      ok: false,
      permission: 'unsupported',
      message: 'هذا المتصفح لا يدعم الإشعارات الفورية — على الآيفون ثبّت التطبيق للشاشة الرئيسية (iOS 16.4+)',
    };
  }

  let perm: NotificationPermission = Notification.permission;
  if (perm !== 'granted' && shouldAsk) {
    try {
      perm = await Notification.requestPermission();
    } catch {
      perm = Notification.permission;
    }
  }
  if (perm !== 'granted') {
    return {
      ok: false,
      permission: perm === 'denied' ? 'denied' : 'default',
      message:
        perm === 'denied'
          ? 'تم حظر الإشعارات في المتصفح — اسمح بها من إعدادات الموقع'
          : 'لم يتم منح إذن الإشعارات بعد',
    };
  }

  const messaging = await getWebMessagingInstance();
  if (!messaging) {
    return {
      ok: false,
      permission: 'unsupported',
      message: 'المتصفح الحالي لا يدعم خدمة Firebase Cloud Messaging',
    };
  }

  try {
    const swReg = await registerFcmServiceWorker();
    const token = await webGetToken(messaging, {
      vapidKey: FCM_VAPID_KEY,
      serviceWorkerRegistration: swReg,
    });
    if (!token) {
      return {
        ok: false,
        permission: 'granted',
        message: 'تعذر استخراج رمز الإشعارات من المتصفح — أعد المحاولة',
      };
    }
    await saveTokenDocForUser(uid, token);
    await bindPushForegroundListeners(uid);
    return {
      ok: true,
      permission: 'granted',
      token,
      message: 'تم تفعيل الإشعارات الفورية وحفظ رمز هذا الجهاز ✓',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'تعذر تفعيل الإشعارات الفورية';
    return { ok: false, permission: 'granted', message: msg };
  }
}

/**
 * Removes ONLY the current device's FCM token from Firestore and invalidates it locally.
 * Called on sign-out or when the user disables push notifications in Settings.
 */
export async function removeCurrentDevicePushToken(uid?: string | null): Promise<void> {
  const targetUid = uid || auth.currentUser?.uid || '';
  const stored = getStoredTokenMeta();
  const activeUser = auth.currentUser;

  if (targetUid && activeUser && activeUser.uid === targetUid && activeUser.emailVerified) {
    let docId = stored.docId;
    if (!docId && stored.token) {
      docId = await tokenToDocId(stored.token);
    }
    if (docId) {
      try {
        await deleteDoc(doc(db, 'users', targetUid, 'fcmTokens', docId));
      } catch {
        // Non-fatal: sign-out must never be blocked
      }
    }
  }

  if (isNativeAndroidRuntime()) {
    try {
      await PushNotifications.unregister();
    } catch {
      // ignore
    }
    try {
      await NativePushHelper.deleteToken();
    } catch {
      // ignore
    }
    try {
      for (const h of nativeListenerHandles) {
        await h.remove();
      }
    } catch {
      // ignore
    }
    nativeListenerHandles = [];
    nativeListenersBound = false;
  } else {
    try {
      const messaging = await getWebMessagingInstance();
      if (messaging) {
        await webDeleteToken(messaging);
      }
    } catch {
      // ignore
    }
  }

  clearStoredTokenMeta();
}

/**
 * Calls the Express backend (Firebase Admin SDK) to send a test notification
 * exclusively to the currently signed-in user's registered devices.
 */
export async function sendTestPushToSelf(): Promise<{
  ok: boolean;
  sentCount?: number;
  failedCount?: number;
  removedCount?: number;
  message: string;
}> {
  const user = auth.currentUser;
  if (!user) {
    return { ok: false, message: 'سجّل الدخول أولاً لإرسال إشعار تجريبي' };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, message: 'لا يوجد اتصال بالإنترنت حالياً' };
  }

  try {
    const idToken = await user.getIdToken();
    const res = await fetch(buildApiUrl('/api/notifications/test-self'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({}),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      sentCount?: number;
      failedCount?: number;
      removedCount?: number;
      message?: string;
      error?: string;
    };
    if (!res.ok) {
      return {
        ok: false,
        message: data.error || data.message || `تعذر إرسال الإشعار التجريبي (${res.status})`,
      };
    }
    return {
      ok: true,
      sentCount: data.sentCount ?? 0,
      failedCount: data.failedCount ?? 0,
      removedCount: data.removedCount ?? 0,
      message: data.message || 'تم إرسال الإشعار التجريبي إلى جهازك ✓',
    };
  } catch {
    return {
      ok: false,
      message: 'تعذر الوصول إلى السيرفر لإرسال الإشعار التجريبي — تأكد من نشر التطبيق وتوفر الإنترنت',
    };
  }
}

export type BroadcastTargetType =
  | 'all'
  | 'electrician'
  | 'company'
  | 'homeowner'
  | 'governorate';

export interface BroadcastQuota {
  used: number;
  limit: number;
  remaining: number;
  retryAfterMinutes: number;
}

export interface BroadcastLogItem {
  id: string;
  title: string;
  body: string;
  targetType: BroadcastTargetType;
  governorate: string;
  targetLabelAr: string;
  recipientUserCount: number;
  targetTokenCount: number;
  sentCount: number;
  failedCount: number;
  removedInvalidCount: number;
  sentByUid: string;
  sentByEmail: string;
  createdAtMs: number;
}

export interface BroadcastPreviewResponse {
  targetType: BroadcastTargetType;
  governorate: string;
  targetLabelAr: string;
  matchedUserCount: number;
  recipientUserCount: number;
  tokenCount: number;
  quota: BroadcastQuota;
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('سجّل الدخول بحساب المشرف أولاً.');
  }
  const idToken = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${idToken}`,
  };
}

export async function fetchAdminNotificationLogs(): Promise<{
  items: BroadcastLogItem[];
  quota: BroadcastQuota | null;
  error?: string;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { items: [], quota: null, error: 'لا يوجد اتصال بالإنترنت حالياً.' };
  }
  try {
    const headers = await getAdminAuthHeaders();
    const res = await fetch(buildApiUrl('/api/notifications/logs'), {
      method: 'GET',
      headers,
    });
    const data = (await res.json().catch(() => ({}))) as {
      items?: BroadcastLogItem[];
      quota?: BroadcastQuota;
      error?: string;
    };
    if (!res.ok) {
      return {
        items: [],
        quota: null,
        error: data.error || `تعذر تحميل سجل الإشعارات (${res.status})`,
      };
    }
    return {
      items: Array.isArray(data.items) ? data.items : [],
      quota: data.quota ?? null,
    };
  } catch (err) {
    return {
      items: [],
      quota: null,
      error:
        err instanceof Error && err.message
          ? err.message
          : 'تعذر الوصول إلى السيرفر لتحميل سجل الإشعارات.',
    };
  }
}

export async function previewAdminBroadcast(params: {
  targetType: BroadcastTargetType;
  governorate?: string;
}): Promise<{ ok: true; data: BroadcastPreviewResponse } | { ok: false; error: string }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, error: 'لا يوجد اتصال بالإنترنت حالياً.' };
  }
  try {
    const headers = await getAdminAuthHeaders();
    const res = await fetch(buildApiUrl('/api/notifications/broadcast-preview'), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        targetType: params.targetType,
        governorate: params.targetType === 'governorate' ? params.governorate || '' : '',
      }),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<BroadcastPreviewResponse> & {
      error?: string;
    };
    if (!res.ok) {
      return {
        ok: false,
        error: data.error || `تعذر حساب عدد المستلمين (${res.status})`,
      };
    }
    return {
      ok: true,
      data: data as BroadcastPreviewResponse,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message
          ? err.message
          : 'تعذر الوصول إلى السيرفر لحساب عدد المستلمين.',
    };
  }
}

export async function sendAdminBroadcast(params: {
  title: string;
  body: string;
  targetType: BroadcastTargetType;
  governorate?: string;
}): Promise<
  | { ok: true; log: BroadcastLogItem; quota: BroadcastQuota; message: string }
  | { ok: false; error: string; quota?: BroadcastQuota; code?: string }
> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, error: 'لا يوجد اتصال بالإنترنت حالياً.' };
  }
  try {
    const headers = await getAdminAuthHeaders();
    const res = await fetch(buildApiUrl('/api/notifications/broadcast-send'), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        title: params.title.trim(),
        body: params.body.trim(),
        targetType: params.targetType,
        governorate: params.targetType === 'governorate' ? params.governorate || '' : '',
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      log?: BroadcastLogItem;
      quota?: BroadcastQuota;
      message?: string;
      error?: string;
      code?: string;
    };
    if (!res.ok || !data.ok || !data.log || !data.quota) {
      return {
        ok: false,
        error: data.error || `تعذر إرسال الإشعار الجماعي (${res.status})`,
        quota: data.quota,
        code: data.code,
      };
    }
    return {
      ok: true,
      log: data.log,
      quota: data.quota,
      message: data.message || 'تم إرسال الإشعار بنجاح ✓',
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error && err.message
          ? err.message
          : 'تعذر الوصول إلى السيرفر لإرسال الإشعار.',
    };
  }
}

