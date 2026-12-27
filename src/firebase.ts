import { initializeApp } from 'firebase/app';
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { buildAuthBridgeUrl } from './utils/apiUrl';

const app = initializeApp(firebaseConfig);
const configuredDbId = (firebaseConfig.firestoreDatabaseId || '').trim();
export const db =
  configuredDbId && configuredDbId !== '(default)'
    ? getFirestore(app, configuredDbId)
    : getFirestore(app);
export const auth = getAuth(app);
auth.languageCode = 'ar';
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

/**
 * Recursively removes undefined values and non-finite numbers (NaN, Infinity)
 * from plain objects/arrays before writing to Firestore, while leaving special
 * SDK instances (e.g. FieldValue from serverTimestamp()) untouched.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === 'number') {
    return (Number.isFinite(value) ? value : 0) as unknown as T;
  }
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => {
        if (typeof item === 'number' && !Number.isFinite(item)) return null;
        return stripUndefinedDeep(item);
      }) as unknown as T;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    return value;
  }
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v === undefined) continue;
    if (typeof v === 'number' && !Number.isFinite(v)) continue;
    cleaned[k] = stripUndefinedDeep(v);
  }
  return cleaned as T;
}

interface NativeGoogleAuthPlugin {
  signIn(options: { serverClientId: string }): Promise<{
    idToken: string;
    email?: string;
    displayName?: string;
    method?: string;
  }>;
  getAppSignatureInfo(): Promise<{ packageName: string; sha1: string }>;
  openAuthUrl(options: { url: string }): Promise<{ opened: boolean }>;
  getPendingCallback(): Promise<{ url: string | null }>;
  clearPendingCallback(): Promise<{ cleared: boolean }>;
  addListener(
    eventName: 'authCallback',
    listenerFunc: (event: { url: string }) => void
  ): Promise<PluginListenerHandle>;
}

const NativeGoogleAuth = registerPlugin<NativeGoogleAuthPlugin>('NativeGoogleAuth');

export class NativeGoogleAuthConfigError extends Error {
  public readonly sha1: string;
  public readonly packageName: string;
  constructor(message: string, sha1: string, packageName: string) {
    super(message);
    this.name = 'NativeGoogleAuthConfigError';
    this.sha1 = sha1;
    this.packageName = packageName;
  }
}

const NATIVE_AUTH_NONCE_KEY = 'kahrabji_native_auth_nonce_v1';
const NATIVE_AUTH_TS_KEY = 'kahrabji_native_auth_ts_v1';
const NATIVE_AUTH_TTL_MS = 10 * 60 * 1000;

type AuthErrorListener = (message: string) => void;
const authErrorListeners = new Set<AuthErrorListener>();
let lastRedirectResultChecked = false;
let nativeCallbackListenerStarted = false;

function emitAuthError(message: string): void {
  authErrorListeners.forEach((listener) => {
    try {
      listener(message);
    } catch {
      // ignore listener errors
    }
  });
}

export function subscribeToAuthError(listener: AuthErrorListener): () => void {
  authErrorListeners.add(listener);
  return () => {
    authErrorListeners.delete(listener);
  };
}

export function formatFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-email':
      return 'صيغة البريد الإلكتروني غير صحيحة — تأكد من كتابته بشكل سليم';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'البريد الإلكتروني أو كلمة المرور غير صحيحة';
    case 'auth/email-already-in-use':
      return 'هذا البريد الإلكتروني مسجل مسبقاً — جرّب تسجيل الدخول أو استعادة كلمة المرور';
    case 'auth/weak-password':
      return 'كلمة المرور ضعيفة — استخدم 6 أحرف أو أرقام على الأقل';
    case 'auth/missing-password':
      return 'الرجاء إدخال كلمة المرور';
    case 'auth/user-disabled':
      return 'هذا الحساب معطّل حالياً — تواصل مع إدارة التطبيق';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'تم إلغاء نافذة تسجيل الدخول قبل إكمالها';
    case 'auth/popup-blocked':
      return 'المتصفح حجب نافذة تسجيل الدخول — اسمح بالنوافذ المنبثقة أو أعد المحاولة';
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      return `النطاق الحالي (${host || 'غير معروف'}) غير مصرح به في إعدادات Firebase Auth (Authorized domains)`;
    }
    case 'auth/network-request-failed':
      return 'تعذر الاتصال بخدمة Firebase — تحقق من الإنترنت وحاول مرة أخرى';
    case 'auth/operation-not-allowed':
      return 'طريقة الدخول هذه غير مفعّلة في مشروع Firebase — فعّل Email/Password و Google من Firebase Console';
    case 'auth/credential-already-in-use':
      return 'رمز تسجيل الدخول مرتبط بحساب آخر أو منتهي الصلاحية — أعد المحاولة';
    case 'auth/web-storage-unsupported':
      return 'المتصفح يمنع حفظ الجلسة — عطّل التصفح الخفي أو فعّل ملفات تعريف الارتباط';
    case 'auth/too-many-requests':
      return 'محاولات كثيرة متتالية — انتظر دقيقة وحاول مرة أخرى';
    case 'auth/internal-error':
      return 'حدث خطأ داخلي أثناء الاتصال بخدمة المصادقة — أعد المحاولة';
    case 'auth/requires-recent-login':
      return 'انتهت جلسة التحقق الأمنية — أعد إدخال كلمة المرور أو تسجيل الدخول ثم حاول مرة أخرى';
    case 'auth/user-mismatch':
      return 'الحساب المختار لا يطابق حسابك الحالي المسجّل';
    default: {
      if (err instanceof Error && err.message && !err.message.startsWith('Firebase:')) {
        return err.message;
      }
      return code
        ? `تعذر إتمام العملية (${code})`
        : 'تعذر تسجيل الدخول حالياً — يمكنك العمل بالملف الشخصي المحلي';
    }
  }
}

function generateSecureNonce(): string {
  const bytes = new Uint8Array(24);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function savePendingNativeNonce(nonce: string): void {
  const now = String(Date.now());
  try {
    localStorage.setItem(NATIVE_AUTH_NONCE_KEY, nonce);
    localStorage.setItem(NATIVE_AUTH_TS_KEY, now);
  } catch {
    // ignore storage failures
  }
  try {
    sessionStorage.setItem(NATIVE_AUTH_NONCE_KEY, nonce);
    sessionStorage.setItem(NATIVE_AUTH_TS_KEY, now);
  } catch {
    // ignore storage failures
  }
}

function consumePendingNativeNonce(): { nonce: string; validTime: boolean } {
  let nonce = '';
  let ts = 0;
  try {
    nonce = localStorage.getItem(NATIVE_AUTH_NONCE_KEY) || '';
    ts = Number(localStorage.getItem(NATIVE_AUTH_TS_KEY) || 0);
  } catch {
    // ignore
  }
  if (!nonce) {
    try {
      nonce = sessionStorage.getItem(NATIVE_AUTH_NONCE_KEY) || '';
      ts = Number(sessionStorage.getItem(NATIVE_AUTH_TS_KEY) || 0);
    } catch {
      // ignore
    }
  }
  try {
    localStorage.removeItem(NATIVE_AUTH_NONCE_KEY);
    localStorage.removeItem(NATIVE_AUTH_TS_KEY);
    sessionStorage.removeItem(NATIVE_AUTH_NONCE_KEY);
    sessionStorage.removeItem(NATIVE_AUTH_TS_KEY);
  } catch {
    // ignore
  }
  const validTime = ts > 0 && Date.now() - ts <= NATIVE_AUTH_TTL_MS;
  return { nonce, validTime };
}

async function processNativeAuthCallbackUrl(rawUrl: string): Promise<void> {
  if (!rawUrl || !rawUrl.toLowerCase().startsWith('kahrabji://auth')) return;
  try {
    await NativeGoogleAuth.clearPendingCallback();
  } catch {
    // ignore
  }

  let idToken = '';
  let returnedNonce = '';
  try {
    const hashIdx = rawUrl.indexOf('#');
    const queryIdx = rawUrl.indexOf('?');
    const paramStr =
      hashIdx >= 0
        ? rawUrl.slice(hashIdx + 1)
        : queryIdx >= 0
        ? rawUrl.slice(queryIdx + 1)
        : '';
    const params = new URLSearchParams(paramStr);
    idToken = (params.get('id_token') || '').trim();
    returnedNonce = (params.get('nonce') || '').trim();
  } catch {
    emitAuthError('رابط العودة من تسجيل الدخول غير صالح — أعد المحاولة');
    return;
  }

  const pending = consumePendingNativeNonce();
  if (!pending.nonce || !pending.validTime || returnedNonce !== pending.nonce) {
    emitAuthError('انتهت جلسة تسجيل الدخول أو لم يتطابق رمز التحقق — أعد المحاولة من التطبيق');
    return;
  }
  if (!idToken) {
    emitAuthError('لم يصل رمز التحقق من Google — أعد المحاولة');
    return;
  }

  try {
    const credential = GoogleAuthProvider.credential(idToken);
    await signInWithCredential(auth, credential);
  } catch (err) {
    emitAuthError(formatFirebaseAuthError(err));
  }
}

function ensureNativeAuthCallbackListener(): void {
  if (nativeCallbackListenerStarted || !Capacitor.isNativePlatform()) return;
  nativeCallbackListenerStarted = true;

  void NativeGoogleAuth.addListener('authCallback', (event) => {
    if (event?.url) {
      void processNativeAuthCallbackUrl(event.url);
    }
  }).catch(() => {
    nativeCallbackListenerStarted = false;
  });

  void NativeGoogleAuth.getPendingCallback()
    .then((res) => {
      if (res?.url) {
        void processNativeAuthCallbackUrl(res.url);
      }
    })
    .catch(() => undefined);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore connection check: client offline or database not yet reachable.');
    }
  }
}
void testConnection();

export interface CloudUserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  workshopName?: string;
  role?: 'electrician' | 'company' | 'homeowner';
  governorate?: string;
  defaultPaperSize?: 'A4' | 'A3';
  defaultPointPrice?: number;
  currencyLabel?: string;
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  ensureNativeAuthCallbackListener();
  if (!lastRedirectResultChecked && !Capacitor.isNativePlatform()) {
    lastRedirectResultChecked = true;
    void getRedirectResult(auth).catch((err) => {
      emitAuthError(formatFirebaseAuthError(err));
    });
  }
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogleViaBrowser(): Promise<void> {
  ensureNativeAuthCallbackListener();
  const nonce = generateSecureNonce();
  savePendingNativeNonce(nonce);
  const bridgeUrl = buildAuthBridgeUrl(`/?nativeAuth=1&nonce=${encodeURIComponent(nonce)}`);
  await NativeGoogleAuth.openAuthUrl({ url: bridgeUrl });
}

export async function getNativeAppSignatureInfo(): Promise<{
  packageName: string;
  sha1: string;
} | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const info = await NativeGoogleAuth.getAppSignatureInfo();
    return {
      packageName: (info?.packageName || 'com.lightplus.kahrabji').trim(),
      sha1: (info?.sha1 || '').trim(),
    };
  } catch {
    return null;
  }
}

export async function signInWithGoogle(): Promise<User | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('لا يوجد اتصال بالإنترنت حالياً — يمكنك استخدام الملف الشخصي المحلي بدون إنترنت');
  }

  // Android Capacitor APK:
  // 1) Primary: Native in-app Google email picker (Credential Manager + GoogleSignInClient fallback)
  //    that pops up the phone's email list directly inside the app with zero browser redirect.
  // 2) Secondary fallback: System browser handoff if on an older APK or device without Play Services.
  if (Capacitor.isNativePlatform()) {
    ensureNativeAuthCallbackListener();
    const serverClientId = (firebaseConfig.oAuthClientId || '').trim();
    const projectNumber = String(firebaseConfig.messagingSenderId || '').trim();
    if (!serverClientId) {
      const sig = await getNativeAppSignatureInfo();
      throw new NativeGoogleAuthConfigError(
        `أضف Web Client ID الخاص بمشروع Firebase الجديد (${firebaseConfig.projectId}) في الحقل oAuthClientId داخل firebase-applet-config.json لتفعيل قائمة الإيميلات، أو استخدم الدخول عبر المتصفح.`,
        sig?.sha1 || '',
        sig?.packageName || 'com.lightplus.kahrabji'
      );
    }
    if (!serverClientId.endsWith('.apps.googleusercontent.com')) {
      throw new Error('إعدادات Google Web Client ID (oAuthClientId) غير صالحة في ملف إعدادات Firebase');
    }
    if (projectNumber && !serverClientId.startsWith(`${projectNumber}-`)) {
      throw new Error(
        `تعارض في مشروع Firebase: رقم المشروع (${projectNumber}) لا يطابق Web Client ID (${serverClientId})`
      );
    }

    try {
      const res = await NativeGoogleAuth.signIn({ serverClientId });
      if (!res?.idToken) {
        throw new Error('لم يصل رمز التحقق من Google — أعد المحاولة');
      }
      const credential = GoogleAuthProvider.credential(res.idToken);
      const userCred = await signInWithCredential(auth, credential);
      return userCred.user;
    } catch (err: unknown) {
      const pluginErr = err as {
        code?: string;
        message?: string;
        data?: { sha1?: string; packageName?: string; rawError?: string };
      };
      const code = pluginErr?.code ?? '';
      const rawMsg = pluginErr?.message ?? '';
      const rawError = (pluginErr?.data?.rawError || '').trim();

      const fallbackSig =
        !pluginErr?.data?.sha1 && code !== 'NETWORK_ERROR'
          ? await getNativeAppSignatureInfo()
          : null;
      const sha1 = (pluginErr?.data?.sha1 || fallbackSig?.sha1 || '').trim();
      const pkg = (
        pluginErr?.data?.packageName ||
        fallbackSig?.packageName ||
        'com.lightplus.kahrabji'
      ).trim();

      if (code === 'NETWORK_ERROR') {
        throw new Error('تعذر الاتصال بخدمة Google — تحقق من الإنترنت وحاول مرة أخرى');
      }
      if (code === 'CANCELLED') {
        throw new NativeGoogleAuthConfigError(
          rawError
            ? `لم يكتمل تسجيل الدخول (${rawError}) — إذا ما ظهرت قائمة الإيميلات، أضف SHA-1 في Firebase Console أو استخدم الدخول عبر المتصفح.`
            : 'تم إلغاء اختيار حساب Google — إذا ما ظهرت قائمة الإيميلات، أضف SHA-1 في Firebase Console أو استخدم الدخول عبر المتصفح.',
          sha1,
          pkg
        );
      }
      if (code === 'SHA1_NOT_REGISTERED') {
        throw new NativeGoogleAuthConfigError(
          sha1
            ? `لتفعيل قائمة الإيميلات داخل التطبيق، أضف بصمة SHA-1 في Firebase Console لحزمة ${pkg}`
            : `لتفعيل قائمة الإيميلات داخل التطبيق، أضف تطبيق Android وبصمة SHA-1 في Firebase Console لحزمة ${pkg}`,
          sha1,
          pkg
        );
      }
      if (
        code === 'UNIMPLEMENTED' ||
        code === 'PLAY_SERVICES_ERROR' ||
        rawMsg.includes('not implemented')
      ) {
        try {
          await signInWithGoogleViaBrowser();
          return null;
        } catch {
          throw new NativeGoogleAuthConfigError(
            'ثبّت أحدث نسخة APK لتفعيل قائمة الإيميلات داخل التطبيق أو جرّب الدخول عبر المتصفح',
            sha1,
            pkg
          );
        }
      }
      if (sha1) {
        throw new NativeGoogleAuthConfigError(
          `تعذر فتح قائمة حسابات Google (${code || 'ERROR'}${rawError ? `: ${rawError}` : ''})`,
          sha1,
          pkg
        );
      }
      if (err instanceof Error && err.message && !err.message.startsWith('Google Sign-In failed')) {
        throw err;
      }
      throw new Error(
        code
          ? `تعذر فتح قائمة حسابات Google (${code})`
          : 'تعذر فتح قائمة حسابات Google حالياً'
      );
    }
  }

  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      try {
        await signInWithRedirect(auth, googleProvider);
        return null;
      } catch (redirectErr) {
        throw new Error(formatFirebaseAuthError(redirectErr));
      }
    }
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('لا يوجد اتصال بالإنترنت حالياً');
  }
  const cleanEmail = email.trim();
  if (!cleanEmail) throw new Error('الرجاء إدخال البريد الإلكتروني');
  if (!password) throw new Error('الرجاء إدخال كلمة المرور');
  auth.languageCode = 'ar';
  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    return cred.user;
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName?: string
): Promise<{ user: User; verificationError: string | null }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('لا يوجد اتصال بالإنترنت حالياً');
  }
  const cleanEmail = email.trim();
  const cleanName = (displayName || '').trim().slice(0, 80);
  if (!cleanEmail) throw new Error('الرجاء إدخال البريد الإلكتروني');
  if (password.length < 6) throw new Error('كلمة المرور يجب أن تكون 6 أحرف على الأقل');

  auth.languageCode = 'ar';
  let user: User;
  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    user = cred.user;
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err));
  }

  if (cleanName) {
    try {
      await updateProfile(user, { displayName: cleanName });
    } catch {
      // Non-fatal display name update error
    }
  }

  let verificationError: string | null = null;
  try {
    auth.languageCode = 'ar';
    await sendEmailVerification(user);
  } catch (err) {
    verificationError = formatFirebaseAuthError(err);
  }

  return { user, verificationError };
}

export async function resendVerificationEmail(user: User): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('لا يوجد اتصال بالإنترنت حالياً');
  }
  auth.languageCode = 'ar';
  try {
    await sendEmailVerification(user);
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function refreshVerificationStatus(user: User): Promise<{
  user: User | null;
  emailVerified: boolean;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('لا يوجد اتصال بالإنترنت حالياً');
  }
  try {
    await user.reload();
    await user.getIdToken(true);
    const refreshed = auth.currentUser;
    return {
      user: refreshed,
      emailVerified: Boolean(refreshed?.emailVerified),
    };
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function sendPasswordReset(email: string): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('لا يوجد اتصال بالإنترنت حالياً');
  }
  const cleanEmail = email.trim();
  if (!cleanEmail) throw new Error('الرجاء إدخال البريد الإلكتروني');
  auth.languageCode = 'ar';
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function signOutAccount(): Promise<void> {
  const uid = auth.currentUser?.uid;
  try {
    const pushMod = await import('./services/pushNotifications');
    await pushMod.removeCurrentDevicePushToken(uid);
  } catch {
    // Non-fatal: sign-out must always proceed
  }
  await signOut(auth);
}

export function hasPasswordSignInProvider(user: User | null): boolean {
  if (!user) return false;
  return user.providerData.some((p) => p.providerId === 'password');
}

async function deleteUserOwnedCollectionDocs(
  collectionName: string,
  ownerField: string,
  uid: string
): Promise<void> {
  try {
    const q = query(collection(db, collectionName), where(ownerField, '==', uid), limit(100));
    const snap = await getDocs(q);
    await Promise.allSettled(snap.docs.map((d) => deleteDoc(doc(db, collectionName, d.id))));
  } catch {
    // Best-effort cleanup; never block account deletion
  }
}

/**
 * Re-authenticates the signed-in user (using password for Email/Password accounts,
 * or Google re-auth for Google-only accounts), deletes all Firestore records owned
 * by this account (including directory profile & cover photo), and deletes the
 * Firebase Auth user itself.
 */
