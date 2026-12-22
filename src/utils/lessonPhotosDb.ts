import { compressImageToBlob } from './clientPhotosDb';

const DB_NAME = 'kahrabji_lesson_photos_v1';
const STORE_NAME = 'lesson_photos';
const DB_VERSION = 1;

export interface LessonPhotoEntry {
  lessonId: string;
  blob: Blob;
  mimeType: string;
  updatedAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'lessonId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB error'));
  });
}

export async function saveLessonPhoto(lessonId: string, file: File): Promise<LessonPhotoEntry> {
  const compressed = await compressImageToBlob(file);
  const entry: LessonPhotoEntry = {
    lessonId,
    blob: compressed.blob,
    mimeType: compressed.mimeType,
    updatedAt: Date.now(),
  };
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Save lesson photo failed'));
  });
  db.close();
  return entry;
}

export async function listLessonPhotos(): Promise<Record<string, LessonPhotoEntry>> {
  try {
    const db = await openDb();
    const rows = await new Promise<LessonPhotoEntry[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as LessonPhotoEntry[]) || []);
      req.onerror = () => reject(req.error ?? new Error('Read lesson photos failed'));
    });
    db.close();
    const map: Record<string, LessonPhotoEntry> = {};
    for (const row of rows) map[row.lessonId] = row;
    return map;
  } catch {
    return {};
  }
}

export async function deleteLessonPhoto(lessonId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(lessonId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Delete lesson photo failed'));
  });
  db.close();
}
