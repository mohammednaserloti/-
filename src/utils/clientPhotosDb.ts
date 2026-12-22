export interface ClientPhotoRecord {
  id: string;
  clientKey: string;
  customerName: string;
  label: string;
  blob: Blob;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  createdAt: number;
  trashedAt?: number | null;
}

export interface ClientPhotoMeta {
  id: string;
  clientKey: string;
  customerName: string;
  label: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  createdAt: number;
}

export const CLIENT_PHOTOS_UPDATED_EVENT = 'kahrabji-client-photos-updated';

const DB_NAME = 'kahrabji_media_db';
const DB_VERSION = 1;
const STORE_NAME = 'client_photos';
const DAY_MS = 24 * 60 * 60 * 1000;

function emitPhotosUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CLIENT_PHOTOS_UPDATED_EVENT));
  }
}

function toMeta(record: ClientPhotoRecord): ClientPhotoMeta {
  return {
    id: record.id,
    clientKey: record.clientKey,
    customerName: record.customerName,
    label: record.label,
    mimeType: record.mimeType,
    width: record.width,
    height: record.height,
    sizeBytes: record.sizeBytes,
    createdAt: record.createdAt,
  };
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openPhotosDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('المتصفح ما يدعم التخزين المحلي للصور (IndexedDB).'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('by_clientKey', 'clientKey', { unique: false });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('تعذر فتح قاعدة بيانات الصور المحلية.'));
    };
  });

  return dbPromise;
}

export async function compressImageToBlob(
  file: File,
  maxSide = 1280,
  quality = 0.72
): Promise<{
  blob: Blob;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
}> {
  const srcUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('الملف المختار مو صورة صالحة.'));
      el.src = srcUrl;
    });

    const natW = img.naturalWidth || img.width || 1;
    const natH = img.naturalHeight || img.height || 1;
    const scale = Math.min(1, maxSide / Math.max(natW, natH));
    const width = Math.max(1, Math.round(natW * scale));
    const height = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('تعذر ضغط الصورة على هذا الجهاز.');
    }

    // White background so transparent PNGs convert cleanly to JPEG.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('تعذر حفظ الصورة المضغوطة.'));
        },
        'image/jpeg',
        quality
      );
    });

    return {
      blob,
      mimeType: blob.type || 'image/jpeg',
      width,
      height,
      sizeBytes: blob.size,
    };
  } finally {
    URL.revokeObjectURL(srcUrl);
  }
}

export async function saveClientPhoto(params: {
  clientKey: string;
  customerName: string;
  label?: string;
  file: File;
}): Promise<ClientPhotoRecord> {
  const compressed = await compressImageToBlob(params.file);
  const record: ClientPhotoRecord = {
    id: `cphoto_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    clientKey: params.clientKey,
    customerName: params.customerName.trim(),
    label: (params.label?.trim() || params.file.name.replace(/\.[^/.]+$/, '').trim() || 'صورة موقع').slice(0, 80),
    blob: compressed.blob,
    mimeType: compressed.mimeType,
    width: compressed.width,
    height: compressed.height,
    sizeBytes: compressed.sizeBytes,
    createdAt: Date.now(),
    trashedAt: null,
  };

  const db = await openPhotosDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('تعذر حفظ الصورة في التخزين المحلي.'));
    tx.onabort = () => reject(tx.error ?? new Error('تم إلغاء حفظ الصورة.'));
  });

  emitPhotosUpdated();
  return record;
}

export async function listClientPhotos(clientKey?: string): Promise<ClientPhotoRecord[]> {
  try {
    const db = await openPhotosDb();
    const records = await new Promise<ClientPhotoRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = clientKey
        ? store.index('by_clientKey').getAll(IDBKeyRange.only(clientKey))
        : store.getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
    });
    return records
      .filter((r) => !r.trashedAt)
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function softDeleteClientPhoto(id: string): Promise<ClientPhotoMeta | null> {
  const db = await openPhotosDb();
  const meta = await new Promise<ClientPhotoMeta | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const existing = getReq.result as ClientPhotoRecord | undefined;
      if (!existing) {
        resolve(null);
        return;
      }
      const updated: ClientPhotoRecord = { ...existing, trashedAt: Date.now() };
      store.put(updated);
      resolve(toMeta(updated));
    };
    getReq.onerror = () => reject(getReq.error);
    tx.onerror = () => reject(tx.error);
  });

  if (meta) emitPhotosUpdated();
  return meta;
}

export async function restoreClientPhoto(id: string): Promise<boolean> {
  try {
    const db = await openPhotosDb();
    const restored = await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const existing = getReq.result as ClientPhotoRecord | undefined;
        if (!existing) {
          resolve(false);
          return;
        }
        store.put({ ...existing, trashedAt: null });
        resolve(true);
      };
      getReq.onerror = () => reject(getReq.error);
      tx.onerror = () => reject(tx.error);
    });

    if (restored) emitPhotosUpdated();
    return restored;
  } catch {
    return false;
  }
}

export async function deleteClientPhotosPermanently(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    const db = await openPhotosDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const id of ids) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    emitPhotosUpdated();
  } catch {
    // ignore cleanup failure
  }
}

export async function clearAllTrashedClientPhotos(): Promise<void> {
  try {
    const db = await openPhotosDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        const val = cursor.value as ClientPhotoRecord;
        if (val?.trashedAt != null) {
          cursor.delete();
        }
        cursor.continue();
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    emitPhotosUpdated();
  } catch {
    // ignore
  }
}

export async function purgeExpiredTrashedClientPhotos(retentionDays: number): Promise<void> {
  try {
    const cutoff = Date.now() - retentionDays * DAY_MS;
    const db = await openPhotosDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        const val = cursor.value as ClientPhotoRecord;
        if (val?.trashedAt != null && val.trashedAt <= cutoff) {
          cursor.delete();
        }
        cursor.continue();
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function retagClientPhotos(
  oldClientKey: string,
  newClientKey: string,
  newCustomerName: string
): Promise<void> {
  if (!oldClientKey || !newClientKey || oldClientKey === newClientKey) return;
  try {
    const db = await openPhotosDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.index('by_clientKey').openCursor(IDBKeyRange.only(oldClientKey));
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        const val = cursor.value as ClientPhotoRecord;
        cursor.update({
          ...val,
          clientKey: newClientKey,
          customerName: newCustomerName.trim(),
        });
        cursor.continue();
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    emitPhotosUpdated();
  } catch {
    // ignore
  }
}

export function formatPhotoSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
