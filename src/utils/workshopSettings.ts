import { AppSectionId } from './projectStore';
import type { UserRole } from '../types/roles';
import { APP_NAME } from '../config/branding';

export type FontSizeScale = 'sm' | 'md' | 'lg';

export interface WorkshopSettings {
  workshopName: string;
  ownerDisplayName: string;
  ownerPhone: string;
  defaultPaperSize: 'A4' | 'A3';
  defaultPointPrice: number;
  currencyLabel: string;
  showQuickFab: boolean;
  role?: UserRole | null;
  governorate?: string;
  avatarDataUrl?: string;
  coverDataUrl?: string;
  coverOwnerUid?: string;
  bio?: string;
  publicContactConsent?: boolean;
  isAvailable?: boolean;
  fontSizeScale?: FontSizeScale;
  weeklyAutoBackupEnabled?: boolean;
  lastCloudBackupAt?: number;
  notificationsEnabled?: boolean;
}

const SETTINGS_STORAGE_KEY = 'electrician_workshop_settings_v1';
const FAVORITE_SECTIONS_KEY = 'electrician_favorite_sections_v1';
const FAVORITE_PROJECTS_KEY = 'electrician_favorite_projects_v1';

export const DEFAULT_WORKSHOP_SETTINGS: WorkshopSettings = {
  workshopName: APP_NAME,
  ownerDisplayName: 'كهربائي محترف',
  ownerPhone: '',
  defaultPaperSize: 'A4',
  defaultPointPrice: 5000,
  currencyLabel: 'د.ع',
  showQuickFab: true,
  role: null,
  governorate: 'بغداد',
  avatarDataUrl: '',
  coverDataUrl: '',
  coverOwnerUid: '',
  bio: '',
  publicContactConsent: false,
  isAvailable: true,
  fontSizeScale: 'md',
  weeklyAutoBackupEnabled: true,
  lastCloudBackupAt: 0,
  notificationsEnabled: true,
};

export function loadWorkshopSettings(): WorkshopSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WorkshopSettings>;
      return {
        ...DEFAULT_WORKSHOP_SETTINGS,
        ...parsed,
        defaultPaperSize: parsed.defaultPaperSize === 'A3' ? 'A3' : 'A4',
        defaultPointPrice:
          typeof parsed.defaultPointPrice === 'number'
            ? Math.max(0, parsed.defaultPointPrice)
            : DEFAULT_WORKSHOP_SETTINGS.defaultPointPrice,
        showQuickFab:
          typeof parsed.showQuickFab === 'boolean'
            ? parsed.showQuickFab
            : DEFAULT_WORKSHOP_SETTINGS.showQuickFab,
      };
    }
  } catch {
    // ignore
  }
  return DEFAULT_WORKSHOP_SETTINGS;
}

export function saveWorkshopSettings(settings: WorkshopSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function loadFavoriteSections(): AppSectionId[] {
  try {
    const raw = localStorage.getItem(FAVORITE_SECTIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return ['circuits', 'points'];
}

export function saveFavoriteSections(ids: AppSectionId[]): void {
  try {
    localStorage.setItem(FAVORITE_SECTIONS_KEY, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export function loadFavoriteProjectIds(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITE_PROJECTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveFavoriteProjectIds(ids: string[]): void {
  try {
    localStorage.setItem(FAVORITE_PROJECTS_KEY, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export function exportAllWorkshopBackup(): void {
  const dump: Record<string, string | null> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('electrician_')) {
        dump[k] = localStorage.getItem(k);
      }
    }
  } catch {
    // ignore
  }
  const blob = new Blob([JSON.stringify({ app: 'kahrabji-backup', createdAt: Date.now(), data: dump }, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `kahrabji_backup_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function importAllWorkshopBackup(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as {
          app?: string;
          data?: Record<string, string | null>;
        };
        if (!parsed || !parsed.data || typeof parsed.data !== 'object') {
          reject(new Error('ملف النسخة الاحتياطية غير صالح'));
          return;
        }
        let restored = 0;
        for (const [k, v] of Object.entries(parsed.data)) {
          if (k.startsWith('electrician_') && typeof v === 'string') {
            localStorage.setItem(k, v);
            restored++;
          }
        }
        resolve(restored);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('تعذر قراءة الملف'));
    reader.readAsText(file);
  });
}

/**
 * Permanently wipes all local account-bound data (profile, cover photo, avatar,
 * role, saved projects, notes, clients, inventory, favorites, recents) while
 * keeping UI display theme untouched.
 */
export function wipeAllAccountLocalData(): WorkshopSettings {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('electrician_') && k !== 'electrician_theme_v1') {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore storage errors
  }
  const clean: WorkshopSettings = { ...DEFAULT_WORKSHOP_SETTINGS };
  saveWorkshopSettings(clean);
  return clean;
}

