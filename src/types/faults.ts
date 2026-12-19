export type FaultCategoryId =
  | 'lighting'
  | 'breakers_panel'
  | 'sockets_switches'
  | 'motors_pumps'
  | 'ac_split'
  | 'generator_ats'
  | 'solar'
  | 'earthing_shock'
  | 'network_cctv'
  | 'home_appliances';

export type FaultSeverity = 'low' | 'medium' | 'high';

export interface ElectricalFaultItem {
  id: string;
  name: string;
  category: FaultCategoryId;
  severity: FaultSeverity;
  hasHazardBanner?: boolean;
  symptoms: string;
  causes: string[];
  inspectionSteps: string[];
  treatment: string[];
  tools: string[];
  estimatedTime: string;
  preventionTip: string;
  isCustom?: boolean;
  beforeImageUrl?: string;
  afterImageUrl?: string;
  projectName?: string;
  location?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface FaultUsageRecord {
  count: number;
  dates: string[];
}

export type FaultUsageMap = Record<string, FaultUsageRecord>;

export interface FaultCategoryMeta {
  id: FaultCategoryId;
  label: string;
  defaultHazard: boolean;
}

export const FAULT_CATEGORIES: FaultCategoryMeta[] = [
  { id: 'lighting', label: 'إنارة', defaultHazard: false },
  { id: 'breakers_panel', label: 'قواطع وبنل', defaultHazard: true },
  { id: 'sockets_switches', label: 'مآخذ وجوزات', defaultHazard: false },
  { id: 'motors_pumps', label: 'محركات ومضخات', defaultHazard: false },
  { id: 'ac_split', label: 'تكييف وسبلت', defaultHazard: false },
  { id: 'generator_ats', label: 'مولدة وتحويل', defaultHazard: false },
  { id: 'solar', label: 'طاقة شمسية', defaultHazard: false },
  { id: 'earthing_shock', label: 'إيرث وصعقة', defaultHazard: true },
  { id: 'network_cctv', label: 'شبكة وكاميرات وستلايت', defaultHazard: false },
  { id: 'home_appliances', label: 'أجهزة منزلية', defaultHazard: false },
];

export const FAULT_CATEGORY_MAP: Record<FaultCategoryId, FaultCategoryMeta> =
  Object.fromEntries(FAULT_CATEGORIES.map((c) => [c.id, c])) as Record<
    FaultCategoryId,
    FaultCategoryMeta
  >;

export const SEVERITY_META: Record<
  FaultSeverity,
  { label: string; textClass: string; bgClass: string; borderClass: string }
> = {
  low: {
    label: 'بسيط',
    textClass: 'text-emerald-700 dark:text-emerald-300',
    bgClass: 'bg-emerald-500/12 dark:bg-emerald-500/20',
    borderClass: 'border-emerald-300/80 dark:border-emerald-700/60',
  },
  medium: {
    label: 'متوسط',
    textClass: 'text-amber-700 dark:text-amber-300',
    bgClass: 'bg-amber-500/15 dark:bg-amber-500/20',
    borderClass: 'border-amber-300/80 dark:border-amber-700/60',
  },
  high: {
    label: 'خطر',
    textClass: 'text-red-700 dark:text-red-300',
    bgClass: 'bg-red-500/15 dark:bg-red-500/20',
    borderClass: 'border-red-300/80 dark:border-red-700/60',
  },
};

export function faultNeedsHazardBanner(fault: Pick<ElectricalFaultItem, 'category' | 'severity' | 'hasHazardBanner' | 'name' | 'symptoms'>): boolean {
  if (fault.hasHazardBanner) return true;
  if (fault.category === 'earthing_shock') return true;
  if (fault.severity === 'high') return true;
  const combined = `${fault.name} ${fault.symptoms}`;
  return /(صعقة|ضربة كهرباء|حرق|محروق|ريحة حرق|تذوب|قصر|شرارة|شورت)/.test(combined);
}

export const HAZARD_BANNER_TEXT = '⚠ افصل الكهرباء من القاطع الرئيسي قبل أي فحص';

export interface DiagnosticQuestionNode {
  id: string;
  question: string;
  yesNext?: string;
  noNext?: string;
  yesFaultIds?: string[];
  noFaultIds?: string[];
}

export interface DiagnosticSymptomStart {
  id: string;
  label: string;
  startNodeId: string;
}
