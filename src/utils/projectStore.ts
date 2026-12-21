
export type AppSectionId =
  | 'circuits'
  | 'plc'
  | 'solar'
  | 'points'
  | 'ceiling'
  | 'calculator'
  | 'ledger'
  | 'clients'
  | 'panel'
  | 'inventory'
  | 'notes'
  | 'faults'
  | 'math_calc'
  | 'market'
  | 'electricians'
  | 'company_inventory'
  | 'market_manage'
  | 'orders_inbox'
  | 'cost_estimator'
  | 'request_electrician'
  | 'admin';

export interface SavedProjectMeta {
  id: string;
  section: AppSectionId;
  nameAr: string;
  customerName?: string;
  updatedAt: number;
  summaryAr: string;
  payload: unknown;
}

export interface ClientProfileMeta {
  id: string;
  nameAr: string;
  phone?: string;
  address?: string;
  notes?: string;
  updatedAt: number;
}

const PROJECTS_STORAGE_KEY = 'electrician_saved_projects_v1';
const CLIENTS_META_STORAGE_KEY = 'electrician_clients_meta_v1';

export const SECTION_NAMES_AR: Record<AppSectionId, string> = {
  circuits: 'الدوائر الكهربائية',
  plc: 'التحكم PLC',
  solar: 'الطاقة الشمسية',
  points: 'حاسبة النقاط',
  ceiling: 'السقف والتشطيب',
  calculator: 'حاسبة الأسلاك والأحمال',
  ledger: 'الديون والحسابات',
  clients: 'ملفات الزبائن',
  panel: 'لوحة توزيع',
  inventory: 'الجرد',
  notes: 'الملاحظات',
  faults: 'الأعطال الكهربائية',
  math_calc: 'الحاسبة الرياضية',
  market: 'السوق',
  electricians: 'الكهربائيين',
  company_inventory: 'جرد الشركة',
  market_manage: 'إدارة منشورات السوق',
  orders_inbox: 'الطلبات والرسائل الواردة',
  cost_estimator: 'حاسبة تقدير التكلفة',
  request_electrician: 'طلب كهربائي',
  admin: 'لوحة المشرف',
};

export function normalizeCustomerKey(name?: string): string {
  return (name ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase();
}

export function loadSavedProjects(): SavedProjectMeta[] {
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveProjectToStore(project: SavedProjectMeta): SavedProjectMeta[] {
  const existing = loadSavedProjects();
  const filtered = existing.filter((p) => p.id !== project.id);
  const next = [{ ...project, updatedAt: Date.now() }, ...filtered].slice(0, 80);
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function deleteProjectFromStore(projectId: string): SavedProjectMeta[] {
  const next = loadSavedProjects().filter((p) => p.id !== projectId);
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function loadClientProfiles(): ClientProfileMeta[] {
  try {
    const raw = localStorage.getItem(CLIENTS_META_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
    }
  } catch {
    // ignore
  }
  return [];
}

export function saveClientProfiles(list: ClientProfileMeta[]): void {
  try {
    localStorage.setItem(CLIENTS_META_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function renameCustomerInProjects(
  sourceKey: string,
  targetCustomerName: string
): SavedProjectMeta[] {
  const cleanTarget = targetCustomerName.trim();
  if (!sourceKey || !cleanTarget) return loadSavedProjects();
  const next = loadSavedProjects().map((proj) => {
    const rawName = proj.customerName?.trim() || proj.nameAr?.trim();
    const shouldCheck =
      Boolean(proj.customerName?.trim()) ||
      proj.section === 'points' ||
      proj.section === 'ceiling' ||
      proj.section === 'calculator';
    if (shouldCheck && normalizeCustomerKey(rawName) === sourceKey) {
      return { ...proj, customerName: cleanTarget, updatedAt: Date.now() };
    }
    return proj;
  });
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