export async function reauthenticateAndDeleteAccount(options: {
  password?: string;
  confirmEmail?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('لا يوجد حساب مسجّل حالياً');
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('لا يوجد اتصال بالإنترنت حالياً — لا يمكن حذف الحساب بدون إنترنت');
  }

  const usesPassword = hasPasswordSignInProvider(user);

  // 1) Re-authenticate BEFORE deleting any cloud data so wrong password fails safely
  if (usesPassword) {
    const password = options.password || '';
    if (!password) {
      throw new Error('يرجى إدخال كلمة المرور لتأكيد حذف الحساب');
    }
    try {
      const cred = EmailAuthProvider.credential(user.email, password);
      await reauthenticateWithCredential(user, cred);
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
  } else {
    const typed = (options.confirmEmail || '').trim().toLowerCase();
    if (!typed || typed !== user.email.trim().toLowerCase()) {
      throw new Error('يرجى كتابة بريدك الإلكتروني بشكل مطابق لتأكيد حذف الحساب');
    }
    try {
      if (Capacitor.isNativePlatform()) {
        const serverClientId = (firebaseConfig.oAuthClientId || '').trim();
        if (!serverClientId) {
          throw new Error('إعدادات Google OAuth غير مكتملة لتأكيد الهوية');
        }
        const res = await NativeGoogleAuth.signIn({ serverClientId });
        if (!res?.idToken) {
          throw new Error('لم يكتمل التحقق من حساب Google');
        }
        const cred = GoogleAuthProvider.credential(res.idToken);
        await reauthenticateWithCredential(user, cred);
      } else {
        await reauthenticateWithPopup(user, googleProvider);
      }
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
  }

  const uid = user.uid;

  // 2) Best-effort deletion of all Firestore data & cover photo tied to this account
  await Promise.allSettled([
    deleteDoc(doc(db, 'electrician_profiles', uid)),
    deleteDoc(doc(db, 'users', uid, 'backups', 'latest')),
    deleteUserOwnedCollectionDocs('market_listings', 'ownerUid', uid),
    deleteUserOwnedCollectionDocs('service_requests', 'fromUid', uid),
    deleteUserOwnedCollectionDocs('fault_submissions', 'submittedByUid', uid),
  ]);
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch {
    // Non-fatal if doc didn't exist or email wasn't verified
  }

  // 2.5) Remove this device's push notification token before deleting account
  try {
    const pushMod = await import('./services/pushNotifications');
    await pushMod.removeCurrentDevicePushToken(uid);
  } catch {
    // non-fatal
  }

  // 3) Delete the Firebase Auth account permanently
  try {
    await deleteUser(user);
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function loadUserProfileFromCloud(
  uid: string
): Promise<CloudUserProfile | null> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return null;
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    const roleRaw = data.role;
    const role =
      roleRaw === 'electrician' || roleRaw === 'company' || roleRaw === 'homeowner'
        ? roleRaw
        : undefined;
    return {
      uid: String(data.uid || uid),
      displayName: String(data.displayName || ''),
      email: String(data.email || ''),
      phone: typeof data.phone === 'string' ? data.phone : '',
      workshopName: typeof data.workshopName === 'string' ? data.workshopName : '',
      role,
      governorate: typeof data.governorate === 'string' ? data.governorate : 'بغداد',
      defaultPaperSize: data.defaultPaperSize === 'A3' ? 'A3' : 'A4',
      defaultPointPrice:
        typeof data.defaultPointPrice === 'number' ? data.defaultPointPrice : 5000,
      currencyLabel: typeof data.currencyLabel === 'string' ? data.currencyLabel : 'د.ع',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserProfileToCloud(
  profile: CloudUserProfile
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== profile.uid) return;
  if (!currentUser.emailVerified) {
    throw new Error('فعّل بريدك الإلكتروني أولاً حتى تقدر تحفظ الملف الشخصي سحابياً');
  }
  const path = `users/${profile.uid}`;
  const cleanName = (profile.displayName || currentUser.displayName || 'مستخدم الورشة')
    .trim()
    .slice(0, 80);
  const cleanEmail = (currentUser.email || profile.email || '').trim().slice(0, 160);
  if (!cleanEmail) return;

  try {
    const userRef = doc(db, 'users', profile.uid);
    const existingSnap = await getDoc(userRef);
    const existingData = existingSnap.exists() ? existingSnap.data() : null;

    const basePayload: Record<string, unknown> = {
      uid: profile.uid,
      displayName: cleanName || 'مستخدم الورشة',
      email: existingData && typeof existingData.email === 'string' ? existingData.email : cleanEmail,
      phone: (profile.phone ?? '').trim().slice(0, 32),
      workshopName: (profile.workshopName ?? '').trim().slice(0, 100),
      governorate: (profile.governorate ?? 'بغداد').trim().slice(0, 40),
      defaultPaperSize: profile.defaultPaperSize === 'A3' ? 'A3' : 'A4',
      defaultPointPrice: Math.max(
        0,
        Math.min(10000000, Number(profile.defaultPointPrice) || 0)
      ),
      currencyLabel: (profile.currencyLabel ?? 'د.ع').trim().slice(0, 24),
      updatedAt: serverTimestamp(),
    };
    if (!existingSnap.exists()) {
      basePayload.createdAt = serverTimestamp();
    } else if (existingData && existingData.createdAt !== undefined) {
      basePayload.createdAt = existingData.createdAt;
    }
    if (
      profile.role === 'electrician' ||
      profile.role === 'company' ||
      profile.role === 'homeowner'
    ) {
      basePayload.role = profile.role;
    }

    const cleanedPayload = stripUndefinedDeep(basePayload);
    await setDoc(userRef, cleanedPayload, { merge: existingSnap.exists() });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
