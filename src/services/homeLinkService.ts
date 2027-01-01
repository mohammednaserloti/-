import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import { buildApiUrl } from '../utils/apiUrl';
import type {
  ClientHomeLink,
  HomeownerPrivateNote,
  SharedItemSnapshot,
  SharedItemType,
} from '../types/homeLink';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('يرجى تسجيل الدخول أولاً.');
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function postJson<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const headers = await getAuthHeaders();
  const res = await fetch(buildApiUrl(path), {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    if (res.status === 404) {
      throw new Error(
        'الخادم المرفوع قديم ولا يحتوي خدمة الربط بعد — أعد نشر النسخة الجديدة (Publish) لتفعيل الربط برمز الدعوة من السيرفر.'
      );
    }
    throw new Error(data.error || `تعذر إكمال الطلب (${res.status})`);
  }
  return data;
}

export async function createClientLinkInvite(params: {
  clientKey: string;
  clientName: string;
  electricianName?: string;
  electricianPhoto?: string;
  electricianPhone?: string;
  governorate?: string;
}): Promise<{ ok: boolean; linkId: string; code: string; expiresAt: number; status: string }> {
  return postJson('/api/links/create-invite', params);
}

export async function lookupInviteCode(code: string): Promise<{
  ok: boolean;
  preview: {
    linkId: string;
    electricianName: string;
    electricianPhoto?: string;
    governorate?: string;
    expiresAt: number;
  };
}> {
  return postJson('/api/links/lookup', { code });
}

export async function respondToInviteCode(params: {
  code: string;
  decision: 'approve' | 'reject';
  homeownerName?: string;
}): Promise<{ ok: boolean; status: 'linked' | 'rejected'; linkId: string; electricianName: string }> {
  return postJson('/api/links/respond', params);
}

export async function shareItemWithHomeowner(params: {
  linkId: string;
  itemId: string;
  itemType: SharedItemType;
  enabled: boolean;
  includePriceOrDebt?: boolean;
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean; shared: boolean; itemId: string; item?: SharedItemSnapshot }> {
  return postJson('/api/links/share-item', params);
}

export async function disconnectHomeLink(linkId: string): Promise<{ ok: boolean; status: string }> {
  return postJson('/api/links/disconnect', { linkId });
}

export async function updateRcdReminderSchedule(
  linkId: string,
  intervalMonths: number
): Promise<{ ok: boolean; rcdIntervalMonths: number; rcdNextDueAt: number }> {
  return postJson('/api/links/rcd-reminder', { linkId, intervalMonths });
}

export function subscribeElectricianLinks(
  electricianUid: string,
  onChange: (links: ClientHomeLink[]) => void
): Unsubscribe {
  const q = query(collection(db, 'links'), where('electricianUid', '==', electricianUid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as ClientHomeLink), id: d.id }))
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      onChange(list);
    },
    () => {
      onChange([]);
    }
  );
}

export function subscribeHomeownerLinks(
  homeownerUid: string,
  onChange: (links: ClientHomeLink[]) => void
): Unsubscribe {
  const q = query(collection(db, 'links'), where('homeownerUid', '==', homeownerUid));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as ClientHomeLink), id: d.id }))
        .filter((l) => l.status === 'linked')
        .sort((a, b) => (b.linkedAt || b.updatedAt || 0) - (a.linkedAt || a.updatedAt || 0));
      onChange(list);
    },
    () => {
      onChange([]);
    }
  );
}

export function subscribeSharedItems(
  linkId: string,
  onChange: (items: SharedItemSnapshot[]) => void
): Unsubscribe {
  const ref = collection(db, 'links', linkId, 'sharedItems');
  return onSnapshot(
    ref,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as SharedItemSnapshot), id: d.id }))
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      onChange(list);
    },
    () => {
      onChange([]);
    }
  );
}

export async function listSharedItemIds(linkId: string): Promise<string[]> {
  try {
    const snap = await getDocs(collection(db, 'links', linkId, 'sharedItems'));
    return snap.docs.map((d) => d.id);
  } catch {
    return [];
  }
}

export async function toggleSharedItemHiddenByHomeowner(
  linkId: string,
  itemId: string,
  hidden: boolean
): Promise<void> {
  await updateDoc(doc(db, 'links', linkId, 'sharedItems', itemId), {
    hiddenByHomeowner: hidden,
    updatedAt: Date.now(),
  });
}

export async function markRcdTestedByHomeowner(linkId: string, intervalMonths = 6): Promise<void> {
  const now = Date.now();
  await updateDoc(doc(db, 'links', linkId), {
    rcdLastTestedAt: now,
    updatedAt: now,
  });
  // Next due date is updated cleanly by the electrician's reminder schedule or homeowner's next cycle
  void intervalMonths;
}

export function subscribeHomeownerPrivateNotes(
  linkId: string,
  onChange: (notes: HomeownerPrivateNote[]) => void
): Unsubscribe {
  const ref = collection(db, 'links', linkId, 'homeownerNotes');
  return onSnapshot(
    ref,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as HomeownerPrivateNote), id: d.id }))
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      onChange(list);
    },
    () => {
      onChange([]);
    }
  );
}

export async function saveHomeownerPrivateNote(
  linkId: string,
  text: string,
  existingId?: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('يرجى تسجيل الدخول أولاً.');
  const clean = text.trim().slice(0, 1500);
  if (!clean) return;
  const now = Date.now();
  const id = existingId || `hnote_${now}_${Math.random().toString(36).slice(2, 6)}`;
  if (existingId) {
    await updateDoc(doc(db, 'links', linkId, 'homeownerNotes', id), {
      text: clean,
      updatedAt: now,
    });
  } else {
    await setDoc(doc(db, 'links', linkId, 'homeownerNotes', id), {
      id,
      linkId,
      homeownerUid: user.uid,
      text: clean,
      createdAt: now,
      updatedAt: now,
    });
  }
}

export async function deleteHomeownerPrivateNote(linkId: string, noteId: string): Promise<void> {
  await deleteDoc(doc(db, 'links', linkId, 'homeownerNotes', noteId));
}
