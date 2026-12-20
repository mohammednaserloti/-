import { initializeApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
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
  void getRedirectResult(auth).catch(() => undefined);
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('لا يوجد اتصال بالإنترنت حالياً — يمكنك استخدام الملف الشخصي المحلي بدون إنترنت');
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
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('تم إلغاء نافذة تسجيل الدخول');
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error('هذا النطاق غير مصرح به في Google — استخدم الملف الشخصي المحلي أو المتصفح الرسمي');
    }
    if (code === 'auth/network-request-failed') {
      throw new Error('تعذر الاتصال بالإنترنت — يمكنك العمل بالملف الشخصي المحلي');
    }
    throw new Error('تعذر تسجيل الدخول بـ Google حالياً — يمكنك استخدام الملف الشخصي المحلي');
  }
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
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
  const path = `users/${profile.uid}`;
  const cleanName = (profile.displayName || currentUser.displayName || 'مستخدم الورشة')
    .trim()
    .slice(0, 80);
  const cleanEmail = (profile.email || currentUser.email || '').trim().slice(0, 160);
  if (!cleanEmail) return;

  try {
    const payload: Record<string, unknown> = {
      uid: profile.uid,
      displayName: cleanName || 'مستخدم الورشة',
      email: cleanEmail,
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
    if (
      profile.role === 'electrician' ||
      profile.role === 'company' ||
      profile.role === 'homeowner'
    ) {
      payload.role = profile.role;
    }
    await setDoc(doc(db, 'users', profile.uid), payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
