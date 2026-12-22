import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType, stripUndefinedDeep } from '../firebase';
import { loadWorkshopSettings, saveWorkshopSettings } from '../utils/workshopSettings';

export interface CloudBackupPayload {
  uid: string;
  version: number;
  createdAtMs: number;
  itemCount: number;
  payloadJson: string;
}

export interface CloudBackupMeta {
  exists: boolean;
  createdAtMs: number;
  itemCount: number;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_PAYLOAD_BYTES = 750_000; // Keep well under Firestore 1MB document limit

function ensureVerifiedCurrentUser(uid: string): void {
  const user = auth.currentUser;
  if (!uid || !user || user.uid !== uid) {
    throw new Error('يجب تسجيل الدخول أولاً');
  }
  if (!user.emailVerified) {
    throw new Error('فعّل بريدك الإلكتروني أولاً لاستخدام الحفظ السحابي');
  }
}

export function collectLocalWorkshopBackup(): {
  data: Record<string, string>;
  itemCount: number;
} {
  const data: Record<string, string> = {};
  let itemCount = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('electrician_')) {
        const val = localStorage.getItem(k);
        if (typeof val === 'string') {
          data[k] = val;
          itemCount++;
        }
      }
    }
  } catch {
    // ignore storage read error
  }
  return { data, itemCount };
}

export async function getCloudBackupMeta(uid: string): Promise<CloudBackupMeta> {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return { exists: false, createdAtMs: 0, itemCount: 0 };
  }
  const path = `users/${uid}/backups/latest`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'backups', 'latest'));
    if (!snap.exists()) {
      return { exists: false, createdAtMs: 0, itemCount: 0 };
    }
    const raw = snap.data() as { createdAtMs?: unknown; itemCount?: unknown };
    return {
      exists: true,
      createdAtMs: typeof raw.createdAtMs === 'number' && Number.isFinite(raw.createdAtMs) ? raw.createdAtMs : 0,
      itemCount: typeof raw.itemCount === 'number' && Number.isFinite(raw.itemCount) ? raw.itemCount : 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudBackupNow(uid: string): Promise<{
  savedAt: number;
  itemCount: number;
}> {
  ensureVerifiedCurrentUser(uid);
  const { data, itemCount } = collectLocalWorkshopBackup();
  const payloadJson = JSON.stringify(data);
  if (payloadJson.length > MAX_PAYLOAD_BYTES) {
    throw new Error('حجم البيانات كبير جداً للحفظ السحابي المباشر، استخدم التصدير اليدوي كملف.');
  }
  const now = Date.now();
  const path = `users/${uid}/backups/latest`;
  const ref = doc(db, 'users', uid, 'backups', 'latest');
  try {
    const existingSnap = await getDoc(ref);
    const existingData = existingSnap.exists() ? existingSnap.data() : null;
    const payload: Record<string, unknown> = {
      uid,
      version: 1,
      createdAtMs: now,
      itemCount,
      payloadJson,
      updatedAt: serverTimestamp(),
    };
    if (!existingSnap.exists()) {
      payload.createdAt = serverTimestamp();
    } else if (existingData && existingData.createdAt !== undefined) {
      payload.createdAt = existingData.createdAt;
    }
    await setDoc(ref, stripUndefinedDeep(payload));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
  const settings = loadWorkshopSettings();
  saveWorkshopSettings({ ...settings, lastCloudBackupAt: now });
  return { savedAt: now, itemCount };
}

export async function restoreCloudBackup(uid: string): Promise<{
  restoredKeys: number;
  createdAtMs: number;
}> {
  ensureVerifiedCurrentUser(uid);
  const path = `users/${uid}/backups/latest`;
  const ref = doc(db, 'users', uid, 'backups', 'latest');
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
  if (!snap.exists()) {
    throw new Error('لا توجد نسخة احتياطية محفوظة على حسابك بعد');
  }
  const raw = snap.data() as {
    payloadJson?: string;
    createdAtMs?: number;
  };
  if (!raw?.payloadJson || typeof raw.payloadJson !== 'string') {
    throw new Error('النسخة السحابية غير صالحة');
  }
  const parsed = JSON.parse(raw.payloadJson) as Record<string, unknown>;
  let restoredKeys = 0;
  for (const [k, v] of Object.entries(parsed)) {
    if (k.startsWith('electrician_') && typeof v === 'string') {
      localStorage.setItem(k, v);
      restoredKeys++;
    }
  }
  return {
    restoredKeys,
    createdAtMs: typeof raw.createdAtMs === 'number' ? raw.createdAtMs : 0,
  };
}

export async function deleteCloudBackup(uid: string): Promise<void> {
  ensureVerifiedCurrentUser(uid);
  const path = `users/${uid}/backups/latest`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'backups', 'latest'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  const settings = loadWorkshopSettings();
  saveWorkshopSettings({ ...settings, lastCloudBackupAt: undefined });
}

export async function maybeRunWeeklyAutoBackup(uid: string): Promise<boolean> {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return false;
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  const settings = loadWorkshopSettings();
  if (settings.weeklyAutoBackupEnabled === false) return false;
  const last = settings.lastCloudBackupAt || 0;
  if (Date.now() - last < WEEK_MS) return false;
  try {
    await saveCloudBackupNow(uid);
    return true;
  } catch {
    return false;
  }
}
