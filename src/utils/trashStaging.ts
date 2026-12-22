import type { AppSectionId } from './projectStore';

export type TrashItemType =
  | 'note'
  | 'fault'
  | 'inventory_item'
  | 'project'
  | 'ceiling'
  | 'circuit'
  | 'quote'
  | 'client_photo';

export type TrashRetentionDays = 7 | 30 | 90;

export interface StagedTrashEntry {
  id: string;
  originalId: string;
  itemName: string;
  itemType: TrashItemType;
  sourceSection: AppSectionId;
  locationLabel?: string;
  deletedAt: number;
  payload: unknown;
}

export const TRASH_ITEM_TYPE_LABELS: Record<TrashItemType, string> = {
  note: 'ملاحظة',
  fault: 'عطل كهربائي',
  inventory_item: 'مادة جرد',
  project: 'ملف / مشروع',
  ceiling: 'مخطط سقف',
  circuit: 'دائرة كهربائية',
  quote: 'عرض سعر',
  client_photo: 'صورة زبون',
};

export const TRASH_UPDATED_EVENT = 'workshop-trash-updated';

const TRASH_STAGING_KEY = 'electrician_trash_staging_v1';
const TRASH_RETENTION_KEY = 'electrician_trash_retention_days_v1';
const DAY_MS = 24 * 60 * 60 * 1000;

function emitTrashUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TRASH_UPDATED_EVENT));
  }
}

export function loadTrashRetentionDays(): TrashRetentionDays {
  try {
    const raw = localStorage.getItem(TRASH_RETENTION_KEY);
    if (raw === '7' || raw === '30' || raw === '90') {
      return Number(raw) as TrashRetentionDays;
    }
  } catch {
    // ignore
  }
  return 30;
}

export function saveTrashRetentionDays(days: TrashRetentionDays): void {
  try {
    localStorage.setItem(TRASH_RETENTION_KEY, String(days));
  } catch {
    // ignore
  }
  purgeExpiredTrash(days);
  emitTrashUpdated();
}

export function getRemainingDays(deletedAt: number, retentionDays?: TrashRetentionDays): number {
  const days = retentionDays ?? loadTrashRetentionDays();
  const expiresAt = deletedAt + days * DAY_MS;
  return Math.max(0, Math.ceil((expiresAt - Date.now()) / DAY_MS));
}

export function isExpiringSoon(deletedAt: number, retentionDays?: TrashRetentionDays): boolean {
  return getRemainingDays(deletedAt, retentionDays) <= 3;
}

function writeTrashList(list: StagedTrashEntry[]): void {
  try {
    localStorage.setItem(TRASH_STAGING_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota
  }
  emitTrashUpdated();
}

export function loadStagedTrash(): StagedTrashEntry[] {
  try {
    const raw = localStorage.getItem(TRASH_STAGING_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StagedTrashEntry[]) : [];
  } catch {
    return [];
  }
}

export function purgeExpiredTrash(retentionDays?: TrashRetentionDays): StagedTrashEntry[] {
  const days = retentionDays ?? loadTrashRetentionDays();
  const cutoff = Date.now() - days * DAY_MS;
  const all = loadStagedTrash();
  const kept = all.filter((entry) => entry.deletedAt > cutoff);
  if (kept.length !== all.length) {
    try {
      localStorage.setItem(TRASH_STAGING_KEY, JSON.stringify(kept));
    } catch {
      // ignore
    }
    emitTrashUpdated();
  }
  return kept;
}

export function stageItemForTrash(
  entry: Omit<StagedTrashEntry, 'id' | 'deletedAt'>
): StagedTrashEntry {
  const newEntry: StagedTrashEntry = {
    ...entry,
    id: `trash_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    deletedAt: Date.now(),
  };
  const next = [newEntry, ...loadStagedTrash()].slice(0, 250);
  writeTrashList(next);
  return newEntry;
}

export function popStagedTrashEntry(trashId: string): StagedTrashEntry | null {
  const all = loadStagedTrash();
  const target = all.find((x) => x.id === trashId) ?? null;
  if (!target) return null;
  writeTrashList(all.filter((x) => x.id !== trashId));
  return target;
}

export function removeTrashEntries(trashIds: string[]): StagedTrashEntry[] {
  const idSet = new Set(trashIds);
  const remaining = loadStagedTrash().filter((x) => !idSet.has(x.id));
  writeTrashList(remaining);
  return remaining;
}

export function clearAllTrash(): void {
  writeTrashList([]);
}

export function getTrashCounts(): {
  total: number;
  expiringSoon: number;
  byType: Partial<Record<TrashItemType, number>>;
} {
  const retention = loadTrashRetentionDays();
  const list = purgeExpiredTrash(retention);
  const byType: Partial<Record<TrashItemType, number>> = {};
  let expiringSoon = 0;
  for (const item of list) {
    byType[item.itemType] = (byType[item.itemType] ?? 0) + 1;
    if (isExpiringSoon(item.deletedAt, retention)) {
      expiringSoon += 1;
    }
  }
  return { total: list.length, expiringSoon, byType };
}
