import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { loadWorkshopSettings, saveWorkshopSettings } from '../utils/workshopSettings';

export interface CloudBackupPayload {
  uid: string;
  version: number;
  createdAtMs: number;
  itemCount: number;
  payloadJson: string;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_PAYLOAD_BYTES = 750_000; // Keep well under Firestore 1MB document limit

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

export async function saveCloudBackupNow(uid: string): Promise<{
  savedAt: number;
  itemCount: number;
}> {
  if (!uid) throw new Error('يجب تسجيل الدخول أولاً للنسخ الاحتياطي السحابي');
  const { data, itemCount } = collectLocalWorkshopBackup();
  const payloadJson = JSON.stringify(data);
  if (payloadJson.length > MAX_PAYLOAD_BYTES) {
    throw new Error('حجم البيانات كبير جداً للحفظ السحابي المباشر، استخدم التصدير اليدوي كملف.');
  }
  const now = Date.now();
  const ref = doc(db, 'users', uid, 'backups', 'latest');
  await setDoc(ref, {
    uid,
    version: 1,
    createdAtMs: now,
    itemCount,
    payloadJson,
    updatedAt: serverTimestamp(),
  });
  const settings = loadWorkshopSettings();
  saveWorkshopSettings({ ...settings, lastCloudBackupAt: now });
  return { savedAt: now, itemCount };
}

export async function restoreCloudBackup(uid: string): Promise<{
  restoredKeys: number;
  createdAtMs: number;
}> {
  if (!uid) throw new Error('يجب تسجيل الدخول أولاً للاستعادة من الحساب');
  const ref = doc(db, 'users', uid, 'backups', 'latest');
  const snap = await getDoc(ref);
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

export async function maybeRunWeeklyAutoBackup(uid: string): Promise<boolean> {
  if (!uid) return false;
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
